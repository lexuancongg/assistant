import { LoginResponse } from "@/models/auth/loginResponse";
import { AuthRequest } from "@/models/auth/authRequest";
    import apiClient, { API_ROOT } from "@/utils/api/apiClientFixed";
import { extractApiError } from "@/utils/api/errorHelper";
import { AuthStateResponse } from "@/models/auth/AuthStateResponse";

class AuthenticationService{
    private baseUrl:string
    constructor() {
        // backend auth endpoints
        this.baseUrl = `${API_ROOT}/api/v1/auth`;
    }

    private persistAuthSession(json: any, rememberMe: boolean = true, fallbackAvatarUrl: string = ''): void {
        try {
            if (typeof window === 'undefined') return;
            const tokenStorage = rememberMe ? window.localStorage : window.sessionStorage;
            const staleStorage = rememberMe ? window.sessionStorage : window.localStorage;

            staleStorage.removeItem('accessToken');
            staleStorage.removeItem('refreshToken');
            staleStorage.removeItem('authUsername');

            if (json.accessToken) tokenStorage.setItem('accessToken', json.accessToken);
            if (json.refreshToken) tokenStorage.setItem('refreshToken', json.refreshToken);
            tokenStorage.setItem('authUsername', json.name || json.email || json.username || '');

            window.localStorage.setItem('user', JSON.stringify({
                id: json.userId || json.id,
                name: json.name || json.username || json.email?.split('@')[0] || 'User',
                email: json.email || '',
                role: json.role ? json.role.replace('ROLE_', '') : 'USER',
                avatarUrl: json.avatarUrl || fallbackAvatarUrl || '',
            }));
            window.dispatchEvent(new Event('user-profile-updated'));
        } catch (e) {
            console.warn('Cannot access web storage', e);
        }
    }

    public async login(authRequest: AuthRequest, rememberMe: boolean = true): Promise<LoginResponse> {
        const response = await apiClient.post(`${this.baseUrl}/login`, JSON.stringify(authRequest));
        if (response.ok) {
            const json = await response.json();
            this.persistAuthSession(json, rememberMe);
            return json;
        }
        throw await extractApiError(response, "Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin tài khoản.");
    }

    public async loginWithGoogle(
        data: string | { idToken?: string; accessToken?: string; email?: string; name?: string; avatarUrl?: string },
        name?: string,
        avatarUrl?: string
    ): Promise<LoginResponse> {
        const payload = typeof data === "string" ? { email: data, name, avatarUrl } : data;
        const response = await apiClient.post(`${this.baseUrl}/google-login`, JSON.stringify(payload));
        if (response.ok) {
            const json = await response.json();
            this.persistAuthSession(json, true, avatarUrl || '');
            return json;
        }
        throw await extractApiError(response, "Đăng nhập Google thất bại.");
    }

    public async register(request: { username: string; password: string; email?: string }): Promise<LoginResponse> {
        const response = await apiClient.post(`${this.baseUrl}/register`, JSON.stringify(request));
        if (response.ok || response.status === 201) {
            const json = await response.json().catch(() => null);
            // register returns AuthResponse without tokens; do not store tokens automatically
            return json;
        }
        throw await extractApiError(response, "Đăng ký tài khoản thất bại.");
    }

    public  async checkAuthenticated():Promise<AuthStateResponse>{
        const response = await apiClient.get(`${this.baseUrl}/me`);
        if(response.ok){
            return await response.json();
        }
        throw response;

    }

    public async logout(): Promise<void>{
        // attempt server-side logout to remove refresh tokens
        try{
            await apiClient.post(`${this.baseUrl}/logout`);
        }catch(e){
            // ignore network errors - still clear local state
            console.warn('Server logout failed', e);
        }

        try{
            if(typeof window !== 'undefined'){
                for (const storage of [window.localStorage, window.sessionStorage]) {
                    storage.removeItem('accessToken');
                    storage.removeItem('refreshToken');
                    storage.removeItem('authUsername');
                    storage.removeItem('user');
                }
                window.localStorage.removeItem('gemini_drive_active_session_id');
                window.localStorage.removeItem('gemini_drive_chat_sessions_v2');
            }
        }catch(e){
            console.warn('Cannot clear storage', e);
        }
    }

}

export default new AuthenticationService();