"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Mail, Lock, Eye, EyeOff, Loader2 } from "lucide-react";
import authenticationService from "@/services/auth/authenticationService";
import { AuthRequest } from "@/models/auth/authRequest";
import { LoginResponse } from "@/models/auth/loginResponse";
import toast from "react-hot-toast";

export default function LoginPage() {
    const router = useRouter();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(true);
    const [loading, setLoading] = useState(false);
    const [isGoogleLoading, setIsGoogleLoading] = useState(false);

    useEffect(() => {
        // Tải Google Identity Services SDK chính thức
        const scriptId = "google-identity-services-script";
        if (document.getElementById(scriptId)) {
            return;
        }
        const script = document.createElement("script");
        script.id = scriptId;
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.onerror = () => console.warn("Google SDK cannot be loaded (blocked by network/adblocker).");
        document.body.appendChild(script);
    }, []);

    const resolveErrorMessage = async (err: any, fallback: string): Promise<string> => {
        try {
            if (err instanceof Response) {
                const json = await err.json().catch(() => null);
                if (json?.message) return json.message;
            } else if (err?.response?.data?.message) {
                return err.response.data.message;
            } else if (err?.message) {
                return err.message;
            } else if (typeof err === "string" && err.trim()) {
                return err;
            }
        } catch {
            // fallback
        }
        return fallback;
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (loading) return;
        setLoading(true);

        const authRequest: AuthRequest = {
            password: password.trim(),
            username: email.trim(),
            email: email.trim()
        };

        try {
            const response = await authenticationService.login(authRequest, rememberMe);
            toast.success("Đăng nhập thành công!");
            handleLoginSuccess(response);
        } catch (res: any) {
            let errorMsg = await resolveErrorMessage(res, "Tài khoản hoặc mật khẩu không chính xác.");

            // Chuẩn hóa câu thông báo lỗi thân thiện cho người dùng
            if (
                !errorMsg ||
                errorMsg === "Bad credentials" ||
                errorMsg.toLowerCase().includes("bad credential") ||
                errorMsg.toLowerCase().includes("invalid username") ||
                errorMsg.toLowerCase().includes("invalid password") ||
                errorMsg.toLowerCase().includes("unauthorized")
            ) {
                errorMsg = "Tài khoản hoặc mật khẩu không chính xác.";
            }

            toast.error(errorMsg);
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleSignInClick = () => {
        const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "328719666150-q2jcea6fk54u1q71soo2puql4lgvbs8i.apps.googleusercontent.com";
        if (!clientId) {
            toast.error("Google Client ID chưa được cấu hình trong biến môi trường (NEXT_PUBLIC_GOOGLE_CLIENT_ID).");
            return;
        }

        if (typeof window !== "undefined" && (window as any).google?.accounts?.oauth2) {
            try {
                const client = (window as any).google.accounts.oauth2.initTokenClient({
                    client_id: clientId,
                    scope: "openid email profile",
                    callback: async (tokenResponse: any) => {
                        if (tokenResponse?.access_token) {
                            setIsGoogleLoading(true);
                            try {
                                const response = await authenticationService.loginWithGoogle({
                                    accessToken: tokenResponse.access_token
                                });
                                toast.success("Đăng nhập với Google thành công!");
                                handleLoginSuccess(response);
                            } catch (error: any) {
                                console.error("Google login error:", error);
                                const errorMsg = await resolveErrorMessage(error, "Không thể xác thực tài khoản Google với hệ thống.");
                                toast.error(errorMsg, { duration: 6000 });
                            } finally {
                                setIsGoogleLoading(false);
                            }
                        } else if (tokenResponse?.error && tokenResponse.error !== "access_denied") {
                            toast.error("Đăng nhập Google thất bại: " + tokenResponse.error);
                        }
                    },
                });
                client.requestAccessToken({ prompt: "select_account" });
                return;
            } catch (err) {
                console.error("Failed to initialize Google token client", err);
            }
        }

        toast.error("Dịch vụ Google OAuth chưa sẵn sàng hoặc bị chặn bởi trình duyệt. Vui lòng thử lại hoặc đăng nhập bằng tài khoản.");
    };

    const handleLoginSuccess = (_res?: LoginResponse) => {
        if (_res?.accessToken) {
            // Token processed
        }
        router.push("/");
    };

    return (
        <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden bg-gradient-to-br from-slate-50 via-blue-50/40 to-indigo-50/50 px-4 py-12 font-sans select-none">
            {/* Subtle animated ambient background */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <motion.div
                    animate={{ x: [0, 30, 0], y: [0, -24, 0], scale: [1, 1.08, 1] }}
                    transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute -top-28 -left-24 h-96 w-96 rounded-full bg-blue-400/15 blur-3xl"
                />
                <motion.div
                    animate={{ x: [0, -28, 0], y: [0, 26, 0], scale: [1, 1.06, 1] }}
                    transition={{ duration: 16, repeat: Infinity, ease: "easeInOut", delay: 1.5 }}
                    className="absolute -bottom-32 -right-24 h-[26rem] w-[26rem] rounded-full bg-indigo-400/15 blur-3xl"
                />
            </div>

            <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 w-full max-w-[440px]"
            >
                {/* Main Card */}
                <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/70 p-8 sm:p-10 shadow-[0_12px_40px_-12px_rgba(15,23,42,0.12)]">
                    {/* Brand Header */}
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: 0.08 }}
                        className="text-center mb-7"
                    >
                        <h1 className="text-[24px] font-bold text-slate-900 tracking-tight">
                            Enterprise AI Assistant
                        </h1>
                    </motion.div>

                    {/* Standard Login Form */}
                    <motion.form
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: 0.14 }}
                        onSubmit={handleLogin}
                        className="space-y-4"
                    >
                        {/* Email field */}
                        <div>
                            <label className="block text-[13px] font-normal text-slate-600 mb-1.5">
                                Email
                            </label>
                            <div className="relative flex items-center">
                                <div className="absolute left-3.5 text-slate-400 pointer-events-none">
                                    <Mail className="w-5 h-5" />
                                </div>
                                <input
                                    type="text"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="cong.le@gmail.com"
                                    style={{ fontWeight: 400 }}
                                    className="w-full pl-11 pr-4 h-12 rounded-xl border border-slate-200 bg-white text-[14px] font-normal text-slate-700 placeholder:font-normal placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100/60 transition-all"
                                    required
                                />
                            </div>
                        </div>

                        {/* Password field */}
                        <div>
                            <label className="block text-[13px] font-normal text-slate-600 mb-1.5">
                                Mật khẩu
                            </label>
                            <div className="relative flex items-center">
                                <div className="absolute left-3.5 text-slate-400 pointer-events-none">
                                    <Lock className="w-5 h-5" />
                                </div>
                                <input
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    style={{ fontWeight: 400 }}
                                    className="w-full pl-11 pr-11 h-12 rounded-xl border border-slate-200 bg-white text-[14px] font-normal text-slate-700 placeholder:font-normal placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100/60 transition-all"
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3.5 text-slate-400 hover:text-slate-600 cursor-pointer transition-colors"
                                    tabIndex={-1}
                                >
                                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                </button>
                            </div>
                        </div>

                        {/* Remember me & Forgot password */}
                        <div className="flex items-center justify-between pt-1">
                            <label className="flex items-center gap-2.5 text-[13px] text-slate-800 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={rememberMe}
                                    onChange={(e) => setRememberMe(e.target.checked)}
                                    className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer accent-blue-600"
                                />
                                <span>Ghi nhớ đăng nhập</span>
                            </label>

                            <button
                                type="button"
                                onClick={() => toast("Vui lòng liên hệ Quản trị viên để khôi phục mật khẩu.", { icon: "ℹ️" })}
                                className="text-[13px] font-medium text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                            >
                                Quên mật khẩu?
                            </button>
                        </div>

                        {/* Submit Button */}
                        <motion.button
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.985 }}
                            type="submit"
                            disabled={loading}
                            className="w-full h-12 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white font-medium text-[15px] transition-colors flex items-center justify-center gap-2 shadow-sm hover:shadow cursor-pointer disabled:opacity-50 mt-3"
                        >
                            {loading ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                                <span>Đăng nhập</span>
                            )}
                        </motion.button>
                    </motion.form>

                    {/* Divider */}
                    <div className="relative my-6 text-center">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-slate-200" />
                        </div>
                        <span className="relative px-3 bg-white text-xs text-slate-400 font-normal">
                            hoặc
                        </span>
                    </div>

                    {/* Google SSO Button */}
                    <motion.button
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.985 }}
                        type="button"
                        onClick={handleGoogleSignInClick}
                        disabled={isGoogleLoading}
                        className="w-full flex items-center justify-center gap-3 h-12 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 transition-all text-[14px] font-medium text-slate-700 cursor-pointer shadow-2xs group disabled:opacity-60"
                    >
                        {isGoogleLoading ? (
                            <>
                                <Loader2 className="w-5 h-5 animate-spin text-[#1a73e8]" />
                                <span>Đang xác thực với Google...</span>
                            </>
                        ) : (
                            <>
                                {/* Standard Google 4-Color Logo SVG */}
                                <svg width="20" height="20" className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                                    <path
                                        fill="#4285F4"
                                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                    />
                                    <path
                                        fill="#34A853"
                                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                    />
                                    <path
                                        fill="#FBBC05"
                                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                                    />
                                    <path
                                        fill="#EA4335"
                                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                                    />
                                </svg>
                                <span>Đăng nhập với Google</span>
                            </>
                        )}
                    </motion.button>
                </div>
            </motion.div>
        </div>
    );
}
