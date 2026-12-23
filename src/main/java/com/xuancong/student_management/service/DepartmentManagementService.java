package com.xuancong.student_management.service;

import com.xuancong.student_management.dto.department.*;
import com.xuancong.student_management.entity.Company;
import com.xuancong.student_management.entity.Department;
import com.xuancong.student_management.entity.User;
import com.xuancong.student_management.entity.enums.PermissionSubjectType;
import com.xuancong.student_management.entity.enums.UserRole;
import com.xuancong.student_management.repository.DepartmentRepository;
import com.xuancong.student_management.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class    DepartmentManagementService {

    private static final Long DEFAULT_COMPANY_ID = 1L;

    private final DepartmentRepository departmentRepository;
    private final UserRepository userRepository;

    @PersistenceContext
    private EntityManager entityManager;

    private Long resolveCurrentCompanyId() {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !(auth instanceof org.springframework.security.authentication.AnonymousAuthenticationToken)) {
            User currentUser = userRepository.findByEmail(auth.getName()).orElse(null);
            if (currentUser != null && currentUser.getCompany() != null) {
                return currentUser.getCompany().getId();
            }
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Không xác định được tổ chức của tài khoản hiện tại");
    }

    @Transactional(readOnly = true)
    public List<DepartmentResponse> getAll() {
        Long companyId = resolveCurrentCompanyId();
        List<Department> departments = departmentRepository.findByCompanyId(companyId);
        List<User> companyUsers = userRepository.findByCompanyId(companyId);
        return departments.stream()
                .map(dept -> toResponse(dept, companyUsers))
                .toList();
    }

    @Transactional
    public DepartmentResponse create(DepartmentCreateRequest request) {
        String trimmedName = request != null && request.name() != null ? request.name().trim() : "";
        if (trimmedName.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tên phòng ban không được để trống");
        }
        Long companyId = resolveCurrentCompanyId();
        if (departmentRepository.existsByCompanyIdAndNameIgnoreCase(companyId, trimmedName)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Tên phòng ban đã tồn tại");
        }

        Company company = entityManager.getReference(Company.class, companyId);
        Department dept = new Department();
        dept.setName(trimmedName);
        dept.setCompany(company);

        return toResponse(departmentRepository.save(dept), List.of());
    }

    @Transactional
    public DepartmentResponse addMember(Long deptId, DepartmentAddMemberRequest request) {
        Long companyId = resolveCurrentCompanyId();
        Department dept = requireDepartmentInCompany(deptId, companyId);
        User user = requireUserInCompany(request.userId(), companyId);

        user.setDepartment(dept);
        if (request.role() != null && !request.role().isBlank() && user.getRole() != UserRole.ADMIN) {
            user.setRole(parseDepartmentMemberRole(request.role()));
        }
        userRepository.save(user);

        List<User> members = userRepository.findByDepartmentId(deptId);
        return toResponse(dept, members);
    }

    @Transactional
    public DepartmentResponse updateMemberRole(Long deptId, Long userId, String roleStr) {
        Long companyId = resolveCurrentCompanyId();
        Department dept = requireDepartmentInCompany(deptId, companyId);
        User user = requireUserInCompany(userId, companyId);
        if (user.getDepartment() == null || !deptId.equals(user.getDepartment().getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nhân viên không thuộc phòng ban này");
        }
        if (user.getRole() == UserRole.ADMIN) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không thể thay đổi quyền hệ thống của Quản trị viên từ phòng ban");
        }
        user.setRole(parseDepartmentMemberRole(roleStr));
        userRepository.save(user);

        List<User> members = userRepository.findByDepartmentId(deptId);
        return toResponse(dept, members);
    }

    private UserRole parseDepartmentMemberRole(String roleStr) {
        if (roleStr == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role is required");
        }
        return switch (roleStr.trim()) {
            case "MANAGER", "Quản lý", "Trưởng phòng" -> UserRole.MANAGER;
            case "USER", "Thành viên" -> UserRole.USER;
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vai trò phòng ban chỉ hỗ trợ Thành viên hoặc Quản lý");
        };
    }

    @Transactional
    public void removeMember(Long deptId, Long userId) {
        Long companyId = resolveCurrentCompanyId();
        requireDepartmentInCompany(deptId, companyId);
        User user = requireUserInCompany(userId, companyId);
        if (user.getDepartment() == null || !deptId.equals(user.getDepartment().getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nhân viên không thuộc phòng ban này");
        }
        user.setDepartment(null);
        if (user.getRole() == UserRole.MANAGER) {
            user.setRole(UserRole.USER);
        }
        userRepository.save(user);
    }

    @Transactional
    public DepartmentResponse updateName(Long deptId, String newName) {
        String trimmedName = newName != null ? newName.trim() : "";
        if (trimmedName.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tên phòng ban không được để trống");
        }
        Long companyId = resolveCurrentCompanyId();
        Department dept = requireDepartmentInCompany(deptId, companyId);
        if (departmentRepository.existsByCompanyIdAndNameIgnoreCaseAndIdNot(companyId, trimmedName, deptId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Tên phòng ban đã tồn tại");
        }
        dept.setName(trimmedName);
        departmentRepository.save(dept);

        // Đồng bộ tên thư mục gốc gắn phòng ban (nếu có)
        entityManager.createQuery("UPDATE Folder f SET f.name = :newName WHERE f.defaultDepartment.id = :deptId AND f.parent IS NULL")
                .setParameter("newName", trimmedName)
                .setParameter("deptId", deptId)
                .executeUpdate();

        List<User> members = userRepository.findByDepartmentId(deptId);
        return toResponse(dept, members);
    }

    @Transactional
    public void delete(Long deptId) {
        Long companyId = resolveCurrentCompanyId();
        Department dept = requireDepartmentInCompany(deptId, companyId);

        entityManager.createQuery("DELETE FROM FolderPermission fp WHERE fp.subjectType = :subjectType AND fp.subjectId = :deptId")
                .setParameter("subjectType", PermissionSubjectType.DEPARTMENT)
                .setParameter("deptId", deptId)
                .executeUpdate();
        entityManager.createQuery("DELETE FROM FilePermission fp WHERE fp.subjectType = :subjectType AND fp.subjectId = :deptId")
                .setParameter("subjectType", PermissionSubjectType.DEPARTMENT)
                .setParameter("deptId", deptId)
                .executeUpdate();

        entityManager.createQuery("UPDATE FileItem f SET f.ownerDepartment = null WHERE f.ownerDepartment.id = :deptId")
                .setParameter("deptId", deptId)
                .executeUpdate();
        entityManager.createQuery("UPDATE Folder f SET f.defaultDepartment = null WHERE f.defaultDepartment.id = :deptId")
                .setParameter("deptId", deptId)
                .executeUpdate();

        entityManager.createQuery("UPDATE User u SET u.role = :userRole WHERE u.department.id = :deptId AND u.role = :managerRole")
                .setParameter("userRole", UserRole.USER)
                .setParameter("managerRole", UserRole.MANAGER)
                .setParameter("deptId", deptId)
                .executeUpdate();
        entityManager.createQuery("UPDATE User u SET u.department = null WHERE u.department.id = :deptId")
                .setParameter("deptId", deptId)
                .executeUpdate();

        departmentRepository.delete(dept);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private Department requireDepartmentInCompany(Long deptId, Long companyId) {
        Department dept = departmentRepository.findById(deptId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy phòng ban"));
        if (dept.getCompany() != null && !companyId.equals(dept.getCompany().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Không có quyền thao tác với phòng ban của công ty khác");
        }
        return dept;
    }

    private User requireUserInCompany(Long userId, Long companyId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy nhân viên"));
        if (user.getCompany() != null && !companyId.equals(user.getCompany().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Nhân viên không thuộc công ty hiện tại");
        }
        return user;
    }

    private DepartmentResponse toResponse(Department dept, List<User> allUsers) {
        List<DepartmentMemberResponse> members = allUsers.stream()
                .filter(u -> u.getDepartment() != null && dept.getId().equals(u.getDepartment().getId()))
                .map(u -> new DepartmentMemberResponse(
                        u.getId(),
                        u.getName(),
                        u.getEmail(),
                        u.getRole() != null && u.getRole().name().equals("ADMIN") ? "Quản trị viên" : (u.getRole() != null && u.getRole().name().equals("MANAGER") ? "Quản lý" : "Thành viên"),
                        u.getAvatarUrl(),
                        u.getStatus() != null ? u.getStatus().name() : "ACTIVE"
                ))
                .toList();
        return new DepartmentResponse(dept.getId(), dept.getName(), members);
    }
}
