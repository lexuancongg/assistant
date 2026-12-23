package com.xuancong.student_management.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.xuancong.student_management.dto.chat.RagRequest;
import com.xuancong.student_management.dto.chat.RagResponse;
import com.xuancong.student_management.dto.chat.SearchRequest;
import com.xuancong.student_management.dto.chat.SearchResponse;
import com.xuancong.student_management.dto.client.ExtractRequest;
import com.xuancong.student_management.dto.client.ExtractResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Slf4j
@Service
@RequiredArgsConstructor
public class AIServiceClient {

    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    @Value("${ai.service.url:http://127.0.0.1:8000}")
    private String aiServiceUrl;

    @Value("${ai.service.secret:enterprise-ai-secret-key-2026}")
    private String internalAiSecret;

    @Value("${qdrant.url:http://localhost:6333}")
    private String qdrantBaseUrl;

    @Value("${qdrant.api-key:}")
    private String qdrantApiKey;

    public ExtractResponse extract(ExtractRequest request) {
        try {
            log.info("AI request = {}", objectMapper.writeValueAsString(request));
        } catch (JsonProcessingException e) {
            log.error("Cannot convert request to JSON: {}", e.getMessage());
        }
        try {
            return restClient.post()
                    .uri(aiServiceUrl + "/api/v1/extract")
                    .header("X-Internal-Secret", internalAiSecret)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(ExtractResponse.class);

        } catch (RestClientException e) {
            throw new RuntimeException("Call AI extract service failed: " + e.getMessage(), e);
        }
    }

    public RagResponse ask(RagRequest request) {
        try {
            log.info("AI ask request = {}", objectMapper.writeValueAsString(request));
        } catch (JsonProcessingException e) {
            log.error("Cannot convert request to JSON: {}", e.getMessage());
        }
        try {
            return restClient.post()
                    .uri(aiServiceUrl + "/api/v1/chat")
                    .header("X-Internal-Secret", internalAiSecret)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(RagResponse.class);
        } catch (RestClientException e) {
            throw new RuntimeException("Call AI chat service failed: " + e.getMessage(), e);
        }
    }

    public SearchResponse search(SearchRequest request) {
        try {
            log.info("AI semantic search request = {}", objectMapper.writeValueAsString(request));
        } catch (JsonProcessingException e) {
            log.error("Cannot convert request to JSON: {}", e.getMessage());
        }
        try {
            return restClient.post()
                    .uri(aiServiceUrl + "/api/v1/search")
                    .header("X-Internal-Secret", internalAiSecret)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(SearchResponse.class);
        } catch (RestClientException e) {
            throw new RuntimeException("Call AI search service failed: " + e.getMessage(), e);
        }
    }

    public com.xuancong.student_management.dto.docs.ForecastResponse forecastSeries(java.util.List<com.xuancong.student_management.dto.docs.MonthlyTotalResponse> history, int horizonMonths) {
        try {
            java.util.Map<String, Object> payload = new java.util.HashMap<>();
            java.util.List<java.util.Map<String, Object>> series = new java.util.ArrayList<>();
            for (com.xuancong.student_management.dto.docs.MonthlyTotalResponse m : history) {
                java.util.Map<String, Object> row = new java.util.HashMap<>();
                String ds = m.getPeriod() + "-01";
                row.put("ds", ds);
                row.put("y", m.getTotalValue() != null ? m.getTotalValue().doubleValue() : 0.0);
                series.add(row);
            }
            payload.put("series", series);
            payload.put("horizon_months", horizonMonths);

            return restClient.post()
                    .uri(aiServiceUrl + "/api/v1/ml/forecast")
                    .header("X-Internal-Secret", internalAiSecret)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(com.xuancong.student_management.dto.docs.ForecastResponse.class);
        } catch (RestClientException e) {
            throw new RuntimeException("Call AI ML forecast service failed: " + e.getMessage(), e);
        }
    }

    public com.xuancong.student_management.dto.chat.OverviewResponse getOverview(com.xuancong.student_management.dto.chat.OverviewRequest request) {
        try {
            return restClient.post()
                    .uri(aiServiceUrl + "/api/v1/overview")
                    .header("X-Internal-Secret", internalAiSecret)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(com.xuancong.student_management.dto.chat.OverviewResponse.class);
        } catch (RestClientException e) {
            log.error("Call AI overview service failed: {}", e.getMessage());
            throw new RuntimeException("Call AI overview service failed: " + e.getMessage(), e);
        }
    }

    @SuppressWarnings("unchecked")
    public java.util.Map<String, Object> postExploitation(String endpointPath, Object payload) {
        try {
            return restClient.post()
                    .uri(aiServiceUrl + "/api/v1/exploitation" + endpointPath)
                    .header("X-Internal-Secret", internalAiSecret)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(java.util.Map.class);
        } catch (RestClientException e) {
            log.warn("Call AI exploitation {} failed: {}", endpointPath, e.getMessage());
            return null;
        }
    }

    public byte[] postExploitationBytes(String endpointPath, Object payload) {
        try {
            return restClient.post()
                    .uri(aiServiceUrl + "/api/v1/exploitation" + endpointPath)
                    .header("X-Internal-Secret", internalAiSecret)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(byte[].class);
        } catch (RestClientException e) {
            log.warn("Call AI exploitation bytes {} failed: {}", endpointPath, e.getMessage());
            return null;
        }
    }

    @SuppressWarnings("unchecked")
    public java.util.Map<String, Object> postEvidenceHighlight(Object payload) {
        try {
            return restClient.post()
                    .uri(aiServiceUrl + "/api/v1/evidence/highlight-pdf")
                    .header("X-Internal-Secret", internalAiSecret)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(java.util.Map.class);
        } catch (RestClientException e) {
            log.warn("Call AI evidence highlight failed: {}", e.getMessage());
            return null;
        }
    }

    public void deleteDocument(Long documentId) {
        if (documentId == null) return;
        try {
            restClient.delete()
                    .uri(aiServiceUrl + "/api/v1/documents/" + documentId)
                    .header("X-Internal-Secret", internalAiSecret)
                    .retrieve()
                    .toBodilessEntity();
            log.info("AI service successfully deleted Qdrant vectors for document {}", documentId);
        } catch (Exception e) {
            log.warn("Calling AI service to delete document {} failed: {}", documentId, e.getMessage());
        }

        // Direct Qdrant REST delete fallback or reinforcement
        deleteDirectlyFromQdrant(documentId);
    }

    private static final java.net.http.HttpClient QDRANT_HTTP_CLIENT = java.net.http.HttpClient.newBuilder()
            .connectTimeout(java.time.Duration.ofMillis(1000))
            .build();

    private void deleteDirectlyFromQdrant(Long documentId) {
        try {
            String qdrantUrl = qdrantBaseUrl.replaceAll("/+$", "") + "/collections/documents/points/delete";
            String payload = String.format(
                    "{\"filter\":{\"should\":[{\"key\":\"document_id\",\"match\":{\"value\":\"%d\"}},{\"key\":\"document_id\",\"match\":{\"value\":%d}}]}}",
                    documentId, documentId
            );
            var requestBuilder = java.net.http.HttpRequest.newBuilder()
                    .uri(java.net.URI.create(qdrantUrl))
                    .header("Content-Type", "application/json")
                    .timeout(java.time.Duration.ofMillis(2000))
                    .POST(java.net.http.HttpRequest.BodyPublishers.ofString(payload));

            if (qdrantApiKey != null && !qdrantApiKey.isBlank()) {
                requestBuilder.header("api-key", qdrantApiKey);
            }

            java.net.http.HttpResponse<String> response = QDRANT_HTTP_CLIENT.send(requestBuilder.build(), java.net.http.HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 200) {
                log.info("Directly deleted Qdrant vectors for document {}: {}", documentId, response.body());
            } else {
                log.warn("Direct Qdrant delete returned status {}: {}", response.statusCode(), response.body());
            }
        } catch (Exception e) {
            log.warn("Direct Qdrant point delete failed for document {}: {}", documentId, e.getMessage());
        }
    }
}
