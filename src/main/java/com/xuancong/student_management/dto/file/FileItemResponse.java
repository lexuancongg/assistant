package com.xuancong.student_management.dto.file;

import java.util.List;
import java.util.UUID;

public record FileItemResponse(
        Long id,
        String name,
        String fileType,
        String owner,           // tên phòng ban chủ sở hữu
        String uploadedByName,
        String uploadedByEmail,
        String updatedAt,       // formatted string
        String size,            // formatted string, e.g. "2.4 MB"
        Long folderId,
        String folderName,
        Boolean aiIndexed,
        String storagePath,
        String visibility,
        List<String> tags,
        String thumbnailPath,
        String generalRole,
        String uploadedByAvatarUrl
) {
    public FileItemResponse(
            Long id, String name, String fileType, String owner, String uploadedByName,
            String uploadedByEmail, String updatedAt, String size, Long folderId,
            String folderName, Boolean aiIndexed, String storagePath, String visibility,
            List<String> tags, String thumbnailPath, String generalRole
    ) {
        this(id, name, fileType, owner, uploadedByName, uploadedByEmail, updatedAt, size,
                folderId, folderName, aiIndexed, storagePath, visibility, tags, thumbnailPath, generalRole, null);
    }

    public FileItemResponse(
            Long id, String name, String fileType, String owner, String uploadedByName,
            String uploadedByEmail, String updatedAt, String size, Long folderId,
            String folderName, Boolean aiIndexed, String storagePath, String visibility,
            List<String> tags, String thumbnailPath
    ) {
        this(id, name, fileType, owner, uploadedByName, uploadedByEmail, updatedAt, size,
                folderId, folderName, aiIndexed, storagePath, visibility, tags, thumbnailPath, "VIEWER", null);
    }
}
