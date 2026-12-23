package com.xuancong.student_management.dto.chat;

import com.xuancong.student_management.entity.ChatMessage;
import lombok.Builder;

import java.util.List;

@Builder
public record ChatSessionResponse(
        String session,
        List<Messages> messages
) {
    @Builder
    public static record Messages(
            Long id,
            Long messageId,
            String role,
            String content,
            Integer latencyMs,
            String feedback,
            String intent,
            Double groundednessScore,
            List<MessageAnswerResponse.AgentTraceStepResponse> reasoningTrace,
            List<MessageAnswerResponse.SourceCitationResponse> sources
    ){
        public static Messages fromChatMessage(ChatMessage chatMessage) {
            return Messages.builder()
                    .id(chatMessage.getId())
                    .messageId(chatMessage.getId())
                    .role(chatMessage.getRole() != null ? chatMessage.getRole().name() : "USER")
                    .content(chatMessage.getContent())
                    .latencyMs(chatMessage.getLatencyMs())
                    .feedback(chatMessage.getFeedback())
                    .intent(chatMessage.getIntent())
                    .groundednessScore(chatMessage.getGroundednessScore())
                    .reasoningTrace(List.of())
                    .sources(List.of())
                    .build();
        }

        public static Messages fromChatMessage(ChatMessage chatMessage, String feedbackRating) {
            return fromChatMessage(chatMessage);
        }
    }
}
