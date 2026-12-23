package com.xuancong.student_management.entity;

import com.xuancong.student_management.entity.enums.ChatRole;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import lombok.NoArgsConstructor;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "chat_messages")
@Getter
@Setter
@NoArgsConstructor
public class ChatMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id", nullable = false)
    private ChatSession session;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ChatRole role;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String content;

    // true nếu câu hỏi/câu trả lời bị giới hạn do quyền truy cập (dùng cho audit + demo bảo mật)
    @Column(name = "was_blocked_by_permission", nullable = false)
    private boolean wasBlockedByPermission = false;

    // Thời gian xử lý truy vấn AI / RAG tính bằng mili-giây (latency thực tế)
    @Column(name = "latency_ms")
    private Integer latencyMs;

    // Phản hồi chất lượng từ người dùng: UP (Hữu ích) / DOWN (Chưa chính xác)
    @Column(name = "feedback", length = 16)
    private String feedback;

    // Điểm độ tin cậy nguồn trích dẫn (Groundedness Score từ 0.0 - 1.0)
    @Column(name = "groundedness_score")
    private Double groundednessScore;

    // Ý định truy vấn được RouterAgent phân loại
    @Column(name = "intent", length = 64)
    private String intent;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @OneToMany(mappedBy = "message", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<ChatMessageCitation> citations = new ArrayList<>();
}
