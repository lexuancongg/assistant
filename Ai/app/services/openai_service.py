import json
import logging
import mimetypes
import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from app.utils.retry import retry

logger = logging.getLogger(__name__)

_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif"}
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?$")


class AdditionalFeeSchema(BaseModel):
    name: str
    amount: str
    period: Literal["MONTHLY", "QUARTERLY", "YEARLY", "ONE_TIME"]


class ContractFieldsSchema(BaseModel):
    contractNumber: Optional[str] = None
    contractType: Optional[Literal["SERVICE", "PURCHASE", "EMPLOYMENT", "LEASE", "NDA", "OTHER"]] = None
    partyA: Optional[str] = None
    partyB: Optional[str] = None
    partyARepresentative: Optional[str] = None
    partyBRepresentative: Optional[str] = None
    signedDate: Optional[str] = None
    startDate: Optional[str] = None
    endDate: Optional[str] = None
    durationMonths: Optional[str] = None
    autoRenew: Optional[str] = None
    noticeDays: Optional[str] = None
    recurringAmount: Optional[str] = None
    recurringPeriod: Optional[Literal["MONTHLY", "QUARTERLY", "YEARLY"]] = None
    deposit: Optional[str] = None
    totalContractValue: Optional[str] = None
    currency: Optional[str] = None
    paymentTerms: Optional[str] = None
    additionalFees: List[AdditionalFeeSchema] = Field(default_factory=list)


class InvoiceFieldsSchema(BaseModel):
    invoiceNumber: Optional[str] = None
    supplier: Optional[str] = None
    taxCode: Optional[str] = None
    invoiceDate: Optional[str] = None
    dueDate: Optional[str] = None
    amount: Optional[str] = None
    vat: Optional[str] = None
    totalAmount: Optional[str] = None
    currency: Optional[str] = None


class EmailFieldsSchema(BaseModel):
    sender: Optional[str] = None
    receiver: Optional[str] = None
    subject: Optional[str] = None
    body: Optional[str] = None
    hasAttachment: Optional[str] = None
    attachmentCount: Optional[str] = None
    category: Optional[Literal["WORK", "PERSONAL", "SPAM", "NOTIFICATION", "OTHER"]] = None
    sentAt: Optional[str] = None
    receivedAt: Optional[str] = None
    priority: Optional[Literal["LOW", "NORMAL", "HIGH", "URGENT"]] = None


class DynamicFieldSchema(BaseModel):
    key: str = Field(..., description="Tên trường ngắn gọn bằng tiếng Việt (vd: Tiêu đề, Kỹ năng, Thành phần, Mục tiêu)")
    value: str = Field(..., description="Giá trị trích xuất trực tiếp từ tài liệu bằng tiếng Việt")


class StructuredExtractSchema(BaseModel):
    documentType: Literal["contract", "invoice", "email", "other"]
    confidence: float = Field(..., ge=0.0, le=1.0)
    summary: str = Field(..., description="Tóm tắt tối đa 3 câu bằng tiếng Việt")
    contractFields: Optional[ContractFieldsSchema] = None
    invoiceFields: Optional[InvoiceFieldsSchema] = None
    emailFields: Optional[EmailFieldsSchema] = None
    dynamicFields: List[DynamicFieldSchema] = Field(default_factory=list)


@dataclass
class AIExtractResult:
    documentType: str
    summary: str
    metadata: Dict[str, Any] = field(default_factory=dict)
    confidence: float = 0.0


def _clean_numeric_str(val: Optional[str]) -> Optional[str]:
    if not val:
        return None
    cleaned = re.sub(r"[^\d.]", "", str(val).strip())
    if not cleaned:
        return None
    if cleaned.endswith(".0"):
        cleaned = cleaned[:-2]
    return cleaned


def _clean_date_str(val: Optional[str]) -> Optional[str]:
    if not val:
        return None
    s = str(val).strip()
    return s if _DATE_RE.match(s) else None


class OpenAIService:
    def __init__(self):
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            raise RuntimeError("Thiếu biến môi trường GEMINI_API_KEY")

        self.client = genai.Client(api_key=api_key)
        self.model = os.environ.get("GEMINI_MODEL", "gemini-3.1-flash-lite")

    def extract(self, text: str, file_path: Optional[str] = None) -> AIExtractResult:
        system_prompt = """Bạn là hệ thống bóc tách dữ liệu doanh nghiệp chính xác cao.

Nhiệm vụ:
1. Phân loại tài liệu (`documentType`: "contract", "invoice", "email", hoặc "other").
2. Viết tóm tắt (`summary`) TỐI ĐA 3 CÂU bằng **TIẾNG VIỆT** (dù tài liệu hoặc ảnh gốc là tiếng Anh hay tiếng Việt), nêu đúng mục đích, các bên liên quan, mốc thời gian và giá trị chính.
3. Trích xuất dữ liệu có cấu trúc CHỈ TỪ thông tin có thật trong tài liệu/hình ảnh:
   - Tuyệt đối KHÔNG suy đoán, không tự cộng trừ tính toán số liệu. Nếu không có trong tài liệu, để null.
   - Nếu là `"contract"`: điền `contractFields` (số tiền dạng chuỗi số thuần không dấu chấm/phẩy, ngày dạng `yyyy-MM-dd`).
   - Nếu là `"invoice"`: điền `invoiceFields`.
   - Nếu là `"email"`: điền `emailFields`.
   - Nếu là `"other"` (CV, kế hoạch, spec kỹ thuật, quy trình, sơ đồ, ảnh minh họa...): điền `dynamicFields` gồm các cặp `key` / `value` thực sự xuất hiện trong tài liệu. Tên `key` và mô tả `value` BẮT BUỘC viết bằng **tiếng Việt** (giữ nguyên tên riêng, mã, email và thuật ngữ kỹ thuật như Spring Boot, Java, Qdrant, API).
4. Chấm điểm `confidence` từ `0.0` đến `1.0` dựa trên mức độ rõ ràng của dữ liệu."""

        parts: List[Any] = []
        if file_path:
            p = Path(file_path)
            if p.exists() and p.is_file() and p.suffix.lower() in _IMAGE_EXTS:
                try:
                    img_bytes = p.read_bytes()
                    mime_type, _ = mimetypes.guess_type(str(p))
                    parts.append(
                        types.Part.from_bytes(
                            data=img_bytes,
                            mime_type=mime_type or "image/png",
                        )
                    )
                except Exception as exc:
                    logger.warning("Could not attach image bytes for multimodal extract: %s", exc)

        parts.append(f"Nội dung văn bản trích xuất từ tài liệu:\n\n{text[:30000]}")

        response = retry(
            lambda: self.client.models.generate_content(
                model=self.model,
                contents=parts,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=0.0,
                    response_mime_type="application/json",
                    response_schema=StructuredExtractSchema,
                ),
            )
        )

        raw = response.text
        if not raw:
            raise RuntimeError("Gemini trả về response rỗng")

        try:
            validated = StructuredExtractSchema.model_validate_json(raw)
        except Exception as exc:
            logger.error("StructuredExtractSchema validation failed: %s | raw=%s", exc, raw[:500])
            raise RuntimeError("Không thể parse JSON chuẩn schema từ Gemini") from exc

        metadata: Dict[str, Any] = {}
        doc_type = validated.documentType

        if doc_type == "contract" and validated.contractFields is not None:
            cf = validated.contractFields.model_dump()
            for dk in ("signedDate", "startDate", "endDate"):
                cf[dk] = _clean_date_str(cf.get(dk))
            for nk in ("recurringAmount", "deposit", "totalContractValue"):
                cf[nk] = _clean_numeric_str(cf.get(nk))
            metadata = cf
        elif doc_type == "invoice" and validated.invoiceFields is not None:
            inv = validated.invoiceFields.model_dump()
            for dk in ("invoiceDate", "dueDate"):
                inv[dk] = _clean_date_str(inv.get(dk))
            for nk in ("amount", "vat", "totalAmount"):
                inv[nk] = _clean_numeric_str(inv.get(nk))
            metadata = inv
        elif doc_type == "email" and validated.emailFields is not None:
            metadata = validated.emailFields.model_dump()
        else:
            for item in validated.dynamicFields:
                k = (item.key or "").strip()
                v = (item.value or "").strip()
                if k and v:
                    metadata[k] = v

        conf = max(0.0, min(1.0, float(validated.confidence or 0.0)))
        return AIExtractResult(
            documentType=doc_type,
            summary=(validated.summary or "").strip(),
            metadata=metadata,
            confidence=conf,
        )
