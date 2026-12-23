import logging
import fitz
import requests
from PIL import Image
import numpy as np
from urllib.parse import urlparse
import os
from io import BytesIO

logger = logging.getLogger(__name__)

try:
    import easyocr
    _EASYOCR_AVAILABLE = True
except Exception as e:
    logger.warning("easyocr không thể khởi tạo (NumPy compatibility): %s", e)
    easyocr = None
    _EASYOCR_AVAILABLE = False


class OCRService:

    def __init__(self):
        self.reader = None
        if _EASYOCR_AVAILABLE and easyocr is not None:
            try:
                self.reader = easyocr.Reader(['en', 'vi'])
            except Exception as e:
                logger.warning("Không thể tạo EasyOCR Reader: %s", e)

    def extract_text_from_image(self, image):
        if not self.reader:
            return ""
        try:
            results = self.reader.readtext(image)
            return " ".join([text for (_, text, _) in results])
        except Exception as e:
            logger.warning("EasyOCR readtext lỗi: %s", e)
            return ""

    def extract_text_from_bytes(self, image_bytes: bytes) -> str:
        try:
            image = Image.open(BytesIO(image_bytes)).convert("RGB")
            image_array = np.array(image)
            return self.extract_text_from_image(image_array)
        except Exception:
            # Fallback: treat bytes as a PDF/image stream via fitz if PIL parsing fails.
            doc = fitz.open(stream=image_bytes, filetype="png")
            full_text = []
            try:
                for page in doc:
                    pix = page.get_pixmap(alpha=False)
                    img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
                    full_text.append(self.extract_text_from_image(img))
            finally:
                doc.close()
            return "\n".join(full_text)

    def _load_bytes(self, path: str) -> bytes:
        """Hỗ trợ cả URL (http/https) lẫn local file path."""
        if path.startswith("http://") or path.startswith("https://"):
            response = requests.get(path, timeout=30)
            response.raise_for_status()
            return response.content
        else:
            with open(path, "rb") as f:
                return f.read()

    def extract_text(self, path: str):
        file_bytes = self._load_bytes(path)

        # Lấy phần đuôi file để fitz nhận diện đúng định dạng (png, jpg, pdf...)
        ext = os.path.splitext(urlparse(path).path)[1].lstrip(".").lower() or "png"

        doc = fitz.open(stream=file_bytes, filetype=ext)
        full_text = ""
        try:
            for page in doc:
                pix = page.get_pixmap(alpha=False)
                img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)

                text = self.extract_text_from_image(img)
                full_text += text + "\n"
        finally:
            doc.close()
        return full_text