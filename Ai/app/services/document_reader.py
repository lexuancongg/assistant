import os
import email
import logging
import tempfile
from io import BytesIO
from pathlib import Path
from urllib.parse import urlparse

import boto3
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
from docx import Document
from openpyxl import load_workbook
from xlrd import open_workbook

from app.services.pdf_service import PdfService, _save_diagram_image
from app.services.ocr_service import OCRService
from app.services.vision_service import VisionService

logger = logging.getLogger(__name__)


class DocumentReader:
    """
    Đọc nội dung text từ nhiều loại file khác nhau.
    Hỗ trợ: PDF (text + scanned), IMAGE, DOCX, XLSX/XLS, EMAIL (.eml / .msg),
    TEXT & CODE (.md, .txt, .json, .csv, .yaml, .xml, .sql, v.v.), HTML.
    Hỗ trợ nguồn: local path, S3 URI (s3://bucket/key), HTTP(S) URL
    """

    TEXT_EXTENSIONS = {
        ".md", ".markdown", ".txt", ".json", ".csv", ".tsv",
        ".yaml", ".yml", ".xml", ".log", ".sql", ".py", ".java",
        ".js", ".ts", ".jsx", ".tsx", ".css"
    }
    HTML_EXTENSIONS = {".html", ".htm"}

    SUPPORTED_EXTENSIONS = {
        ".pdf", ".png", ".jpg", ".jpeg", ".webp", ".tiff",
        ".docx", ".xlsx", ".xls", ".eml", ".msg",
        *TEXT_EXTENSIONS, *HTML_EXTENSIONS
    }

    def __init__(self):
        self.pdf_service = PdfService()
        self.ocr_service = OCRService()
        self.vision_service = VisionService()

    # =========================================================
    # PUBLIC
    # =========================================================

    def read(self, file_path: str) -> str:
        """
        Nhận vào local path, S3 URI hoặc HTTP(S) URL, trả về nội dung text.
        Temp file (nếu download) sẽ được dọn dẹp tự động.
        """
        is_remote = file_path.startswith(("s3://", "http://", "https://"))
        local_path = self._resolve_file(file_path)

        try:
            return self._dispatch(local_path, original_path=file_path)
        finally:
            if is_remote:
                self._cleanup(local_path)

    # =========================================================
    # DISPATCH
    # =========================================================

    def _dispatch(self, file_path: str, original_path: str) -> str:
        # Lấy extension từ path gốc (trước khi resolve) để tránh temp file
        # không có suffix làm sai lệch việc detect loại file.
        ext = Path(urlparse(original_path).path).suffix.lower()

        if ext not in self.SUPPORTED_EXTENSIONS:
            raise ValueError(f"Unsupported file type: {ext}")

        if ext == ".pdf":
            return self._read_pdf(file_path)
        if ext in {".png", ".jpg", ".jpeg", ".webp", ".tiff"}:
            return self._read_image(file_path)
        if ext == ".docx":
            return self._read_docx(file_path)
        if ext in {".xlsx", ".xls"}:
            return self._read_excel(file_path)
        if ext in {".eml", ".msg"}:
            return self._read_email(file_path)
        if ext in self.TEXT_EXTENSIONS:
            return self._read_text(file_path)
        if ext in self.HTML_EXTENSIONS:
            return self._read_html(file_path)

        raise ValueError(f"Unsupported file type: {ext}")

    # =========================================================
    # PDF
    # =========================================================

    def _read_pdf(self, file_path: str) -> str:
        text = self.pdf_service.extract_text(file_path, vision_service=self.vision_service)
        if text and text.strip():
            return text

        logger.warning("PDF không có text layer, fallback sang OCR: %s", file_path)
        return self.pdf_service.ocr_pdf(file_path, self.ocr_service, vision_service=self.vision_service)

    # =========================================================
    # IMAGE
    # =========================================================

    def _read_image(self, file_path: str) -> str:
        """
        Đọc nội dung file ảnh với độ chuẩn xác tối đa (Vision-First Strategy):
        1. Ưu tiên phân tích sâu qua Multimodal Vision (nhận diện cả chữ, bảng biểu Markdown và sơ đồ logic).
        2. Fallback sang EasyOCR nếu Vision API gặp sự cố hoặc offline.
        Lưu vết đường dẫn ảnh để hỗ trợ Visual Grounding khi người dùng hỏi.
        """
        path_tag = f" | IMAGE_PATH: {os.path.abspath(file_path)}"
        # 1. Thử phân tích qua Vision LLM trước (Vision-First Strategy)
        try:
            with open(file_path, "rb") as f:
                img_bytes = f.read()
            ext = Path(file_path).suffix.lower().lstrip(".")
            mime_type = "image/jpeg" if ext in ["jpg", "jpeg"] else f"image/{ext}"
            vision_desc = self.vision_service.analyze_diagram_image(img_bytes, mime_type=mime_type)
            if vision_desc and vision_desc.strip():
                return (
                    f"--- [NỘI DUNG & DIỄN GIẢI HÌNH ẢNH / SƠ ĐỒ{path_tag}] ---\n"
                    f"{vision_desc.strip()}\n"
                    f"---------------------------------------------------------"
                )
        except Exception as e:
            logger.warning(f"Lỗi khi diễn giải hình ảnh qua VisionService {file_path}: {e}")

        # 2. Fallback sang EasyOCR cục bộ nếu Vision không thành công
        logger.info(f"Fallback sang EasyOCR cục bộ cho ảnh: {file_path}")
        ocr_text = self.ocr_service.extract_text(file_path)
        if ocr_text and ocr_text.strip():
            return f"--- [NỘI DUNG HÌNH ẢNH OCR{path_tag}] ---\n{ocr_text.strip()}\n---------------------------------------------------------"
        return ""

    # =========================================================
    # DOCX
    # =========================================================

    def _read_docx(self, file_path: str) -> str:
        """
        Đọc cả paragraphs lẫn nội dung trong bảng (tables) theo thứ tự xuất hiện O(N),
        và diễn giải hình ảnh sơ đồ quy trình đính kèm trong docx.
        file_path ở đây luôn là local path (đã được _resolve_file xử lý).
        """
        with open(file_path, "rb") as f:
            file_bytes = f.read()

        doc = Document(BytesIO(file_bytes))
        parts = []
        body = doc.element.body

        # Tối ưu O(1) tra cứu thay vì quét lặp O(N^2)
        p_map = {p._element: p for p in doc.paragraphs}
        tbl_map = {t._element: t for t in doc.tables}

        for child in body.iterchildren():
            tag = child.tag.split("}")[-1]

            if tag == "p":
                p = p_map.get(child)
                if p:
                    text = p.text.strip()
                    if text:
                        parts.append(text)

            elif tag == "tbl":
                table = tbl_map.get(child)
                if table:
                    for row in table.rows:
                        row_text = " | ".join(
                            cell.text.strip()
                            for cell in row.cells
                            if cell.text.strip()
                        )
                        if row_text:
                            parts.append(row_text)

        # Diễn giải các hình ảnh nhúng trong file docx (nếu có sơ đồ quy trình)
        try:
            for rel in doc.part.rels.values():
                if getattr(rel, "is_external", False):
                    continue
                if "image" in rel.target_ref:
                    img_part = rel.target_part
                    img_bytes = img_part.blob
                    ext = Path(rel.target_ref).suffix.lower().lstrip(".")
                    mime_type = "image/jpeg" if ext in ["jpg", "jpeg"] else "image/png"
                    desc = self.vision_service.analyze_diagram_image(img_bytes, mime_type=mime_type)
                    if desc and desc.strip():
                        saved_img_path = _save_diagram_image(img_bytes, prefix="docx_diag", ext=ext or "png")
                        path_tag = f" | IMAGE_PATH: {saved_img_path}" if saved_img_path else ""
                        parts.append(
                            f"\n--- [DIỄN GIẢI SƠ ĐỒ / LUỒNG HOẠT ĐỘNG TỪ TÀI LIỆU DOCX{path_tag}] ---\n"
                            f"{desc.strip()}\n"
                            f"-------------------------------------------------------------\n"
                        )
        except Exception as e:
            logger.debug(f"Không thể phân tích ảnh nhúng trong docx: {e}")

        return "\n".join(parts)

    # =========================================================
    # EXCEL
    # =========================================================

    @staticmethod
    def _format_excel_cell(cell) -> str:
        if cell is None:
            return ""
        if hasattr(cell, "strftime"):
            try:
                return cell.strftime("%Y-%m-%d")
            except Exception:
                pass
        return str(cell).strip()

    @staticmethod
    def _build_sheet_summary(sheet_name: str, headers: list[str], data_rows: list[list]) -> list[str]:
        """Tự động sinh bản tóm tắt thống kê định lượng chuẩn xác cho từng sheet Excel."""
        from collections import Counter

        lines = [
            f"=== TỔNG HỢP THỐNG KÊ SHEET: {sheet_name} ===",
            f"- Tổng số dòng dữ liệu (không tính tiêu đề): {len(data_rows)}",
        ]
        if headers:
            lines.append(f"- Các cột ({len(headers)}): {', '.join(h for h in headers if h)}")

        if not data_rows or not headers:
            return lines

        num_cols = len(headers)
        for col_idx in range(num_cols):
            col_name = headers[col_idx] if col_idx < len(headers) else f"Cột {col_idx + 1}"
            if not col_name:
                continue
            col_lower = col_name.lower()

            raw_vals = [
                row[col_idx] if col_idx < len(row) else None
                for row in data_rows
            ]
            non_empty = [v for v in raw_vals if v is not None and str(v).strip() != ""]
            if not non_empty:
                continue

            # Kiểm tra cột số (loại trừ cột mã / SĐT / STT / năm)
            is_id_or_phone = any(
                k in col_lower for k in ("mã ", "id", "stt", "điện thoại", "phone", "sđt", "cccd", "cmnd")
            )
            numeric_vals = []
            if not is_id_or_phone:
                for v in non_empty:
                    if isinstance(v, (int, float)) and not isinstance(v, bool):
                        numeric_vals.append(float(v))

            if numeric_vals and len(numeric_vals) >= len(non_empty) * 0.8:
                total_v = sum(numeric_vals)
                avg_v = total_v / len(numeric_vals)
                min_v = min(numeric_vals)
                max_v = max(numeric_vals)
                gt_zero = sum(1 for x in numeric_vals if x > 0)
                fmt = lambda x: f"{int(round(x)):,}" if abs(x - round(x)) < 1e-6 else f"{x:,.2f}"
                lines.append(
                    f"- Thống kê [{col_name}]: Tổng={fmt(total_v)} | Trung bình={fmt(avg_v)} | "
                    f"Min={fmt(min_v)} | Max={fmt(max_v)} | Số dòng > 0: {gt_zero}/{len(data_rows)}"
                )
                continue

            # Thống kê phân loại (categorical) hoặc đếm duy nhất (ID)
            str_vals = [DocumentReader._format_excel_cell(v) for v in non_empty]
            counts = Counter(str_vals)
            unique_cnt = len(counts)
            if is_id_or_phone and any(k in col_lower for k in ("mã ", "id")):
                lines.append(f"- Số giá trị duy nhất [{col_name}]: {unique_cnt}")
            elif 1 < unique_cnt <= 20:
                breakdown = ", ".join(f"{k}: {v}" for k, v in counts.most_common(20))
                lines.append(f"- Phân bổ [{col_name}] ({unique_cnt} nhóm): {breakdown}")

        return lines

    def _read_excel(self, file_path: str) -> str:
        sheets_data: list[tuple[str, list[str], list[list]]] = []
        try:
            workbook = load_workbook(filename=file_path, read_only=True, data_only=True)
            try:
                for sheet in workbook.worksheets:
                    rows = []
                    for row in sheet.iter_rows(values_only=True):
                        if any(c is not None and str(c).strip() != "" for c in row):
                            rows.append(list(row))
                    if not rows:
                        continue
                    headers = [self._format_excel_cell(c) for c in rows[0]]
                    data_rows = rows[1:]
                    sheets_data.append((sheet.title, headers, data_rows))
            finally:
                workbook.close()
        except Exception:
            workbook = open_workbook(file_path)
            for sheet in workbook.sheets():
                rows = []
                for row_idx in range(sheet.nrows):
                    row_values = sheet.row_values(row_idx)
                    if any(c is not None and str(c).strip() != "" for c in row_values):
                        rows.append(list(row_values))
                if not rows:
                    continue
                headers = [self._format_excel_cell(c) for c in rows[0]]
                data_rows = rows[1:]
                sheets_data.append((sheet.name, headers, data_rows))

        parts: list[str] = []
        if sheets_data:
            parts.append(
                f"=== TỔNG QUAN TỆP EXCEL ({len(sheets_data)} sheet: "
                f"{', '.join(name for name, _, _ in sheets_data)}) ==="
            )
            for sheet_name, headers, data_rows in sheets_data:
                parts.extend(self._build_sheet_summary(sheet_name, headers, data_rows))
            parts.append("=== CHI TIẾT DỮ LIỆU TỪNG SHEET ===")

        max_detail_rows_per_sheet = 180
        for sheet_name, headers, data_rows in sheets_data:
            parts.append(f"Sheet: {sheet_name} (Tổng {len(data_rows)} dòng dữ liệu)")
            header_line = " | ".join(h for h in headers if h)
            if header_line:
                parts.append(header_line)

            if len(data_rows) > max_detail_rows_per_sheet:
                head_count = 140
                tail_count = 40
                sample_rows = data_rows[:head_count] + data_rows[-tail_count:]
                for idx_r, row in enumerate(sample_rows):
                    if idx_r == head_count:
                        parts.append(
                            f"... [Đã rút gọn {len(data_rows) - max_detail_rows_per_sheet} dòng ở giữa; "
                            f"toàn bộ {len(data_rows)} dòng của sheet '{sheet_name}' đã được thống kê chính xác ở phần Tổng hợp phía trên] ..."
                        )
                    row_text = " | ".join(
                        self._format_excel_cell(cell)
                        for cell in row
                        if cell is not None and str(cell).strip()
                    )
                    if row_text:
                        parts.append(row_text)
            else:
                for row in data_rows:
                    row_text = " | ".join(
                        self._format_excel_cell(cell)
                        for cell in row
                        if cell is not None and str(cell).strip()
                    )
                    if row_text:
                        parts.append(row_text)

        return "\n".join(parts)

    # =========================================================
    # EMAIL
    # =========================================================

    def _read_email(self, file_path: str) -> str:
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            msg = email.message_from_file(f)

        parts = []
        subject = msg.get("subject")
        if subject:
            parts.append(f"Subject: {subject}")

        sender = msg.get("from")
        if sender:
            parts.append(f"From: {sender}")

        if msg.is_multipart():
            for part in msg.walk():
                if part.get_content_type() == "text/plain":
                    payload = part.get_payload(decode=True)
                    if payload:
                        parts.append(payload.decode(errors="ignore"))
        else:
            payload = msg.get_payload(decode=True)
            if payload:
                parts.append(payload.decode(errors="ignore"))

        return "\n".join(parts)

    # =========================================================
    # PLAIN TEXT & CODE (.md, .txt, .json, .csv, .yaml, v.v.)
    # =========================================================

    def _read_text(self, file_path: str) -> str:
        """Đọc file text / markdown / code với nhiều bộ mã hóa khác nhau."""
        for enc in ("utf-8", "utf-8-sig", "latin-1", "cp1252", "shift_jis"):
            try:
                with open(file_path, "r", encoding=enc) as f:
                    content = f.read()
                    if content:
                        return content
            except UnicodeDecodeError:
                continue
            except Exception as e:
                logger.error("Lỗi khi đọc file text %s với encoding %s: %s", file_path, enc, e)
                break

        # Fallback với errors='replace'
        try:
            with open(file_path, "r", encoding="utf-8", errors="replace") as f:
                return f.read()
        except Exception as e:
            logger.error("Không thể đọc file text %s: %s", file_path, e)
            raise

    # =========================================================
    # HTML
    # =========================================================

    def _read_html(self, file_path: str) -> str:
        """Đọc và bóc tách nội dung text từ file HTML/HTM."""
        raw_text = self._read_text(file_path)
        try:
            from bs4 import BeautifulSoup
            soup = BeautifulSoup(raw_text, "html.parser")
            for tag in soup(["script", "style", "head", "title", "meta"]):
                tag.decompose()
            text = soup.get_text(separator="\n")
            lines = (line.strip() for line in text.splitlines())
            chunks = (phrase.strip() for line in lines for phrase in line.split("  "))
            return "\n".join(chunk for chunk in chunks if chunk)
        except Exception:
            import re
            cleaned = re.sub(r'<script[^>]*>([\S\s]*?)</script>', '', raw_text, flags=re.IGNORECASE)
            cleaned = re.sub(r'<style[^>]*>([\S\s]*?)</style>', '', cleaned, flags=re.IGNORECASE)
            cleaned = re.sub(r'<[^>]+>', ' ', cleaned)
            return re.sub(r'\s+', ' ', cleaned).strip()

    # =========================================================
    # FILE RESOLUTION (local / S3 / HTTP)
    # =========================================================

    def _resolve_file(self, file_path: str) -> str:
        """
        - S3 URI (s3://bucket/key) hoặc S3 Key (docs/...) → download về temp file qua boto3.
        - HTTP(S) URL → download về temp file qua requests (chặn SSRF).
        - Local path → kiểm tra an toàn (chống Path Traversal).
        """
        if file_path.startswith("s3://"):
            return self._download_from_s3(file_path)

        if file_path.startswith(("http://", "https://")):
            parsed = urlparse(file_path)
            host = (parsed.hostname or "").lower()
            if host in ["169.254.169.254", "metadata.google.internal", "localhost", "127.0.0.1", "0.0.0.0"]:
                raise ValueError("Yêu cầu URL không hợp lệ hoặc bị chặn vì lý do bảo mật SSRF.")
            return self._download_from_url(file_path)

        if not os.path.exists(file_path):
            return self._download_from_s3(file_path)

        resolved_local = os.path.abspath(file_path)
        temp_dir = os.path.abspath(tempfile.gettempdir())
        curr_dir = os.path.abspath(os.getcwd())
        project_storage = os.path.abspath(os.path.join(curr_dir, "..", "storage"))
        if not (
            resolved_local.startswith(temp_dir)
            or resolved_local.startswith(curr_dir)
            or resolved_local.startswith(project_storage)
        ):
            return self._download_from_s3(file_path)

        return resolved_local

    def _download_from_s3(self, file_path: str) -> str:
        if file_path.startswith("s3://"):
            parsed = urlparse(file_path)
            bucket = parsed.netloc
            key = parsed.path.lstrip("/")
        else:
            bucket = os.environ.get("AWS_S3_BUCKET", "employ-management")
            key = file_path.lstrip("/")

        suffix = Path(key).suffix

        logger.debug("Downloading s3://%s/%s ...", bucket, key)

        s3 = boto3.client(
            "s3",
            aws_access_key_id=os.environ.get("AWS_ACCESS_KEY_ID"),
            aws_secret_access_key=os.environ.get("AWS_SECRET_ACCESS_KEY"),
            region_name=os.environ.get("AWS_REGION", "us-east-1")
        )
        tmp_file = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
        tmp_file.close()

        try:
            s3.download_file(bucket, key, tmp_file.name)
        except Exception as exc:
            self._cleanup(tmp_file.name)
            raise RuntimeError(f"Không thể download file từ S3 (bucket={bucket}, key={key}): {file_path}") from exc

        return tmp_file.name

    def _download_from_url(self, file_path: str) -> str:
        import time
        suffix = Path(urlparse(file_path).path).suffix

        tmp_file = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
        tmp_file.close()

        max_attempts = 3
        last_error = None
        headers = {"User-Agent": "EnterpriseAI/1.0"}

        for attempt in range(1, max_attempts + 1):
            try:
                response = requests.get(file_path, timeout=(20, 60), headers=headers)
                response.raise_for_status()
                with open(tmp_file.name, "wb") as f:
                    f.write(response.content)
                return tmp_file.name
            except Exception as exc:
                last_error = exc
                logger.warning(
                    "Lần tải file thứ %d/%d thất bại (%s): %s. Đang thử lại...",
                    attempt, max_attempts, file_path, exc
                )
                time.sleep(attempt * 1.5)

        self._cleanup(tmp_file.name)
        raise RuntimeError(f"Không thể download file từ URL sau {max_attempts} lần thử: {file_path}") from last_error

    # =========================================================
    # HELPERS
    # =========================================================

    @staticmethod
    def _cleanup(file_path: str) -> None:
        try:
            Path(file_path).unlink(missing_ok=True)
        except Exception:
            logger.warning("Không thể xóa temp file: %s", file_path)
