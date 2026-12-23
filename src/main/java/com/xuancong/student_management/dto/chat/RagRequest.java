package com.xuancong.student_management.dto.chat;

import lombok.Builder;

import java.util.List;
import java.util.Map;

@Builder
public record RagRequest(
        Long documentId,
        String question,
        List<ChatHistoryMessage> history,
        String mode,
        String modelProvider,
        List<String> allowedDocumentIds,
        String folderName,
        List<String> subFolderNames,
        List<String> availableFiles,
        List<String> forbiddenFiles,
        Map<String, String> documentNames,
        Map<String, String> documentPaths,
        String contextText
) {
    public record ChatHistoryMessage(
            String role,
            String content
    ) {
    }
}
