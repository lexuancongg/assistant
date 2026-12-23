export interface OverviewRequestDto {
    fileId?: string | number;
    folderId?: string | number;
    fileIds?: Array<string | number>;
    folderIds?: Array<string | number>;
    documentId?: string | number;
    sourceName?: string;
}

export interface OverviewResponseDto {
    summary: string;
    suggestedQuestions: string[];
}

import apiClient, { API_ROOT } from "@/utils/api/apiClientFixed";

export interface ChatSessionSummaryDto {
    id?: number | string;
    sessionId: number | string;
    title: string;
    assistantPersona?: string;
    favorite?: boolean;
    documentId?: number | string;
    documentName?: string;
    messageCount?: number;
    createdAt?: string;
}

export interface SourceCitationDto {
    documentId?: number | string;
    fileName?: string;
    fileType?: string;
    chunkId?: string;
    chunkIndex?: number;
    pageLabel?: string;
    content?: string;
    score?: number;
}

export interface ChatMessageDto {
    id?: number | string;
    messageId?: number | string;
    role: 'USER' | 'ASSISTANT' | 'user' | 'assistant';
    content: string;
    intent?: string;
    mode?: string;
    groundednessScore?: number;
    reasoningTrace?: Array<{
        agentName?: string;
        step?: string;
        action?: string;
        outputSummary?: string;
        details?: string;
        status?: string;
    }>;
    sources?: SourceCitationDto[];
    latencyMs?: number;
    feedback?: 'UP' | 'DOWN' | null;
}

export interface ChatSessionDetailDto {
    session: string | number;
    messages: ChatMessageDto[];
}

export interface AgentTraceStepDto {
    step: string;
    action: string;
    details: string;
    status?: string;
    durationMs?: number;
}

export interface ChatAskRequest {
    sessionId?: string | number;
    fileId?: number | string;
    folderId?: number | string;
    fileIds?: Array<number | string>;
    folderIds?: Array<number | string>;
    documentId?: number | string;
    question: string;
    persona?: string;
    history?: Array<{
        role: string;
        content: string;
    }>;
    mode?: string;
    modelProvider?: string;
}

export interface ChatAskResponse {
    id?: number | string;
    sessionId: number | string;
    messageId?: number | string;
    answer: string;
    sources?: any[];
    reasoningTrace?: AgentTraceStepDto[];
    groundednessScore?: number;
    intent?: string;
    mode?: string;
}



class ChatService {
    private managementUrl: string;

    constructor() {
        this.managementUrl = `${API_ROOT}/api/v1/chat-sessions`;
    }

    public async getChatSession(sessionId: number | string): Promise<ChatSessionDetailDto> {
        const response = await apiClient.get(`${this.managementUrl}/${sessionId}`);
        if (response.ok) {
            return await response.json();
        }
        throw response;
    }

    public async listSessions(favorite?: boolean): Promise<ChatSessionSummaryDto[]> {
        const qs = favorite === undefined ? '' : `?favorite=${favorite}`;
        const response = await apiClient.get(`${this.managementUrl}${qs}`);
        if (response.ok) return await response.json();
        throw response;
    }

    public async getOverview(request: OverviewRequestDto): Promise<OverviewResponseDto> {
        const response = await apiClient.post(`${this.managementUrl}/overview`, JSON.stringify(request));
        if (response.ok) {
            return await response.json();
        }
        throw response;
    }

    public async ask(chatRequest: ChatAskRequest): Promise<ChatAskResponse> {
        const response = await apiClient.post(`${this.managementUrl}/ask`, JSON.stringify(chatRequest));
        if (response.ok) {
            return await response.json();
        }
        throw response;
    }



    public async deleteSession(sessionId: number | string): Promise<void> {
        const response = await apiClient.delete(`${this.managementUrl}/${sessionId}`);
        if (response.ok) return;
        throw response;
    }

    public async submitFeedback(messageId: number | string, feedback: 'UP' | 'DOWN'): Promise<void> {
        const response = await apiClient.post(
            `${this.managementUrl}/messages/${messageId}/feedback`,
            JSON.stringify({ feedback })
        );
        if (response.ok) return;
        throw response;
    }
}

export default new ChatService();