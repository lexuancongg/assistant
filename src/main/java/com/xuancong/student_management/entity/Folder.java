package com.xuancong.student_management.entity;

import com.xuancong.student_management.entity.enums.PermissionLevel;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import lombok.NoArgsConstructor;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "folders")
@Getter
@Setter
@NoArgsConstructor
public class Folder {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "company_id", nullable = false)
    private Company company;

    // Cây thư mục: tự tham chiếu cha-con
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id")
    private Folder parent;

    @OneToMany(mappedBy = "parent", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Folder> children = new ArrayList<>();

    /**
     * TÙY CHỌN (nullable) — KHÔNG ràng buộc cứng thư mục = 1 phòng ban.
     * Chỉ dùng khi muốn tạo "thư mục mặc định" cho 1 phòng ban lúc phòng ban đó được tạo.
     * Quyền truy cập thực sự luôn đi qua FolderPermission, không phụ thuộc field này.
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "department_id")
    private Department defaultDepartment;

    @Column(nullable = false, length = 255)
    private String name;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id")
    private User owner;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "access_scope", length = 30)
    private String accessScope = "RESTRICTED";

    @Enumerated(EnumType.STRING)
    @Column(name = "general_role", length = 20)
    private PermissionLevel generalRole = PermissionLevel.VIEWER;

    @OneToMany(mappedBy = "folder", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<FolderPermission> permissions = new ArrayList<>();
}
