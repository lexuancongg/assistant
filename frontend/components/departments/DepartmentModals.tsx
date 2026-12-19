'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
import { X, Users, UserPlus, Trash2, Search, Check, AlertTriangle, Loader2, Pencil, ChevronDown } from 'lucide-react';
import { UserDto } from '@/services/user/userService';
import type { DepartmentRole } from '@/lib/types';
import UserAvatar from '@/components/common/UserAvatar';

function useEscapeClose(onClose: () => void, disabled = false) {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !disabled) {
                onClose();
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [onClose, disabled]);
}

// ── Modal Tạo phòng ban ──
interface CreateDepartmentModalProps {
    onClose: () => void;
    onCreate: (name: string) => Promise<void>;
}

export function CreateDepartmentModal({ onClose, onCreate }: CreateDepartmentModalProps) {
    const [name, setName] = useState('');
    const [submitting, setSubmitting] = useState(false);
    useEscapeClose(onClose, submitting);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim() || submitting) return;
        setSubmitting(true);
        try {
            await onCreate(name.trim());
            onClose();
        } catch {
            // Error toast handled by parent
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] px-4" onClick={() => !submitting && onClose()}>
            <div className="w-full max-w-md bg-white dark:bg-[#1E1F20] rounded-2xl shadow-2xl overflow-hidden border border-gray-100 dark:border-neutral-800" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-neutral-800">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#F0F4F9] dark:bg-slate-800 text-[#444746] dark:text-slate-300 flex items-center justify-center">
                            <Users className="w-4 h-4" />
                        </div>
                        <h3 className="text-[16px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">Tạo phòng ban mới</h3>
                    </div>
                    <button onClick={onClose} disabled={submitting} className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-neutral-800 text-gray-400 hover:text-gray-600 dark:hover:text-neutral-200 transition cursor-pointer">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
                    <div>
                        <label className="text-[12.5px] font-normal text-[#444746] dark:text-neutral-300 block mb-1.5">
                            Tên phòng ban <span className="text-red-500">*</span>
                        </label>
                        <input
                            autoFocus
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Ví dụ: Phòng Kỹ thuật, Phòng Nhân sự..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-[#282A2C] text-gray-900 dark:text-[#E3E3E3] text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/40 transition"
                            required
                        />
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100 dark:border-neutral-800">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="px-4 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:bg-gray-50 dark:hover:bg-neutral-800 transition disabled:opacity-50"
                        >
                            Hủy
                        </button>
                        <button
                            type="submit"
                            disabled={!name.trim() || submitting}
                            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm transition disabled:opacity-50"
                        >
                            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                            {submitting ? 'Đang tạo...' : 'Tạo phòng ban'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ── Modal Thêm thành viên vào phòng ban ──
interface AddMemberModalProps {
    departmentName: string;
    existingMemberIds: (string | number)[];
    allUsers: UserDto[];
    onClose: () => void;
    onAdd: (userId: string | number, role: DepartmentRole) => Promise<void>;
}

export function AddMemberModal({
    departmentName,
    existingMemberIds,
    allUsers,
    onClose,
    onAdd
}: AddMemberModalProps) {
    const [search, setSearch] = useState('');
    const [selectedUserId, setSelectedUserId] = useState<string | number>('');
    const [selectedRole, setSelectedRole] = useState<DepartmentRole>('Thành viên');
    const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
    const roleDropdownRef = useRef<HTMLDivElement>(null);
    const [submitting, setSubmitting] = useState(false);
    useEscapeClose(onClose, submitting);

    useEffect(() => {
        if (!roleDropdownOpen) return;
        const onDown = (e: MouseEvent) => {
            if (roleDropdownRef.current && !roleDropdownRef.current.contains(e.target as Node)) {
                setRoleDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', onDown);
        return () => document.removeEventListener('mousedown', onDown);
    }, [roleDropdownOpen]);

    const availableUsers = useMemo(() => {
        const existingSet = new Set(existingMemberIds.map(String));
        return allUsers.filter(u => !existingSet.has(String(u.id)));
    }, [allUsers, existingMemberIds]);

    const filteredUsers = useMemo(() => {
        if (!search.trim()) return availableUsers;
        const q = search.toLowerCase().trim();
        return availableUsers.filter(u =>
            (u.name && u.name.toLowerCase().includes(q)) ||
            (u.email && u.email.toLowerCase().includes(q))
        );
    }, [availableUsers, search]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUserId || submitting) return;
        setSubmitting(true);
        try {
            await onAdd(selectedUserId, selectedRole);
            onClose();
        } catch {
            // Error toast handled by parent
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 animate-in fade-in duration-150" onClick={() => !submitting && onClose()}>
            <div className="w-full max-w-xl bg-white dark:bg-[#1E1F20] rounded-3xl shadow-2xl overflow-hidden border border-[#E0E2E0] dark:border-neutral-800 flex flex-col max-h-[88vh]" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-6 pt-5 pb-2 shrink-0">
                    <div>
                        <h3 className="text-[20px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">Thêm thành viên</h3>
                        <p className="text-[12.5px] text-[#747775] mt-0.5">Phòng ban {departmentName}</p>
                    </div>
                    <button onClick={onClose} disabled={submitting} className="p-1.5 rounded-full hover:bg-[#F0F4F9] dark:hover:bg-neutral-800 text-[#444746] dark:text-neutral-400 transition cursor-pointer">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
                    <div className="px-6 py-3 flex flex-col gap-3.5 flex-1 overflow-hidden">
                        {/* Search Input */}
                        <div className="relative">
                            <Search className="w-4 h-4 text-[#747775] absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Tìm theo tên hoặc email người dùng..."
                                className="w-full pl-10 pr-4 py-2.5 rounded-full border border-[#DADCE0] dark:border-neutral-700 bg-[#F8FAFD] dark:bg-[#282A2C] text-[#1F1F1F] dark:text-[#E3E3E3] text-[13.5px] outline-none focus:bg-white focus:border-[#0B57D0] transition"
                            />
                        </div>

                        {/* Role Selection */}
                        <div className="flex items-center justify-between bg-[#F8FAFD] dark:bg-[#282A2C] px-4 py-2.5 rounded-2xl border border-[#E0E2E0]/80 dark:border-neutral-700">
                            <span className="text-[13px] font-normal text-[#444746] dark:text-neutral-300">Vai trò trong phòng ban:</span>
                            <div className="relative" ref={roleDropdownRef}>
                                <button
                                    type="button"
                                    onClick={() => setRoleDropdownOpen((prev) => !prev)}
                                    className="h-8 px-3.5 rounded-full bg-white dark:bg-[#1E1F20] border border-[#DADCE0] dark:border-neutral-700 text-[13px] font-normal text-[#1F1F1F] dark:text-neutral-200 inline-flex items-center gap-2 hover:bg-[#F0F4F9] dark:hover:bg-neutral-800 transition cursor-pointer"
                                >
                                    <span>{selectedRole}</span>
                                    <ChevronDown className={`w-3.5 h-3.5 text-[#747775] transition-transform ${roleDropdownOpen ? 'rotate-180' : ''}`} />
                                </button>
                                {roleDropdownOpen && (
                                    <div className="absolute right-0 mt-1.5 w-44 bg-white dark:bg-[#282A2C] rounded-2xl shadow-xl border border-gray-200 dark:border-slate-800 py-1.5 z-50">
                                        {(['Thành viên', 'Quản lý'] as DepartmentRole[]).map((roleOpt) => (
                                            <button
                                                key={roleOpt}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedRole(roleOpt);
                                                    setRoleDropdownOpen(false);
                                                }}
                                                className={`w-full px-3.5 py-2 text-left text-[13px] font-normal flex items-center justify-between transition cursor-pointer ${
                                                    selectedRole === roleOpt
                                                        ? 'bg-[#e8f0fe] text-[#0b57d0] dark:bg-sky-950/60 dark:text-sky-300'
                                                        : 'text-[#1F1F1F] dark:text-[#E3E3E3] hover:bg-[#F0F4F9] dark:hover:bg-neutral-700/60'
                                                }`}
                                            >
                                                <span>{roleOpt}</span>
                                                {selectedRole === roleOpt && <Check className="w-3.5 h-3.5" />}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* User List */}
                        <div className="flex-1 overflow-y-auto border border-[#E0E2E0] dark:border-neutral-800 rounded-2xl divide-y divide-[#F0F0F0] dark:divide-neutral-800/60 min-h-[260px] max-h-[360px]">
                            {filteredUsers.map((u) => {
                                const isSelected = selectedUserId === u.id;
                                return (
                                    <div
                                        key={u.id}
                                        onClick={() => setSelectedUserId(u.id)}
                                        className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition ${
                                            isSelected ? 'bg-[#EDF2FA] dark:bg-blue-900/20' : 'hover:bg-[#F8FAFD] dark:hover:bg-neutral-800/50'
                                        }`}
                                    >
                                        <UserAvatar
                                            name={u.name}
                                            email={u.email}
                                            avatarUrl={u.avatarUrl}
                                            size="md"
                                        />
                                        <div className="flex-1 min-w-0">
                                            <p className={`text-[13.5px] font-normal truncate ${isSelected ? 'text-[#0B57D0] dark:text-blue-300' : 'text-[#1F1F1F] dark:text-[#E3E3E3]'}`}>{u.name}</p>
                                            <p className="text-[12px] text-[#747775] truncate">{u.email}</p>
                                        </div>
                                        {isSelected && (
                                            <Check className="w-4 h-4 text-[#0B57D0] shrink-0" />
                                        )}
                                    </div>
                                );
                            })}
                            {filteredUsers.length === 0 && (
                                <div className="p-10 text-center text-[13px] text-[#747775]">
                                    {availableUsers.length === 0 ? 'Tất cả người dùng đã thuộc phòng ban này' : 'Không tìm thấy người dùng phù hợp'}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 px-6 py-4 shrink-0">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="px-4 py-2 rounded-full text-[13px] font-normal text-[#0B57D0] hover:bg-[#EDF2FA] transition disabled:opacity-50 cursor-pointer"
                        >
                            Hủy
                        </button>
                        <button
                            type="submit"
                            disabled={!selectedUserId || submitting}
                            className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[13px] font-normal transition disabled:opacity-50 cursor-pointer"
                        >
                            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                            {submitting ? 'Đang thêm...' : 'Thêm thành viên'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ── Modal Xác nhận Xóa thành viên ──
interface ConfirmDeleteMemberModalProps {
    memberName: string;
    departmentName: string;
    onClose: () => void;
    onConfirm: () => Promise<void>;
}

export function ConfirmDeleteMemberModal({
    memberName,
    departmentName,
    onClose,
    onConfirm
}: ConfirmDeleteMemberModalProps) {
    const [submitting, setSubmitting] = useState(false);
    useEscapeClose(onClose, submitting);

    const handleConfirm = async () => {
        if (submitting) return;
        setSubmitting(true);
        try {
            await onConfirm();
            onClose();
        } catch {
            // Error toast handled by parent
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[1px] px-4 animate-in fade-in duration-150" onClick={() => !submitting && onClose()}>
            <div className="w-full max-w-[400px] bg-white dark:bg-[#1E1F20] rounded-[24px] shadow-[0_8px_30px_rgba(0,0,0,0.18)] p-6 text-[#1F1F1F] dark:text-[#E3E3E3]" onClick={(e) => e.stopPropagation()}>
                <h3 className="text-[20px] font-normal leading-snug text-[#1F1F1F] dark:text-[#E3E3E3]">Xóa thành viên?</h3>
                <p className="text-[14px] text-[#444746] dark:text-neutral-400 mt-3 mb-6 leading-relaxed">
                    Xóa <span className="text-[#1F1F1F] dark:text-neutral-200">{memberName}</span> khỏi phòng ban {departmentName}?
                </p>
                <div className="flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        className="px-5 py-2 rounded-full text-[14px] font-normal text-[#0B57D0] dark:text-[#A8C7FA] hover:bg-[#0B57D0]/10 transition disabled:opacity-50 cursor-pointer"
                    >
                        Hủy
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirm}
                        disabled={submitting}
                        className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[14px] font-normal transition disabled:opacity-50 cursor-pointer"
                    >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        {submitting ? 'Đang xóa...' : 'Xóa'}
                    </button>
                </div>
            </div>
        </div>
    );
}

// ── Modal Đổi tên phòng ban ──
interface RenameDepartmentModalProps {
    department: { id: string | number; name: string };
    onClose: () => void;
    onRename: (newName: string) => Promise<void>;
}

export function RenameDepartmentModal({ department, onClose, onRename }: RenameDepartmentModalProps) {
    const [name, setName] = useState(department.name);
    const [submitting, setSubmitting] = useState(false);
    useEscapeClose(onClose, submitting);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = name.trim();
        if (!trimmed || submitting || trimmed === department.name) return;
        setSubmitting(true);
        try {
            await onRename(trimmed);
            onClose();
        } catch {
            // Error toast handled by parent
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] px-4" onClick={() => !submitting && onClose()}>
            <div className="w-full max-w-md bg-white dark:bg-[#1E1F20] rounded-2xl shadow-2xl overflow-hidden border border-gray-100 dark:border-neutral-800" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-neutral-800">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#F0F4F9] dark:bg-slate-800 text-[#444746] dark:text-slate-300 flex items-center justify-center">
                            <Pencil className="w-4 h-4" />
                        </div>
                        <h3 className="text-[16px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">Đổi tên phòng ban</h3>
                    </div>
                    <button onClick={onClose} disabled={submitting} className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-neutral-800 text-gray-400 hover:text-gray-600 dark:hover:text-neutral-200 transition cursor-pointer">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
                    <div>
                        <label className="text-[12.5px] font-normal text-[#444746] dark:text-neutral-300 block mb-1.5">
                            Tên phòng ban mới <span className="text-red-500">*</span>
                        </label>
                        <input
                            autoFocus
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Nhập tên phòng ban mới..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-[#282A2C] text-gray-900 dark:text-[#E3E3E3] text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/40 transition"
                            required
                        />
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100 dark:border-neutral-800">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="px-4 py-2 rounded-xl text-sm font-medium text-gray-600 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800 transition"
                        >
                            Hủy
                        </button>
                        <button
                            type="submit"
                            disabled={!name.trim() || submitting || name.trim() === department.name}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-xs transition cursor-pointer"
                        >
                            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                            Lưu thay đổi
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ── Modal Xác nhận Xóa phòng ban ──
interface ConfirmDeleteDepartmentModalProps {
    department: { id: string | number; name: string };
    onClose: () => void;
    onConfirm: () => Promise<void>;
}

export function ConfirmDeleteDepartmentModal({
    department,
    onClose,
    onConfirm,
}: ConfirmDeleteDepartmentModalProps) {
    const [submitting, setSubmitting] = useState(false);
    useEscapeClose(onClose, submitting);

    const handleConfirm = async () => {
        if (submitting) return;
        setSubmitting(true);
        try {
            await onConfirm();
            onClose();
        } catch {
            // Error toast handled by parent
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[1px] px-4 animate-in fade-in duration-150" onClick={() => !submitting && onClose()}>
            <div className="w-full max-w-[400px] bg-white dark:bg-[#1E1F20] rounded-[24px] shadow-[0_8px_30px_rgba(0,0,0,0.18)] p-6 text-[#1F1F1F] dark:text-[#E3E3E3]" onClick={(e) => e.stopPropagation()}>
                <h3 className="text-[20px] font-normal leading-snug text-[#1F1F1F] dark:text-[#E3E3E3]">Xóa phòng ban?</h3>
                <p className="text-[14px] text-[#444746] dark:text-neutral-400 mt-3 mb-6 leading-relaxed">
                    Xóa phòng ban <span className="text-[#1F1F1F] dark:text-neutral-200">{department.name}</span>? Các nhân viên trong phòng ban này sẽ được chuyển về trạng thái chưa phân bổ.
                </p>
                <div className="flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        className="px-5 py-2 rounded-full text-[14px] font-normal text-[#0B57D0] dark:text-[#A8C7FA] hover:bg-[#0B57D0]/10 transition disabled:opacity-50 cursor-pointer"
                    >
                        Hủy
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirm}
                        disabled={submitting}
                        className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[14px] font-normal transition disabled:opacity-50 cursor-pointer"
                    >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        {submitting ? 'Đang xóa...' : 'Xóa phòng ban'}
                    </button>
                </div>
            </div>
        </div>
    );
}
