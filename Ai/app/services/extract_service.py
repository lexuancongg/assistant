import logging
from app.schemas.extract.extract_request import ExtractRequest
from app.schemas.extract.extract_response import ExtractResponse, ChunkInfo

from app.services.document_reader import DocumentReader
from app.services.openai_service import OpenAIService
from app.services.chunk_service import ChunkService
from app.services.embedding_service import EmbeddingService
from app.services.qdrant_service import QdrantService

logger = logging.getLogger(__name__)


class ExtractService:

    def __init__(self):
        self.document_reader = DocumentReader()
        self.openai_service = OpenAIService()
        self.chunk_service = ChunkService()
        self.embedding_service = EmbeddingService()
        self.qdrant_service = QdrantService()

    def extract(self, request: ExtractRequest):

        # 1. Nếu tệp đã được index đầy đủ trong Qdrant -> tái sử dụng toàn văn đã trích xuất
        #    để tránh chạy lại OCR/Vision hoặc re-embedding file Excel lớn (>60s gây timeout) khi bóc tách.
        ext = ""
        if request.filePath:
            clean_path = request.filePath.split("?")[0].lower()
            if "." in clean_path:
                ext = "." + clean_path.rsplit(".", 1)[-1]

        reused_from_qdrant = False
        text = ""
        if request.documentId and ext in {
            ".pdf", ".docx", ".doc", ".xlsx", ".xls", ".xlsm", ".csv",
            ".pptx", ".ppt", ".txt", ".md", ".markdown",
        }:
            try:
                existing_text = self.qdrant_service.get_document_full_text(request.documentId, max_chars=45000)
                if existing_text and len(existing_text.strip()) >= 120:
                    text = existing_text
                    reused_from_qdrant = True
                    logger.info(
                        "Reused indexed Qdrant text (%d chars) for documentId=%s (%s)",
                        len(text), request.documentId, ext
                    )
            except Exception as q_err:
                logger.warning("Qdrant pre-check failed for documentId=%s: %s", request.documentId, q_err)

        if not text:
            try:
                text = self.document_reader.read(request.filePath)
            except Exception as read_err:
                logger.warning("DocumentReader failed for %s (%s); trying Qdrant full-text fallback", request.filePath, read_err)
                if request.documentId:
                    text = self.qdrant_service.get_document_full_text(request.documentId, max_chars=45000)

        # 2. Validate text
        if not text or not text.strip():
            raise Exception("Cannot extract text from document")

        # 3. AI Extract (Structured Outputs + Multimodal Vision cho ảnh)
        ai_result = self.openai_service.extract(text, file_path=request.filePath)

        # 4. Nếu đã tái sử dụng text từ Qdrant (tệp đã index sẵn), trả thẳng kết quả bóc tách ngay (2-3s)
        if reused_from_qdrant:
            return ExtractResponse(
                documentType=ai_result.documentType.upper(),
                summary=ai_result.summary,
                ocrText=text,
                metadata=ai_result.metadata,
                chunks=[],
                confidence=ai_result.confidence,
            )

        # 4. Chunk text kèm Metadata hình ảnh (Visual Grounding Payload)
        chunk_items = self.chunk_service.chunk_with_metadata(text)
        chunks = [item["text"] for item in chunk_items]
        payloads = [
            {
                "image_path": item.get("image_path"),
                "page_number": item.get("page_number"),
                "is_diagram": item.get("is_diagram", False)
            }
            for item in chunk_items
        ]

        # 5. Embedding
        vectors = self.embedding_service.embed(chunks)

        # Xóa tri thức vector cũ của tài liệu (nếu có) trước khi upsert phiên bản mới
        if request.documentId:
            try:
                self.qdrant_service.delete_by_document(request.documentId)
            except Exception as e:
                logger.warning("Failed to delete old Qdrant vectors for documentId=%s: %s", request.documentId, e)

        point_ids = self.qdrant_service.upsert(
            chunks=chunks,
            vectors=vectors,
            document_id=request.documentId,
            payloads=payloads
        )
        chunk_infos = [
            ChunkInfo(chunkIndex=i, content=chunks[i], embeddingId=point_ids[i])
            for i in range(len(chunks))
        ]

        # 7. Return response
        return ExtractResponse(
            documentType=ai_result.documentType.upper(),
            summary=ai_result.summary,
            ocrText=text,
            metadata=ai_result.metadata,
            chunks=chunk_infos,
            confidence=ai_result.confidence,
        )
