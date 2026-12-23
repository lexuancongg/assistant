package com.xuancong.student_management.service;

import com.xuancong.student_management.dto.forders.FolderCreateRequest;
import com.xuancong.student_management.dto.forders.FolderPermissionResponse;
import com.xuancong.student_management.dto.forders.FolderPermissionUpdateRequest;
import com.xuancong.student_management.dto.forders.FolderResponse;
import com.xuancong.student_management.entity.Company;
import com.xuancong.student_management.entity.Department;
import com.xuancong.student_management.entity.Folder;
import com.xuancong.student_management.entity.FolderPermission;
import com.xuancong.student_management.entity.User;
import com.xuancong.student_management.entity.enums.PermissionLevel;
import com.xuancong.student_management.entity.enums.PermissionSubjectType;
import com.xuancong.student_management.entity.enums.UserRole;
import com.xuancong.student_management.entity.FileItem;
import com.xuancong.student_management.entity.FilePermission;
import com.xuancong.student_management.entity.enums.AccessRequestStatus;
import com.xuancong.student_management.repository.CompanyRepository;
import com.xuancong.student_management.repository.DepartmentRepository;
import com.xuancong.student_management.repository.FileItemRepository;
import com.xuancong.student_management.repository.FilePermissionRepository;
import com.xuancong.student_management.repository.AccessRequestRepository;
import com.xuancong.student_management.repository.FolderPermissionRepository;
import com.xuancong.student_management.repository.FolderRepository;
import com.xuancong.student_management.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.context.annotation.Lazy;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@Service
@RequiredArgsConstructor
public class FolderService {

    private final FolderRepository folderRepository;
    private final FolderPermissionRepository folderPermissionRepository;
    private final FileItemRepository fileItemRepository;
    private final CompanyRepository companyRepository;
    private final DepartmentRepository departmentRepository;
    private final UserRepository userRepository;
    private final FilePermissionRepository filePermissionRepository;
    private final AccessRequestRepository accessRequestRepository;
    private final S3FileService s3FileService;

    @Lazy
    @Autowired
    private FileManagementService fileManagementService;

    /** Tạo folder mới */
    public Folder create(FolderCreateRequest request, User createdBy) {
        if (request.name() == null || request.name().trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tên thư mục không được để trống");
        }
        String folderName = request.name().trim();

        Company company = createdBy != null && createdBy.getCompany() != null 
                ? createdBy.getCompany() 
                : companyRepository.findAll().stream().findFirst().orElse(null);

        Folder parent = null;
        if (request.parentId() != null && !request.parentId().isBlank() && !request.parentId().equalsIgnoreCase("all") && !request.parentId().equalsIgnoreCase("root")) {
            try {
                Long parentId = Long.parseLong(request.parentId());
                parent = folderRepository.findById(parentId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Thư mục cha không tồn tại"));

                if (createdBy != null && !canUploadToFolder(createdBy, parent)) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                            "Bạn không có quyền tạo thư mục con bên trong thư mục \"" + parent.getName() + "\"!");
                }
            } catch (NumberFormatException e) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "parentId không hợp lệ");
            }
        }

        // Kiểm tra xem đã tồn tại thư mục cùng tên trong cùng thư mục cha chưa
        boolean exists = parent != null
                ? folderRepository.existsByCompanyAndParentAndNameIgnoreCase(company, parent, folderName)
                : folderRepository.existsByCompanyAndParentIsNullAndNameIgnoreCase(company, folderName);

        if (exists) {
            String parentDesc = parent != null ? "\"" + parent.getName() + "\"" : "Kho dữ liệu";
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Thư mục \"" + folderName + "\" đã tồn tại trong " + parentDesc);
        }

        Folder folder = new Folder();
        folder.setName(folderName);
        folder.setCompany(company);
        folder.setCreatedBy(createdBy);
        folder.setOwner(createdBy);
        folder.setParent(parent);

            return folderRepository.save(folder);
    }

    /** Đổi tên folder */
    @Transactional
    public Folder rename(Long folderId, String newName, User currentUser) {
        if (newName == null || newName.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tên thư mục không được để trống");
        }
        String trimmedName = newName.trim();
        Folder folder = folderRepository.findById(folderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Thư mục không tồn tại"));

        // Kiểm tra quyền: Admin, chủ sở hữu/người tạo, trưởng bộ phận quản lý, hoặc có quyền EDITOR trực tiếp/kế thừa
        if (currentUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập");
        }
        if (!canModifyFolder(currentUser, folder)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền đổi tên thư mục này");
        }

        // Kiểm tra xem có thư mục khác cùng tên trong cùng thư mục cha chưa
        boolean exists = folder.getParent() != null
                ? folderRepository.existsByCompanyAndParentAndNameIgnoreCaseAndIdNot(folder.getCompany(), folder.getParent(), trimmedName, folderId)
                : folderRepository.existsByCompanyAndParentIsNullAndNameIgnoreCaseAndIdNot(folder.getCompany(), trimmedName, folderId);

        if (exists) {
            String parentDesc = folder.getParent() != null ? "\"" + folder.getParent().getName() + "\"" : "Kho dữ liệu";
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Thư mục \"" + trimmedName + "\" đã tồn tại trong " + parentDesc);
        }

        folder.setName(trimmedName);
        return folderRepository.save(folder);
    }

    /** Nén toàn bộ tệp hợp lệ trong thư mục (và thư mục con) thành file ZIP */
    @Transactional(readOnly = true)
    public byte[] downloadFolderAsZip(Long folderId, User currentUser) {
        if (currentUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập");
        }
        Folder rootFolder = folderRepository.findById(folderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Thư mục không tồn tại"));

        boolean isAdmin = currentUser.getRole() == UserRole.ADMIN;
        Set<Long> visibleFolderIds = null;
        if (!isAdmin) {
            List<Folder> allFolders = folderRepository.findAll();
            visibleFolderIds = getVisibleFolderIds(currentUser, allFolders);
            if (!visibleFolderIds.contains(rootFolder.getId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền tải xuống thư mục này");
            }
        }

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        Set<String> usedEntries = new HashSet<>();

        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            int fileCount = addFolderToZip(rootFolder, "", currentUser, isAdmin, visibleFolderIds, zos, usedEntries);
            if (fileCount == 0) {
                zos.putNextEntry(new ZipEntry(sanitizeZipSegment(rootFolder.getName(), "folder") + "/"));
                zos.closeEntry();
            }
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Không thể nén thư mục: " + e.getMessage());
        }

        return baos.toByteArray();
    }

    private String sanitizeZipSegment(String rawName, String fallback) {
        if (rawName == null || rawName.isBlank()) {
            return fallback;
        }
        String sanitized = rawName.replace("\\", "_").replace("/", "_").replace("..", "_").trim();
        return sanitized.isEmpty() ? fallback : sanitized;
    }

    private int addFolderToZip(
            Folder folder,
            String prefix,
            User currentUser,
            boolean isAdmin,
            Set<Long> visibleFolderIds,
            ZipOutputStream zos,
            Set<String> usedEntries
    ) throws IOException {
        int count = 0;
        List<FileItem> files = fileItemRepository.findByFolderId(folder.getId());
        for (FileItem file : files) {
            if (file.getDeletedAt() != null || file.getStoragePath() == null || file.getStoragePath().isBlank()) {
                continue;
            }
            if (!fileManagementService.hasFileAccess(file, currentUser, PermissionLevel.VIEWER)) {
                continue;
            }
            try {
                byte[] bytes = s3FileService.downloadFile(file.getStoragePath());
                String fileName = sanitizeZipSegment(file.getName(), "file_" + file.getId());
                String entryPath = deduplicateZipEntry(prefix + fileName, usedEntries);
                zos.putNextEntry(new ZipEntry(entryPath));
                zos.write(bytes);
                zos.closeEntry();
                count++;
            } catch (Exception ignored) {
                // Skip unreadable S3 object instead of failing the entire archive
            }
        }

        if (folder.getChildren() != null) {
            for (Folder child : folder.getChildren()) {
                if (isAdmin || (visibleFolderIds != null && visibleFolderIds.contains(child.getId()))) {
                    String childPrefix = prefix + sanitizeZipSegment(child.getName(), "folder_" + child.getId()) + "/";
                    count += addFolderToZip(child, childPrefix, currentUser, isAdmin, visibleFolderIds, zos, usedEntries);
                }
            }
        }
        return count;
    }

    private String deduplicateZipEntry(String entryPath, Set<String> usedEntries) {
        if (usedEntries.add(entryPath)) {
            return entryPath;
        }
        int dotIdx = entryPath.lastIndexOf('.');
        int slashIdx = entryPath.lastIndexOf('/');
        String base = (dotIdx > slashIdx) ? entryPath.substring(0, dotIdx) : entryPath;
        String ext = (dotIdx > slashIdx) ? entryPath.substring(dotIdx) : "";
        int i = 1;
        while (true) {
            String candidate = base + " (" + i + ")" + ext;
            if (usedEntries.add(candidate)) {
                return candidate;
            }
            i++;
        }
    }

    /** Xóa folder và chuyển tất cả các file bên trong vào thùng rác */
    @Transactional
    public void delete(Long folderId, User currentUser) {
        Folder folder = folderRepository.findById(folderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Thư mục không tồn tại"));

        // Kiểm tra quyền: Admin, chủ sở hữu/người tạo, trưởng bộ phận quản lý, hoặc (với thư mục con) có quyền EDITOR
        if (currentUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập");
        }
        if (!canDeleteFolder(currentUser, folder)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền xóa thư mục này");
        }

        deleteFolderRecursive(folder.getId());
    }

    private void deleteFolderRecursive(Long folderId) {
        List<Folder> children = folderRepository.findByParentId(folderId);
        for (Folder child : children) {
            deleteFolderRecursive(child.getId());
        }

        // Chuyển toàn bộ file trong thư mục này vào thùng rác và gỡ liên kết với folder
        List<FileItem> files = fileItemRepository.findByFolderId(folderId);
        for (FileItem file : files) {
            file.setFolder(null);
            if (file.getDeletedAt() == null) {
                file.setDeletedAt(Instant.now());
            }
            fileItemRepository.save(file);
        }
        fileItemRepository.flush();

        // Xóa phân quyền trực tiếp của folder
        folderPermissionRepository.deleteByFolderIdDirect(folderId);
        folderPermissionRepository.flush();

        // Xóa chính folder
        folderRepository.deleteById(folderId);
        folderRepository.flush();
    }

    /** Lấy cây folder */
    @Transactional(readOnly = true)
    public List<FolderResponse> getTree() {
        return getTree(null);
    }

    @Transactional(readOnly = true)
    public List<FolderResponse> getTree(User currentUser) {
        if (currentUser == null) {
            return List.of();
        }
        List<Folder> allFolders = folderRepository.findAll();
        List<User> allUsers = userRepository.findAll();

        if (currentUser.getRole() == UserRole.ADMIN) {
            List<Folder> roots = allFolders.stream()
                    .filter(f -> f.getParent() == null)
                    .toList();
            return roots.stream()
                    .map(f -> buildTree(f, allFolders, currentUser, allUsers))
                    .toList();
        }

        Set<Long> visibleFolderIds = getVisibleFolderIds(currentUser, allFolders);

        List<Folder> visibleFolders = allFolders.stream()
                .filter(f -> visibleFolderIds.contains(f.getId()))
                .toList();

        List<Folder> roots = visibleFolders.stream()
                .filter(f -> f.getParent() == null)
                .toList();

        return roots.stream()
                .map(f -> buildTree(f, visibleFolders, currentUser, allUsers))
                .toList();
    }

    @Transactional(readOnly = true)
    public java.util.Map<String, Object> getFolderPublicInfo(Long id, User currentUser) {
        if (currentUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập");
        }
        Folder folder = getById(id, currentUser);
        java.util.Map<String, Object> info = new java.util.HashMap<>();
        info.put("id", folder.getId());
        info.put("name", folder.getName());
        return info;
    }

    public Folder getById(Long folderId) {
        return getById(folderId, null);
    }

    public Folder getById(Long folderId, User currentUser) {
        Folder folder = folderRepository.findById(folderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Folder not found"));

        if (currentUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập");
        }
        if (currentUser.getRole() == UserRole.ADMIN) {
            return folder;
        }

        /*
        // [STRICT TREE MODE - comment lại để ưu tiên hiển thị đường dẫn tới file được xem]
        if (!isFolderAccessible(currentUser, folder)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền truy cập thư mục này");
        }
        */

        List<Folder> allFolders = folderRepository.findAll();
        Set<Long> visibleFolderIds = getVisibleFolderIds(currentUser, allFolders);
        if (!visibleFolderIds.contains(folder.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền truy cập thư mục này");
        }

        return folder;
    }

    public Set<Long> getVisibleFolderIds(User user, List<Folder> allFolders) {
        Set<Long> visibleIds = new HashSet<>();

        /*
        // [STRICT TREE MODE - chỉ hiển thị khi có quyền từ gốc đi xuống, không kéo thư mục cha bị ẩn]
        for (Folder f : allFolders) {
            if (isFolderTreePathAccessible(user, f)) {
                visibleIds.add(f.getId());
            }
        }
        */

        // 1. Chỉ hiển thị các thư mục mà người dùng có quyền truy cập (trực tiếp hoặc kế thừa qua cây cha)
        for (Folder f : allFolders) {
            if (isFolderAccessible(user, f)) {
                addFolderAndAncestors(f, visibleIds);
            }
        }

        // 2. Nếu người dùng có quyền xem/chỉnh sửa một tệp ở bộ phận/thư mục khác,
        // hiển thị đầy đủ đường dẫn thư mục cha -> con tới tệp đó trong Kho dữ liệu.
        try {
            if (user != null && user.getRole() != UserRole.ADMIN) {
                List<FileItem> activeFiles = fileItemRepository.findByDeletedAtIsNull();
                for (FileItem file : activeFiles) {
                    if (file.getFolder() != null && !visibleIds.contains(file.getFolder().getId())) {
                        if (fileManagementService.hasFileAccess(file, user, PermissionLevel.VIEWER)) {
                            addFolderAndAncestors(file.getFolder(), visibleIds);
                        }
                    }
                }
            }
        } catch (Exception ignored) {}

        return visibleIds;
    }

    private boolean isFolderTreePathAccessible(User user, Folder folder) {
        Folder curr = folder;
        while (curr != null) {
            if (!isFolderAccessible(user, curr)) {
                return false;
            }
            curr = curr.getParent();
        }
        return true;
    }

    private boolean isExplicitlySharedInShareModal(FileItem file, User user) {
        if (file == null || user == null) return false;

        // Nếu quyền truy cập đến từ yêu cầu xin quyền qua link (sao chép link về xin quyền):
        // => KHÔNG ĐƯỢC XEM CẤU TRÚC THƯ MỤC!
        boolean isFromLinkRequest = accessRequestRepository.existsByRequesterIdAndFileIdAndStatus(
                user.getId(), file.getId(), AccessRequestStatus.APPROVED
        );
        if (isFromLinkRequest) {
            return false;
        }

        List<FilePermission> permissions = filePermissionRepository.findByFileId(file.getId());
        if (permissions == null || permissions.isEmpty()) {
            return false;
        }

        for (FilePermission p : permissions) {
            // Chỉ định cụ thể cho USER
            if (p.getSubjectType() == PermissionSubjectType.USER && p.getSubjectId().equals(user.getId())) {
                return true;
            }
            // Chỉ định cụ thể cho PHÒNG BAN mà user trực thuộc
            if (user.getDepartment() != null && p.getSubjectType() == PermissionSubjectType.DEPARTMENT
                    && p.getSubjectId().equals(user.getDepartment().getId())) {
                return true;
            }
        }

        return false;
    }

    private boolean isFolderOwnerOrCreator(Folder folder, Long userId) {
        if (folder == null || userId == null) return false;
        User effective = folder.getOwner() != null ? folder.getOwner() : folder.getCreatedBy();
        return effective != null && userId.equals(effective.getId());
    }

    public boolean isFolderAccessible(User user, Folder folder) {
        if (user == null || folder == null) return false;
        if (folder.getCompany() != null && user.getCompany() != null
                && !folder.getCompany().getId().equals(user.getCompany().getId())) {
            return false;
        }
        if (user.getRole() == UserRole.ADMIN) return true;

        if (isFolderOwnerOrCreator(folder, user.getId())) {
            return true;
        }

        // Kiểm tra DENY đích danh trước khi áp dụng mặc định phòng ban / toàn công ty
        List<FolderPermission> directPerms = folderPermissionRepository.findByFolderId(folder.getId());
        boolean explicitlyDenied = directPerms.stream().anyMatch(p ->
                p.getLevel() == PermissionLevel.DENY && (
                        (p.getSubjectType() == PermissionSubjectType.USER && user.getId().equals(p.getSubjectId()))
                        || (p.getSubjectType() == PermissionSubjectType.DEPARTMENT && user.getDepartment() != null && user.getDepartment().getId().equals(p.getSubjectId()))
                )
        );
        if (explicitlyDenied) {
            return false;
        }

        if ("COMPANY_WIDE".equalsIgnoreCase(folder.getAccessScope())) {
            if (folder.getCompany() != null && user.getCompany() != null
                    && folder.getCompany().getId().equals(user.getCompany().getId())) {
                return true;
            }
        }

        // Nếu thư mục không đặt RESTRICTED thì phòng ban mặc định được truy cập
        if (!"RESTRICTED".equalsIgnoreCase(folder.getAccessScope())
                && folder.getDefaultDepartment() != null && user.getDepartment() != null
                && folder.getDefaultDepartment().getId().equals(user.getDepartment().getId())) {
            return true;
        }

        return hasAccessRecursive(user, folder);
    }

    @Transactional(readOnly = true)
    public List<FolderResponse> getSharedWithMeFolders(User user) {
        if (user == null) {
            return List.of();
        }
        Long userId = user.getId();
        Department userDept = user.getDepartment();
        Long deptId = userDept != null ? userDept.getId() : null;
        String deptName = userDept != null ? userDept.getName() : null;
        Long companyId = user.getCompany() != null ? user.getCompany().getId() : null;
        boolean isAdmin = user.getRole() == UserRole.ADMIN;

        List<Folder> allFolders = folderRepository.findAll();
        List<Folder> candidates = allFolders.stream()
                .filter(folder -> {
                    // 1. Chủ sở hữu hiện tại (owner, fallback createdBy nếu owner == null) thuộc Kho dữ liệu
                    if (isFolderOwnerOrCreator(folder, userId)) {
                        return false;
                    }
                    // 2. Bỏ qua thư mục thuộc phòng ban của chính user (vì đã nằm ở Kho dữ liệu)
                    if (deptId != null && isInsideDepartmentFolder(folder, deptId, deptName)) {
                        return false;
                    }

                    List<FolderPermission> perms = folderPermissionRepository.findByFolderId(folder.getId());
                    boolean hasUserShare = perms.stream().anyMatch(p ->
                            p.getLevel() != PermissionLevel.DENY
                                    && p.getSubjectType() == PermissionSubjectType.USER
                                    && userId.equals(p.getSubjectId())
                    );
                    if (isAdmin) {
                        // Admin chỉ hiện các thư mục được chia sẻ đích danh cho cá nhân Admin
                        return hasUserShare;
                    }

                    boolean hasDeptShare = deptId != null && perms.stream().anyMatch(p ->
                            p.getLevel() != PermissionLevel.DENY
                                    && p.getSubjectType() == PermissionSubjectType.DEPARTMENT
                                    && deptId.equals(p.getSubjectId())
                    );
                    if (hasUserShare || hasDeptShare) {
                        return true;
                    }
                    return "COMPANY_WIDE".equalsIgnoreCase(folder.getAccessScope())
                            && companyId != null && folder.getCompany() != null
                            && companyId.equals(folder.getCompany().getId());
                })
                .toList();

        // Chỉ giữ lại các thư mục gốc của điểm chia sẻ (nếu cha đã nằm trong danh sách chia sẻ thì không tách thư mục con ra ngoài)
        Set<Long> candidateIds = candidates.stream().map(Folder::getId).collect(java.util.stream.Collectors.toSet());

        return candidates.stream()
                .filter(folder -> {
                    Folder parent = folder.getParent();
                    while (parent != null) {
                        if (candidateIds.contains(parent.getId())) {
                            return false;
                        }
                        parent = parent.getParent();
                    }
                    return true;
                })
                .map(folder -> FolderResponse.from(
                        folder,
                        canUploadToFolder(user, folder),
                        canManageOwner(user, folder),
                        resolveEffectiveOwner(folder),
                        hasExplicitOrInheritedOwner(folder)
                ))
                .toList();
    }

    private boolean isInsideDepartmentFolder(Folder folder, Long deptId, String deptName) {
        Folder curr = folder;
        while (curr != null) {
            if (curr.getDefaultDepartment() != null && deptId.equals(curr.getDefaultDepartment().getId())) {
                return true;
            }
            if (curr.getParent() == null && deptName != null && curr.getName() != null
                    && curr.getName().trim().equalsIgnoreCase(deptName.trim())) {
                return true;
            }
            curr = curr.getParent();
        }
        return false;
    }

    private void addFolderAndAncestors(Folder folder, Set<Long> visibleIds) {
        Folder curr = folder;
        while (curr != null) {
            if (!visibleIds.add(curr.getId())) {
                break;
            }
            curr = curr.getParent();
        }
    }

    private FolderResponse buildTree(Folder folder, List<Folder> all, User currentUser, List<User> allUsers) {
        List<FolderResponse> children = all.stream()
                .filter(f -> f.getParent() != null && f.getParent().getId().equals(folder.getId()))
                .map(f -> buildTree(f, all, currentUser, allUsers))
                .toList();

        User u = resolveEffectiveOwner(folder, allUsers);
        boolean canUpload = canUploadToFolder(currentUser, folder);
        boolean canManageOwner = canManageOwner(currentUser, folder);
        return new FolderResponse(
                folder.getId(),
                folder.getName(),
                folder.getParent() != null ? folder.getParent().getId() : null,
                folder.getCompany() != null ? folder.getCompany().getId() : null,
                u != null ? u.getId() : null,
                u != null ? u.getName() : null,
                u != null ? u.getEmail() : null,
                folder.getCreatedAt(),
                children,
                canUpload,
                canManageOwner,
                folder.getAccessScope() != null ? folder.getAccessScope() : "RESTRICTED",
                folder.getGeneralRole() != null ? folder.getGeneralRole().name() : "VIEWER",
                hasExplicitOrInheritedOwner(folder),
                u != null ? u.getAvatarUrl() : null
        );
    }

    /** Lấy danh sách phân quyền của folder (kế thừa động từ thư mục cha nếu chưa có cấu hình riêng) */
    @Transactional(readOnly = true)
    public List<FolderPermissionResponse> getPermissions(Long folderId) {
        return getPermissions(folderId, null);
    }

    @Transactional(readOnly = true)
    public List<FolderPermissionResponse> getPermissions(Long folderId, User currentUser) {
        Folder folder = folderRepository.findById(folderId).orElse(null);
        if (folder == null) {
            return List.of();
        }
        if (currentUser != null && currentUser.getRole() != UserRole.ADMIN) {
            List<Folder> allFolders = folderRepository.findAll();
            Set<Long> visibleFolderIds = getVisibleFolderIds(currentUser, allFolders);
            if (!visibleFolderIds.contains(folderId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền xem phân quyền của thư mục này");
            }
        }
        List<FolderPermission> directList = folderPermissionRepository.findByFolderId(folderId);
        if (directList != null && !directList.isEmpty()) {
            return directList.stream().map(p -> toResponse(p, false, null)).toList();
        }

        // Kế thừa động từ cây thư mục cha
        Folder curr = folder.getParent();
        while (curr != null) {
            List<FolderPermission> parentList = folderPermissionRepository.findByFolderId(curr.getId());
            if (parentList != null && !parentList.isEmpty()) {
                final String parentName = curr.getName();
                return parentList.stream().map(p -> toResponse(p, true, parentName)).toList();
            }
            curr = curr.getParent();
        }

        return List.of();
    }

    /** Lấy quyền có hiệu lực cao nhất theo chuỗi kế thừa từ cha lên ông */
    public List<FolderPermission> getEffectiveFolderPermissions(Folder folder) {
        if (folder == null) return List.of();
        Folder curr = folder;
        while (curr != null) {
            List<FolderPermission> list = folderPermissionRepository.findByFolderId(curr.getId());
            if (list != null && !list.isEmpty()) {
                return list;
            }
            curr = curr.getParent();
        }
        return List.of();
    }

    /** Cập nhật phân quyền cho folder */
    @Transactional
    public List<FolderPermissionResponse> updatePermissions(Long folderId, FolderPermissionUpdateRequest request, User currentUser) {
        if (currentUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập");
        }
        Folder folder = folderRepository.findById(folderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Folder not found"));

        if (!canManageOwner(currentUser, folder) && !canModifyFolder(currentUser, folder)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền thay đổi phân quyền thư mục này");
        }

        // Cập nhật phạm vi truy cập chung (accessScope & generalRole)
        if (request != null) {
            if (request.accessScope() != null && !request.accessScope().isBlank()) {
                folder.setAccessScope(request.accessScope().trim().toUpperCase());
            }
            if (request.generalRole() != null && !request.generalRole().isBlank()) {
                try {
                    PermissionLevel role = PermissionLevel.valueOf(request.generalRole().trim().toUpperCase());
                    if (role == PermissionLevel.VIEWER || role == PermissionLevel.EDITOR) {
                        folder.setGeneralRole(role);
                    }
                } catch (IllegalArgumentException ignored) {}
            }
            folderRepository.save(folder);
        }

        // Cập nhật người phụ trách / chủ sở hữu thư mục nếu có truyền lên
        if (request != null && request.ownerId() != null) {
            User currentEffectiveOwner = resolveEffectiveOwner(folder);
            Long currentOwnerId = currentEffectiveOwner != null ? currentEffectiveOwner.getId() : null;
            if (!request.ownerId().equals(currentOwnerId) || folder.getOwner() == null) {
                if (!canManageOwner(currentUser, folder)) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                            "Bạn không có quyền chuyển quyền sở hữu của thư mục này! Chỉ Quản trị viên, chủ sở hữu hiện tại hoặc chủ sở hữu thư mục cha mới có quyền.");
                }
                User newOwner = userRepository.findById(request.ownerId()).orElse(null);
                if (newOwner != null) {
                    folder.setOwner(newOwner);
                    folderRepository.save(folder);
                }
            }
        }

        // 1. Xóa các quyền cũ trực tiếp và flush ngay vào DB
        folderPermissionRepository.deleteByFolderIdDirect(folderId);
        folderPermissionRepository.flush();

        // 2. Thêm danh sách quyền mới (lọc trùng lặp)
        if (request != null && request.permissions() != null) {
            Set<String> seen = new HashSet<>();
            List<FolderPermission> toSave = new ArrayList<>();

            for (FolderPermissionUpdateRequest.FolderPermissionItemRequest item : request.permissions()) {
                if (item.subjectId() == null) continue;
                PermissionSubjectType sType = item.subjectType() != null ? item.subjectType() : PermissionSubjectType.DEPARTMENT;
                String key = sType + ":" + item.subjectId();
                if (seen.contains(key)) continue;
                seen.add(key);

                FolderPermission perm = new FolderPermission();
                perm.setFolder(folder);
                perm.setSubjectType(sType);
                perm.setSubjectId(item.subjectId());
                perm.setLevel(item.level() != null ? item.level() : PermissionLevel.VIEWER);
                toSave.add(perm);
            }

            if (!toSave.isEmpty()) {
                folderPermissionRepository.saveAll(toSave);
                folderPermissionRepository.flush();
            }
        }

        return getPermissions(folderId);
    }

    private FolderPermissionResponse toResponse(FolderPermission p) {
        return toResponse(p, false, null);
    }

    private FolderPermissionResponse toResponse(FolderPermission p, boolean inherited, String inheritedFromName) {
        String name = "Không xác định";
        String detail = "";
        String avatarUrl = null;

        if (p.getSubjectType() == PermissionSubjectType.DEPARTMENT) {
            Department dept = departmentRepository.findById(p.getSubjectId()).orElse(null);
            if (dept != null) {
                name = dept.getName();
                detail = "Phòng ban";
            }
        } else if (p.getSubjectType() == PermissionSubjectType.USER) {
            User u = userRepository.findById(p.getSubjectId()).orElse(null);
            if (u != null) {
                name = u.getName() != null ? u.getName() : u.getEmail();
                detail = u.getEmail();
                avatarUrl = u.getAvatarUrl();
            }
        }

        return new FolderPermissionResponse(
                p.getId(),
                p.getFolder() != null ? p.getFolder().getId() : null,
                p.getSubjectType(),
                p.getSubjectId(),
                name,
                detail,
                p.getLevel(),
                p.getCreatedAt(),
                inherited,
                inheritedFromName,
                avatarUrl
        );
    }

    /**
     * THUẬT TOÁN DUYỆT CÂY ĐỆ QUY NGƯỢC (Bottom-Up Hierarchical Traversal):
     * Kiểm tra xem người dùng có quyền truy cập vào Thư mục này không.
     * Tự động leo ngược theo con trỏ parent_id từ thư mục con lên tất cả các cấp cha, ông, cụ...
     * Nếu tìm thấy quyền ở BẤT KỲ CẤP NÀO -> Kế thừa hợp lệ (Return true).
     */
    @Transactional(readOnly = true)
    public boolean hasAccessRecursive(User user, Folder folder) {
        if (user == null || folder == null) return false;

        // Quản trị viên (ADMIN) mặc định luôn có toàn quyền trên toàn hệ thống
        if (user.getRole() == UserRole.ADMIN) {
            return true;
        }

        Folder current = folder;
        // Duyệt ngược từ dưới lên trên (Bottom-Up Traversal)
        while (current != null) {
            List<FolderPermission> permissions = folderPermissionRepository.findByFolderId(current.getId());
            // Nếu bị loại trừ (DENY) cụ thể tại cấp thư mục này -> Từ chối truy cập ngay lập tức
            boolean isExplicitlyDenied = permissions.stream().anyMatch(p ->
                    p.getSubjectType() == PermissionSubjectType.USER
                    && user.getId().equals(p.getSubjectId())
                    && p.getLevel() == PermissionLevel.DENY
            );
            if (isExplicitlyDenied) {
                return false;
            }

            if (isFolderOwnerOrCreator(current, user.getId())) {
                return true; // Chủ sở hữu thư mục hiện tại hoặc tổ tiên có toàn quyền truy cập
            }

            if (hasDirectPermission(user, current.getId())) {
                return true; // Tìm thấy quyền kế thừa hợp lệ tại cấp hiện tại!
            }
            current = current.getParent(); // Leo ngược lên thư mục cha
        }

        return false;
    }

    /**
     * Kiểm tra quyền quản lý / thay đổi chủ sở hữu thư mục.
     * Chỉ người có quyền cao hơn mới được gán/chuyển chủ sở hữu:
     * - Admin
     * - Chủ sở hữu hiện tại của folder này
     * - Chủ sở hữu của một trong các folder cha (ancestor folders)
     */
    @Transactional(readOnly = true)
    public boolean canManageOwner(User user, Folder folder) {
        if (user == null || folder == null) return false;
        if (user.getRole() == UserRole.ADMIN) return true;

        // Trưởng bộ phận quản lý thư mục bộ phận của mình
        if (folder.getDefaultDepartment() != null && user.getRole() == UserRole.MANAGER
                && user.getDepartment() != null
                && folder.getDefaultDepartment().getId().equals(user.getDepartment().getId())) {
            return true;
        }

        // 1. Chủ sở hữu hiện tại của folder (trừ thư mục gốc bộ phận)
        boolean isDepartmentRoot = folder.getParent() == null && folder.getDefaultDepartment() != null;
        if (!isDepartmentRoot && isFolderOwnerOrCreator(folder, user.getId())) {
            return true;
        }

        // 2. Chủ sở hữu của một trong các folder cha (ancestor folders)
        Folder parent = folder.getParent();
        while (parent != null) {
            if (isFolderOwnerOrCreator(parent, user.getId())) {
                return true;
            }
            parent = parent.getParent();
        }

        return false;
    }

    /**
     * Xác định chủ sở hữu thực tế của thư mục (có kế thừa từ thư mục cha nếu thư mục con chưa cấu hình riêng):
     * 1. Nếu thư mục (hoặc cha gần nhất) đã được chỉ định owner tường minh -> dùng owner đó.
     * 2. Nếu thư mục (hoặc cha gần nhất) thuộc một bộ phận -> lấy Trưởng bộ phận (UserRole.MANAGER) của bộ phận đó.
     * 3. Ngược lại -> fallback về createdBy.
     */
    @Transactional(readOnly = true)
    public User resolveEffectiveOwner(Folder folder) {
        return resolveEffectiveOwner(folder, null);
    }

    private User resolveEffectiveOwner(Folder folder, List<User> cachedUsers) {
        if (folder == null) return null;
        Folder curr = folder;
        Set<Long> visited = new HashSet<>();
        while (curr != null && visited.add(curr.getId())) {
            if (curr.getOwner() != null) {
                return curr.getOwner();
            }
            Long deptId = resolveDirectDepartmentId(curr);
            if (deptId != null) {
                User creator = curr.getCreatedBy();
                if (creator != null && creator.getRole() != UserRole.ADMIN) {
                    return creator;
                }
                final Long targetDeptId = deptId;
                List<User> usersToSearch = cachedUsers != null ? cachedUsers : userRepository.findAll();
                return usersToSearch.stream()
                        .filter(u -> u.getDepartment() != null
                                && targetDeptId.equals(u.getDepartment().getId())
                                && u.getRole() == UserRole.MANAGER)
                        .findFirst()
                        .orElse(null);
            }
            curr = curr.getParent();
        }
        return folder.getCreatedBy();
    }

    @Transactional(readOnly = true)
    public boolean hasExplicitOrInheritedOwner(Folder folder) {
        Folder curr = folder;
        Set<Long> visited = new HashSet<>();
        while (curr != null && visited.add(curr.getId())) {
            if (curr.getOwner() != null) {
                return true;
            }
            if (resolveDirectDepartmentId(curr) != null) {
                return false;
            }
            curr = curr.getParent();
        }
        return false;
    }

    private Long resolveDirectDepartmentId(Folder folder) {
        if (folder.getDefaultDepartment() != null) {
            return folder.getDefaultDepartment().getId();
        }
        List<FolderPermission> directPerms = folderPermissionRepository.findByFolderId(folder.getId());
        if (directPerms != null) {
            for (FolderPermission p : directPerms) {
                if (p.getSubjectType() == PermissionSubjectType.DEPARTMENT && p.getSubjectId() != null) {
                    return p.getSubjectId();
                }
            }
        }
        return null;
    }

    /**
     * Kiểm tra quyền chỉnh sửa / đổi tên / xóa thư mục (nghiêm ngặt hơn canUploadToFolder: không cấp mặc định cho mọi thành viên defaultDepartment).
     */
    /**
     * Chỉ Admin, chủ sở hữu/người tạo, trưởng bộ phận của thư mục mặc định,
     * hoặc (đối với thư mục con) người có quyền EDITOR mới được phép xóa thư mục.
     * Nhân viên thường không thể xóa thư mục gốc của người khác/bộ phận.
     */
    @Transactional(readOnly = true)
    public boolean canDeleteFolder(User user, Folder folder) {
        if (user == null || folder == null) return false;
        if (user.getRole() == UserRole.ADMIN) return true;
        if (isFolderOwnerOrCreator(folder, user.getId())) return true;
        if (folder.getDefaultDepartment() != null && user.getRole() == UserRole.MANAGER
                && user.getDepartment() != null
                && folder.getDefaultDepartment().getId().equals(user.getDepartment().getId())) {
            return true;
        }
        if (folder.getParent() != null) {
            return canModifyFolder(user, folder);
        }
        return false;
    }

    @Transactional(readOnly = true)
    public boolean canModifyFolder(User user, Folder folder) {
        if (user == null || folder == null) return false;
        if (user.getRole() == UserRole.ADMIN) return true;
        if (folder.getOwner() != null && folder.getOwner().getId().equals(user.getId())) return true;
        if (folder.getDefaultDepartment() != null && user.getRole() == UserRole.MANAGER
                && user.getDepartment() != null
                && folder.getDefaultDepartment().getId().equals(user.getDepartment().getId())) {
            return true;
        }

        Folder current = folder;
        while (current != null) {
            if (isFolderOwnerOrCreator(current, user.getId())) {
                return true;
            }
            List<FolderPermission> permissions = folderPermissionRepository.findByFolderId(current.getId());
            java.util.Optional<FolderPermission> userPerm = permissions.stream()
                    .filter(p -> p.getSubjectType() == PermissionSubjectType.USER && user.getId().equals(p.getSubjectId()))
                    .findFirst();
            if (userPerm.isPresent()) {
                return userPerm.get().getLevel() == PermissionLevel.EDITOR;
            }
            if (user.getDepartment() != null) {
                java.util.Optional<FolderPermission> deptPerm = permissions.stream()
                        .filter(p -> p.getSubjectType() == PermissionSubjectType.DEPARTMENT && user.getDepartment().getId().equals(p.getSubjectId()))
                        .findFirst();
                if (deptPerm.isPresent()) {
                    return deptPerm.get().getLevel() == PermissionLevel.EDITOR;
                }
            }
            current = current.getParent();
        }
        return false;
    }

    /**
     * Kiểm tra xem người dùng có quyền Tải lên / Chuyển file vào Thư mục này không.
     * ADMIN, người tạo thư mục, phòng ban mặc định hoặc có quyền EDITOR (trực tiếp/kế thừa).
     */
    @Transactional(readOnly = true)
    public boolean canUploadToFolder(User user, Folder folder) {
        if (user == null || folder == null) return false;
        if (folder.getCompany() != null && user.getCompany() != null
                && !folder.getCompany().getId().equals(user.getCompany().getId())) {
            return false;
        }
        if (user.getRole() == UserRole.ADMIN) return true;

        // Chủ sở hữu thư mục luôn có quyền upload/chỉnh sửa
        if (isFolderOwnerOrCreator(folder, user.getId())) {
            return true;
        }

        Folder current = folder;
        Set<Long> visited = new HashSet<>();
        while (current != null && visited.add(current.getId())) {
            // Chủ sở hữu của thư mục hiện tại hoặc thư mục cha luôn có quyền upload/chỉnh sửa
            if (isFolderOwnerOrCreator(current, user.getId())) {
                return true;
            }

            List<FolderPermission> permissions = folderPermissionRepository.findByFolderId(current.getId());
            // 1. Quyền cấp riêng cho User luôn có độ ưu tiên cao nhất ghi đè phòng ban
            java.util.Optional<FolderPermission> userPerm = permissions.stream()
                    .filter(p -> p.getSubjectType() == PermissionSubjectType.USER && user.getId().equals(p.getSubjectId()))
                    .findFirst();

            if (userPerm.isPresent()) {
                PermissionLevel level = userPerm.get().getLevel();
                if (level == PermissionLevel.DENY) {
                    return false; // Bị chặn trực tiếp
                }
                if (level == PermissionLevel.EDITOR) {
                    return true; // Được cấp quyền sửa riêng
                }
                if (level == PermissionLevel.VIEWER) {
                    // Được chỉ định rõ ràng chỉ XEM -> Không lấy quyền EDITOR của phòng ban
                    return false;
                }
            }

            // 2. Nếu User không có cấu hình riêng, mới xét quyền của Phòng ban (DEPARTMENT)
            if (user.getDepartment() != null) {
                java.util.Optional<FolderPermission> deptPerm = permissions.stream()
                        .filter(p -> p.getSubjectType() == PermissionSubjectType.DEPARTMENT
                                && user.getDepartment().getId().equals(p.getSubjectId()))
                        .findFirst();
                if (deptPerm.isPresent()) {
                    return deptPerm.get().getLevel() == PermissionLevel.EDITOR;
                }
            }

            current = current.getParent();
        }

        // 3. Fallback: Phòng ban mặc định (chỉ khi KHÔNG đặt RESTRICTED) hoặc Toàn công ty (EDITOR)
        if (!"RESTRICTED".equalsIgnoreCase(folder.getAccessScope())
                && folder.getDefaultDepartment() != null && user.getDepartment() != null
                && folder.getDefaultDepartment().getId().equals(user.getDepartment().getId())) {
            return true;
        }
        if ("COMPANY_WIDE".equalsIgnoreCase(folder.getAccessScope())
                && folder.getGeneralRole() == PermissionLevel.EDITOR
                && (folder.getCompany() == null || user.getCompany() == null
                    || folder.getCompany().getId().equals(user.getCompany().getId()))) {
            return true;
        }

        return false;
    }

    /**
     * Kiểm tra quyền trực tiếp tại 1 thư mục cụ thể (xét theo User cá nhân hoặc Phòng ban trực thuộc)
     */
    @Transactional(readOnly = true)
    public boolean hasDirectPermission(User user, Long folderId) {
        if (user == null || folderId == null) return false;

        List<FolderPermission> permissions = folderPermissionRepository.findByFolderId(folderId);
        if (permissions.isEmpty()) {
            return false;
        }

        // 1. Quyền cấp riêng cho User
        java.util.Optional<FolderPermission> userPerm = permissions.stream()
                .filter(p -> p.getSubjectType() == PermissionSubjectType.USER && user.getId().equals(p.getSubjectId()))
                .findFirst();

        if (userPerm.isPresent()) {
            return userPerm.get().getLevel() != PermissionLevel.DENY;
        }
    
        // 2. Nếu User không có cấu hình riêng, xét theo Phòng ban
        if (user.getDepartment() != null) {
            return permissions.stream().anyMatch(p ->
                    p.getSubjectType() == PermissionSubjectType.DEPARTMENT
                    && user.getDepartment().getId().equals(p.getSubjectId())
                    && p.getLevel() != PermissionLevel.DENY
            );
        }

        return false;
    }

    /**
     * Lấy toàn bộ quyền kế thừa từ tất cả các cấp thư mục cha (từ folder hiện tại leo lên root)
     */
    @Transactional(readOnly = true)
    public List<FolderPermission> getAllInheritedPermissions(Long folderId) {
        List<FolderPermission> all = new ArrayList<>();
        Folder current = folderRepository.findById(folderId).orElse(null);
        while (current != null) {
            all.addAll(folderPermissionRepository.findByFolderId(current.getId()));
            current = current.getParent();
        }
        return all;
    }

    /**
     * Lấy chuỗi đường dẫn thư mục đa cấp từ Gốc đến Thư mục hiện tại (phục vụ hiển thị Breadcrumb)
     * Ví dụ: ["Tài liệu công ty", "Phòng Kế toán", "Năm 2026", "Hợp đồng Q1"]
     */
    @Transactional(readOnly = true)
    public List<String> getFolderPathNames(Long folderId) {
        List<String> path = new ArrayList<>();
        Folder current = folderRepository.findById(folderId).orElse(null);
        while (current != null) {
            path.add(0, current.getName());
            current = current.getParent();
        }
        return path;
    }
}