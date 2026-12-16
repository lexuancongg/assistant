'use client';
import { useState, useMemo, useEffect } from 'react';
import { X, Users, UserPlus, Trash2, Search, Check, AlertTriangle, Loader2, Pencil } from 'lucide-react';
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] px-4" onClick={() => !submitting && onClose()}>
            <div className="w-full max-w-md bg-white dark:bg-[#1E1F20] rounded-2xl shadow-2xl overflow-hidden border border-gray-100 dark:border-neutral-800" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-neutral-800">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                            <Users className="w-4 h-4" />
                        </div>
                        <h3 className="text-base font-semibold text-gray-900 dark:text-[#E3E3E3]">Tạo phòng ban mới</h3>
                    </div>
                    <button onClick={onClose} disabled={submitting} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 text-gray-400 hover:text-gray-600 dark:hover:text-neutral-200 transition">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
                    <div>
                        <label className="text-xs font-semibold text-gray-700 dark:text-neutral-300 uppercase tracking-wider block mb-1.5">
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
    const [submitting, setSubmitting] = useState(false);
    useEscapeClose(onClose, submitting);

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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] px-4" onClick={() => !submitting && onClose()}>
            <div className="w-full max-w-lg bg-white dark:bg-[#1E1F20] rounded-2xl shadow-2xl overflow-hidden border border-gray-100 dark:border-neutral-800 flex flex-col max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-neutral-800 shrink-0">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                            <UserPlus className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-base font-semibold text-gray-900 dark:text-[#E3E3E3]">Thêm thành viên</h3>
                            <p className="text-xs text-gray-400">Vào phòng ban <span className="font-medium text-gray-700 dark:text-neutral-200">{departmentName}</span></p>
                        </div>
                    </div>
                    <button onClick={onClose} disabled={submitting} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 text-gray-400 hover:text-gray-600 dark:hover:text-neutral-200 transition">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
                    <div className="p-6 flex flex-col gap-4 flex-1 overflow-hidden">
                        {/* Search Input */}
                        <div className="relative">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Tìm theo tên hoặc email người dùng..."
                                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-[#282A2C] text-gray-900 dark:text-[#E3E3E3] text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/40 transition"
                            />
                        </div>

                        {/* Role Selection */}
                        <div className="flex items-center justify-between bg-gray-50 dark:bg-[#282A2C] px-4 py-2.5 rounded-xl">
                            <span className="text-xs font-semibold text-gray-700 dark:text-neutral-300">Vai trò trong phòng ban:</span>
                            <select
                                value={selectedRole}
                                onChange={(e) => setSelectedRole(e.target.value as DepartmentRole)}
                                className="bg-white dark:bg-[#1E1F20] border border-gray-200 dark:border-neutral-700 rounded-lg text-xs font-medium px-3 py-1.5 text-gray-700 dark:text-neutral-200 outline-none focus:ring-1 focus:ring-blue-500"
                            >
                                <option value="Thành viên">Thành viên</option>
                                <option value="Quản lý">Quản lý</option>
                            </select>
                        </div>

                        {/* User List */}
                        <div className="flex-1 overflow-y-auto border border-gray-100 dark:border-neutral-800 rounded-xl divide-y divide-gray-50 dark:divide-neutral-800/60 min-h-[180px] max-h-[260px]">
                            {filteredUsers.map((u) => {
                                const isSelected = selectedUserId === u.id;
                                return (
                                    <div
                                        key={u.id}
                                        onClick={() => setSelectedUserId(u.id)}
                                        className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer transition ${
                                            isSelected ? 'bg-blue-50/80 dark:bg-blue-900/20' : 'hover:bg-gray-50 dark:hover:bg-neutral-800/50'
                                        }`}
                                    >
                                        <UserAvatar
                                            name={u.name}
                                            email={u.email}
                                            avatarUrl={u.avatarUrl}
                                            size="md"
                                        />
                                        <div className="flex-1 min-w-0">
                                            <p className={`text-sm font-medium truncate ${isSelected ? 'text-blue-900 dark:text-blue-300' : 'text-gray-900 dark:text-[#E3E3E3]'}`}>{u.name}</p>
                                            <p className="text-xs text-gray-400 truncate">{u.email}</p>
                                        </div>
                                        {isSelected && (
                                            <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                                                <Check className="w-3 h-3 stroke-[3]" />
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            {filteredUsers.length === 0 && (
                                <div className="p-8 text-center text-xs text-gray-400">
                                    {availableUsers.length === 0 ? 'Tất cả người dùng đã thuộc phòng ban này' : 'Không tìm thấy người dùng phù hợp'}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-gray-100 dark:border-neutral-800 shrink-0 bg-gray-50/50 dark:bg-[#1E1F20]">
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
                            disabled={!selectedUserId || submitting}
                            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm transition disabled:opacity-50"
                        >
                            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                            {submitting ? 'Đang thêm...' : 'Thêm vào phòng ban'}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] px-4" onClick={() => !submitting && onClose()}>
            <div className="w-full max-w-sm bg-white dark:bg-[#1E1F20] rounded-2xl shadow-2xl p-6 border border-gray-100 dark:border-neutral-800 flex flex-col items-center text-center" onClick={(e) => e.stopPropagation()}>
                <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-900/20 text-red-500 flex items-center justify-center mb-4">
                    <AlertTriangle className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-[#E3E3E3] mb-1">Xóa thành viên?</h3>
                <p className="text-xs text-gray-500 dark:text-neutral-400 mb-6 leading-relaxed">
                    Bạn có chắc chắn muốn xóa <span className="font-semibold text-gray-800 dark:text-neutral-200">{memberName}</span> khỏi phòng ban <span className="font-semibold text-gray-800 dark:text-neutral-200">{departmentName}</span>?
                </p>
                <div className="flex items-center gap-2.5 w-full">
                    <button
                        onClick={onClose}
                        disabled={submitting}
                        className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:bg-gray-50 dark:hover:bg-neutral-800 transition disabled:opacity-50"
                    >
                        Hủy
                    </button>
                    <button
                        onClick={handleConfirm}
                        disabled={submitting}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition shadow-sm disabled:opacity-50"
                    >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        {submitting ? 'Đang xóa...' : 'Xác nhận xóa'}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] px-4" onClick={() => !submitting && onClose()}>
            <div className="w-full max-w-md bg-white dark:bg-[#1E1F20] rounded-2xl shadow-2xl overflow-hidden border border-gray-100 dark:border-neutral-800" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-neutral-800">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                            <Pencil className="w-4 h-4" />
                        </div>
                        <h3 className="text-base font-semibold text-gray-900 dark:text-[#E3E3E3]">Đổi tên phòng ban</h3>
                    </div>
                    <button onClick={onClose} disabled={submitting} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 text-gray-400 hover:text-gray-600 dark:hover:text-neutral-200 transition">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
                    <div>
                        <label className="text-xs font-semibold text-gray-700 dark:text-neutral-300 uppercase tracking-wider block mb-1.5">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] px-4" onClick={() => !submitting && onClose()}>
            <div className="w-full max-w-md bg-white dark:bg-[#1E1F20] rounded-2xl shadow-2xl p-6 border border-gray-100 dark:border-neutral-800 flex flex-col items-center text-center" onClick={(e) => e.stopPropagation()}>
                <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-900/20 text-red-600 flex items-center justify-center mb-4">
                    <AlertTriangle className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-[#E3E3E3] mb-1.5">Xóa phòng ban</h3>
                <p className="text-xs text-gray-500 dark:text-neutral-400 mb-6 leading-relaxed">
                    Bạn có chắc chắn muốn xóa phòng ban <span className="font-semibold text-gray-800 dark:text-neutral-200">{department.name}</span>?
                    <br />
                    Các nhân viên trong phòng ban này sẽ được chuyển về trạng thái không thuộc phòng ban nào.
                </p>
                <div className="flex items-center gap-2.5 w-full">
                    <button
                        onClick={onClose}
                        disabled={submitting}
                        className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm font-medium text-gray-700 dark:text-neutral-300 hover:bg-gray-50 dark:hover:bg-neutral-800 transition disabled:opacity-50 cursor-pointer"
                    >
                        Hủy
                    </button>
                    <button
                        onClick={handleConfirm}
                        disabled={submitting}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        {submitting ? 'Đang xóa...' : 'Xác nhận xóa'}
                    </button>
                </div>
            </div>
        </div>
    );
}
