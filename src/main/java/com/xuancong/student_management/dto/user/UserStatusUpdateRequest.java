package com.xuancong.student_management.dto.user;

import jakarta.validation.constraints.NotBlank;

public record UserStatusUpdateRequest(
        @NotBlank(message = "Trạng thái không được để trống")
        String status
) {}
