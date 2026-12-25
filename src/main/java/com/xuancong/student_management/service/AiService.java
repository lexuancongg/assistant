package com.xuancong.student_management.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.xuancong.student_management.dto.chat.RagRequest;
import com.xuancong.student_management.dto.chat.RagResponse;
import com.xuancong.student_management.dto.chat.SearchRequest;
import com.xuancong.student_management.dto.chat.SearchResponse;
import com.xuancong.student_management.dto.client.ExtractRequest;
import com.xuancong.student_management.dto.client.ExtractResponse;
import com.xuancong.student_management.entity.FileExtraction;
import com.xuancong.student_management.entity.FileItem;
import com.xuancong.student_management.repository.FileExtractionRepository;
import com.xuancong.student_management.repository.FileItemRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class AiService {

    private final AIServiceClient aiServiceClient;
    private final FileItemRepository fileItemRepository;
    private final FileExtractionRepository fileExtractionRepository;
    private final ObjectMapper objectMapper;

    @Async
    @Transactional
    public void processAsync(Long fileId, String filePath) {
        try {
            long docNumericId = fileId != null ? fileId : 0L;
            ExtractResponse response = null;
            if (filePath != null && !filePath.isBlank()) {
                ExtractRequest extractRequest = ExtractRequest.builder()
                        .documentId(docNumericId)
                        .filePath(filePath)
                        .build();

                response = aiServiceClient.extract(extractRequest);
                log.info("AI extraction completed for file {}: type={}, confidence={}",
                        fileId,
                        response != null && response.getDocumentType() != null ? response.getDocumentType() : "OTHER",
                        response != null ? response.getConfidence() : 0);
            }

            final ExtractResponse finalResponse = response;
            fileItemRepository.findById(fileId).ifPresent(file -> {
                file.setAiIndexed(true);
                fileItemRepository.save(file);

                // Tự động lưu kết quả phân loại & bóc tách vào file_extractions ngay khi upload
                if (finalResponse != null) {
                    try {
                        String docType = finalResponse.getDocumentType() != null
                                ? finalResponse.getDocumentType().name()
                                : "OTHER";
                        String summary = finalResponse.getSummary() != null ? finalResponse.getSummary() : "";
                        Double confidence = finalResponse.getConfidence() != null ? finalResponse.getConfidence() : 0.9;
                        Map<String, Object> metadata = finalResponse.getMetadata() != null
                                ? finalResponse.getMetadata()
                                : new HashMap<>();
                        String metadataJson = objectMapper.writeValueAsString(metadata);

                        FileExtraction extraction = fileExtractionRepository
                                .findTopByFile_IdOrderByUpdatedAtDesc(fileId)
                                .orElseGet(() -> {
                                    FileExtraction fe = new FileExtraction();
                                    fe.setFile(file);
                                    return fe;
                                });
                        extraction.setDocumentType(docType);
                        extraction.setSummary(summary);
                        extraction.setConfidence(confidence);
                        extraction.setMetadataJson(metadataJson);
                        extraction.setExtractedBy(file.getUploadedBy());
                        extraction.setUpdatedAt(Instant.now());
                        fileExtractionRepository.save(extraction);
                        log.info("Auto-saved file_extraction for file {}: type={}", fileId, docType);
                    } catch (Exception ex) {
                        log.warn("Failed to auto-save file_extraction for file {}: {}", fileId, ex.getMessage());
                    }
                }
                log.info("File marked as AI indexed: {}", fileId);
            });
        } catch (Exception e) {
            log.error("AI extraction via Python service failed for file {}: {}", fileId, e.getMessage());
            fileItemRepository.findById(fileId).ifPresent(file -> {
                file.setAiIndexed(false);
                fileItemRepository.save(file);
            });
        }
    }

    public RagResponse ask(RagRequest ragRequest) {
        return this.aiServiceClient.ask(ragRequest);
    }

    public SearchResponse search(SearchRequest searchRequest) {
        return this.aiServiceClient.search(searchRequest);
    }

    public com.xuancong.student_management.dto.chat.OverviewResponse getOverview(com.xuancong.student_management.dto.chat.OverviewRequest request) {
        return this.aiServiceClient.getOverview(request);
    }

    public void deleteDocument(Long fileId) {
        if (fileId == null) return;
        try {
            this.aiServiceClient.deleteDocument(fileId);
        } catch (Exception e) {
            log.warn("Failed to delete vectors for document {}: {}", fileId, e.getMessage());
        }
    }
}
