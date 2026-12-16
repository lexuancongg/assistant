package com.xuancong.student_management.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "user_file_views", uniqueConstraints = {
        @UniqueConstraint(name = "uk_user_file_view", columnNames = {"user_id", "file_id"})
})
@Getter
@Setter
@NoArgsConstructor
public class UserFileView {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "file_id", nullable = false)
    private FileItem file;

    @Column(name = "last_opened_at", nullable = false)
    private Instant lastOpenedAt = Instant.now();

    public UserFileView(User user, FileItem file) {
        this.user = user;
        this.file = file;
        this.lastOpenedAt = Instant.now();
    }
}
