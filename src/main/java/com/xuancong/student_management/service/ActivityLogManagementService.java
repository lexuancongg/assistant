package com.xuancong.student_management.service;

import com.xuancong.student_management.dto.activity.ActivityLogResponse;
import com.xuancong.student_management.entity.ActivityLog;
import com.xuancong.student_management.entity.Company;
import com.xuancong.student_management.entity.FileItem;
import com.xuancong.student_management.entity.Folder;
import com.xuancong.student_management.entity.User;
import com.xuancong.student_management.entity.enums.ActivityType;
import com.xuancong.student_management.entity.enums.PermissionLevel;
import com.xuancong.student_management.entity.enums.UserRole;
import com.xuancong.student_management.repository.ActivityLogRepository;
import com.xuancong.student_management.repository.CompanyRepository;
import com.xuancong.student_management.repository.FileItemRepository;
import com.xuancong.student_management.repository.UserRepository;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class ActivityLogManagementService {

    private static final DateTimeFormatter FMT =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

    private final ActivityLogRepository activityLogRepository;
    private final FileItemRepository fileItemRepository;
    private final CompanyRepository companyRepository;
    private final UserRepository userRepository;

    @Lazy
    @Autowired
    private FileManagementService fileManagementService;

    @PostConstruct
    @Transactional
    public void backfillLogsIfEmpty() {
        try {
            if (activityLogRepository.count() == 0) {
                List<FileItem> allFiles = fileItemRepository.findAll();
                Company fallbackCompany = companyRepository.findAll().stream().findFirst().orElse(null);
                for (FileItem file : allFiles) {
                    Company comp = file.getCompany() != null ? file.getCompany() : fallbackCompany;
                    if (comp == null) continue;

                    ActivityLog activityLog = new ActivityLog();
                    activityLog.setCompany(comp);
                    activityLog.setActor(file.getUploadedBy());
                    activityLog.setActionType(ActivityType.UPLOAD);
                    activityLog.setTargetFile(file);
                    activityLog.setCreatedAt(file.getCreatedAt() != null ? file.getCreatedAt() : Instant.now());
                    activityLog.setMetadata(Map.of("fileName", file.getName() != null ? file.getName() : ""));
                    activityLogRepository.save(activityLog);
                }
            }
        } catch (Exception e) {
            log.warn("Backfill activity logs skipped: {}", e.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public List<ActivityLogResponse> getAll() {
        User currentUser = getAuthenticatedUser();
        if (currentUser == null) {
            return List.of();
        }
        List<ActivityLog> logs;
        if (currentUser.getCompany() != null) {
            logs = activityLogRepository.findByCompanyIdOrderByCreatedAtDesc(currentUser.getCompany().getId());
        } else if (currentUser.getRole() == UserRole.ADMIN) {
            logs = activityLogRepository.findAllByOrderByCreatedAtDesc();
        } else {
            return List.of();
        }

        boolean isAdmin = currentUser.getRole() == UserRole.ADMIN;
        boolean isManager = currentUser.getRole() == UserRole.MANAGER;
        Long userDeptId = currentUser.getDepartment() != null ? currentUser.getDepartment().getId() : null;

        return logs.stream()
                .filter(log -> {
                    if (isAdmin) return true;

                    boolean isSelfActor = log.getActor() != null && log.getActor().getId().equals(currentUser.getId());
                    boolean isFileOwner = log.getTargetFile() != null
                            && log.getTargetFile().getUploadedBy() != null
                            && log.getTargetFile().getUploadedBy().getId().equals(currentUser.getId());

                    if (isManager) {
                        if (isSelfActor || isFileOwner) return true;
                        if (userDeptId != null) {
                            boolean actorInDept = log.getActor() != null
                                    && log.getActor().getDepartment() != null
                                    && userDeptId.equals(log.getActor().getDepartment().getId());
                            boolean fileInDept = log.getTargetFile() != null
                                    && log.getTargetFile().getOwnerDepartment() != null
                                    && userDeptId.equals(log.getTargetFile().getOwnerDepartment().getId());
                            if (actorInDept || fileInDept) {
                                return log.getTargetFile() == null
                                        || log.getTargetFile().getVisibility() != com.xuancong.student_management.entity.enums.FileVisibility.PRIVATE;
                            }
                        }
                        return log.getTargetFile() != null
                                && fileManagementService.hasFileAccess(log.getTargetFile(), currentUser, PermissionLevel.VIEWER);
                    }

                    // Tài khoản cá nhân (USER): chỉ nhận thông báo/hoạt động của chính cá nhân mình
                    return isSelfActor || isFileOwner;
                })
                .map(log -> toResponse(log, currentUser))
                .toList();
    }

    @Transactional
    public void logActivity(Company company, User actor, ActivityType actionType, FileItem targetFile, Map<String, Object> metadata) {
        try {
            Company comp = company != null ? company : (actor != null && actor.getCompany() != null ? actor.getCompany() : companyRepository.findAll().stream().findFirst().orElse(null));
            if (comp == null) {
                log.warn("Cannot log activity because no company exists");
                return;
            }

            ActivityLog activityLog = new ActivityLog();
            activityLog.setCompany(comp);
            activityLog.setActor(actor);
            activityLog.setActionType(actionType);
            activityLog.setTargetFile(targetFile);
            activityLog.setMetadata(metadata);
            activityLog.setCreatedAt(Instant.now());
            activityLogRepository.save(activityLog);
        } catch (Exception e) {
            log.error("Failed to log activity: {}", e.getMessage(), e);
        }
    }

    private User getAuthenticatedUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated() && !(authentication instanceof AnonymousAuthenticationToken)) {
            String email = authentication.getName();
            return userRepository.findByEmail(email).orElse(null);
        }
        return null;
    }

    private ActivityLogResponse toResponse(ActivityLog log) {
        return toResponse(log, getAuthenticatedUser());
    }

    private ActivityLogResponse toResponse(ActivityLog log, User currentUser) {
        String actorName = log.getActor() != null ? log.getActor().getName() : "Hệ thống";
        String targetName = "";
        Long fileId = null;
        String fileType = "file";
        String ownerName = actorName;
        String location = "Kho tài liệu";

        if (log.getTargetFile() != null) {
            FileItem file = log.getTargetFile();
            targetName = file.getName();
            fileId = file.getId();
            fileType = file.getFileType() != null ? file.getFileType() : "file";
            if (file.getUploadedBy() != null) {
                ownerName = file.getUploadedBy().getName();
            }

            if (file.getFolder() != null) {
                location = buildFolderPath(file.getFolder());
            } else if (file.getUploadedBy() != null && currentUser != null && file.getUploadedBy().getId().equals(currentUser.getId())) {
                location = "Kho của tôi";
            } else if (log.getActionType() == ActivityType.SHARE) {
                location = "Shared with me";
            } else {
                location = "Kho tài liệu";
            }
        } else if (log.getMetadata() != null) {
            if (log.getMetadata().containsKey("fileName")) {
                targetName = String.valueOf(log.getMetadata().get("fileName"));
            }
            if (log.getMetadata().containsKey("fileId")) {
                try {
                    fileId = Long.valueOf(String.valueOf(log.getMetadata().get("fileId")));
                } catch (Exception ignored) {}
            }
            if (log.getMetadata().containsKey("fileType")) {
                fileType = String.valueOf(log.getMetadata().get("fileType"));
            }
            if (log.getMetadata().containsKey("ownerName")) {
                ownerName = String.valueOf(log.getMetadata().get("ownerName"));
            }
            if (log.getMetadata().containsKey("folderName")) {
                location = String.valueOf(log.getMetadata().get("folderName"));
            } else if (log.getMetadata().containsKey("location")) {
                location = String.valueOf(log.getMetadata().get("location"));
            } else if (log.getActionType() == ActivityType.SHARE) {
                location = "Shared with me";
            }
        }

        if (ownerName == null || ownerName.isBlank()) {
            ownerName = actorName;
        }

        String action = actionLabel(log);
        String type = log.getActionType().name().toLowerCase();
        String timestamp = log.getCreatedAt() != null ? FMT.format(log.getCreatedAt()) : "";

        String actorEmail = log.getActor() != null ? log.getActor().getEmail() : null;
        String actorAvatarUrl = log.getActor() != null ? log.getActor().getAvatarUrl() : null;
        String changeDesc = null;
        if (log.getMetadata() != null && log.getMetadata().containsKey("changeDescription")) {
            Object cd = log.getMetadata().get("changeDescription");
            if (cd != null) changeDesc = cd.toString();
        }
        String createdAtIso = log.getCreatedAt() != null ? log.getCreatedAt().toString() : null;

        return new ActivityLogResponse(
                log.getId(), actorName, action, targetName, timestamp, type,
                fileId, fileType, ownerName, location,
                actorEmail, actorAvatarUrl, changeDesc, log.getMetadata(), createdAtIso
        );
    }

    private String buildFolderPath(Folder folder) {
        if (folder == null) return "Kho tài liệu";
        if (folder.getParent() != null) {
            return folder.getParent().getName() + " / " + folder.getName();
        }
        return folder.getName();
    }

    private String actionLabel(ActivityLog log) {
        if (log.getMetadata() != null && "MOVE_FILE".equals(log.getMetadata().get("action"))) {
            return "đã di chuyển một mục";
        }
        if (log.getMetadata() != null && ("ONLYOFFICE_NEW_VERSION".equals(log.getMetadata().get("action")) || "ONLYOFFICE_OVERWRITE".equals(log.getMetadata().get("action")))) {
            return "đã chỉnh sửa một mục";
        }
        return switch (log.getActionType()) {
            case UPLOAD            -> "đã tải lên một mục";
            case SHARE             -> "đã chia sẻ một mục";
            case DOWNLOAD          -> "đã tải xuống một mục";
            case DELETE            -> "đã xóa một mục";
            case UPDATE            -> "đã chỉnh sửa một mục";
            case PERMISSION_CHANGE -> "đã thay đổi quyền một mục";
            default                -> "đã thao tác một mục";
        };
    }
}
