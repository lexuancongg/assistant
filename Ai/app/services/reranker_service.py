"""
Dịch vụ Tái xếp hạng (Reranker Service) cho Advanced RAG.
Áp dụng cơ chế Reciprocal Rank Fusion (RRF) kết hợp Cross-Scoring:
1. Dense Vector Similarity Score từ Qdrant
2. Lexical / BM25 Token Overlap Score
3. Exact Match Bonus cho các mã hợp đồng, số hiệu điều khoản, số tiền, ngày tháng

Cơ chế này khắc phục hoàn toàn nhược điểm của Naive RAG khi tìm kiếm thông tin chính xác trong hợp đồng doanh nghiệp.
"""

import math
import re
from typing import List, Dict, Any, Optional

class RerankerService:

    STOP_WORDS = {
        "cho", "toi", "tôi", "minh", "mình", "ban", "bạn", "xin", "gui", "gửi",
        "tim", "tìm", "xem", "lay", "lấy", "file", "tep", "tệp", "tai", "tài",
        "lieu", "liệu", "van", "văn", "ban", "bản", "co", "có", "nao", "nào",
        "khong", "không", "gi", "gì", "ve", "về", "cua", "của", "trong", "o", "ở",
        "dau", "đâu", "nhung", "những", "cac", "các", "hien", "hiện", "la", "là",
        "giup", "giúp", "voi", "với", "nhe", "nhé", "di", "đi", "duoc", "được",
        "phai", "phải", "lam", "làm", "thong", "thông", "tin", "noi", "nội",
        "dung", "tom", "tóm", "tat", "tắt", "nay", "này", "do", "đó", "the", "thế",
        "va", "và", "hoac", "hoặc", "hay", "nhu", "như", "mot", "một", "nhieu", "nhiều",
    }

    def __init__(self, top_n: int = 5):
        self.top_n = top_n

    def rerank(self, query: str, candidates: List[Dict[str, Any]], top_n: Optional[int] = None) -> List[Dict[str, Any]]:
        """
        Nhận vào danh sách chunks ứng viên từ Qdrant và xếp hạng lại.
        candidates: List các dict có dạng: {'id', 'text', 'score', 'document_id', 'page_number', ...}
        top_n: Số lượng kết quả tối đa trả về. Nếu <= 0 thì trả về toàn bộ danh sách đã xếp hạng.
        """
        if not candidates:
            return []

        limit = self.top_n if top_n is None else top_n
        raw_query_tokens = self._tokenize(query)
        query_tokens = [t for t in raw_query_tokens if t not in self.STOP_WORDS] or raw_query_tokens
        if not query_tokens:
            return candidates[:limit] if limit > 0 else list(candidates)

        scored_candidates = []
        for cand in candidates:
            text = cand.get("text", "")
            vector_score = float(cand.get("score", 0.0))

            # 1. Tính Lexical Relevance (Tần suất xuất hiện token của query trong chunk)
            text_tokens = self._tokenize(text)
            text_tokens_set = set(text_tokens)

            overlap_count = sum(1 for q in query_tokens if q in text_tokens_set)
            lexical_score = overlap_count / max(1, len(query_tokens))

            # 2. Exact Match Bonus (Tìm thấy nguyên cụm từ hoặc số hiệu điều khoản)
            exact_bonus = 0.0
            clean_query = query.strip().lower()
            if len(clean_query) > 4 and clean_query in text.lower():
                exact_bonus = 0.25

            # Phát hiện số hiệu, điều khoản (ví dụ: "điều 8", "12%", "hợp đồng số")
            specific_terms = re.findall(r'(điều\s+\d+|khoản\s+\d+|\d+[\.,]\d+%|\d+%)', clean_query)
            for term in specific_terms:
                if term in text.lower():
                    exact_bonus += 0.15

            # 3. Hybrid Fusion Score (Cross-Scoring)
            # alpha = 0.65 (trọng số vector ngữ nghĩa), beta = 0.35 (trọng số từ khóa chính xác)
            hybrid_score = (0.65 * vector_score) + (0.35 * lexical_score) + exact_bonus

            cand_copy = dict(cand)
            cand_copy["dense_score"] = vector_score
            cand_copy["lexical_score"] = round(lexical_score, 4)
            cand_copy["exact_bonus"] = round(exact_bonus, 4)
            cand_copy["rerank_score"] = round(hybrid_score, 4)
            cand_copy["score"] = cand_copy["rerank_score"] # cập nhật điểm cuối cùng

            scored_candidates.append(cand_copy)

        # Sắp xếp giảm dần theo rerank_score
        scored_candidates.sort(key=lambda x: x["rerank_score"], reverse=True)

        return scored_candidates[:limit] if limit > 0 else scored_candidates

    @staticmethod
    def select_diverse(chunks: List[Dict[str, Any]], top_n: int, max_per_doc: int = 2) -> List[Dict[str, Any]]:
        """
        Chọn top_n đoạn trích đảm bảo đa dạng theo từng tài liệu (tránh 1 tài liệu lớn chiếm hết slot).
        """
        if not chunks or top_n <= 0:
            return []
        selected: List[Dict[str, Any]] = []
        selected_ids = set()
        doc_counts: Dict[str, int] = {}

        for c in chunks:
            doc_key = str(c.get("document_id") or "")
            if doc_counts.get(doc_key, 0) < max_per_doc:
                selected.append(c)
                selected_ids.add(str(c.get("id")))
                doc_counts[doc_key] = doc_counts.get(doc_key, 0) + 1
                if len(selected) >= top_n:
                    return selected

        for c in chunks:
            cid = str(c.get("id"))
            if cid not in selected_ids:
                selected.append(c)
                selected_ids.add(cid)
                if len(selected) >= top_n:
                    break
        return selected

    def filter_and_prioritize(
        self,
        query: str,
        candidates: List[Dict[str, Any]],
        matched_doc_ids: Optional[List[str]] = None,
        is_multi_doc: bool = False,
        top_n: int = 5,
        max_per_doc: int = 2,
        relevance_threshold: float = 0.42,
        matched_dense_threshold: float = 0.25,
    ) -> List[Dict[str, Any]]:
        """
        Chấm điểm toàn bộ ứng viên, ưu tiên tài liệu khớp tên/mục tiêu và lọc đa dạng theo tài liệu.
        """
        if not candidates:
            return []

        reranked = self.rerank(query=query, candidates=candidates, top_n=0)
        matched_set = {str(d) for d in (matched_doc_ids or [])}

        matched_relevant = [
            c for c in reranked
            if str(c.get("document_id")) in matched_set
            and float(c.get("dense_score", 0.0)) >= matched_dense_threshold
        ]
        if not matched_relevant and matched_set:
            matched_relevant = [
                c for c in reranked
                if str(c.get("document_id")) in matched_set
            ]

        other_relevant = [
            c for c in reranked
            if str(c.get("document_id")) not in matched_set
            and float(c.get("rerank_score", 0.0)) >= relevance_threshold
            and (
                float(c.get("lexical_score", 0.0)) > 0.04
                or float(c.get("dense_score", 0.0)) >= 0.68
                or c.get("exact_bonus", 0.0) > 0
            )
        ]
        if is_multi_doc:
            other_relevant = self.select_diverse(other_relevant, top_n=top_n, max_per_doc=max_per_doc)

        if matched_relevant:
            selected = matched_relevant[:top_n]
            remaining = top_n - len(selected)
            if remaining > 0 and other_relevant:
                selected.extend(other_relevant[:remaining])
            return selected

        return other_relevant[:top_n]

    @staticmethod
    def _tokenize(text: str) -> List[str]:
        # Tách từ cơ bản loại bỏ dấu câu
        clean_text = re.sub(r'[^\w\s]', ' ', text.lower())
        tokens = [t.strip() for t in clean_text.split() if len(t.strip()) > 1]
        return tokens
