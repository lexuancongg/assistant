import base64
import json
import logging
import os
import re
from io import BytesIO
from typing import Any, Dict, List, Optional, Tuple

import fitz
import requests
from fastapi import APIRouter, HTTPException
from google import genai
from google.genai import types
from PIL import Image, ImageDraw
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/evidence", tags=["Evidence"])

# Cache tải PDF và kết quả render bằng chứng trong RAM để mở lại tức thì (0ms)
_PDF_BYTES_CACHE: Dict[str, bytes] = {}
_RESULT_CACHE: Dict[str, Dict[str, Any]] = {}
_MAX_PDF_CACHE = 12
_MAX_RESULT_CACHE = 80


class HighlightPdfRequest(BaseModel):
    filePath: str
    pageHint: Optional[int] = 1
    terms: List[str] = Field(default_factory=list)
    snippet: Optional[str] = None


def _load_pdf_bytes(file_path: str) -> bytes:
    if file_path in _PDF_BYTES_CACHE:
        return _PDF_BYTES_CACHE[file_path]

    if file_path.startswith(("http://", "https://")):
        resp = requests.get(file_path, timeout=25)
        resp.raise_for_status()
        data = resp.content
    elif os.path.exists(file_path):
        with open(file_path, "rb") as f:
            data = f.read()
    else:
        raise FileNotFoundError(f"Không tìm thấy tệp PDF: {file_path}")

    if len(_PDF_BYTES_CACHE) >= _MAX_PDF_CACHE:
        _PDF_BYTES_CACHE.pop(next(iter(_PDF_BYTES_CACHE)))
    _PDF_BYTES_CACHE[file_path] = data
    return data


def _search_text_layer(
    doc: fitz.Document,
    candidate_pages: List[int],
    terms: List[str],
) -> Optional[Tuple[int, List[fitz.Rect]]]:
    """Tìm tọa độ chữ chính xác trên lớp văn bản PDF (< 0.05s)."""
    clean_terms = [t.strip() for t in terms if t and len(t.strip()) >= 2]
    if not clean_terms:
        return None

    # Ưu tiên tìm ở các trang quanh pageHint trước, sau đó quét phần còn lại
    seen = set()
    ordered_pages: List[int] = []
    for p in candidate_pages:
        if 1 <= p <= len(doc) and p not in seen:
            ordered_pages.append(p)
            seen.add(p)
    for p in range(1, len(doc) + 1):
        if p not in seen:
            ordered_pages.append(p)

    for page_num in ordered_pages:
        page = doc[page_num - 1]
        for term in clean_terms:
            rects = page.search_for(term)
            if rects:
                return page_num, rects
            # Thử lại nếu số điện thoại/mã bị tách khoảng trắng khác nhau
            compact = re.sub(r"\s+", " ", term)
            if compact != term:
                rects = page.search_for(compact)
                if rects:
                    return page_num, rects
    return None


def _locate_on_scanned_pages_with_vision(
    doc: fitz.Document,
    candidate_pages: List[int],
    terms: List[str],
    snippet: Optional[str],
) -> Optional[Tuple[int, List[float]]]:
    """Dùng Gemini Multimodal Vision định vị trang chính xác + hộp tọa độ [ymin, xmin, ymax, xmax] (0..1000) trên PDF scan."""
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        return None

    pages_to_check = [p for p in candidate_pages if 1 <= p <= len(doc)][:4]
    if not pages_to_check:
        return None

    parts: List[Any] = []
    for p in pages_to_check:
        page = doc[p - 1]
        pix = page.get_pixmap(dpi=115, alpha=False)
        img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
        buf = BytesIO()
        img.save(buf, format="JPEG", quality=78)
        parts.append(f"=== TRANG {p} ===")
        parts.append(types.Part.from_bytes(data=buf.getvalue(), mime_type="image/jpeg"))

    target_desc = ", ".join(terms[:6]) if terms else (snippet or "")[:160]
    prompt = f"""Bạn đang tìm bằng chứng trên các trang tài liệu scan đính kèm (gồm các trang: {pages_to_check}).
Thông tin cần định vị: {target_desc}
{f'Ngữ cảnh trích dẫn: {snippet[:220]}' if snippet else ''}

Hãy xác định CHÍNH XÁC trang nào chứa thông tin trên và trả về tọa độ hộp bao (bounding box) của ĐÚNG DÒNG / HÀNG BẢNG chứa thông tin đó.
Trả về duy nhất JSON hợp lệ theo định dạng:
{{
  "found": true,
  "page": <số trang nguyên trong {pages_to_check}>,
  "box_2d": [ymin, xmin, ymax, xmax]
}}
Quy ước box_2d: số nguyên từ 0 đến 1000 theo chiều cao (y) và chiều rộng (x) của trang đó. Nếu không tìm thấy trên các trang này, trả về {{"found": false}}."""
    parts.append(prompt)

    try:
        client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=25_000))
        model = os.environ.get("GEMINI_MODEL", "gemini-3.1-flash-lite")
        resp = client.models.generate_content(
            model=model,
            contents=parts,
            config=types.GenerateContentConfig(
                temperature=0.0,
                response_mime_type="application/json",
            ),
        )
        raw = (resp.text or "").strip()
        if not raw:
            return None
        data = json.loads(raw)
        if not data.get("found"):
            return None
        page_num = int(data.get("page", 0))
        box = data.get("box_2d")
        if page_num in pages_to_check and isinstance(box, list) and len(box) == 4:
            ymin, xmin, ymax, xmax = [max(0.0, min(1000.0, float(v))) for v in box]
            if ymax > ymin and xmax > xmin:
                return page_num, [ymin, xmin, ymax, xmax]
    except Exception as exc:
        logger.warning("Vision bounding box locate failed: %s", exc)
    return None


def _render_highlighted_page(
    doc: fitz.Document,
    page_num: int,
    norm_boxes: List[Tuple[float, float, float, float]],
) -> Tuple[str, float]:
    """Render trang PDF sắc nét + phủ lớp tô sáng vàng bán trong suốt lên đúng vùng bằng chứng."""
    page = doc[page_num - 1]
    pix = page.get_pixmap(dpi=155, alpha=False)
    base_img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples).convert("RGBA")
    w, h = base_img.size

    y_center_ratio = 0.5
    if norm_boxes:
        overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        draw = ImageDraw.Draw(overlay)
        y_centers: List[float] = []
        for (x0_r, y0_r, x1_r, y1_r) in norm_boxes:
            pad_x = int(w * 0.01)
            pad_y = int(h * 0.004)
            x0 = max(0, int(x0_r * w) - pad_x)
            y0 = max(0, int(y0_r * h) - pad_y)
            x1 = min(w, int(x1_r * w) + pad_x)
            y1 = min(h, int(y1_r * h) + pad_y)
            # Nền vàng dịu bán trong suốt + viền mảnh chuẩn highlighter
            draw.rounded_rectangle(
                [x0, y0, x1, y1],
                radius=6,
                fill=(254, 240, 138, 125),
                outline=(234, 179, 8, 220),
                width=2,
            )
            y_centers.append((y0_r + y1_r) / 2.0)
        base_img = Image.alpha_composite(base_img, overlay)
        y_center_ratio = sum(y_centers) / len(y_centers)

    out_rgb = base_img.convert("RGB")
    buf = BytesIO()
    out_rgb.save(buf, format="PNG", optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}", round(y_center_ratio, 4)


@router.post("/highlight-pdf")
def highlight_pdf_evidence(req: HighlightPdfRequest):
    cache_key = f"{req.filePath}|{req.pageHint}|{'|'.join(req.terms[:6])}"
    if cache_key in _RESULT_CACHE:
        return _RESULT_CACHE[cache_key]

    try:
        pdf_bytes = _load_pdf_bytes(req.filePath)
    except Exception as exc:
        raise HTTPException(status_code=404, detail=f"Không thể tải tệp PDF: {exc}")

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        total_pages = len(doc)
        if total_pages == 0:
            raise HTTPException(status_code=400, detail="Tệp PDF rỗng")

        hint = max(1, min(total_pages, int(req.pageHint or 1)))
        # Quét ưu tiên: trang gợi ý, trang kế sau (+1), trang trước (-1), trang +2
        candidate_pages = [hint, hint + 1, hint - 1, hint + 2]

        matched_page = hint
        norm_boxes: List[Tuple[float, float, float, float]] = []
        matched = False

        # 1. Thử tìm trực tiếp trên text layer (< 0.05s)
        text_hit = _search_text_layer(doc, candidate_pages, req.terms)
        if text_hit is not None:
            matched_page, rects = text_hit
            page_rect = doc[matched_page - 1].rect
            pw = max(1.0, page_rect.width)
            ph = max(1.0, page_rect.height)
            # Mở rộng nhẹ chiều ngang cả dòng để dễ nhìn
            for r in rects[:4]:
                norm_boxes.append((
                    max(0.0, r.x0 / pw),
                    max(0.0, r.y0 / ph),
                    min(1.0, r.x1 / pw),
                    min(1.0, r.y1 / ph),
                ))
            matched = True
        else:
            # 2. PDF scan (không có text layer) -> định vị bằng Gemini Vision Bounding Box
            vision_hit = _locate_on_scanned_pages_with_vision(doc, candidate_pages, req.terms, req.snippet)
            if vision_hit is not None:
                matched_page, box = vision_hit
                ymin, xmin, ymax, xmax = box
                norm_boxes.append((xmin / 1000.0, ymin / 1000.0, xmax / 1000.0, ymax / 1000.0))
                matched = True

        img_b64, y_ratio = _render_highlighted_page(doc, matched_page, norm_boxes)
        result = {
            "page": matched_page,
            "totalPages": total_pages,
            "matched": matched,
            "yRatio": y_ratio,
            "imageBase64": img_b64,
        }

        if len(_RESULT_CACHE) >= _MAX_RESULT_CACHE:
            _RESULT_CACHE.pop(next(iter(_RESULT_CACHE)))
        _RESULT_CACHE[cache_key] = result
        return result
    finally:
        doc.close()
