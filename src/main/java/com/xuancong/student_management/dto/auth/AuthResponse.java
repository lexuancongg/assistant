package com.xuancong.student_management.dto.auth;

import java.util.UUID;

public record AuthResponse(
        Long id,
        String name,
        String email,
        String accessToken,
        String refreshToken,
        String role,
        String avatarUrl
) {
    public AuthResponse(Long id, String name, String email, String accessToken, String refreshToken, String role) {
        this(id, name, email, accessToken, refreshToken, role, null);
    }
}
