import ast
import datetime
import logging
import math
import os
import re
import time
from collections import Counter
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd
from google import genai
from google.genai import types

from app.services.document_reader import DocumentReader

logger = logging.getLogger(__name__)

TABULAR_EXTENSIONS = (".xlsx", ".xls", ".csv")

# In-memory cache: storage_path -> (timestamp, dict[sheet_name, DataFrame])
_DF_CACHE: Dict[str, Tuple[float, Dict[str, pd.DataFrame]]] = {}
_CACHE_TTL_SEC = 600.0
_CACHE_MAX_ITEMS = 12

_FORBIDDEN_NAMES = {
    "open", "exec", "eval", "compile", "__import__", "getattr", "setattr",
    "delattr", "globals", "locals", "vars", "dir", "input", "breakpoint",
    "exit", "quit", "help", "memoryview", "type", "object", "super",
    "os", "sys", "subprocess", "shutil", "pathlib", "socket", "requests",
    "urllib", "http", "boto3", "pickle", "marshal", "ctypes", "importlib",
}

_FORBIDDEN_ATTRS = {
    "to_csv", "to_excel", "to_sql", "to_pickle", "to_parquet", "to_feather",
    "to_hdf", "to_json", "to_stata", "to_clipboard", "to_orc", "to_xml",
    "read_csv", "read_excel", "read_sql", "read_pickle", "read_parquet",
    "read_json", "read_table", "read_html", "read_clipboard",
    "system", "popen", "remove", "unlink", "rmdir", "mkdir", "makedirs",
    "eval", "exec", "query",  # avoid pandas.eval/query arbitrary expressions
}

_SAFE_BUILTINS = {
    "len": len,
    "sum": sum,
    "min": min,
    "max": max,
    "abs": abs,
    "round": round,
    "sorted": sorted,
    "reversed": reversed,
    "list": list,
    "dict": dict,
    "set": set,
    "tuple": tuple,
    "str": str,
    "int": int,
    "float": float,
    "bool": bool,
    "range": range,
    "enumerate": enumerate,
    "zip": zip,
    "any": any,
    "all": all,
    "isinstance": isinstance,
    "map": map,
    "filter": filter,
    "next": next,
    "iter": iter,
    "None": None,
    "True": True,
    "False": False,
}


@dataclass
class TabularResult:
    document_id: str
    file_name: str
    code: str
    output_text: str
    sheets_used: List[str]


class TabularAnalyticsAgent:
    """
    Agent phân tích bảng tính tổng quát (Pandas Agent) cho MỌI tệp Excel (.xlsx, .xls) và CSV (.csv).
    - Tự động đọc schema (tên sheet, tên cột, kiểu dữ liệu, giá trị duy nhất, dòng mẫu).
    - Sinh mã Pandas chỉ-đọc an toàn (kiểm duyệt AST chặt chẽ, sandbox không ghi file / không mạng).
    - Chạy trực tiếp trên 100% dữ liệu để trả kết quả chính xác tuyệt đối cho mọi câu hỏi
      (đếm, tổng, min/max, top N, lọc đa điều kiện, nhóm theo tháng/chi nhánh/trạng thái, nối nhiều sheet...).
    """

    def __init__(self, client: genai.Client, model: str):
        self.client = client
        self.model = model
        self.reader = DocumentReader()

    @staticmethod
    def is_tabular_file(name_or_path: Optional[str]) -> bool:
        if not name_or_path:
            return False
        clean = str(name_or_path).split("?")[0].lower().strip()
        return clean.endswith(TABULAR_EXTENSIONS)

    def find_candidate_tabular_docs(
        self,
        allowed_document_ids: Optional[List[Any]],
        document_names: Optional[Dict[str, str]],
        document_paths: Optional[Dict[str, str]],
        retrieved_sources: Optional[List[Dict[str, Any]]] = None,
        question: str = "",
    ) -> List[Tuple[str, str, str]]:
        """
        Trả về danh sách tối đa 2 tệp bảng tính (doc_id, file_name, storage_path)
        nằm trong phạm vi RBAC được phép và phù hợp nhất với câu hỏi.
        """
        if not document_paths:
            return []

        allowed_set = (
            {str(d) for d in allowed_document_ids}
            if allowed_document_ids is not None
            else None
        )

        tabular_map: Dict[str, Tuple[str, str]] = {}
        for doc_id, path in document_paths.items():
            sid = str(doc_id)
            if allowed_set is not None and sid not in allowed_set:
                continue
            fname = (document_names or {}).get(sid, os.path.basename(str(path)))
            if self.is_tabular_file(fname) or self.is_tabular_file(path):
                tabular_map[sid] = (fname, str(path))

        if not tabular_map:
            return []

        # Trường hợp 1: Chỉ cho phép duy nhất 1 tệp và tệp đó là Excel/CSV -> luôn chọn
        if allowed_set is not None and len(allowed_set) == 1:
            only_id = next(iter(tabular_map.keys()))
            fname, path = tabular_map[only_id]
            return [(only_id, fname, path)]

        # Trường hợp 2: Ưu tiên các tệp bảng tính xuất hiện trong top kết quả tìm kiếm ngữ nghĩa
        ranked: List[Tuple[float, str]] = []
        source_scores: Dict[str, float] = {}
        for idx, src in enumerate(retrieved_sources or []):
            sid = str(src.get("documentId", ""))
            if sid in tabular_map:
                score = float(src.get("score", 0.0)) + max(0.0, 0.15 - idx * 0.02)
                source_scores[sid] = max(source_scores.get(sid, 0.0), score)

        q_lower = (question or "").lower()
        for sid, (fname, _) in tabular_map.items():
            score = source_scores.get(sid, 0.0)
            stem = os.path.splitext(fname.lower())[0].replace("_", " ").replace("-", " ")
            # Bonus nếu tên file xuất hiện trong câu hỏi
            if stem and (stem in q_lower or fname.lower() in q_lower):
                score += 1.0
            else:
                stem_tokens = [t for t in stem.split() if len(t) >= 3]
                if stem_tokens:
                    hits = sum(1 for t in stem_tokens if t in q_lower)
                    if hits >= 2:
                        score += 0.35 * hits
            if score > 0:
                ranked.append((score, sid))

        # Nếu câu hỏi có vẻ hỏi về dữ liệu bảng nhưng chưa match tên file, và chỉ có 1 tệp Excel trong Drive
        if not ranked and len(tabular_map) == 1:
            analytical_hints = (
                "bao nhiêu", "tổng", "nhiều nhất", "ít nhất", "cao nhất", "thấp nhất",
                "trung bình", "top ", "danh sách", "thống kê", "doanh thu", "chi tiêu",
                "đơn hàng", "khách hàng", "sản phẩm", "chi nhánh", "lương", "nhân viên",
                "tỷ lệ", "phần trăm", "so sánh", "lọc", "đếm", "bảng", "excel", "sheet",
            )
            if any(h in q_lower for h in analytical_hints):
                only_id = next(iter(tabular_map.keys()))
                ranked.append((0.1, only_id))

        ranked.sort(key=lambda x: x[0], reverse=True)
        selected = []
        for _, sid in ranked[:2]:
            fname, path = tabular_map[sid]
            selected.append((sid, fname, path))
        return selected

    def _load_dataframes(self, storage_path: str) -> Dict[str, pd.DataFrame]:
        now = time.time()
        cached = _DF_CACHE.get(storage_path)
        if cached and (now - cached[0]) < _CACHE_TTL_SEC:
            return cached[1]

        is_remote = storage_path.startswith(("s3://", "http://", "https://"))
        local_path = self.reader._resolve_file(storage_path)
        try:
            clean_ext = os.path.splitext(storage_path.split("?")[0])[1].lower()
            if clean_ext == ".csv":
                df = None
                for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
                    try:
                        df = pd.read_csv(local_path, encoding=enc)
                        break
                    except UnicodeDecodeError:
                        continue
                if df is None:
                    df = pd.read_csv(local_path, encoding="utf-8", errors="replace")
                dfs = {"Sheet1": df}
            else:
                engine = "openpyxl" if clean_ext == ".xlsx" else None
                raw_dfs = pd.read_excel(local_path, sheet_name=None, engine=engine)
                dfs = {
                    str(name): df.dropna(how="all")
                    for name, df in raw_dfs.items()
                    if isinstance(df, pd.DataFrame) and not df.empty
                }
        finally:
            if is_remote:
                self.reader._cleanup(local_path)

        # Normalize column names (strip accidental surrounding spaces)
        cleaned: Dict[str, pd.DataFrame] = {}
        for name, df in dfs.items():
            df = df.copy()
            df.columns = [str(c).strip() for c in df.columns]
            cleaned[name] = df

        if len(_DF_CACHE) >= _CACHE_MAX_ITEMS:
            oldest_key = min(_DF_CACHE.items(), key=lambda kv: kv[1][0])[0]
            _DF_CACHE.pop(oldest_key, None)
        _DF_CACHE[storage_path] = (now, cleaned)
        return cleaned

    @staticmethod
    def _build_schema_prompt(file_name: str, dfs: Dict[str, pd.DataFrame]) -> str:
        lines = [f"Tệp bảng tính: {file_name}", f"Các sheet trong `dfs`: {list(dfs.keys())}"]
        for sheet_name, df in dfs.items():
            lines.append(f"\n--- Sheet `dfs[{sheet_name!r}]`: {len(df)} dòng x {len(df.columns)} cột ---")
            for col in df.columns:
                series = df[col].dropna()
                dtype_str = str(df[col].dtype)
                if series.empty:
                    lines.append(f"  - {col!r} ({dtype_str}): [trống]")
                    continue
                nunique = int(series.nunique())
                if pd.api.types.is_numeric_dtype(df[col]):
                    sample = [series.iloc[i] for i in range(min(3, len(series)))]
                    lines.append(
                        f"  - {col!r} ({dtype_str}): min={series.min()}, max={series.max()}, "
                        f"ví dụ={sample}"
                    )
                elif nunique <= 15:
                    uniq_vals = [str(v) for v in series.unique()[:15]]
                    lines.append(
                        f"  - {col!r} ({dtype_str}, {nunique} giá trị): {uniq_vals}"
                    )
                else:
                    sample = [str(series.iloc[i])[:40] for i in range(min(3, len(series)))]
                    lines.append(
                        f"  - {col!r} ({dtype_str}, {nunique} giá trị duy nhất): ví dụ={sample}"
                    )
        return "\n".join(lines)

    @staticmethod
    def _extract_code_block(raw_text: str) -> str:
        text = (raw_text or "").strip()
        if "NOT_APPLICABLE" in text.upper() and "result" not in text:
            return "NOT_APPLICABLE"
        m = re.search(r"```(?:python)?\s*([\s\S]*?)```", text, re.IGNORECASE)
        if m:
            return m.group(1).strip()
        return text

    @staticmethod
    def _validate_ast(code: str) -> None:
        tree = ast.parse(code, mode="exec")
        for node in ast.walk(tree):
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                raise ValueError("Không được phép dùng câu lệnh import trong sandbox.")
            if isinstance(node, ast.Name) and node.id in _FORBIDDEN_NAMES:
                raise ValueError(f"Không được phép sử dụng định danh: {node.id}")
            if isinstance(node, ast.Attribute):
                if node.attr.startswith("__") or node.attr in _FORBIDDEN_ATTRS:
                    raise ValueError(f"Không được phép truy cập thuộc tính: {node.attr}")

    @staticmethod
    def _format_result(value: Any) -> str:
        if value is None:
            return ""
        if isinstance(value, pd.DataFrame):
            if value.empty:
                return "Không có dòng dữ liệu nào khớp điều kiện (0 kết quả)."
            total_rows = len(value)
            display_df = value.head(40).copy()
            for col in display_df.columns:
                if pd.api.types.is_datetime64_any_dtype(display_df[col]):
                    display_df[col] = display_df[col].dt.strftime("%Y-%m-%d")
            text = display_df.to_string(index=False)
            if total_rows > 40:
                text += f"\n... (Hiển thị 40/{total_rows} dòng đầu tiên)"
            return text[:6000]
        if isinstance(value, pd.Series):
            if value.empty:
                return "Không có dữ liệu khớp điều kiện (0 kết quả)."
            total_rows = len(value)
            text = value.head(40).to_string()
            if total_rows > 40:
                text += f"\n... (Hiển thị 40/{total_rows} mục đầu tiên)"
            return text[:6000]
        return str(value)[:6000]

    def _safe_exec(self, code: str, dfs: Dict[str, pd.DataFrame]) -> str:
        self._validate_ast(code)
        env: Dict[str, Any] = {
            "__builtins__": _SAFE_BUILTINS,
            "pd": pd,
            "dfs": {k: v.copy() for k, v in dfs.items()},
            "math": math,
            "datetime": datetime,
            "Counter": Counter,
        }
        exec(compile(code, "<tabular_agent>", "exec"), env, env)
        if "result" not in env:
            raise ValueError("Mã Python không gán biến `result`.")
        return self._format_result(env["result"])

    def _generate_pandas_code(
        self,
        question: str,
        schema_text: str,
        history_text: str = "",
        previous_error: Optional[str] = None,
        previous_code: Optional[str] = None,
    ) -> str:
        retry_block = ""
        if previous_error and previous_code:
            retry_block = (
                f"\n\n### LẦN CHẠY TRƯỚC BỊ LỖI — HÃY SỬA LẠI:\n"
                f"Code cũ:\n```python\n{previous_code}\n```\n"
                f"Lỗi: {previous_error}\n"
            )

        prompt = f"""Bạn là chuyên gia phân tích dữ liệu Python/Pandas.
Nhiệm vụ: Viết một đoạn code Python ngắn gọn, chính xác, CHỈ ĐỌC để trả lời câu hỏi của người dùng dựa trên biến `dfs` (dictionary chứa các DataFrame của từng sheet, đã có sẵn `pd`, `math`, `datetime`, `Counter`).

### QUY TẮC BẮT BUỘC:
1. Nếu câu hỏi của người dùng **KHÔNG liên quan** đến dữ liệu trong các bảng này (ví dụ: hỏi về quy định hợp đồng, CV, chương trình học PDF không có trong bảng), CHỈ trả lời đúng 1 dòng duy nhất: `NOT_APPLICABLE`.
2. **KHÔNG dùng câu lệnh `import`** (đã có sẵn `pd`, `dfs`, `math`, `datetime`, `Counter`).
3. **KHÔNG ghi file, KHÔNG dùng `eval`/`exec`/`query`**.
4. Khi tìm giá trị lớn nhất / nhỏ nhất ("nhiều nhất", "cao nhất", "ít nhất", "thấp nhất"), **LUÔN kiểm tra trường hợp có nhiều dòng đồng hạng (tie)** bằng cách lọc `df[df[col] == df[col].max()]` thay vì chỉ lấy `.idxmax()` (vì `.idxmax()` sẽ bỏ sót người đồng hạng!).
5. Khi trả về khách hàng / đơn hàng / đối tượng cụ thể, hãy chọn các cột thông tin đầy đủ & hữu ích (mã, tên, chi nhánh, số lượng, tổng tiền, trạng thái...) để câu trả lời rõ ràng.
6. Khi lọc chuỗi văn bản từ câu hỏi người dùng, **BẮT BUỘC đối chiếu ĐÚNG giá trị thực tế đã liệt kê trong SCHEMA** (ví dụ: câu hỏi nói "chi nhánh Long Biên" nhưng giá trị trong cột `'Chi nhánh'` của schema là `'Long Biên'` -> lọc theo `'long biên'`, KHÔNG lọc `'chi nhánh long biên'`). Ưu tiên dùng `.astype(str).str.strip().str.lower() == '...'` hoặc `.str.contains('...', na=False)`.
7. Luôn gán kết quả cuối cùng (DataFrame, Series, dict, hoặc string mô tả rõ ràng kèm số liệu) vào biến tên là `result`.
8. Chỉ xuất ra đúng khối code ```python ... ``` (hoặc `NOT_APPLICABLE`), không giải thích thêm.

### SCHEMA BẢNG DỮ LIỆU:
{schema_text}
{history_text}{retry_block}

### CÂU HỎI NGƯỜI DÙNG:
{question}
"""
        resp = self.client.models.generate_content(
            model=self.model,
            contents=prompt,
            config=types.GenerateContentConfig(temperature=0.0, max_output_tokens=700),
        )
        return self._extract_code_block(resp.text or "")

    def analyze(
        self,
        question: str,
        allowed_document_ids: Optional[List[Any]],
        document_names: Optional[Dict[str, str]],
        document_paths: Optional[Dict[str, str]],
        retrieved_sources: Optional[List[Dict[str, Any]]] = None,
        history: Optional[List[Any]] = None,
    ) -> Optional[TabularResult]:
        candidates = self.find_candidate_tabular_docs(
            allowed_document_ids=allowed_document_ids,
            document_names=document_names,
            document_paths=document_paths,
            retrieved_sources=retrieved_sources,
            question=question,
        )
        if not candidates:
            return None

        history_text = ""
        if history:
            recent = history[-4:]
            hist_lines = []
            for m in recent:
                role = m.role if hasattr(m, "role") else m.get("role", "user")
                content = m.content if hasattr(m, "content") else m.get("content", "")
                if content:
                    hist_lines.append(f"- {role}: {str(content)[:250]}")
            if hist_lines:
                history_text = "\n\n### NGỮ CẢNH HỘI THOẠI GẦN ĐÂY:\n" + "\n".join(hist_lines)

        for doc_id, file_name, storage_path in candidates:
            try:
                dfs = self._load_dataframes(storage_path)
                if not dfs:
                    continue
                schema_text = self._build_schema_prompt(file_name, dfs)
                code = self._generate_pandas_code(question, schema_text, history_text)
                if not code or code == "NOT_APPLICABLE":
                    logger.info("TabularAnalyticsAgent skipped %s (NOT_APPLICABLE)", file_name)
                    continue

                try:
                    output_text = self._safe_exec(code, dfs)
                    if "0 kết quả" in output_text:
                        raise ValueError(
                            "Truy vấn trả về 0 dòng kết quả. Hãy kiểm tra lại điều kiện lọc chuỗi so với đúng các giá trị duy nhất trong schema (ví dụ bỏ tiền tố như 'chi nhánh', 'hạng', 'phòng'... nếu schema không có)."
                        )
                except Exception as first_err:
                    logger.warning(
                        "TabularAnalyticsAgent first exec failed on %s (%s); retrying once...",
                        file_name, first_err,
                    )
                    code = self._generate_pandas_code(
                        question,
                        schema_text,
                        history_text,
                        previous_error=str(first_err),
                        previous_code=code,
                    )
                    if not code or code == "NOT_APPLICABLE":
                        continue
                    output_text = self._safe_exec(code, dfs)

                if output_text and output_text.strip():
                    logger.info(
                        "TabularAnalyticsAgent succeeded on %s (doc_id=%s, %d chars output)",
                        file_name, doc_id, len(output_text),
                    )
                    return TabularResult(
                        document_id=doc_id,
                        file_name=file_name,
                        code=code,
                        output_text=output_text,
                        sheets_used=list(dfs.keys()),
                    )
            except Exception as e:
                logger.warning("TabularAnalyticsAgent failed on %s: %s", file_name, e)
                continue

        return None
