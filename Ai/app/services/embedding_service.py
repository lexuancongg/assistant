import logging
import os
import re
import time
from typing import Optional
from google import genai
from google.genai import types
from app.utils.retry import retry

logger = logging.getLogger(__name__)


class EmbeddingService:

    BATCH_SIZE = 40          # Giảm batch size an toàn cho Free Tier
    MAX_BATCH_CHARS = 24000  # ~8,000-10,000 tokens tiếng Việt (dưới ngưỡng 30,000 TPM)

    def __init__(self):
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            raise RuntimeError("Thiếu biến môi trường GEMINI_API_KEY")

        self.client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=60_000))
        self.model = os.environ.get("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001")

    def _build_batches(self, chunks: list[str]) -> list[list[str]]:
        batches: list[list[str]] = []
        current_batch: list[str] = []
        current_chars = 0

        for chunk in chunks:
            c_len = len(chunk)
            if current_batch and (
                len(current_batch) >= self.BATCH_SIZE
                or current_chars + c_len > self.MAX_BATCH_CHARS
            ):
                batches.append(current_batch)
                current_batch = []
                current_chars = 0
            current_batch.append(chunk)
            current_chars += c_len

        if current_batch:
            batches.append(current_batch)
        return batches

    @staticmethod
    def _parse_retry_delay(err_text: str) -> float:
        m = re.search(r"retry in\s+([0-9]+(?:\.[0-9]+)?)s", err_text, re.IGNORECASE)
        if m:
            return min(float(m.group(1)) + 2.0, 68.0)
        return 62.0

    def embed(self, chunks: list[str], is_query: bool = False) -> list[list[float]]:
        if not chunks:
            return []

        task_type = "RETRIEVAL_QUERY" if is_query else "RETRIEVAL_DOCUMENT"
        results = []
        batches = self._build_batches(chunks)

        for idx, batch in enumerate(batches, 1):
            logger.debug(
                "Embedding batch %d/%d (%d chunks, task_type=%s)",
                idx,
                len(batches),
                len(batch),
                task_type
            )

            last_err = None
            for attempt in range(3):
                try:
                    response = self.client.models.embed_content(
                        model=self.model,
                        contents=batch,
                        config=types.EmbedContentConfig(
                            task_type=task_type,
                            output_dimensionality=1536,
                        ),
                    )
                    results.extend(e.values for e in response.embeddings)
                    last_err = None
                    break
                except Exception as exc:
                    last_err = exc
                    err_str = str(exc)
                    if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
                        wait_s = self._parse_retry_delay(err_str)
                        logger.warning(
                            "Embedding 429 rate limit on batch %d/%d (attempt %d/3). Sleeping %.1fs...",
                            idx, len(batches), attempt + 1, wait_s
                        )
                        time.sleep(wait_s)
                    elif attempt < 2:
                        time.sleep(2.0 * (attempt + 1))
                    else:
                        raise

            if last_err is not None:
                raise last_err

        return results
