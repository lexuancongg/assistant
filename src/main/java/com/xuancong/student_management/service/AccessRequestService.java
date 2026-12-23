package com.xuancong.student_management.service;

import com.xuancong.student_management.dto.access.AccessRequestCreateRequest;
import com.xuancong.student_management.dto.access.AccessRequestResponse;
import com.xuancong.student_management.entity.*;
import com.xuancong.student_management.entity.enums.AccessRequestStatus;
import com.xuancong.student_management.entity.enums.FileVisibility;
import com.xuancong.student_management.entity.enums.PermissionLevel;
import com.xuancong.student_management.entity.enums.PermissionSubjectType;
import com.xuancong.student_management.entity.enums.UserRole;
import com.xuancong.student_management.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class AccessRequestService {

    private final AccessRequestRepository accessRequestRepository;
    private final FolderRepository folderRepository;
    private final FolderPermissionRepository folderPermissionRepository;
    private final UserRepository userRepository;
    private final FileItemRepository fileItemRepository;
    private final FilePermissionRepository filePermissionRepository;
    private final NotificationWebSocketService notificationWebSocketService;

    private boolean isSameCompany(User a, User b) {
        if (a == null || b == null) return false;
        if (a.getCompany() == null || b.getCompany() == null) return false;
        return Objects.equals(a.getCompany().getId(), b.getCompany().getId());
    }

    private void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    try {
                        action.run();
                    } catch (Exception ignored) {}
                }
            });
        } else {
            try {
                action.run();
            } catch (Exception ignored) {}
        }
    }

    private boolean isApproverForRequest(AccessRequest r, User user) {
        if (r == null || user == null) return false;
        User requester = r.getRequester();
        if (requester != null && requester.getCompany() != null && user.getCompany() != null
                && !Objects.equals(requester.getCompany().getId(), user.getCompany().getId())) {
            return false;
        }
        if (user.getRole() == UserRole.ADMIN) {
            return true;
        }
        Long userDeptId = user.getDepartment() != null ? user.getDepartment().getId() : null;
        if (r.getFileId() != null) {
            FileItem file = fileItemRepository.findById(r.getFileId()).orElse(null);
            if (file != null) {
                if (file.getUploadedBy() != null && Objects.equals(file.getUploadedBy().getId(), user.getId())) {
                    return true;
                }
                if (user.getRole() == UserRole.MANAGER && userDeptId != null
                        && file.getOwnerDepartment() != null
                        && Objects.equals(userDeptId, file.getOwnerDepartment().getId())
                        && file.getVisibility() != com.xuancong.student_management.entity.enums.FileVisibility.PRIVATE) {
                    return true;
                }
            }
        }
        if (r.getFolderId() != null) {
            Folder folder = folderRepository.findById(r.getFolderId()).orElse(null);
            if (folder != null) {
                User owner = folder.getOwner() != null ? folder.getOwner() : folder.getCreatedBy();
                if (owner != null && Objects.equals(owner.getId(), user.getId())) {
                    return true;
                }
                if (user.getRole() == UserRole.MANAGER && userDeptId != null
                        && folder.getDefaultDepartment() != null
                        && Objects.equals(userDeptId, folder.getDefaultDepartment().getId())) {
                    return true;
                }
            }
        }
        return false;
    }

    @Transactional
    public AccessRequestResponse createRequest(AccessRequestCreateRequest req, User currentUser) {
        if (currentUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập để gửi yêu cầu");
        }
        if (req.fileId() == null && req.folderId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vui lòng chọn tệp hoặc thư mục cần xin quyền");
        }
        PermissionLevel requestedLevel = req.requestedLevel() != null ? req.requestedLevel() : PermissionLevel.VIEWER;
        if (requestedLevel == PermissionLevel.DENY) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mức quyền yêu cầu không hợp lệ");
        }

        // 1. Kiểm tra trùng lặp: Nếu đang có yêu cầu PENDING thì không cho gửi lại
        if (req.fileId() != null) {
            boolean hasPending = accessRequestRepository.existsByRequesterIdAndFileIdAndStatus(
                    currentUser.getId(), req.fileId(), AccessRequestStatus.PENDING
            );
            if (hasPending) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Bạn đã gửi yêu cầu quyền truy cập cho tệp này và đang chờ duyệt.");
            }
        }
        if (req.folderId() != null) {
            boolean hasPending = accessRequestRepository.existsByRequesterIdAndFolderIdAndStatus(
                    currentUser.getId(), req.folderId(), AccessRequestStatus.PENDING
            );
            if (hasPending) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Bạn đã gửi yêu cầu quyền truy cập cho thư mục này và đang chờ duyệt.");
            }
        }

        // 2. Xác thực đối tượng tồn tại, cùng công ty, và lấy tên thật từ DB
        User targetOwner = null;
        String resolvedFileName = null;
        String resolvedFolderName = null;
        Long companyId = currentUser.getCompany() != null ? currentUser.getCompany().getId() : null;

        if (req.fileId() != null) {
            FileItem file = fileItemRepository.findById(req.fileId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Tệp tin không tồn tại"));
            if (file.getDeletedAt() != null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tệp tin đã nằm trong thùng rác");
            }
            if (companyId != null && file.getCompany() != null && !Objects.equals(companyId, file.getCompany().getId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền gửi yêu cầu cho tệp tin thuộc công ty khác");
            }
            targetOwner = file.getUploadedBy();
            resolvedFileName = file.getName();
        }
        if (req.folderId() != null) {
            Folder folder = folderRepository.findById(req.folderId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Thư mục không tồn tại"));
            if (companyId != null && folder.getCompany() != null && !Objects.equals(companyId, folder.getCompany().getId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền gửi yêu cầu cho thư mục thuộc công ty khác");
            }
            if (targetOwner == null) {
                targetOwner = folder.getOwner() != null ? folder.getOwner() : folder.getCreatedBy();
            }
            resolvedFolderName = folder.getName();
        }

        // 3. Tạo và lưu AccessRequest
        AccessRequest entity = AccessRequest.builder()
                .folderId(req.folderId())
                .folderName(resolvedFolderName)
                .fileId(req.fileId())
                .fileName(resolvedFileName)
                .requester(currentUser)
                .reason(req.reason())
                .requestedLevel(requestedLevel)
                .status(AccessRequestStatus.PENDING)
                .build();

        AccessRequest saved = accessRequestRepository.save(entity);

        // 4. Gửi thông báo WebSocket tới người duyệt cùng công ty sau khi DB commit thành công
        User requesterSnapshot = currentUser;
        User ownerSnapshot = targetOwner;
        List<User> companyAdmins = userRepository.findByRole(UserRole.ADMIN).stream()
                .filter(a -> companyId == null || (a.getCompany() != null && Objects.equals(companyId, a.getCompany().getId())))
                .toList();
        runAfterCommit(() -> notificationWebSocketService.notifyAccessRequest(saved, requesterSnapshot, ownerSnapshot, companyAdmins));

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public boolean hasPendingRequest(Long fileId, Long folderId, User currentUser) {
        if (currentUser == null) return false;
        if (fileId != null) {
            return accessRequestRepository.existsByRequesterIdAndFileIdAndStatus(
                    currentUser.getId(), fileId, AccessRequestStatus.PENDING
            );
        }
        if (folderId != null) {
            return accessRequestRepository.existsByRequesterIdAndFolderIdAndStatus(
                    currentUser.getId(), folderId, AccessRequestStatus.PENDING
            );
        }
        return false;
    }

    @Transactional(readOnly = true)
    public List<AccessRequestResponse> getAllRequests(User currentUser) {
        if (currentUser == null) return List.of();
        if (currentUser.getRole() == UserRole.ADMIN || currentUser.getRole() == UserRole.MANAGER) {
            List<AccessRequest> all = accessRequestRepository.findAllByOrderByCreatedAtDesc().stream()
                    .filter(r -> isApproverForRequest(r, currentUser))
                    .toList();
            return filterExistingRequests(all);
        }
        return getMyRequests(currentUser);
    }

    @Transactional(readOnly = true)
    public List<AccessRequestResponse> getPendingRequests(User currentUser) {
        if (currentUser == null) return List.of();
        List<AccessRequest> pending = accessRequestRepository.findByStatusOrderByCreatedAtDesc(AccessRequestStatus.PENDING).stream()
                .filter(r -> isApproverForRequest(r, currentUser))
                .toList();
        return filterExistingRequests(pending);
    }

    @Transactional(readOnly = true)
    public List<AccessRequestResponse> getMyRequests(User currentUser) {
        if (currentUser == null) return List.of();
        return filterExistingRequests(accessRequestRepository.findByRequesterIdOrderByCreatedAtDesc(currentUser.getId()));
    }

    private List<AccessRequest> filterValidEntities(List<AccessRequest> requests) {
        if (requests == null || requests.isEmpty()) return List.of();
        java.util.Set<Long> requestedFileIds = requests.stream()
                .map(AccessRequest::getFileId)
                .filter(Objects::nonNull)
                .collect(java.util.stream.Collectors.toSet());
        java.util.Set<Long> existingFileIds = requestedFileIds.isEmpty()
                ? java.util.Set.of()
                : fileItemRepository.findAllById(requestedFileIds).stream()
                        .filter(f -> f.getDeletedAt() == null)
                        .map(FileItem::getId)
                        .collect(java.util.stream.Collectors.toSet());
        return requests.stream()
                .filter(r -> r.getFileId() == null || existingFileIds.contains(r.getFileId()))
                .toList();
    }

    private List<AccessRequestResponse> filterExistingRequests(List<AccessRequest> requests) {
        return filterValidEntities(requests).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public long getPendingCount(User currentUser) {
        if (currentUser == null) {
            return 0L;
        }
        if (currentUser.getRole() != UserRole.ADMIN && currentUser.getRole() != UserRole.MANAGER) {
            return 0L;
        }
        List<AccessRequest> pending = accessRequestRepository.findByStatusOrderByCreatedAtDesc(AccessRequestStatus.PENDING).stream()
                .filter(r -> isApproverForRequest(r, currentUser))
                .toList();
        return filterValidEntities(pending).size();
    }

    @Transactional
    public AccessRequestResponse approveRequest(Long requestId, User approver) {
        if (approver == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập");
        }

        AccessRequest request = accessRequestRepository.findById(requestId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Yêu cầu không tồn tại"));

        if (!isApproverForRequest(request, approver)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền phê duyệt yêu cầu này");
        }

        if (request.getStatus() != AccessRequestStatus.PENDING) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Yêu cầu đã được xử lý trước đó");
        }

        PermissionLevel grantLevel = request.getRequestedLevel() != null ? request.getRequestedLevel() : PermissionLevel.VIEWER;
        request.setStatus(AccessRequestStatus.APPROVED);
        request.setApprover(approver);
        request.setRespondedAt(LocalDateTime.now());
        accessRequestRepository.save(request);

        // 1. Tự động cấp hoặc nâng cấp quyền vào Folder nếu là yêu cầu cấp quyền Folder
        if (request.getFolderId() != null) {
            Folder folder = folderRepository.findById(request.getFolderId()).orElse(null);
            if (folder != null) {
                List<FolderPermission> existing = folderPermissionRepository.findByFolderId(folder.getId());
                FolderPermission perm = existing.stream()
                        .filter(p -> p.getSubjectType() == PermissionSubjectType.USER
                                && Objects.equals(p.getSubjectId(), request.getRequester().getId()))
                        .findFirst()
                        .orElseGet(() -> {
                            FolderPermission p = new FolderPermission();
                            p.setFolder(folder);
                            p.setSubjectType(PermissionSubjectType.USER);
                            p.setSubjectId(request.getRequester().getId());
                            return p;
                        });
                perm.setLevel(grantLevel);
                folderPermissionRepository.save(perm);
            }
        }

        // 2. Tự động cấp hoặc nâng cấp quyền vào File nếu là yêu cầu cấp quyền File
        if (request.getFileId() != null) {
            FileItem file = fileItemRepository.findById(request.getFileId()).orElse(null);
            if (file != null) {
                if (file.getVisibility() == FileVisibility.PRIVATE) {
                    file.setVisibility(FileVisibility.RESTRICTED);
                    fileItemRepository.save(file);
                }
                List<FilePermission> existing = filePermissionRepository.findByFileId(file.getId());
                FilePermission perm = existing.stream()
                        .filter(p -> p.getSubjectType() == PermissionSubjectType.USER
                                && Objects.equals(p.getSubjectId(), request.getRequester().getId()))
                        .findFirst()
                        .orElseGet(() -> {
                            FilePermission p = new FilePermission();
                            p.setFile(file);
                            p.setSubjectType(PermissionSubjectType.USER);
                            p.setSubjectId(request.getRequester().getId());
                            return p;
                        });
                perm.setLevel(grantLevel);
                perm.setGrantedBy(approver);
                filePermissionRepository.save(perm);
            }
        }

        // 3. Gửi thông báo phê duyệt tới người yêu cầu sau khi DB commit thành công
        runAfterCommit(() -> notificationWebSocketService.notifyAccessRequestResponse(request, true, approver));

        return toResponse(request);
    }

    @Transactional
    public AccessRequestResponse rejectRequest(Long requestId, User approver) {
        if (approver == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập");
        }

        AccessRequest request = accessRequestRepository.findById(requestId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Yêu cầu không tồn tại"));

        if (!isApproverForRequest(request, approver)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền từ chối yêu cầu này");
        }

        if (request.getStatus() != AccessRequestStatus.PENDING) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Yêu cầu đã được xử lý trước đó");
        }

        request.setStatus(AccessRequestStatus.REJECTED);
        request.setApprover(approver);
        request.setRespondedAt(LocalDateTime.now());
        accessRequestRepository.save(request);

        // Gửi thông báo từ chối tới người yêu cầu sau khi DB commit thành công
        runAfterCommit(() -> notificationWebSocketService.notifyAccessRequestResponse(request, false, approver));

        return toResponse(request);
    }

    private AccessRequestResponse toResponse(AccessRequest r) {
        User reqUser = r.getRequester();
        String name = reqUser != null ? reqUser.getName() : "Người dùng";
        String email = reqUser != null ? reqUser.getEmail() : "";
        String avatarUrl = reqUser != null ? reqUser.getAvatarUrl() : null;

        return new AccessRequestResponse(
                r.getId(),
                r.getFolderId(),
                r.getFolderName(),
                r.getFileId(),
                r.getFileName(),
                reqUser != null ? reqUser.getId() : null,
                name,
                email,
                avatarUrl,
                r.getReason(),
                r.getRequestedLevel(),
                r.getStatus(),
                r.getCreatedAt(),
                r.getRespondedAt()
        );
    }
}
