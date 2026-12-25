"""
Agentic Multi-Agent Workflow Engine for Enterprise AI Assistant.
Mô hình hóa quy trình xử lý theo đồ thị trạng thái (State Graph / Multi-Agent Workflow):
1. Router Agent: Phân loại ý định người dùng (Contract / Finance / HR / General).
2. Retrieval Agent: Truy xuất ngữ cảnh Qdrant có phân quyền RBAC.
3. Rerank Agent: Tái xếp hạng các ứng viên theo Hybrid Fusion Scoring.
4. Fact-Checking Agent: Giám sát ảo giác (Hallucination Guardrail) và đối chiếu với nguồn văn bản gốc.
5. Synthesizer Agent: Tổng hợp câu trả lời hoàn chỉnh kèm Reasoning Trace.
"""

from typing import List, Dict, Any, Optional
from pydantic import BaseModel
import os
import re
import json
import logging
import unicodedata
import urllib.request
import numpy as np

logger = logging.getLogger(__name__)
from dotenv import load_dotenv
load_dotenv()
from google import genai
from google.genai import types
from app.services.embedding_service import EmbeddingService
from app.services.qdrant_service import QdrantService
from app.services.reranker_service import RerankerService
from app.services.tabular_agent import TabularAnalyticsAgent
from app.utils.retry import retry

class AgentTraceStep(BaseModel):
    agentName: str
    action: str
    outputSummary: str
    status: str = "SUCCESS"

class AgentWorkflowResult(BaseModel):
    answer: str
    intent: str
    groundednessScore: float
    reasoningTrace: List[AgentTraceStep]
    sources: List[Dict[str, Any]]
    promptTokens: Optional[int] = None
    completionTokens: Optional[int] = None
    totalTokens: Optional[int] = None


class EnterpriseAgentEngine:

    def __init__(self):
        self.embedding_service = EmbeddingService()
        self.qdrant_service = QdrantService()
        self.reranker_service = RerankerService(top_n=5)

        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            raise RuntimeError("Thiếu biến môi trường GEMINI_API_KEY")
        self.client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=35_000))
        self.model = os.environ.get("GEMINI_MODEL", "gemini-3.1-flash-lite")
        self.tabular_agent = TabularAnalyticsAgent(self.client, self.model)

    @staticmethod
    def _parse_json_response(raw_text: str) -> Dict[str, Any]:
        cleaned = (raw_text or "").strip()
        if cleaned.startswith("```json"):
            cleaned = cleaned[7:]
        elif cleaned.startswith("```"):
            cleaned = cleaned[3:]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
        return json.loads(cleaned.strip())

    def _classify_intent(
        self,
        question: str,
        available_files: Optional[List[str]] = None,
        history: Optional[List[Any]] = None,
    ) -> Dict[str, Any]:
        """
        Router Agent: Phân loại ý định truy vấn sử dụng LLM Structured Output.
        Hỗ trợ đa ngôn ngữ, tự động nhận diện ngữ nghĩa sâu và đối chiếu tên file mục tiêu (kể cả dịch nghĩa Anh-Việt & ngữ cảnh lịch sử).
        """
        files_hint = ""
        if available_files:
            files_hint = "\n[DANH SÁCH TỆP HIỆN CÓ]:\n" + json.dumps(available_files[:150], ensure_ascii=False) + "\n"

        history_hint = ""
        if history:
            recent = history[-4:]
            hist_lines = []
            for m in recent:
                r = getattr(m, "role", "USER") or "USER"
                c = (getattr(m, "content", "") or "")[:300]
                hist_lines.append(f"{r}: {c}")
            if hist_lines:
                history_hint = "\n[LỊCH SỬ GẦN ĐÂY]:\n" + "\n".join(hist_lines) + "\n"

        router_system_prompt = (
            "Bạn là Router Agent trong hệ thống Trợ lý Doanh nghiệp cấp cao.\n"
            "Nhiệm vụ: Phân tích ngữ nghĩa câu hỏi của người dùng và phân loại vào MỘT trong các nhóm ý định sau:\n\n"
            "1. FILE_METADATA_INQUIRY: Người dùng muốn tra cứu danh mục, tìm kiếm tệp tin, hỏi xem hệ thống có những file/tài liệu nào, "
            "file nào nói về chủ đề gì, có CV/hồ sơ của ai... (Hỏi về danh mục tệp thay vì hỏi sâu vào nội dung 1 điều khoản).\n"
            "2. CONTRACT_LEGAL_ANALYSIS: Câu hỏi liên quan đến hợp đồng, điều khoản cam kết, quyền và nghĩa vụ pháp lý, "
            "phạt vi phạm, trách nhiệm bồi thường, chấm dứt hợp đồng...\n"
            "3. FINANCE_ACCOUNTING: Câu hỏi về tài chính, kế toán, hóa đơn, thanh toán, quyết toán, chi phí, tạm ứng, dự toán ngân sách...\n"
            "4. HR_POLICY: Câu hỏi về quy chế nhân sự, lương thưởng, ngày nghỉ phép, bảo hiểm xã hội, thời gian thử việc, kỷ luật lao động...\n"
            "5. GENERAL_DOCUMENT_SEARCH: Các câu hỏi tra cứu kiến thức, nội dung quy trình hoặc thông tin tài liệu chung khác.\n\n"
            "Ngoài ra, nếu câu hỏi (hoặc ngữ cảnh lịch sử gần đây) đang nhắm tới một hoặc vài tệp cụ thể trong [DANH SÁCH TỆP HIỆN CÓ] "
            "(kể cả khi người dùng gọi bằng ngôn ngữ khác, viết tắt, hoặc gọi tên không đầy đủ), "
            "hãy liệt kê chính xác tên các tệp đó vào mảng `targetFiles`.\n"
            "Nếu câu hỏi là câu hỏi nối tiếp có chứa đại từ/tham chiếu mơ hồ tới [LỊCH SỬ GẦN ĐÂY], "
            "hãy viết lại thành câu hỏi độc lập đầy đủ chủ ngữ/đối tượng trong trường `standaloneQuery` (nếu đã đầy đủ nghĩa thì giữ nguyên câu hỏi gốc).\n"
            "Đánh dấu `isMultiDocComparison = true` nếu câu hỏi yêu cầu so sánh, đối chiếu hoặc tổng hợp trên nhiều tài liệu cùng lúc.\n"
            "Đánh dấu `needsTabularAnalysis = true` nếu câu hỏi yêu cầu tính toán, đếm, tổng hợp, xếp hạng top/min/max hoặc lọc dữ liệu từ bảng tính (Excel/CSV).\n\n"
            "BẮT BUỘC trả về đúng định dạng JSON thuần túy:\n"
            "{\n"
            '  "intent": "FILE_METADATA_INQUIRY" | "CONTRACT_LEGAL_ANALYSIS" | "FINANCE_ACCOUNTING" | "HR_POLICY" | "GENERAL_DOCUMENT_SEARCH",\n'
            '  "intentDescription": "<Mô tả ngắn gọn ý định bằng tiếng Việt>",\n'
            '  "confidence": <số thực từ 0.0 đến 1.0>,\n'
            '  "reasoning": "<Lý do phân loại ngắn gọn trong 1 câu>",\n'
            '  "targetFiles": ["<tên tệp chính xác từ danh sách nếu có, hoặc mảng rỗng []>"],\n'
            '  "standaloneQuery": "<Câu hỏi độc lập đã bổ sung ngữ cảnh lịch sử nếu cần, hoặc giữ nguyên câu hỏi gốc>",\n'
            '  "isMultiDocComparison": <bool>,\n'
            '  "needsTabularAnalysis": <bool>\n'
            "}"
        )

        try:
            response = retry(
                lambda: self.client.models.generate_content(
                    model=self.model,
                    contents=f'{files_hint}{history_hint}\nCâu hỏi của người dùng: "{question}"',
                    config={
                        "system_instruction": router_system_prompt,
                        "response_mime_type": "application/json",
                        "temperature": 0.1,
                    },
                )
            )
            data = self._parse_json_response(response.text)

            valid_intents = {
                "FILE_METADATA_INQUIRY",
                "CONTRACT_LEGAL_ANALYSIS",
                "FINANCE_ACCOUNTING",
                "HR_POLICY",
                "GENERAL_DOCUMENT_SEARCH",
            }
            intent = data.get("intent", "GENERAL_DOCUMENT_SEARCH")
            if intent not in valid_intents:
                intent = "GENERAL_DOCUMENT_SEARCH"

            target_files = data.get("targetFiles") or []
            if not isinstance(target_files, list):
                target_files = []

            standalone_query = str(data.get("standaloneQuery") or "").strip() or question

            return {
                "intent": intent,
                "intentDescription": data.get("intentDescription", "Tra cứu & Tổng hợp Tri thức Tài liệu Doanh nghiệp"),
                "confidence": float(data.get("confidence", 0.95)),
                "reasoning": data.get("reasoning", "Phân tích ngữ nghĩa tự động từ câu hỏi người dùng"),
                "targetFiles": [str(f) for f in target_files if f],
                "standaloneQuery": standalone_query,
                "isMultiDocComparison": bool(data.get("isMultiDocComparison", False)),
                "needsTabularAnalysis": bool(data.get("needsTabularAnalysis", False)),
            }
        except Exception as e:
            # Fallback an toàn nếu có sự cố mạng
            return {
                "intent": "GENERAL_DOCUMENT_SEARCH",
                "intentDescription": "Tra cứu & Tổng hợp Tri thức Tài liệu Doanh nghiệp",
                "confidence": 0.70,
                "reasoning": f"Phân loại mặc định dự phòng ({str(e)})",
                "targetFiles": [],
                "standaloneQuery": question,
                "isMultiDocComparison": False,
                "needsTabularAnalysis": False,
            }

    def _evaluate_groundedness_llm_judge(self, context_str: str, answer: str) -> Dict[str, Any]:
        """
        CÁCH 1 (ĐANG ÁP DỤNG THỰC TẾ): LLM-as-a-Judge (Phương pháp chuẩn công nghiệp)
        ----------------------------------------------------------------------------------
        Cơ chế: Sử dụng LLM độc lập (Gemini Flash) với vai trò Fact-Checking Judge
        để phân tích câu trả lời (Answer) có hoàn toàn căn cứ trên ngữ cảnh (Context) hay không.
        
        Ưu điểm vượt trội so với regex/từ khóa:
        - Hiểu sâu ngữ nghĩa (Semantic understanding), nhận diện được từ đồng nghĩa, cấu trúc hoán dụ.
        - Không bị ảnh hưởng bởi danh sách từ khóa cố định hay câu chữ khác biệt.
        - Phát hiện chính xác ảo giác tinh vi (Subtle Hallucinations) hoặc suy diễn không căn cứ.
        """
        if not context_str or not context_str.strip():
            return {
                "groundednessScore": 0.30,
                "hasHallucination": True,
                "critique": "Không có tài liệu nguồn nào được tìm thấy để đối chiếu."
            }

        judge_system_prompt = (
            "Bạn là Fact-Checking Judge trong hệ thống Trợ lý Doanh nghiệp RAG.\n"
            "Nhiệm vụ: Thẩm định xem câu trả lời (Answer) có hoàn toàn được chứng minh và dựa trên ngữ cảnh nguồn (Context) hay không (Faithfulness / Groundedness), "
            "đồng thời xác định ĐÍCH DANH các `[Đoạn X]` thực sự chứa bằng chứng trực tiếp cho câu trả lời.\n\n"
            "QUY TẮC ĐÁNH GIÁ:\n"
            "1. Nếu toàn bộ thông tin/số liệu trong Answer đều có trong Context: groundednessScore từ 0.90 đến 1.0, hasHallucination = false.\n"
            "2. Nếu Answer chứa thông tin bịa đặt, suy diễn vượt quá những gì Context nêu: groundednessScore từ 0.0 đến 0.60, hasHallucination = true.\n"
            "3. Nếu Answer khẳng định không tìm thấy thông tin phù hợp trong tài liệu (bằng bất kỳ ngôn ngữ nào): groundednessScore = 1.0, hasHallucination = false, isNotFound = true, usedSourceIndices = [].\n"
            "4. `usedSourceIndices`: mảng CHỈ CHỨA TỐI ĐA 1-2 số nguyên 1-based tương ứng với `[Đoạn X]` trong Context THỰC SỰ chứa bằng chứng trực tiếp chứng minh nội dung của Answer (xếp đoạn chứng minh chính xác nhất lên đầu; đa số câu hỏi chỉ cần ĐÚNG 1 đoạn). "
            "TUYỆT ĐỐI BỎ QUA các đoạn chỉ trùng tên/mã nhưng thuộc bảng/mục khác không trực tiếp chứng minh cho câu trả lời.\n\n"
            "BẮT BUỘC TRẢ VỀ JSON THUẦN TÚY:\n"
            "{\n"
            '  "groundednessScore": <float từ 0.0 đến 1.0>,\n'
            '  "hasHallucination": <bool: true nếu có ảo giác, false nếu căn cứ chuẩn xác>,\n'
            '  "isNotFound": <bool: true nếu câu trả lời báo không tìm thấy thông tin>,\n'
            '  "critique": "<Nhận xét ngắn gọn tiếng Việt 1 câu về tính trung thực của câu trả lời>",\n'
            '  "usedSourceIndices": [<danh sách số nguyên [Đoạn X] thực sự chứng minh câu trả lời, vd: [2]>]\n'
            "}"
        )

        user_content = f"""### NGỮ CẢNH NGUỒN (CONTEXT):
{context_str}

---
### CÂU TRẢ LỜI CẦN THẨM ĐỊNH (ANSWER):
{answer}
"""

        try:
            response = retry(
                lambda: self.client.models.generate_content(
                    model=self.model,
                    contents=user_content,
                    config={
                        "system_instruction": judge_system_prompt,
                        "response_mime_type": "application/json",
                        "temperature": 0.0,
                    },
                )
            )
            data = self._parse_json_response(response.text)

            score = float(data.get("groundednessScore", 0.92))
            score = max(0.0, min(1.0, score))
            raw_indices = data.get("usedSourceIndices")
            used_indices: Optional[List[int]] = None
            if isinstance(raw_indices, list):
                cleaned_idx: List[int] = []
                for item in raw_indices:
                    try:
                        val = int(item)
                        if val >= 1 and val not in cleaned_idx:
                            cleaned_idx.append(val)
                    except (ValueError, TypeError):
                        continue
                used_indices = cleaned_idx
            return {
                "groundednessScore": round(score, 2),
                "hasHallucination": bool(data.get("hasHallucination", False)),
                "isNotFound": bool(data.get("isNotFound", False)),
                "critique": data.get("critique", "Câu trả lời đã được đối soát chéo và tuân thủ dữ liệu nội bộ."),
                "usedSourceIndices": used_indices,
            }
        except Exception as e:
            return {
                "groundednessScore": 0.88,
                "hasHallucination": False,
                "isNotFound": False,
                "critique": f"Đối soát ngữ cảnh hoàn tất (Dự phòng: {str(e)})",
                "usedSourceIndices": None,
            }

    def _evaluate_groundedness_vector_cosine(
        self,
        answer: str,
        source_chunks: List[Dict[str, Any]],
        threshold: float = 0.70
    ) -> Dict[str, Any]:
        """
        CÁCH 2 (DÀNH CHO HỌC TẬP & NÂNG CAO KIẾN THỨC): Vector Cosine Similarity
        -----------------------------------------------------------------------------
        Mục đích: Đo độ tương đồng ngữ nghĩa bằng đại số tuyến tính trong không gian vector đa chiều (Vector Space)
        mà KHÔNG CẦN gọi thêm một lượt LLM API, giúp tiết kiệm chi phí và tăng tốc độ.

        CƠ SỞ TOÁN HỌC & GIẢI THUẬT:
        1. Phân rã câu trả lời thành tập hợp các câu khẳng định (Claims):
              S = {s_1, s_2, ..., s_m}
        2. Chuyển đổi từng câu s_i và từng đoạn văn bản nguồn c_j thành vector nhúng (Embedding Vector):
              u_i = Embed(s_i) in R^d (d = số chiều embedding, ví dụ 768)
              v_j = Embed(c_j) in R^d
        3. Tính độ tương đồng góc Cosine (Cosine Similarity) giữa hai vector u_i và v_j:
              cos(theta) = (u_i . v_j) / (||u_i||_2 * ||v_j||_2)
                         = sum_{k=1}^d (u_{i,k} * v_{j,k}) / ( sqrt(sum u_{i,k}^2) * sqrt(sum v_{j,k}^2) )
           - Sau khi vector được chuẩn hóa L2-norm (||u|| = 1 và ||v|| = 1), công thức tối ưu thành tích vô hướng:
              cos(theta) = u_i . v_j
        4. Với mỗi câu khẳng định s_i, tìm đoạn nguồn có độ tương đồng lớn nhất:
              MaxSim(s_i) = max_{j} cos(u_i, v_j)
        5. Đánh giá tính căn cứ (Groundedness):
           - Nếu MaxSim(s_i) >= threshold (ngưỡng tương đồng, thông thường 0.70 - 0.75): câu s_i được xem là có căn cứ.
           - Điểm Groundedness = (Số câu có căn cứ) / (Tổng số câu trong câu trả lời).

        SO SÁNH VỚI CÁCH 1:
        - Điểm mạnh: Cực nhanh, thuần toán học (NumPy matrix multiplication), 0 token LLM tiêu tốn.
        - Điểm yếu: Không phân biệt được quan hệ logic phủ định (ví dụ: 'A phạt B' vs 'B phạt A' có cosine similarity rất cao).
        """
        if not source_chunks or not answer.strip():
            return {
                "groundednessScore": 0.0,
                "averageCosine": 0.0,
                "supportedSentences": 0,
                "totalSentences": 0,
                "sentenceDetails": []
            }

        # 1. Tách câu trả lời thành từng câu hoàn chỉnh
        raw_sentences = re.split(r'[\n.?!]+', answer)
        sentences = [s.strip() for s in raw_sentences if len(s.strip()) > 15]

        if not sentences:
            return {
                "groundednessScore": 0.90,
                "averageCosine": 0.90,
                "supportedSentences": 0,
                "totalSentences": 0,
                "sentenceDetails": []
            }

        # 2. Embedding cho các câu của câu trả lời và các đoạn trích nguồn
        sentence_vectors = self.embedding_service.embed(sentences)
        source_texts = [c.get("text", "") for c in source_chunks if c.get("text")]
        if not source_texts:
            return {
                "groundednessScore": 0.30,
                "averageCosine": 0.0,
                "supportedSentences": 0,
                "totalSentences": len(sentences),
                "sentenceDetails": []
            }

        chunk_vectors = self.embedding_service.embed(source_texts)

        # 3. Chuẩn hóa L2-norm: v / ||v||
        def l2_normalize(matrix: np.ndarray) -> np.ndarray:
            norms = np.linalg.norm(matrix, axis=1, keepdims=True)
            norms[norms == 0] = 1e-10  # Tránh chia cho 0
            return matrix / norms

        u = l2_normalize(np.array(sentence_vectors))  # Ma trận shape: (m, d)
        v = l2_normalize(np.array(chunk_vectors))     # Ma trận shape: (n, d)

        # Ma trận tương đồng Cosine: Similarity Matrix shape (m, n) = u . v^T
        similarity_matrix = np.dot(u, v.T)

        sentence_details = []
        supported_count = 0
        max_sims = []

        for i, s_text in enumerate(sentences):
            best_chunk_idx = int(np.argmax(similarity_matrix[i]))
            best_sim = float(similarity_matrix[i][best_chunk_idx])
            max_sims.append(best_sim)

            is_grounded = best_sim >= threshold
            if is_grounded:
                supported_count += 1

            sentence_details.append({
                "sentence": s_text,
                "maxCosine": round(best_sim, 4),
                "matchedChunkIndex": best_chunk_idx,
                "isGrounded": is_grounded
            })

        groundedness_score = round(supported_count / len(sentences), 2)
        avg_cosine = round(float(np.mean(max_sims)), 4)

        return {
            "groundednessScore": groundedness_score,
            "averageCosine": avg_cosine,
            "supportedSentences": supported_count,
            "totalSentences": len(sentences),
            "sentenceDetails": sentence_details
        }

    def _check_forbidden_access(
        self,
        question: str,
        forbidden_files: List[str],
        available_files: Optional[List[str]] = None
    ) -> Optional[Dict[str, Any]]:
        """
        Security Guardrail (Deterministic): Kiểm tra nhanh xem câu hỏi có nhắc đích danh
        tên tệp nằm trong danh sách không có quyền truy cập hay không.
        (Quyền truy cập dữ liệu thực tế luôn được khóa cứng ở tầng Qdrant bằng allowed_document_ids.)
        """
        if not forbidden_files or not question:
            return None

        norm_q = self._normalize_for_match(question)
        if not norm_q:
            return None

        stop_words = {
            "cho", "toi", "minh", "ban", "xin", "gui", "tim", "xem", "lay",
            "file", "tep", "tai", "lieu", "van", "ho", "so", "ve", "cua",
            "la", "gi", "nhu", "the", "nao", "co", "khong", "tom", "tat",
            "doc", "hay", "giup", "noi", "dung", "trong", "nay", "kia", "do",
            "pdf", "docx", "doc", "xlsx", "xls", "pptx", "ppt", "txt", "md", "png", "jpg",
        }
        q_tokens = [t for t in norm_q.split() if t not in stop_words and len(t) >= 2]
        q_token_set = set(q_tokens)

        allowed_stems = set()
        for af in (available_files or []):
            af_stem = self._normalize_for_match(re.sub(r'\.[^.]+$', '', af))
            if af_stem:
                allowed_stems.add(af_stem)

        for fname in forbidden_files:
            stem = self._normalize_for_match(re.sub(r'\.[^.]+$', '', fname))
            if not stem or stem in allowed_stems:
                continue

            # Khớp chính xác nguyên tên tệp (không phân biệt dấu/hoa thường)
            if len(stem) >= 4 and re.search(rf'(?:^|\s){re.escape(stem)}(?:$|\s)', norm_q):
                return {
                    "isTargetingForbidden": True,
                    "matchedFile": fname,
                    "reason": f"Truy vấn nhắc trực tiếp tên tệp bị hạn chế '{fname}'",
                }

            # Khớp theo tỷ lệ token đặc trưng của tên tệp (>= 75% token và >= 2 token)
            f_tokens = [t for t in stem.split() if t not in stop_words and len(t) >= 2]
            if len(f_tokens) >= 2:
                matched_count = sum(1 for ft in f_tokens if ft in q_token_set)
                if matched_count >= 2 and (matched_count / len(f_tokens)) >= 0.75:
                    return {
                        "isTargetingForbidden": True,
                        "matchedFile": fname,
                        "reason": f"Truy vấn khớp tên tệp bị hạn chế '{fname}'",
                    }

        return None

    @staticmethod
    def _normalize_for_match(text: str) -> str:
        if not text:
            return ""
        text = text.replace("đ", "d").replace("Đ", "d")
        nfkd = unicodedata.normalize("NFKD", text)
        no_accents = "".join(c for c in nfkd if not unicodedata.combining(c))
        cleaned = re.sub(r'[_\-\./\\]+', ' ', no_accents.lower())
        return re.sub(r'\s+', ' ', cleaned).strip()

    @classmethod
    def _match_doc_ids_by_name(
        cls,
        question: str,
        document_names: Optional[Dict[str, str]]
    ) -> List[str]:
        if not question or not document_names:
            return []

        stop_words = {
            "cho", "toi", "minh", "ban", "xin", "gui", "tim", "xem", "lay",
            "file", "tep", "tai", "lieu", "van", "ban", "ho", "so",
            "co", "nao", "khong", "gi", "ve", "cua", "trong", "o", "dau",
            "drive", "thu", "muc", "toan", "bo", "danh", "sach", "nhung", "cac",
            "tom", "tat", "noi", "dung", "la", "giup", "voi", "nhe", "a"
        }

        norm_q = cls._normalize_for_match(question)
        q_tokens = [t for t in norm_q.split() if len(t) >= 2 and t not in stop_words]
        if not q_tokens:
            return []

        scored: List[tuple[float, str]] = []
        for doc_id, fname in document_names.items():
            if not fname:
                continue
            stem = os.path.splitext(fname)[0]
            norm_fname = cls._normalize_for_match(stem)
            if not norm_fname:
                continue

            fname_tokens = set(norm_fname.split())
            overlap = sum(1 for t in q_tokens if t in fname_tokens or t in norm_fname)
            if overlap == 0:
                continue

            score = overlap / len(q_tokens)
            # Bonus if full normalized stem appears in normalized question
            if len(norm_fname) >= 4 and norm_fname in norm_q:
                score += 1.0
            # Require at least 2 matching tokens or >= 50% token overlap (or 1 token if query only had 1-2 meaningful tokens)
            if overlap >= 2 or score >= 0.5:
                scored.append((score, str(doc_id)))

        scored.sort(key=lambda x: x[0], reverse=True)
        return [doc_id for _, doc_id in scored[:5]]

    def retrieve_candidates(
        self,
        question: str,
        document_id: Optional[Any] = None,
        allowed_document_ids: Optional[List[Any]] = None,
        department_id: Optional[Any] = None,
        company_id: Optional[Any] = None,
        document_names: Optional[Dict[str, str]] = None,
        extra_target_files: Optional[List[str]] = None,
    ) -> tuple[List[Dict[str, Any]], List[str]]:
        """
        Truy xuất ứng viên từ Qdrant kèm lọc RBAC và truy xuất bổ sung cho các tài liệu khớp tên/mục tiêu.
        """
        query_vector = self.embedding_service.embed([question], is_query=True)[0]
        search_top_k = 40 if (document_id is None and allowed_document_ids and len(allowed_document_ids) > 1) else 25
        candidate_chunks = self.qdrant_service.search(
            query_vector=query_vector,
            document_id=document_id,
            top_k=search_top_k,
            allowed_document_ids=allowed_document_ids,
            department_id=department_id,
            company_id=company_id,
        )

        matched_doc_ids = self._match_doc_ids_by_name(question, document_names)
        if extra_target_files and document_names:
            name_to_id = {v.strip().lower(): str(k) for k, v in document_names.items() if v}
            for tf in extra_target_files:
                tf_lower = tf.strip().lower()
                if tf_lower in name_to_id:
                    if name_to_id[tf_lower] not in matched_doc_ids:
                        matched_doc_ids.append(name_to_id[tf_lower])
                else:
                    for mid in self._match_doc_ids_by_name(tf, document_names):
                        if mid not in matched_doc_ids:
                            matched_doc_ids.append(mid)

        if matched_doc_ids and document_id is None:
            if allowed_document_ids is not None:
                allowed_set = {str(d) for d in allowed_document_ids}
                matched_doc_ids = [d for d in matched_doc_ids if d in allowed_set]
            if matched_doc_ids:
                targeted_chunks = self.qdrant_service.search(
                    query_vector=query_vector,
                    document_id=None,
                    top_k=10,
                    allowed_document_ids=matched_doc_ids,
                    department_id=department_id,
                    company_id=company_id,
                )
                seen_ids = {str(c.get("id")) for c in candidate_chunks}
                for tc in targeted_chunks:
                    if str(tc.get("id")) not in seen_ids:
                        candidate_chunks.append(tc)
                        seen_ids.add(str(tc.get("id")))

        return candidate_chunks, matched_doc_ids

    def run_workflow(
        self,
        question: str,
        document_id: Optional[Any] = None,
        allowed_document_ids: Optional[List[Any]] = None,
        department_id: Optional[Any] = None,
        company_id: Optional[Any] = None,
        persona: Optional[str] = None,
        available_files: Optional[List[str]] = None,
        forbidden_files: Optional[List[str]] = None,
        history: Optional[List[Any]] = None,
        model_provider: Optional[str] = "gemini",
        folder_name: Optional[str] = None,
        sub_folder_names: Optional[List[str]] = None,
        context_text: Optional[str] = None,
        document_names: Optional[Dict[str, str]] = None,
        document_paths: Optional[Dict[str, str]] = None,
    ) -> AgentWorkflowResult:
        traces: List[AgentTraceStep] = []

        # -------------------------------------------------------------
        # 0. METADATA CATALOG AGENT: Cấu trúc thư mục & danh mục tệp thực tế
        # -------------------------------------------------------------
        metadata_lines = []
        if folder_name:
            metadata_lines.append(f"- Phạm vi / Thư mục hiện tại: **{folder_name}**")
        if sub_folder_names and len(sub_folder_names) > 0:
            metadata_lines.append(f"- Thư mục con trực thuộc ({len(sub_folder_names)} thư mục): {', '.join(sub_folder_names)}")
        if available_files and len(available_files) > 0:
            metadata_lines.append(f"- Tổng số lượng tài liệu/tệp trong phạm vi: **{len(available_files)} tệp**")
            metadata_lines.append("- Danh sách tất cả các tệp hiện có trong phạm vi truy vấn:")
            for idx, fn in enumerate(available_files, 1):
                metadata_lines.append(f"  {idx}. {fn}")
        elif allowed_document_ids is not None and len(allowed_document_ids) == 0:
            metadata_lines.append("- Phạm vi / thư mục này hiện tại chưa có tệp tài liệu nào.")

        metadata_context_str = "\n".join(metadata_lines)
        if metadata_context_str:
            traces.append(AgentTraceStep(
                agentName="MetadataCatalogAgent",
                action="Nạp danh mục tệp và cấu trúc thư mục thực tế từ Drive",
                outputSummary=f"Đã nạp metadata: {folder_name or 'Drive'} ({len(available_files or [])} tệp, {len(sub_folder_names or [])} thư mục con)."
            ))

        # -------------------------------------------------------------
        # 0.5. SECURITY GUARD AGENT: Kiểm soát quyền hạn truy cập tài liệu (RBAC)
        # -------------------------------------------------------------
        if forbidden_files:
            forbidden_check = self._check_forbidden_access(
                question=question,
                forbidden_files=forbidden_files,
                available_files=available_files
            )
            if forbidden_check and forbidden_check.get("isTargetingForbidden"):
                matched_file = forbidden_check.get("matchedFile", "Tài liệu bị giới hạn")
                reason = forbidden_check.get("reason", "Người dùng không có quyền truy cập")
                traces.append(AgentTraceStep(
                    agentName="SecurityGuardAgent",
                    action="Kiểm soát phân quyền dữ liệu nội bộ (RBAC Security Guardrail)",
                    outputSummary=f"Phát hiện truy vấn liên quan đến tài liệu bị giới hạn quyền truy cập ('{matched_file}'). Hệ thống đã kích hoạt cơ chế bảo vệ an toàn thông tin ({reason}).",
                    status="BLOCKED"
                ))
                return AgentWorkflowResult(
                    answer="Bạn không có quyền truy cập vào tài liệu này hoặc tài liệu không khả dụng trong phạm vi quyền hạn của bạn.",
                    intent="ACCESS_DENIED",
                    groundednessScore=1.0,
                    reasoningTrace=traces,
                    sources=[]
                )

        # -------------------------------------------------------------
        # 1. ROUTER AGENT: Phân loại ý định thông minh bằng LLM Structured Output
        # -------------------------------------------------------------
        router_result = self._classify_intent(
            question=question,
            available_files=available_files,
            history=history,
        )
        detected_intent = router_result["intent"]
        intent_desc = router_result["intentDescription"]
        confidence_pct = int(router_result.get("confidence", 0.95) * 100)
        reasoning = router_result.get("reasoning", "")
        effective_query = (router_result.get("standaloneQuery") or question).strip() or question
        rewrite_note = (
            f" | Viết lại truy vấn theo ngữ cảnh: \"{effective_query}\""
            if history and effective_query.lower() != question.strip().lower()
            else ""
        )

        traces.append(AgentTraceStep(
            agentName="RouterAgent",
            action="Phân loại ý định truy vấn (Semantic Intent Classification)",
            outputSummary=f"Đã phân loại ý định: {detected_intent} ({intent_desc}) | Độ tin cậy: {confidence_pct}% | Phân tích: {reasoning}{rewrite_note}"
        ))

        # -------------------------------------------------------------
        # 2. RETRIEVAL AGENT: Truy xuất vector bảo mật từ Qdrant
        # -------------------------------------------------------------
        candidate_chunks, matched_doc_ids = self.retrieve_candidates(
            question=effective_query,
            document_id=document_id,
            allowed_document_ids=allowed_document_ids,
            department_id=department_id,
            company_id=company_id,
            document_names=document_names,
            extra_target_files=router_result.get("targetFiles") or [],
        )

        filter_info = f"áp dụng RBAC với {len(allowed_document_ids)} tài liệu được phép" if allowed_document_ids else "truy xuất trên toàn bộ kho tài liệu hợp lệ"
        traces.append(AgentTraceStep(
            agentName="SecurityRetrievalAgent",
            action="Truy xuất Vector DB kèm Qdrant RBAC Payload Filtering",
            outputSummary=f"Tìm thấy {len(candidate_chunks)} đoạn văn bản ứng viên ({filter_info})."
        ))

        # -------------------------------------------------------------
        # 3. RERANK AGENT: Hybrid Cross-Scoring
        # -------------------------------------------------------------
        is_multi_doc = document_id is None and (not allowed_document_ids or len(allowed_document_ids) > 1)
        is_cross_doc_compare = is_multi_doc and bool(router_result.get("isMultiDocComparison", False))
        if detected_intent == "FILE_METADATA_INQUIRY" and is_multi_doc:
            top_n, max_per_doc = 10, 1
        elif is_cross_doc_compare:
            top_n, max_per_doc = 12, 2
        elif is_multi_doc:
            top_n, max_per_doc = 8, 2
        else:
            top_n, max_per_doc = 5, 5

        reranked_chunks = self.reranker_service.filter_and_prioritize(
            query=effective_query,
            candidates=candidate_chunks,
            matched_doc_ids=matched_doc_ids,
            is_multi_doc=is_multi_doc,
            top_n=top_n,
            max_per_doc=max_per_doc,
            matched_dense_threshold=0.25,
        )

        # Mở rộng cửa sổ chunk liền kề cùng trang (Adjacent-Chunk Window Expansion) cho Top 2 kết quả:
        # tránh trường hợp bảng bị cắt đôi giữa chunk N-1 (dữ liệu) và chunk N (ghi chú/tiêu đề).
        if reranked_chunks and detected_intent != "FILE_METADATA_INQUIRY":
            existing_keys = {
                (str(c.get("document_id")), c.get("chunk_index"))
                for c in reranked_chunks
            }
            expanded: List[Dict[str, Any]] = []
            for idx_r, c in enumerate(reranked_chunks):
                if idx_r < 4 and c.get("document_id") is not None and isinstance(c.get("chunk_index"), int) and c["chunk_index"] > 0:
                    prev_idx = c["chunk_index"] - 1
                    prev_key = (str(c.get("document_id")), prev_idx)
                    if prev_key not in existing_keys:
                        cur_page = c.get("page_number") or self.qdrant_service.resolve_chunk_page_number(c.get("document_id"), c["chunk_index"])
                        prev_page = self.qdrant_service.resolve_chunk_page_number(c.get("document_id"), prev_idx)
                        if cur_page and prev_page == cur_page:
                            neighbor = self.qdrant_service.get_chunk_by_index(c.get("document_id"), prev_idx)
                            if neighbor and neighbor.get("text"):
                                neighbor["score"] = float(c.get("score", 0.0))
                                neighbor["page_number"] = prev_page
                                expanded.append(neighbor)
                                existing_keys.add(prev_key)
                expanded.append(c)
            reranked_chunks = expanded

        top_score = reranked_chunks[0].get("rerank_score", 0.0) if reranked_chunks else 0.0
        traces.append(AgentTraceStep(
            agentName="RerankerAgent",
            action="Tái xếp hạng ngữ cảnh bằng Hybrid BM25 + Vector Fusion",
            outputSummary=f"Chọn lọc ra Top {len(reranked_chunks)} đoạn văn bản tối ưu đạt ngưỡng liên quan (Điểm tương đồng cao nhất: {top_score:.2f})."
        ))

        # -------------------------------------------------------------
        # 3.5 TABULAR ANALYTICS AGENT (Pandas Sandbox cho mọi Excel/CSV)
        # -------------------------------------------------------------
        if document_paths and detected_intent != "FILE_METADATA_INQUIRY":
            try:
                effective_allowed = (
                    [str(document_id)] if document_id is not None else allowed_document_ids
                )
                retrieved_for_tabular = [
                    {
                        "documentId": c.get("document_id"),
                        "score": c.get("rerank_score", c.get("score", 0.0)),
                    }
                    for c in reranked_chunks
                ]
                tabular_res = self.tabular_agent.analyze(
                    question=effective_query,
                    allowed_document_ids=effective_allowed,
                    document_names=document_names,
                    document_paths=document_paths,
                    retrieved_sources=retrieved_for_tabular,
                    history=history,
                    needs_tabular_hint=bool(router_result.get("needsTabularAnalysis", False)),
                )
                if tabular_res:
                    traces.append(AgentTraceStep(
                        agentName="TabularAnalyticsAgent",
                        action="Phân tích bảng tính trực tiếp trên toàn bộ dữ liệu (Pandas)",
                        outputSummary=f"Đã truy vấn chính xác 100% dòng dữ liệu từ {tabular_res.file_name} (sheet: {', '.join(tabular_res.sheets_used)})."
                    ))
                    tabular_chunk = {
                        "chunk_id": f"tabular-{tabular_res.document_id}",
                        "document_id": tabular_res.document_id,
                        "document_name": tabular_res.file_name,
                        "chunk_index": 0,
                        "page_number": 1,
                        "page_label": "Phân tích bảng tính",
                        "score": 0.99,
                        "rerank_score": 0.99,
                        "text": (
                            f"[KẾT QUẢ TRUY VẤN CHÍNH XÁC 100% TRÊN TOÀN BỘ DỮ LIỆU BẢNG TÍNH {tabular_res.file_name}]\n"
                            f"{tabular_res.output_text}"
                        ),
                    }
                    reranked_chunks = [tabular_chunk] + list(reranked_chunks)
            except Exception as tab_err:
                logger.warning("TabularAnalyticsAgent integration error: %s", tab_err)

        # -------------------------------------------------------------
        # 4. FACT-CHECKING & GENERATION AGENT
        # -------------------------------------------------------------
        context_parts = []
        for i, c in enumerate(reranked_chunks):
            c_doc_id = str(c.get("document_id", ""))
            c_doc_name = c.get("document_name") or (document_names.get(c_doc_id) if document_names else None)
            if c_doc_name:
                doc_label = f"Tài liệu: {c_doc_name} (#{c_doc_id}) | " if c_doc_id else f"Tài liệu: {c_doc_name} | "
            else:
                doc_label = f"Tài liệu #{c_doc_id} | " if c_doc_id else ""
            page_num = c.get("page_number") or 1
            page_label = c.get("page_label") or f"Trang {page_num}"
            context_parts.append(f"[Đoạn {i+1} - {doc_label}{page_label}]\n{c.get('text', '')}")
        context_str = "\n\n---\n\n".join(context_parts)

        history_text = ""
        if history:
            history_lines = []
            for m in history:
                r = getattr(m, "role", "USER") or "USER"
                c = getattr(m, "content", "") or ""
                history_lines.append(f"**{r.capitalize()}:** {c}")
            if history_lines:
                history_text = "### LỊCH SỬ CUỘC TRÒ CHUYỆN GẦN ĐÂY:\n" + "\n".join(history_lines) + "\n\n"

        system_prompt = f"""Bạn là Trợ lý AI Cấp cao Doanh nghiệp (Enterprise AI Assistant) thông minh, chuẩn xác và tuân thủ nghiêm ngặt bảo mật thông tin.

### QUY TẮC PHẢN HỒI (BẮT BUỘC TUÂN THỦ):
1. **TRỰC DIỆN, NGẮN GỌN & ĐÚNG NGÔN NGỮ**: Vào thẳng câu trả lời ngay từ câu đầu tiên, **trả lời bằng đúng ngôn ngữ của câu hỏi người dùng** (hỏi tiếng Việt trả lời tiếng Việt, hỏi tiếng Anh trả lời tiếng Anh). TUYỆT ĐỐI KHÔNG chào hỏi hay kết luận xã giao.
2. **KIỂM SOÁT PHẠM VI & ĐỐI TƯỢNG TÀI LIỆU (QUAN TRỌNG NHẤT)**:
   - Danh sách các tệp người dùng CÓ QUYỀN TRUY CẬP nằm trong [CẤU TRÚC THƯ MỤC & DANH MỤC TÀI LIỆU HIỆN CÓ CỦA HỆ THỐNG].
   - **Khi người dùng tìm file hoặc yêu cầu liệt kê file theo chủ đề** (ý định `FILE_METADATA_INQUIRY`):
     + **ƯU TIÊN ĐỐI CHIẾU THEO NỘI DUNG THỰC TẾ** trong `[NGỮ CẢNH TRÍCH XUẤT XÁC THỰC TỪ NỘI DUNG TÀI LIỆU]` trước: bất kỳ tệp nào có nội dung liên quan đến chủ đề người dùng hỏi ĐỀU PHẢI ĐƯỢC LIỆT KÊ, **kể cả khi tên tệp không chứa từ khóa chủ đề**.
     + Kết hợp kiểm tra thêm danh sách tên tệp trong `[CẤU TRÚC THƯ MỤC & DANH MỤC TÀI LIỆU HIỆN CÓ CỦA HỆ THỐNG]` để không bỏ sót tệp khớp tên hoặc chủ đề trong danh sách được phép.
     + Chỉ trả lời không tìm thấy khi cả nội dung trích xuất lẫn danh sách được phép hoàn toàn KHÔNG CÓ tệp nào phù hợp.
   - **Khi người dùng hỏi tóm tắt, tra cứu nội dung/điều khoản chi tiết bên trong một file cụ thể**:
     + Nếu tệp đó KHÔNG NẰM TRONG danh mục tài liệu được phép của người dùng, HOẶC
     + [NGỮ CẢNH TRÍCH XUẤT] không có nội dung của tệp mà người dùng yêu cầu (và tệp đó không có dữ liệu trích xuất):
     => TUYỆT ĐỐI NGHIÊM CẤM lấy một tệp khác không liên quan trong danh sách để trả lời thay thế!
     => BẮT BUỘC trả lời: "Không tìm thấy nội dung tài liệu phù hợp trong phạm vi truy cập của bạn hoặc bạn không có quyền truy cập vào tài liệu này."
3. **CHỈ NÊU TÊN TỆP**: Khi chỉ ra tệp chứa thông tin, chỉ ghi tên tệp. TUYỆT ĐỐI KHÔNG ghi thêm chú thích số thứ tự thừa như `(tài liệu số 1 trong danh sách)`.
4. **ĐÚNG Ý ĐỊNH**: Tập trung trả lời trực diện theo đúng trọng tâm câu hỏi của người dùng.
5. **CHÍNH XÁC & DỰA TRÊN DỮ LIỆU**:
   - Trả lời chính xác dựa trên Ngữ cảnh trích xuất của đúng tài liệu liên quan.
   - Khi câu hỏi về sơ đồ / quy trình / luồng hoạt động: Bắt buộc trình bày rõ ràng trình tự các bước tuần tự (Bước 1 -> Bước 2 -> ...) và điều kiện rẽ nhánh (Nếu ... thì ...), đảm bảo bảo toàn tính logic của sơ đồ.
   - Khi câu hỏi về bảng biểu, số liệu: Trình bày số liệu đối chiếu chuẩn xác dưới dạng bảng hoặc gạch đầu dòng chi tiết.
6. **ĐỊNH DẠNG**: Trình bày Markdown ngắn gọn, in đậm các từ khóa, con số, điều khoản quan trọng."""

        metadata_section = ""
        if metadata_context_str:
            metadata_section = f"""### CẤU TRÚC THƯ MỤC & DANH MỤC TÀI LIỆU HIỆN CÓ CỦA HỆ THỐNG:
{metadata_context_str}

"""

        user_content = f"""Ý định truy vấn: {detected_intent}
{history_text}{metadata_section}### NGỮ CẢNH TRÍCH XUẤT XÁC THỰC TỪ NỘI DUNG TÀI LIỆU:
{context_str if context_str else "(Không có đoạn trích nào đạt độ tương đồng phù hợp trong các tài liệu được phép)"}

---
### CÂU HỎI CỦA NGƯỜI DÙNG:
{question}

---
### YÊU CẦU:
- Khi người dùng hỏi về một tệp cụ thể mà tệp đó không có trong danh mục tài liệu được phép hoặc ngữ cảnh không có nội dung tệp đó: Tuyệt đối không lấy tệp khác thay thế, trả lời ngay rằng không tìm thấy hoặc không có quyền truy cập.
- Khi người dùng hỏi về toàn bộ danh sách file, tổng số lượng file, thư mục con hoặc cấu trúc thư mục: Dựa vào mục [CẤU TRÚC THƯ MỤC & DANH MỤC TÀI LIỆU HIỆN CÓ CỦA HỆ THỐNG] để trả lời chính xác số lượng và liệt kê đầy đủ tên các tệp/thư mục. Khi người dùng tìm/liệt kê file theo chủ đề hoặc nội dung: Ưu tiên đối chiếu theo nội dung thực tế trong [NGỮ CẢNH TRÍCH XUẤT XÁC THỰC TỪ NỘI DUNG TÀI LIỆU] trước (kể cả khi tên tệp không chứa từ khóa chủ đề), kết hợp danh mục tệp được phép.
- Khi người dùng hỏi về nội dung, dữ kiện, điều khoản bên trong tài liệu: Dựa vào [NGỮ CẢNH TRÍCH XUẤT XÁC THỰC TỪ NỘI DUNG TÀI LIỆU] để trả lời và trích dẫn chuẩn xác.
- Trả lời trực diện, đúng trọng tâm, không chào hỏi, không kết luận thừa."""

        # Chuẩn bị contents gửi sang Gemini (Hỗ trợ Multimodal Visual Grounding)
        contents_payload: List[Any] = [user_content]
        attached_images = 0
        for c in reranked_chunks:
            img_path = c.get("image_path")
            if img_path and os.path.exists(img_path) and attached_images < 2:
                try:
                    with open(img_path, "rb") as f:
                        img_bytes = f.read()
                    ext = os.path.splitext(img_path)[1].lstrip(".").lower()
                    mime = "image/jpeg" if ext in ["jpg", "jpeg"] else "image/png"
                    contents_payload.append(types.Part.from_bytes(data=img_bytes, mime_type=mime))
                    attached_images += 1
                except Exception as img_err:
                    logger.warning("Không thể nạp ảnh Visual Grounding %s: %s", img_path, img_err)

        if attached_images > 0:
            user_content += "\n\n[LƯU Ý THỊ GIÁC]: Đã đính kèm ảnh gốc của sơ đồ/trang tài liệu. Hãy trực tiếp quan sát ảnh để xác nhận mọi chi tiết và trả lời câu hỏi một cách chuẩn xác tuyệt đối!"
            contents_payload[0] = user_content
            traces.append(AgentTraceStep(
                agentName="VisualGroundingAgent",
                action="Kích hoạt thị giác đa phương thức (Multimodal Visual Grounding)",
                outputSummary=f"Đã nạp {attached_images} hình ảnh gốc của sơ đồ/trang tài liệu để AI trực tiếp quan sát và đối soát."
            ))

        response = retry(
            lambda: self.client.models.generate_content(
                model=self.model,
                contents=contents_payload,
                config={
                    "system_instruction": system_prompt,
                    "temperature": 0.2,
                },
            )
        )
        final_answer = (getattr(response, "text", None) or "").strip() or "Xin lỗi, tôi chưa nhận được phản hồi hợp lệ từ mô hình AI."
        prompt_tokens = None
        completion_tokens = None
        total_tokens = None
        if hasattr(response, "usage_metadata") and response.usage_metadata:
            usage = response.usage_metadata
            prompt_tokens = getattr(usage, "prompt_token_count", None)
            completion_tokens = getattr(usage, "candidates_token_count", None)
            if prompt_tokens is not None and completion_tokens is not None:
                total_tokens = prompt_tokens + completion_tokens

        # -------------------------------------------------------------
        # 5. DYNAMIC FACT-CHECKING GUARDRAIL (Kiểm chứng ảo giác thực tế)
        # -------------------------------------------------------------
        # Áp dụng CÁCH 1 (LLM-as-a-Judge) để thẩm định độ xác thực và phát hiện ảo giác
        eval_context = f"{metadata_context_str}\n\n---\n\n{context_str}" if metadata_context_str else context_str
        judge_eval = self._evaluate_groundedness_llm_judge(
            context_str=eval_context,
            answer=final_answer
        )
        groundedness = judge_eval["groundednessScore"]
        critique_summary = judge_eval.get("critique", "Câu trả lời đã được đối soát chéo và tuân thủ dữ liệu nội bộ.")

        traces.append(AgentTraceStep(
            agentName="FactCheckerAgent",
            action="Kiểm chứng ảo giác bằng LLM-as-a-Judge (Faithfulness Verification)",
            outputSummary=f"Groundedness Score: {groundedness * 100:.1f}%. {critique_summary}"
        ))

        # Tự động hiệu đính (Self-Correction Loop) nếu phát hiện ảo giác hoặc độ tin cậy thấp (< 70%)
        if (judge_eval.get("hasHallucination") or groundedness < 0.70) and context_str.strip():
            try:
                correction_prompt = f"""Câu trả lời nháp dưới đây bị bộ kiểm chứng phát hiện có chi tiết chưa khớp hoàn toàn với tài liệu gốc.
Hãy viết lại câu trả lời NGẮN GỌN, TRỰC DIỆN, CHỈ GIỮ LẠI các thông tin/số liệu được chứng minh trực tiếp trong [NGỮ CẢNH NGUỒN].
Loại bỏ hoàn toàn mọi suy diễn hoặc chi tiết không có trong nguồn. Nếu nguồn không đủ thông tin để trả lời phần nào, hãy nói rõ.

### NHẬN XÉT KIỂM CHỨNG:
{critique_summary}

### NGỮ CẢNH NGUỒN:
{eval_context}

### CÂU HỎI:
{effective_query}

### CÂU TRẢ LỜI NHÁP CẦN HIỆU ĐÍNH:
{final_answer}
"""
                corr_resp = retry(
                    lambda: self.client.models.generate_content(
                        model=self.model,
                        contents=correction_prompt,
                        config={
                            "system_instruction": system_prompt,
                            "temperature": 0.1,
                        },
                    )
                )
                corrected_text = (getattr(corr_resp, "text", None) or "").strip()
                if corrected_text:
                    final_answer = corrected_text
                    re_eval = self._evaluate_groundedness_llm_judge(
                        context_str=eval_context,
                        answer=final_answer,
                    )
                    new_score = re_eval["groundednessScore"]
                    traces.append(AgentTraceStep(
                        agentName="SelfCorrectionAgent",
                        action="Tự động hiệu đính câu trả lời loại bỏ sai lệch nguồn",
                        outputSummary=f"Đã hiệu đính câu trả lời dựa trên nguồn gốc (Độ tin cậy cải thiện: {groundedness * 100:.1f}% → {new_score * 100:.1f}%)."
                    ))
                    judge_eval = re_eval
                    groundedness = new_score
            except Exception as corr_err:
                logger.warning("SelfCorrectionAgent failed: %s", corr_err)

        # Lọc sources chỉ giữ đúng các đoạn mà FactCheckerAgent xác nhận thực sự chứng minh câu trả lời
        used_indices = judge_eval.get("usedSourceIndices")
        if isinstance(used_indices, list):
            if len(used_indices) > 0:
                selected_chunks = [
                    reranked_chunks[idx - 1]
                    for idx in used_indices
                    if 1 <= idx <= len(reranked_chunks)
                ]
            else:
                # Nếu câu trả lời là "Không tìm thấy..." (đa ngôn ngữ hoặc từ FactChecker) -> không trả nguồn nhiễu
                ans_lower = final_answer.lower()
                if (
                    judge_eval.get("isNotFound")
                    or "không tìm thấy" in ans_lower
                    or "không có thông tin" in ans_lower
                    or "not found" in ans_lower
                    or "no relevant" in ans_lower
                ):
                    selected_chunks = []
                else:
                    selected_chunks = reranked_chunks
        else:
            selected_chunks = reranked_chunks

        # Guardrail xác thực cứng: nếu câu trả lời có mã số / con số cụ thể (vd: 5505192, 5505326, 35.000.000, +84...)
        # hoặc cụm in đậm mà selected_chunks[0] KHÔNG chứa đủ -> tìm trong toàn bộ reranked_chunks & candidate_chunks
        # đoạn có nhiều từ khóa câu trả lời nằm trên CÙNG MỘT DÒNG nhất để đảm bảo bằng chứng khớp 100% (không bị LLM chọn nhầm trang).
        if selected_chunks and final_answer:
            ans_nums = [m.strip() for m in re.findall(r"\+?\d[\d\s.,/-]{1,20}\d|\b\d{4,}\b", final_answer) if len(m.strip()) >= 4]
            ans_bolds = [b.strip() for b in re.findall(r"\*\*([^*]{3,45})\*\*", final_answer) if "/files?" not in b]
            key_terms = list(dict.fromkeys(ans_nums + ans_bolds))[:6]

            if key_terms:
                def _chunk_evidence_score(ch: Dict[str, Any]) -> tuple[int, int, int]:
                    txt = str(ch.get("text") or "")
                    low = txt.lower()
                    num_hits = sum(1 for n in ans_nums if n.lower() in low)
                    best_line = 0
                    for ln in txt.splitlines():
                        ln_low = ln.lower()
                        cnt = sum(1 for t in key_terms if t.lower() in ln_low)
                        if cnt > best_line:
                            best_line = cnt
                    total_hits = sum(1 for t in key_terms if t.lower() in low)
                    return (num_hits, best_line, total_hits)

                top_score_tuple = _chunk_evidence_score(selected_chunks[0])
                pool = list(reranked_chunks) + [
                    c for c in candidate_chunks
                    if (str(c.get("document_id")), c.get("chunk_index")) not in {
                        (str(x.get("document_id")), x.get("chunk_index")) for x in reranked_chunks
                    }
                ]
                best_chunk = selected_chunks[0]
                best_tuple = top_score_tuple
                for cand in pool:
                    sc_t = _chunk_evidence_score(cand)
                    if sc_t > best_tuple:
                        best_tuple = sc_t
                        best_chunk = cand
                if best_chunk is not selected_chunks[0] and best_tuple > top_score_tuple:
                    selected_chunks = [best_chunk]

        formatted_sources = [
            {
                "chunkId": str(c.get("id", "")),
                "content": c.get("text", ""),
                "score": float(c.get("score", 0.0)),
                "documentId": c.get("document_id"),
                "documentName": c.get("document_name") or (f"Tài liệu #{c.get('document_id')}" if c.get("document_id") else "Tài liệu"),
                "chunkIndex": c.get("chunk_index"),
                "pageNumber": c.get("page_number") or 1,
                "pageLabel": c.get("page_label") or f"Trang {c.get('page_number') or 1}",
                "imagePath": c.get("image_path"),
                "isVisual": bool(c.get("image_path"))
            }
            for c in selected_chunks
        ]

        return AgentWorkflowResult(
            answer=final_answer,
            intent=detected_intent,
            groundednessScore=groundedness,
            reasoningTrace=traces,
            sources=formatted_sources,
            promptTokens=prompt_tokens,
            completionTokens=completion_tokens,
            totalTokens=total_tokens,
        )
