package com.xuancong.student_management.controller;

import com.xuancong.student_management.dto.department.DepartmentAddMemberRequest;
import com.xuancong.student_management.dto.department.DepartmentCreateRequest;
import com.xuancong.student_management.dto.department.DepartmentResponse;
import com.xuancong.student_management.dto.department.DepartmentUpdateMemberRoleRequest;
import com.xuancong.student_management.service.DepartmentManagementService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/departments")
@RequiredArgsConstructor
public class DepartmentController {

    private final DepartmentManagementService departmentManagementService;

    @GetMapping
    public ResponseEntity<List<DepartmentResponse>> getAll() {
        return ResponseEntity.ok(departmentManagementService.getAll());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DepartmentResponse> create(@Valid @RequestBody DepartmentCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(departmentManagementService.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DepartmentResponse> updateName(
            @PathVariable Long id,
            @Valid @RequestBody DepartmentCreateRequest request
    ) {
        return ResponseEntity.ok(departmentManagementService.updateName(id, request.name()));
    }

    @PostMapping("/{id}/members")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DepartmentResponse> addMember(
            @PathVariable Long id,
            @RequestBody DepartmentAddMemberRequest request
    ) {
        return ResponseEntity.ok(departmentManagementService.addMember(id, request));
    }

    @PutMapping("/{deptId}/members/{userId}/role")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DepartmentResponse> updateMemberRole(
            @PathVariable Long deptId,
            @PathVariable Long userId,
            @RequestBody DepartmentUpdateMemberRoleRequest request
    ) {
        return ResponseEntity.ok(departmentManagementService.updateMemberRole(deptId, userId, request.role()));
    }

    @DeleteMapping("/{deptId}/members/{userId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> removeMember(
            @PathVariable Long deptId,
            @PathVariable Long userId
    ) {
        departmentManagementService.removeMember(deptId, userId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteDepartment(@PathVariable Long id) {
        departmentManagementService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
