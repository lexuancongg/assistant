import apiClient, { API_ROOT } from "@/utils/api/apiClientFixed";
import { extractApiError } from "@/utils/api/errorHelper";

export interface UserDto {
    id: number | string;
    name: string;
    email: string;
    role: string;
    status: string;
    avatarInitial: string;
    avatarUrl?: string;
    departmentName?: string;
    departmentId?: number | string;
}

export interface UserCreateDto {
    name: string;
    email: string;
    password: string;
    role: string;
}

export interface ChangePasswordDto {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
}

export interface UpdateProfileDto {
    name?: string;
    avatarUrl?: string;
}

class UserService {
    private baseUrl: string;

    constructor() {
        this.baseUrl = `${API_ROOT}/api/v1/users`;
    }

    public async getUsers(): Promise<UserDto[]> {
        const response = await apiClient.get(this.baseUrl);
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Không thể tải danh sách nhân viên");
    }

    public async createUser(data: UserCreateDto): Promise<UserDto> {
        const response = await apiClient.post(this.baseUrl, JSON.stringify(data));
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Tạo nhân viên thất bại");
    }

    public async updateUser(
        id: number | string,
        data: { name?: string; role?: string; departmentId?: number | string | null }
    ): Promise<UserDto> {
        const response = await apiClient.put(`${this.baseUrl}/${id}`, JSON.stringify(data));
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Cập nhật nhân viên thất bại");
    }

    public async resetPassword(id: number | string, newPassword: string): Promise<{ message: string }> {
        const response = await apiClient.post(
            `${this.baseUrl}/${id}/reset-password`,
            JSON.stringify({ newPassword })
        );
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Đặt lại mật khẩu thất bại");
    }

    public async updateStatus(id: number | string, status: string): Promise<UserDto> {
        const response = await apiClient.patch(`${this.baseUrl}/${id}/status`, JSON.stringify({ status }));
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Cập nhật trạng thái thất bại");
    }

    public async getProfile(): Promise<UserDto> {
        const response = await apiClient.get(`${this.baseUrl}/profile`);
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Không thể tải hồ sơ");
    }

    public async updateProfile(data: UpdateProfileDto): Promise<UserDto> {
        const response = await apiClient.put(`${this.baseUrl}/profile`, JSON.stringify(data));
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Cập nhật hồ sơ thất bại");
    }

    public async uploadAvatar(file: File): Promise<{ avatarUrl: string }> {
        const formData = new FormData();
        formData.append("file", file);
        const response = await apiClient.post(`${this.baseUrl}/profile/avatar`, formData);
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Tải ảnh đại diện thất bại");
    }

    public async changePassword(data: ChangePasswordDto): Promise<{ message: string }> {
        const response = await apiClient.post(`${this.baseUrl}/profile/change-password`, JSON.stringify(data));
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Đổi mật khẩu thất bại");
    }
}

export default new UserService();

