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


import calendar
from datetime import date

_CONTRACT_SIGNALS = (
    "hợp đồng", "hop dong", "contract", "agreement", "bên a", "bên b",
    "party a", "party b", "điều 1", "thỏa thuận", "thoa thuan", "nda", "phụ lục",
)
_INVOICE_SIGNALS = (
    "hóa đơn", "hoa don", "invoice", "gtgt", "vat", "mã số thuế", "tax code", "biên lai", "phiếu thu",
)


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
    """Chuẩn hóa mọi định dạng ngày phổ biến (ISO, dd/MM/yyyy, ngày dd tháng MM năm yyyy) sang yyyy-MM-dd."""
    if not val:
        return None
    s = str(val).strip()
    if _DATE_RE.match(s):
        return s[:10]
    # dd/MM/yyyy hoặc dd-MM-yyyy hoặc dd.MM.yyyy
    m = re.match(r"^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$", s)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if 1 <= mo <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{mo:02d}-{d:02d}"
    # "ngày 15 tháng 01 năm 2027"
    m_vn = re.search(r"ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})", s, re.IGNORECASE)
    if m_vn:
        d, mo, y = int(m_vn.group(1)), int(m_vn.group(2)), int(m_vn.group(3))
        if 1 <= mo <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{mo:02d}-{d:02d}"
    return None


def _add_months_iso(start_iso: str, months: int) -> Optional[str]:
    try:
        y, m, d = [int(x) for x in start_iso[:10].split("-")]
        total_m = (y * 12 + (m - 1)) + months
        ny, nm = divmod(total_m, 12)
        nm += 1
        nd = min(d, calendar.monthrange(ny, nm)[1])
        return date(ny, nm, nd).isoformat()
    except Exception:
        return None


def _is_value_grounded_in_text(val: Optional[str], source_text: str) -> bool:
    """Xác thực ngược: đảm bảo mã số / số tiền AI bóc tách thực sự có căn cứ trong văn bản gốc."""
    if not val or not source_text:
        return False
    raw = str(val).strip()
    if raw.lower() in source_text.lower():
        return True
    digits = re.sub(r"\D", "", raw)
    if not digits:
        return True
    src_digits_only = re.sub(r"[.,\s]", "", source_text)
    if digits in src_digits_only:
        return True
    # Trường hợp viết tắt "35 triệu" -> 35000000 hoặc "420 triệu" -> 420000000
    trimmed_zeros = digits.rstrip("0")
    if len(trimmed_zeros) >= 2 and trimmed_zeros in src_digits_only:
        return True
    return False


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
        conf = max(0.0, min(1.0, float(validated.confidence or 0.0)))
        text_lower = (text or "").lower()

        # Tầng 1 — Sàng lọc chống phân loại nhầm bằng dấu hiệu pháp lý thực tế trong văn bản
        if doc_type == "contract" and not any(sig in text_lower for sig in _CONTRACT_SIGNALS):
            logger.info("Downgrading false-positive CONTRACT to OTHER (no contract signals in text)")
            doc_type = "other"
        elif doc_type == "invoice" and not any(sig in text_lower for sig in _INVOICE_SIGNALS):
            logger.info("Downgrading false-positive INVOICE to OTHER (no invoice signals in text)")
            doc_type = "other"

        # Tầng 3 — Hậu kiểm xác thực bằng code Python thuần (chuẩn hóa ngày, tính ngày hết hạn, chống bịa số)
        if doc_type == "contract" and validated.contractFields is not None:
            cf = validated.contractFields.model_dump()
            for dk in ("signedDate", "startDate", "endDate"):
                cf[dk] = _clean_date_str(cf.get(dk))

            # Tự tính endDate chính xác bằng code nếu văn bản ghi startDate + durationMonths mà thiếu endDate
            if cf.get("startDate") and not cf.get("endDate") and cf.get("durationMonths"):
                m_digits = re.sub(r"\D", "", str(cf.get("durationMonths")))
                if m_digits:
                    months_int = int(m_digits)
                    if 1 <= months_int <= 240:
                        cf["endDate"] = _add_months_iso(cf["startDate"], months_int)

            # Kiểm tra logic ngày: endDate không thể nhỏ hơn startDate
            if cf.get("startDate") and cf.get("endDate") and cf["endDate"] < cf["startDate"]:
                cf["endDate"] = None
                conf = min(conf, 0.75)

            for nk in ("recurringAmount", "deposit", "totalContractValue"):
                cleaned_num = _clean_numeric_str(cf.get(nk))
                if cleaned_num and not _is_value_grounded_in_text(cleaned_num, text):
                    logger.warning("Dropped ungrounded contract numeric %s=%s", nk, cleaned_num)
                    cf[nk] = None
                    conf = min(conf, 0.80)
                else:
                    cf[nk] = cleaned_num

            if cf.get("contractNumber") and not _is_value_grounded_in_text(cf.get("contractNumber"), text):
                cf["contractNumber"] = None
            metadata = cf
        elif doc_type == "invoice" and validated.invoiceFields is not None:
            inv = validated.invoiceFields.model_dump()
            for dk in ("invoiceDate", "dueDate"):
                inv[dk] = _clean_date_str(inv.get(dk))
            for nk in ("amount", "vat", "totalAmount"):
                cleaned_num = _clean_numeric_str(inv.get(nk))
                if cleaned_num and not _is_value_grounded_in_text(cleaned_num, text):
                    inv[nk] = None
                    conf = min(conf, 0.80)
                else:
                    inv[nk] = cleaned_num
            if inv.get("taxCode") and not _is_value_grounded_in_text(inv.get("taxCode"), text):
                inv["taxCode"] = None
            metadata = inv
        elif doc_type == "email" and validated.emailFields is not None:
            metadata = validated.emailFields.model_dump()
        else:
            for item in validated.dynamicFields:
                k = (item.key or "").strip()
                v = (item.value or "").strip()
                if k and v:
                    metadata[k] = v

        return AIExtractResult(
            documentType=doc_type,
            summary=(validated.summary or "").strip(),
            metadata=metadata,
            confidence=round(conf, 2),
        )
