package com.xuancong.student_management.dto.department;

import java.util.UUID;

public record DepartmentMemberResponse(
        Long userId,
        String name,
        String email,
        String role,   // "Quản trị viên" | "Quản lý" | "Thành viên"
        String avatarUrl,
        String status
) {
    public DepartmentMemberResponse(Long userId, String name, String email, String role) {
        this(userId, name, email, role, null, "ACTIVE");
    }

    public DepartmentMemberResponse(Long userId, String name, String email, String role, String avatarUrl) {
        this(userId, name, email, role, avatarUrl, "ACTIVE");
    }
}
