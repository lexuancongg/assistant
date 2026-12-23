package com.xuancong.student_management.service;

import com.xuancong.student_management.dto.user.ChangePasswordRequest;
import com.xuancong.student_management.dto.user.UpdateProfileRequest;
import com.xuancong.student_management.dto.user.UserCreateRequest;
import com.xuancong.student_management.dto.user.UserResponse;
import com.xuancong.student_management.entity.Company;
import com.xuancong.student_management.entity.Department;
import com.xuancong.student_management.entity.User;
import com.xuancong.student_management.entity.enums.UserRole;
import com.xuancong.student_management.entity.enums.UserStatus;
import com.xuancong.student_management.repository.CompanyRepository;
import com.xuancong.student_management.repository.DepartmentRepository;
import com.xuancong.student_management.repository.RefreshTokenRepository;
import com.xuancong.student_management.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.Base64;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserManagementService {

    private static final long MAX_AVATAR_BYTES = 5L * 1024 * 1024;

    private final UserRepository userRepository;
    private final CompanyRepository companyRepository;
    private final DepartmentRepository departmentRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final S3FileService s3FileService;

    private Company resolveCurrentCompany() {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !(auth instanceof org.springframework.security.authentication.AnonymousAuthenticationToken)) {
            User currentUser = userRepository.findByEmail(auth.getName()).orElse(null);
            if (currentUser != null && currentUser.getCompany() != null) {
                return currentUser.getCompany();
            }
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Không xác định được công ty của người dùng hiện tại");
    }

    @Transactional(readOnly = true)
    public List<UserResponse> getAll() {
        Company company = resolveCurrentCompany();
        return userRepository.findByCompanyId(company.getId()).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public UserResponse create(UserCreateRequest request) {
        String email = request != null && request.email() != null ? request.email().trim().toLowerCase() : "";
        String name = request != null && request.name() != null ? request.name().trim() : "";
        String password = request != null && request.password() != null ? request.password() : "";

        if (name.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Họ và tên không được để trống");
        }
        if (email.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email không được để trống");
        }
        if (password.trim().length() < 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu phải có ít nhất 6 ký tự");
        }
        if (userRepository.findByEmail(email).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email đã tồn tại");
        }

        Company company = resolveCurrentCompany();

        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setCompany(company);
        user.setRole(parseRole(request.role()));
        user.setStatus(UserStatus.ACTIVE);

        return toResponse(userRepository.save(user));
    }

    @Transactional
    public UserResponse updateUser(Long id, java.util.Map<String, Object> body, User currentAdmin) {
        Company company = resolveCurrentCompany();
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy nhân viên"));

        if (company != null && (user.getCompany() == null || !company.getId().equals(user.getCompany().getId()))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Không có quyền thao tác với nhân viên của công ty khác");
        }

        if (body != null) {
            if (body.containsKey("name")) {
                String newName = body.get("name") != null ? String.valueOf(body.get("name")).trim() : "";
                if (newName.isEmpty()) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Họ và tên không được để trống");
                }
                user.setName(newName);
            }
            if (body.containsKey("role") && body.get("role") != null) {
                UserRole targetRole = parseRole(String.valueOf(body.get("role")));
                if (currentAdmin != null && id.equals(currentAdmin.getId()) && targetRole != UserRole.ADMIN) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không thể tự hạ quyền Quản trị viên của chính mình");
                }
                user.setRole(targetRole);
            }
            if (body.containsKey("departmentId")) {
                Object rawDept = body.get("departmentId");
                if (rawDept == null || String.valueOf(rawDept).trim().isEmpty()) {
                    user.setDepartment(null);
                } else {
                    Long deptId;
                    try {
                        deptId = Long.parseLong(String.valueOf(rawDept).trim());
                    } catch (NumberFormatException ex) {
                        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Phòng ban không hợp lệ");
                    }
                    Department dept = departmentRepository.findById(deptId)
                            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy phòng ban"));
                    if (company != null && dept.getCompany() != null && !company.getId().equals(dept.getCompany().getId())) {
                        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Phòng ban không thuộc công ty hiện tại");
                    }
                    user.setDepartment(dept);
                }
            }
        }

        return toResponse(userRepository.save(user));
    }

    @Transactional
    public void resetPassword(Long id, String newPassword) {
        Company company = resolveCurrentCompany();
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy nhân viên"));

        if (company != null && (user.getCompany() == null || !company.getId().equals(user.getCompany().getId()))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Không có quyền thao tác với nhân viên của công ty khác");
        }
        if (newPassword == null || newPassword.trim().length() < 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu mới phải có ít nhất 6 ký tự");
        }

        user.setPasswordHash(passwordEncoder.encode(newPassword.trim()));
        userRepository.save(user);
        refreshTokenRepository.deleteAllByUser(user);
    }

    @Transactional
    public UserResponse updateStatus(Long id, String status, User currentAdmin) {
        Company company = resolveCurrentCompany();
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy nhân viên"));

        if (company != null && (user.getCompany() == null || !company.getId().equals(user.getCompany().getId()))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Không có quyền thao tác với nhân viên của công ty khác");
        }

        UserStatus targetStatus = parseStatus(status);
        if (currentAdmin != null && id.equals(currentAdmin.getId()) && targetStatus == UserStatus.LOCKED) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không thể tự khóa tài khoản của chính mình");
        }

        user.setStatus(targetStatus);
        User saved = userRepository.save(user);

        if (targetStatus == UserStatus.LOCKED) {
            refreshTokenRepository.deleteAllByUser(saved);
        }

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public UserResponse getProfile(User currentUser) {
        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Người dùng không tồn tại"));
        return toResponse(user);
    }

    @Transactional
    public UserResponse updateProfile(User currentUser, UpdateProfileRequest request) {
        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Người dùng không tồn tại"));

        if (request.name() != null && !request.name().isBlank()) {
            user.setName(request.name().trim());
        }

        if (request.avatarUrl() != null) {
            String trimmedUrl = request.avatarUrl().trim();
            if (!trimmedUrl.isEmpty() && !isValidAvatarUrl(trimmedUrl)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Đường dẫn ảnh đại diện không hợp lệ");
            }
            user.setAvatarUrl(trimmedUrl);
        }

        return toResponse(userRepository.save(user));
    }

    @Transactional
    public String uploadAvatar(User currentUser, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tệp tải lên không được để trống");
        }
        String contentType = file.getContentType();
        if (contentType == null || !contentType.toLowerCase().startsWith("image/")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chỉ hỗ trợ tải lên tệp hình ảnh");
        }
        if (file.getSize() > MAX_AVATAR_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ảnh đại diện không được vượt quá 5MB");
        }

        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Người dùng không tồn tại"));

        String avatarUrl;
        try {
            avatarUrl = s3FileService.uploadFile(file);
        } catch (Exception e) {
            log.warn("S3 upload failed for avatar, fallback to base64 data URI: {}", e.getMessage());
            try {
                String base64 = Base64.getEncoder().encodeToString(file.getBytes());
                avatarUrl = "data:" + contentType + ";base64," + base64;
            } catch (IOException ioException) {
                throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Không thể đọc tệp hình ảnh");
            }
        }

        user.setAvatarUrl(avatarUrl);
        userRepository.save(user);
        return avatarUrl;
    }

    @Transactional
    public void changePassword(User currentUser, ChangePasswordRequest request) {
        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Người dùng không tồn tại"));

        if (request.currentPassword() == null || request.currentPassword().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vui lòng nhập mật khẩu hiện tại");
        }

        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu hiện tại không chính xác");
        }

        if (request.newPassword() == null || request.newPassword().trim().length() < 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu mới phải có ít nhất 6 ký tự");
        }

        if (!request.newPassword().equals(request.confirmPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu xác nhận không khớp với mật khẩu mới");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        User saved = userRepository.save(user);
        refreshTokenRepository.deleteAllByUser(saved);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private UserResponse toResponse(User u) {
        String initial = u.getName() != null && !u.getName().isEmpty()
                ? String.valueOf(u.getName().charAt(0)).toUpperCase()
                : "?";
        String departmentName = u.getDepartment() != null ? u.getDepartment().getName() : null;
        return new UserResponse(
                u.getId(),
                u.getName(),
                u.getEmail(),
                u.getRole() != null ? u.getRole().name() : "USER",
                u.getStatus() != null ? u.getStatus().name() : "ACTIVE",
                initial,
                u.getAvatarUrl(),
                departmentName
        );
    }

    private UserRole parseRole(String role) {
        if (role == null || role.isBlank()) return UserRole.USER;
        try {
            return UserRole.valueOf(role.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vai trò không hợp lệ: " + role);
        }
    }

    private UserStatus parseStatus(String status) {
        if (status == null || status.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Trạng thái không được để trống");
        }
        try {
            return UserStatus.valueOf(status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Trạng thái không hợp lệ: " + status);
        }
    }

    private boolean isValidAvatarUrl(String url) {
        String lower = url.toLowerCase();
        return lower.startsWith("http://")
                || lower.startsWith("https://")
                || lower.startsWith("/")
                || lower.startsWith("data:image/");
    }
}
