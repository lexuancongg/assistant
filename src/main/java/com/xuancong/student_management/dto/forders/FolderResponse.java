package com.xuancong.student_management.dto.forders;

import java.time.Instant;
import java.util.List;

public record FolderResponse(
        Long id,
        String name,
        Long parentId,
        Long companyId,
        Long ownerId,
        String ownerName,
        String ownerEmail,
        Instant createdAt,
        List<FolderResponse> children,
        Boolean canUpload,
        Boolean canManageOwner,
        String accessScope,
        String generalRole,
        Boolean hasExplicitOwner,
        String ownerAvatarUrl
) {
    public FolderResponse(Long id, String name, Long parentId, Long companyId, Long ownerId, String ownerName, String ownerEmail, Instant createdAt, List<FolderResponse> children) {
        this(id, name, parentId, companyId, ownerId, ownerName, ownerEmail, createdAt, children, true, false, "RESTRICTED", "VIEWER", false, null);
    }

    public FolderResponse(Long id, String name, Long parentId, Long companyId, Long ownerId, String ownerName, String ownerEmail, Instant createdAt, List<FolderResponse> children, Boolean canUpload) {
        this(id, name, parentId, companyId, ownerId, ownerName, ownerEmail, createdAt, children, canUpload, false, "RESTRICTED", "VIEWER", false, null);
    }

    public FolderResponse(Long id, String name, Long parentId, Long companyId, Long ownerId, String ownerName, String ownerEmail, Instant createdAt, List<FolderResponse> children, Boolean canUpload, Boolean canManageOwner) {
        this(id, name, parentId, companyId, ownerId, ownerName, ownerEmail, createdAt, children, canUpload, canManageOwner, "RESTRICTED", "VIEWER", false, null);
    }

    public FolderResponse(Long id, String name, Long parentId, Long companyId, Long ownerId, String ownerName, String ownerEmail, Instant createdAt, List<FolderResponse> children, Boolean canUpload, Boolean canManageOwner, String accessScope, String generalRole) {
        this(id, name, parentId, companyId, ownerId, ownerName, ownerEmail, createdAt, children, canUpload, canManageOwner, accessScope, generalRole, false, null);
    }

    public FolderResponse(Long id, String name, Long parentId, Long companyId, Long ownerId, String ownerName, String ownerEmail, Instant createdAt, List<FolderResponse> children, Boolean canUpload, Boolean canManageOwner, String accessScope, String generalRole, Boolean hasExplicitOwner) {
        this(id, name, parentId, companyId, ownerId, ownerName, ownerEmail, createdAt, children, canUpload, canManageOwner, accessScope, generalRole, hasExplicitOwner, null);
    }

    public static FolderResponse from(com.xuancong.student_management.entity.Folder f) {
        return from(f, true, false);
    }

    public static FolderResponse from(com.xuancong.student_management.entity.Folder f, boolean canUpload) {
        return from(f, canUpload, false);
    }

    public static FolderResponse from(com.xuancong.student_management.entity.Folder f, boolean canUpload, boolean canManageOwner) {
        boolean isDepartmentRoot = f.getParent() == null && f.getDefaultDepartment() != null;
        com.xuancong.student_management.entity.User u = isDepartmentRoot ? null : f.getCreatedBy();
        return from(f, canUpload, canManageOwner, u);
    }

    public static FolderResponse from(com.xuancong.student_management.entity.Folder f, boolean canUpload, boolean canManageOwner, com.xuancong.student_management.entity.User u) {
        return from(f, canUpload, canManageOwner, u, f.getOwner() != null);
    }

    public static FolderResponse from(com.xuancong.student_management.entity.Folder f, boolean canUpload, boolean canManageOwner, com.xuancong.student_management.entity.User u, boolean hasExplicitOwner) {
        return new FolderResponse(
                f.getId(),
                f.getName(),
                f.getParent() != null ? f.getParent().getId() : null,
                f.getCompany() != null ? f.getCompany().getId() : null,
                u != null ? u.getId() : null,
                u != null ? u.getName() : null,
                u != null ? u.getEmail() : null,
                f.getCreatedAt(),
                List.of(),
                canUpload,
                canManageOwner,
                f.getAccessScope() != null ? f.getAccessScope() : "RESTRICTED",
                f.getGeneralRole() != null ? f.getGeneralRole().name() : "VIEWER",
                hasExplicitOwner,
                u != null ? u.getAvatarUrl() : null
        );
    }
}
