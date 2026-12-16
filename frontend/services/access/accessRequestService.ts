import apiClient, { API_ROOT } from "@/utils/api/apiClientFixed";
import { extractApiError } from "@/utils/api/errorHelper";

export interface AccessRequestCreateDto {
    folderId?: number | string;
    folderName?: string;
    fileId?: number | string;
    fileName?: string;
    reason: string;
    requestedLevel: 'VIEWER' | 'EDITOR';
}

export interface AccessRequestDto {
    id: number | string;
    folderId?: number | string;
    folderName?: string;
    fileId?: number | string;
    fileName?: string;
    requesterId?: number | string;
    requesterName: string;
    requesterEmail: string;
    requesterAvatar?: string;
    reason: string;
    requestedLevel: 'VIEWER' | 'EDITOR';
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    createdAt: string;
    respondedAt?: string;
}

class AccessRequestService {
    private baseUrl = `${API_ROOT}/api/v1/access-requests`;

    public async createRequest(payload: AccessRequestCreateDto): Promise<AccessRequestDto> {
        const response = await apiClient.post(this.baseUrl, payload);
        if (response.ok) {
            return await response.json();
        }
        let message = "Không thể gửi yêu cầu cấp quyền";
        try {
            const errData = await response.json();
            if (errData?.message) message = errData.message;
        } catch {
            // ignore
        }
        throw new Error(message);
    }

    public async checkPending(fileId?: number | string, folderId?: number | string): Promise<boolean> {
        try {
            const params = new URLSearchParams();
            if (fileId) params.append('fileId', String(fileId));
            if (folderId) params.append('folderId', String(folderId));
            const response = await apiClient.get(`${this.baseUrl}/check-pending?${params.toString()}`);
            if (response.ok) {
                const data = await response.json();
                return !!data.hasPending;
            }
        } catch {
            // ignore
        }
        return false;
    }

    public async getAllRequests(): Promise<AccessRequestDto[]> {
        const response = await apiClient.get(this.baseUrl);
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Không thể tải danh sách yêu cầu");
    }

    public async getMyRequests(): Promise<AccessRequestDto[]> {
        const response = await apiClient.get(`${this.baseUrl}/my`);
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Không thể tải yêu cầu của bạn");
    }

    public async getPendingRequests(): Promise<AccessRequestDto[]> {
        const response = await apiClient.get(`${this.baseUrl}/pending`);
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Không thể tải yêu cầu chờ duyệt");
    }

    public async getPendingCount(): Promise<number> {
        const response = await apiClient.get(`${this.baseUrl}/count`);
        if (response.ok) {
            const data = await response.json();
            return data.pendingCount || 0;
        }
        throw await extractApiError(response, "Không thể đếm yêu cầu chờ duyệt");
    }

    public async approveRequest(id: number | string): Promise<AccessRequestDto> {
        const response = await apiClient.put(`${this.baseUrl}/${id}/approve`, {});
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Không thể duyệt yêu cầu");
    }

    public async rejectRequest(id: number | string): Promise<AccessRequestDto> {
        const response = await apiClient.put(`${this.baseUrl}/${id}/reject`, {});
        if (response.ok) {
            return await response.json();
        }
        throw await extractApiError(response, "Không thể từ chối yêu cầu");
    }
}

export default new AccessRequestService();
