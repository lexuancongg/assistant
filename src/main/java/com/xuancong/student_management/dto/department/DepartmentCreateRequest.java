package com.xuancong.student_management.dto.department;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DepartmentCreateRequest(
        @NotBlank(message = "Tên phòng ban không được để trống")
        @Size(max = 100, message = "Tên phòng ban tối đa 100 ký tự")
        String name
) {}
