package com.xuancong.student_management.controller;

import com.xuancong.student_management.dto.forders.FolderCreateRequest;
import com.xuancong.student_management.dto.forders.FolderPermissionResponse;
import com.xuancong.student_management.dto.forders.FolderPermissionUpdateRequest;
import com.xuancong.student_management.dto.forders.FolderRenameRequest;
import com.xuancong.student_management.dto.forders.FolderResponse;
import com.xuancong.student_management.entity.Folder;
import com.xuancong.student_management.entity.User;
import com.xuancong.student_management.repository.UserRepository;
import com.xuancong.student_management.security.CustomUserDetails;
import com.xuancong.student_management.service.FolderService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping({"/api/v1/folders", "/api/v1/forders"})
@RequiredArgsConstructor
public class FolderController {

    private final FolderService folderService;
    private final UserRepository userRepository;

    @GetMapping
    public ResponseEntity<List<FolderResponse>> getFolderTree() {
        User currentUser = getCurrentUser();
        if (currentUser == null) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(folderService.getTree(currentUser));
    }

    @GetMapping("/shared-with-me")
    public ResponseEntity<List<FolderResponse>> getSharedWithMeFolders() {
        User currentUser = getCurrentUser();
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(folderService.getSharedWithMeFolders(currentUser));
    }

        @GetMapping("/{id}/public-info")
    public ResponseEntity<java.util.Map<String, Object>> getFolderPublicInfo(@PathVariable Long id) {
        return ResponseEntity.ok(folderService.getFolderPublicInfo(id, getCurrentUser()));
    }

    @GetMapping("/{folderId}")
    public ResponseEntity<FolderResponse> getFolderById(@PathVariable Long folderId) {
        User currentUser = getCurrentUser();
        Folder folder = folderService.getById(folderId, currentUser);
        boolean canUpload = folderService.canUploadToFolder(currentUser, folder);
        boolean canManageOwner = folderService.canManageOwner(currentUser, folder);
        User effectiveOwner = folderService.resolveEffectiveOwner(folder);
        boolean hasExplicitOwner = folderService.hasExplicitOrInheritedOwner(folder);
        return ResponseEntity.ok(FolderResponse.from(folder, canUpload, canManageOwner, effectiveOwner, hasExplicitOwner));
    }

    @PostMapping
    public ResponseEntity<FolderResponse> create(@RequestBody FolderCreateRequest request) {
        User currentUser = getCurrentUser();
        Folder folder = folderService.create(request, currentUser);
        return ResponseEntity.status(HttpStatus.CREATED).body(FolderResponse.from(folder));
    }

    @GetMapping("/{folderId}/download")
    public ResponseEntity<byte[]> downloadFolder(@PathVariable Long folderId) {
        User currentUser = getCurrentUser();
        var folder = folderService.getById(folderId, currentUser);
        byte[] zipBytes = folderService.downloadFolderAsZip(folderId, currentUser);
        String safeName = (folder != null && folder.getName() != null && !folder.getName().isBlank())
                ? folder.getName().replace("\"", "").replaceAll("[\\r\\n/\\\\]", "_")
                : "folder_" + folderId;
        String encodedName = java.net.URLEncoder.encode(safeName + ".zip", java.nio.charset.StandardCharsets.UTF_8)
                .replace("+", "%20");
        return ResponseEntity.ok()
                .header(org.springframework.http.HttpHeaders.CONTENT_TYPE, "application/zip")
                .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"folder.zip\"; filename*=UTF-8''" + encodedName)
                .body(zipBytes);
    }

    @PutMapping("/{folderId}/rename")
    public ResponseEntity<FolderResponse> rename(
            @PathVariable Long folderId,
            @RequestBody FolderRenameRequest request
    ) {
        User currentUser = getCurrentUser();
        Folder folder = folderService.rename(folderId, request.name(), currentUser);
        return ResponseEntity.ok(FolderResponse.from(folder));
    }

    @DeleteMapping("/{folderId}")
    public ResponseEntity<Void> delete(@PathVariable Long folderId) {
        User currentUser = getCurrentUser();
        folderService.delete(folderId, currentUser);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{folderId}/permissions")
    public ResponseEntity<List<FolderPermissionResponse>> getPermissions(@PathVariable Long folderId) {
        User currentUser = getCurrentUser();
        return ResponseEntity.ok(folderService.getPermissions(folderId, currentUser));
    }

    @PutMapping("/{folderId}/permissions")
    public ResponseEntity<List<FolderPermissionResponse>> updatePermissions(
            @PathVariable Long folderId,
            @RequestBody FolderPermissionUpdateRequest request
    ) {
        User currentUser = getCurrentUser();
        return ResponseEntity.ok(folderService.updatePermissions(folderId, request, currentUser));
    }

    private User getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof CustomUserDetails cd) {
            return cd.getUser();
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthorized access");
    }
}
