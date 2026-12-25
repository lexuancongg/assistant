'use client';
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Search, Plus, MoreHorizontal, X, Loader2, ChevronLeft, ChevronRight, ChevronDown, Check } from 'lucide-react';
import { usePageBreadcrumb } from '@/lib/breadcrumb-context';
import userService, { UserDto } from '@/services/user/userService';
import apiClient, { API_ROOT } from '@/utils/api/apiClientFixed';
import toast from 'react-hot-toast';
import UserAvatar from '@/components/common/UserAvatar';

const PAGE_SIZE = 10;

export default function UsersPage() {
    usePageBreadcrumb(['Bảo mật & Quản trị', 'Quản lý nhân viên']);
    const router = useRouter();
    const [authorized, setAuthorized] = useState<boolean | null>(null);
    const [currentUserEmail, setCurrentUserEmail] = useState<string>('');
    const [users, setUsers] = useState<UserDto[]>([]);
    const [query, setQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'MANAGER' | 'USER' | 'LOCKED'>('ALL');
    const [currentPage, setCurrentPage] = useState(1);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState('USER');
    const [roleMenuOpen, setRoleMenuOpen] = useState(false);
    const roleMenuRef = useRef<HTMLDivElement>(null);
    const [loading, setLoading] = useState(true);
    const [isCreating, setIsCreating] = useState(false);
    const [departments, setDepartments] = useState<Array<{ id: number | string; name: string }>>([]);
    const [editUser, setEditUser] = useState<UserDto | null>(null);
    const [editName, setEditName] = useState('');
    const [editRole, setEditRole] = useState('USER');
    const [editDeptId, setEditDeptId] = useState<string>('');
    const [isSavingEdit, setIsSavingEdit] = useState(false);
    const [resetPwUser, setResetPwUser] = useState<UserDto | null>(null);
    const [newPassword, setNewPassword] = useState('');
    const [isResettingPw, setIsResettingPw] = useState(false);
    const [togglingId, setTogglingId] = useState<string | number | null>(null);
    const [openMenuId, setOpenMenuId] = useState<string | number | null>(null);
    const [menuCoords, setMenuCoords] = useState<{ top: number; left: number } | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const loadSeqRef = useRef(0);

    useEffect(() => {
        try {
            const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
            const parsed = raw ? JSON.parse(raw) : null;
            const normalizedRole = String(parsed?.role || '').replace(/^ROLE_/i, '').toUpperCase();
            if (!parsed || normalizedRole !== 'ADMIN') {
                setAuthorized(false);
                toast.error('Bạn không có quyền truy cập trang Quản lý nhân viên', { id: 'users-forbidden' });
                router.replace('/home');
                return;
            }
            setCurrentUserEmail(String(parsed?.email || '').trim().toLowerCase());
            setAuthorized(true);
        } catch {
            setAuthorized(false);
            router.replace('/home');
        }
    }, [router]);

    useEffect(() => {
        const handleClose = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setOpenMenuId(null);
                setMenuCoords(null);
            }
            if (roleMenuRef.current && !roleMenuRef.current.contains(e.target as Node)) {
                setRoleMenuOpen(false);
            }
        };
        const handleScroll = () => {
            setOpenMenuId(null);
            setMenuCoords(null);
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setOpenMenuId(null);
                setMenuCoords(null);
                if (showCreateModal && !isCreating) {
                    closeCreateModal();
                }
                if (editUser && !isSavingEdit) {
                    setEditUser(null);
                }
                if (resetPwUser && !isResettingPw) {
                    setResetPwUser(null);
                    setNewPassword('');
                }
            }
        };
        document.addEventListener('mousedown', handleClose);
        window.addEventListener('scroll', handleScroll, true);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClose);
            window.removeEventListener('scroll', handleScroll, true);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [showCreateModal, isCreating, editUser, isSavingEdit, resetPwUser, isResettingPw]);

    const loadUsers = useCallback(async (silent = false) => {
        const seq = ++loadSeqRef.current;
        if (!silent) setLoading(true);
        try {
            const data = await userService.getUsers();
            if (seq === loadSeqRef.current) {
                setUsers(data);
            }
        } catch (err: any) {
            if (seq === loadSeqRef.current) {
                toast.error('Không thể tải danh sách nhân viên: ' + (err?.message || 'Vui lòng thử lại'));
            }
        } finally {
            if (seq === loadSeqRef.current) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        if (authorized) {
            loadUsers();
            apiClient
                .get(`${API_ROOT}/api/v1/departments`)
                .then((r) => (r.ok ? r.json() : []))
                .then((list) => {
                    if (Array.isArray(list)) {
                        setDepartments(list.map((d: any) => ({ id: d.id, name: d.name })));
                    }
                })
                .catch(() => {});
        }
    }, [authorized, loadUsers]);

    const roleCounts = useMemo(() => {
        const counts = { ALL: users.length, ADMIN: 0, MANAGER: 0, USER: 0, LOCKED: 0 };
        for (const u of users) {
            const r = (u.role || '').toUpperCase();
            if (r === 'ADMIN') counts.ADMIN++;
            else if (r === 'MANAGER') counts.MANAGER++;
            else counts.USER++;
            if ((u.status || '').toUpperCase() === 'LOCKED') counts.LOCKED++;
        }
        return counts;
    }, [users]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return users.filter((u) => {
            if (roleFilter === 'LOCKED') {
                if ((u.status || '').toUpperCase() !== 'LOCKED') return false;
            } else if (roleFilter !== 'ALL') {
                if ((u.role || 'USER').toUpperCase() !== roleFilter) return false;
            }
            if (!q) return true;
            return (
                (u.name || '').toLowerCase().includes(q) ||
                (u.email || '').toLowerCase().includes(q) ||
                (u.departmentName || '').toLowerCase().includes(q)
            );
        });
    }, [users, query, roleFilter]);

    useEffect(() => {
        setCurrentPage(1);
    }, [query, roleFilter]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const startIdx = (safePage - 1) * PAGE_SIZE;
    const pagedUsers = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    const resetCreateForm = () => {
        setName('');
        setEmail('');
        setPassword('');
        setRole('USER');
    };

    const closeCreateModal = () => {
        if (isCreating) return;
        setShowCreateModal(false);
        resetCreateForm();
    };

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim() || !email.trim() || !password.trim() || isCreating) return;

        setIsCreating(true);
        try {
            const created = await userService.createUser({
                name: name.trim(),
                email: email.trim(),
                password: password.trim(),
                role
            });
            toast.success('Tạo nhân viên thành công!');
            setUsers((prev) => [created, ...prev]);
            setShowCreateModal(false);
            resetCreateForm();
        } catch (err: any) {
            toast.error('Tạo nhân viên thất bại: ' + (err?.message || err));
        } finally {
            setIsCreating(false);
        }
    };

    const openEditModal = (target: UserDto) => {
        setEditUser(target);
        setEditName(target.name || '');
        setEditRole((target.role || 'USER').toUpperCase());
        setEditDeptId(target.departmentId != null ? String(target.departmentId) : '');
    };

    const handleSaveEditUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editUser || !editName.trim() || isSavingEdit) return;
        setIsSavingEdit(true);
        try {
            const updated = await userService.updateUser(editUser.id, {
                name: editName.trim(),
                role: editRole,
                departmentId: editDeptId ? editDeptId : null,
            });
            setUsers((prev) => prev.map((u) => (u.id === editUser.id ? updated : u)));
            toast.success('Đã cập nhật thông tin nhân viên!');
            setEditUser(null);
        } catch (err: any) {
            toast.error('Cập nhật thất bại: ' + (err?.message || err));
        } finally {
            setIsSavingEdit(false);
        }
    };

    const handleResetPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!resetPwUser || newPassword.trim().length < 6 || isResettingPw) return;
        setIsResettingPw(true);
        try {
            await userService.resetPassword(resetPwUser.id, newPassword.trim());
            toast.success(`Đã đặt lại mật khẩu cho ${resetPwUser.name}!`);
            setResetPwUser(null);
            setNewPassword('');
        } catch (err: any) {
            toast.error('Đặt lại mật khẩu thất bại: ' + (err?.message || err));
        } finally {
            setIsResettingPw(false);
        }
    };

    const handleToggleStatus = async (id: string | number, currentStatus: string, targetEmail?: string) => {
        if (togglingId !== null) return;
        const nextStatus = currentStatus?.toUpperCase() === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
        if (nextStatus === 'LOCKED' && currentUserEmail && targetEmail && targetEmail.trim().toLowerCase() === currentUserEmail) {
            toast.error('Bạn không thể tự khóa tài khoản đang đăng nhập');
            return;
        }
        setTogglingId(id);
        try {
            const updated = await userService.updateStatus(id, nextStatus);
            setUsers((prev) => prev.map((u) => (u.id === id ? updated : u)));
            toast.success(nextStatus === 'ACTIVE' ? 'Đã kích hoạt tài khoản!' : 'Đã tạm khóa tài khoản!');
        } catch (err: any) {
            toast.error('Cập nhật trạng thái thất bại: ' + (err?.message || err));
        } finally {
            setTogglingId(null);
        }
    };

    const handleToggleMenu = (e: React.MouseEvent<HTMLButtonElement>, userId: string | number) => {
        e.stopPropagation();
        if (openMenuId === userId) {
            setOpenMenuId(null);
            setMenuCoords(null);
        } else {
            const rect = e.currentTarget.getBoundingClientRect();
            setMenuCoords({
                top: Math.min(rect.bottom + 4, window.innerHeight - 150),
                left: Math.max(10, rect.right - 208),
            });
            setOpenMenuId(userId);
        }
    };

    const formatRole = (r?: string) => {
        if (r === 'ADMIN') return 'Quản trị viên';
        if (r === 'MANAGER') return 'Quản lý';
        return 'Nhân viên';
    };

    if (authorized !== true) {
        return null;
    }

    const activeMenuUser = openMenuId !== null ? users.find((u) => u.id === openMenuId) : null;

    return (
        <div className="px-6 pt-3 pb-6 relative h-full overflow-y-auto flex flex-col bg-white dark:bg-[#1E1F20] font-sans">
            {/* Header đồng bộ chuẩn Google Drive */}
            <div className="flex items-center justify-between pb-3 shrink-0 select-none">
                <h1 className="text-[20px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] tracking-normal">
                    Quản lý nhân viên
                </h1>
                <button
                    type="button"
                    onClick={() => {
                        resetCreateForm();
                        setShowCreateModal(true);
                    }}
                    className="h-[36px] px-4 rounded-full bg-[#C2E7FF] hover:bg-[#b3dcfa] dark:bg-[#004A77] dark:hover:bg-[#005a91] text-[#001D35] dark:text-[#C2E7FF] text-[13px] font-normal inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                    <Plus className="w-4 h-4" />
                    <span>Thêm nhân viên</span>
                </button>
            </div>

            {/* Clean borderless Google Drive canvas */}
            <div className="flex-1 flex flex-col">
                <div>
                    {/* Search Box + Role/Status Filter Chips chuẩn Google Drive */}
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                        <div className="relative w-72">
                            <Search className="w-4 h-4 text-[#747775] absolute left-3 top-2 pointer-events-none" />
                            <input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Tìm kiếm nhân viên..."
                                className="w-full pl-9 pr-8 py-1.5 text-[13px] rounded-full bg-[#F0F4F9] dark:bg-[#282A2C] text-[#1F1F1F] dark:text-[#E3E3E3] placeholder:text-[#747775] border border-transparent focus:bg-white dark:focus:bg-[#1E1F20] focus:border-[#0B57D0] focus:outline-none transition"
                            />
                            {query && (
                                <button
                                    type="button"
                                    onClick={() => setQuery('')}
                                    className="w-5 h-5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-[#747775] flex items-center justify-center absolute right-2 top-1.5 cursor-pointer"
                                    title="Xóa tìm kiếm"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {(
                                [
                                    { key: 'ALL', label: 'Tất cả', count: roleCounts.ALL },
                                    { key: 'ADMIN', label: 'Quản trị viên', count: roleCounts.ADMIN },
                                    { key: 'MANAGER', label: 'Quản lý', count: roleCounts.MANAGER },
                                    { key: 'USER', label: 'Nhân viên', count: roleCounts.USER },
                                    { key: 'LOCKED', label: 'Đang khóa', count: roleCounts.LOCKED },
                                ] as const
                            ).map((chip) => {
                                const active = roleFilter === chip.key;
                                return (
                                    <button
                                        key={chip.key}
                                        type="button"
                                        onClick={() => setRoleFilter(chip.key)}
                                        className={`h-[32px] px-3 rounded-lg text-[12.5px] font-normal border transition cursor-pointer inline-flex items-center gap-1.5 ${
                                            active
                                                ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-transparent'
                                                : 'bg-white dark:bg-[#1E1F20] text-[#444746] dark:text-[#C4C7C5] border-[#747775]/40 dark:border-[#444746] hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C]'
                                        }`}
                                    >
                                        <span>{chip.label}</span>
                                        <span className={`text-[11px] ${active ? 'text-[#001D35]/80 dark:text-[#C2E7FF]/80' : 'text-[#747775] dark:text-[#8E918F]'}`}>
                                            {chip.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Table */}
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse table-fixed">
                            <thead>
                                <tr className="border-b border-[#E0E0E0] dark:border-neutral-800 text-[13px] font-normal text-[#444746] dark:text-neutral-400 h-11 select-none">
                                    <th className="py-2 px-3 font-normal w-[27%]">Họ và tên</th>
                                    <th className="py-2 px-3 font-normal w-[27%]">Email</th>
                                    <th className="py-2 px-3 font-normal w-[16%]">Phòng ban</th>
                                    <th className="py-2 px-3 font-normal w-[12%]">Vai trò</th>
                                    <th className="py-2 px-3 font-normal w-[11%]">Trạng thái</th>
                                    <th className="py-2 px-3 font-normal w-[7%] whitespace-nowrap text-center">Thao tác</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F0F0F0] dark:divide-neutral-800/60">
                                {loading ? (
                                    [1, 2, 3, 4].map((i) => (
                                        <tr key={i} className="h-12 animate-pulse">
                                            <td className="py-2 px-3">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-neutral-800 shrink-0" />
                                                    <div className="h-3.5 bg-slate-200 dark:bg-neutral-800 rounded w-28" />
                                                </div>
                                            </td>
                                            <td className="py-2 px-3"><div className="h-3.5 bg-slate-200 dark:bg-neutral-800 rounded w-44" /></td>
                                            <td className="py-2 px-3"><div className="h-3.5 bg-slate-200 dark:bg-neutral-800 rounded w-20" /></td>
                                            <td className="py-2 px-3"><div className="h-3.5 bg-slate-200 dark:bg-neutral-800 rounded w-20" /></td>
                                            <td className="py-2 px-3"><div className="h-3.5 bg-slate-200 dark:bg-neutral-800 rounded w-20" /></td>
                                            <td className="py-2 px-3 text-center"><div className="h-3.5 bg-slate-200 dark:bg-neutral-800 rounded w-6 mx-auto" /></td>
                                        </tr>
                                    ))
                                ) : (
                                    pagedUsers.map((user) => {
                                        const isToggling = togglingId === user.id;

                                        return (
                                            <tr
                                                key={user.id}
                                                className="h-12 hover:bg-[#F8FAFD] dark:hover:bg-neutral-800/40 text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3] transition-colors"
                                            >
                                                <td className="py-2 px-3">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <UserAvatar
                                                            name={user.name}
                                                            email={user.email}
                                                            avatarUrl={user.avatarUrl}
                                                            size="base"
                                                        />
                                                        <span className="font-normal text-[#1F1F1F] dark:text-[#E3E3E3] truncate">
                                                            {user.name}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="py-2 px-3 text-[#747775] truncate">
                                                    {user.email}
                                                </td>
                                                <td className="py-2 px-3 text-[#444746] dark:text-neutral-300 truncate">
                                                    {user.departmentName || 'Chưa phân bổ'}
                                                </td>
                                                <td className="py-2 px-3 text-[#1F1F1F] dark:text-[#E3E3E3]">
                                                    {formatRole(user.role)}
                                                </td>
                                                <td className="py-2 px-3">
                                                    <div className="flex items-center gap-2">
                                                        <span
                                                            className={`w-2 h-2 rounded-full shrink-0 inline-block ${
                                                                user.status?.toUpperCase() === 'ACTIVE'
                                                                    ? 'bg-[#137333]'
                                                                    : 'bg-[#D93025]'
                                                            }`}
                                                        />
                                                        <span className="text-[13px] text-[#444746] dark:text-neutral-400">
                                                            {user.status?.toUpperCase() === 'ACTIVE' ? 'Hoạt động' : 'Tạm khóa'}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="py-2 px-3 text-center">
                                                    <button
                                                        type="button"
                                                        disabled={isToggling}
                                                        onClick={(e) => handleToggleMenu(e, user.id)}
                                                        className="w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#444746] dark:text-neutral-400 hover:text-[#1F1F1F] dark:hover:text-white inline-flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                                                        title="Thao tác"
                                                    >
                                                        {isToggling ? (
                                                            <Loader2 className="w-4 h-4 animate-spin" />
                                                        ) : (
                                                            <MoreHorizontal className="w-4 h-4" />
                                                        )}
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}

                                {!loading && filtered.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="py-16 text-center text-[13px] text-[#747775]">
                                            Không tìm thấy nhân viên nào
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Footer Pagination chuẩn Google Drive */}
                <div className="flex items-center justify-between pt-3 border-t border-[#E0E0E0] dark:border-neutral-800 mt-3 text-[12.5px] text-[#747775] select-none">
                    <span>
                        {filtered.length === 0
                            ? '0 kết quả'
                            : `Hiển thị ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, filtered.length)} trong ${filtered.length} kết quả`}
                    </span>
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                            disabled={safePage <= 1}
                            className="w-7 h-7 rounded-full text-[#747775] hover:bg-[#F0F4F9] dark:hover:bg-neutral-800 flex items-center justify-center transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                            aria-label="Trang trước"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="w-7 h-7 rounded-full bg-[#0B57D0] text-white text-[12px] font-medium flex items-center justify-center">
                            {safePage}
                        </span>
                        <button
                            type="button"
                            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                            disabled={safePage >= totalPages}
                            className="w-7 h-7 rounded-full text-[#747775] hover:bg-[#F0F4F9] dark:hover:bg-neutral-800 flex items-center justify-center transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                            aria-label="Trang sau"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Action Menu Portal */}
            {activeMenuUser && menuCoords && typeof document !== 'undefined' && createPortal(
                <div
                    ref={menuRef}
                    style={{
                        position: 'fixed',
                        top: `${menuCoords.top}px`,
                        left: `${menuCoords.left}px`,
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-52 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-xl py-1.5 z-[9999] text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200 text-left"
                >
                    <button
                        type="button"
                        onClick={() => {
                            const target = activeMenuUser;
                            setOpenMenuId(null);
                            setMenuCoords(null);
                            openEditModal(target);
                        }}
                        className="w-full flex items-center justify-between px-3.5 py-1.5 text-left font-normal hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-700 dark:text-slate-200 cursor-pointer transition"
                    >
                        <span>Chỉnh sửa thông tin</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            const target = activeMenuUser;
                            setOpenMenuId(null);
                            setMenuCoords(null);
                            setResetPwUser(target);
                            setNewPassword('');
                        }}
                        className="w-full flex items-center justify-between px-3.5 py-1.5 text-left font-normal hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-700 dark:text-slate-200 cursor-pointer transition"
                    >
                        <span>Đặt lại mật khẩu</span>
                    </button>
                    <div className="my-1 border-t border-gray-100 dark:border-slate-800" />
                    <button
                        type="button"
                        disabled={togglingId !== null}
                        onClick={() => {
                            const target = activeMenuUser;
                            setOpenMenuId(null);
                            setMenuCoords(null);
                            handleToggleStatus(target.id, target.status, target.email);
                        }}
                        className="w-full flex items-center justify-between px-3.5 py-1.5 text-left font-normal hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-700 dark:text-slate-200 cursor-pointer transition disabled:opacity-50"
                    >
                        <span>
                            {activeMenuUser.status?.toUpperCase() === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                        </span>
                    </button>
                </div>,
                document.body
            )}

            {/* Modal Chỉnh sửa nhân viên */}
            {editUser && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
                    onClick={() => !isSavingEdit && setEditUser(null)}
                >
                    <div
                        className="bg-white dark:bg-[#1E1F20] rounded-[24px] w-full max-w-md p-6 shadow-[0_4px_24px_rgba(0,0,0,0.16)] border border-[#E0E2E0] dark:border-neutral-700"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-[18px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
                                Chỉnh sửa nhân viên
                            </h2>
                            <button
                                type="button"
                                onClick={() => !isSavingEdit && setEditUser(null)}
                                className="w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#444746] flex items-center justify-center cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <form onSubmit={handleSaveEditUser} className="space-y-4">
                            <div>
                                <label className="block text-[12.5px] text-[#444746] dark:text-[#C4C7C5] mb-1">
                                    Email
                                </label>
                                <input
                                    value={editUser.email}
                                    disabled
                                    className="w-full px-3.5 py-2 text-[13px] rounded-xl bg-[#F0F4F9] dark:bg-[#282A2C] text-[#747775] border border-transparent"
                                />
                            </div>
                            <div>
                                <label className="block text-[12.5px] text-[#444746] dark:text-[#C4C7C5] mb-1">
                                    Họ và tên
                                </label>
                                <input
                                    value={editName}
                                    onChange={(e) => setEditName(e.target.value)}
                                    required
                                    className="w-full px-3.5 py-2 text-[13px] rounded-xl bg-white dark:bg-[#282A2C] text-[#1F1F1F] dark:text-[#E3E3E3] border border-[#747775]/40 focus:border-[#0B57D0] focus:outline-none"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[12.5px] text-[#444746] dark:text-[#C4C7C5] mb-1">
                                        Vai trò
                                    </label>
                                    <select
                                        value={editRole}
                                        onChange={(e) => setEditRole(e.target.value)}
                                        className="w-full px-3 py-2 text-[13px] rounded-xl bg-white dark:bg-[#282A2C] text-[#1F1F1F] dark:text-[#E3E3E3] border border-[#747775]/40 focus:border-[#0B57D0] focus:outline-none"
                                    >
                                        <option value="USER">Nhân viên</option>
                                        <option value="MANAGER">Quản lý</option>
                                        <option value="ADMIN">Quản trị viên</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[12.5px] text-[#444746] dark:text-[#C4C7C5] mb-1">
                                        Phòng ban
                                    </label>
                                    <select
                                        value={editDeptId}
                                        onChange={(e) => setEditDeptId(e.target.value)}
                                        className="w-full px-3 py-2 text-[13px] rounded-xl bg-white dark:bg-[#282A2C] text-[#1F1F1F] dark:text-[#E3E3E3] border border-[#747775]/40 focus:border-[#0B57D0] focus:outline-none"
                                    >
                                        <option value="">Chưa phân bổ</option>
                                        {departments.map((d) => (
                                            <option key={d.id} value={String(d.id)}>
                                                {d.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="flex items-center justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => !isSavingEdit && setEditUser(null)}
                                    className="h-9 px-4 rounded-full text-[13px] text-[#0B57D0] hover:bg-[#E8F0FE] dark:hover:bg-slate-800 cursor-pointer"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSavingEdit || !editName.trim()}
                                    className="h-9 px-5 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[13px] cursor-pointer disabled:opacity-50"
                                >
                                    {isSavingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Đặt lại mật khẩu */}
            {resetPwUser && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
                    onClick={() => !isResettingPw && setResetPwUser(null)}
                >
                    <div
                        className="bg-white dark:bg-[#1E1F20] rounded-[24px] w-full max-w-md p-6 shadow-[0_4px_24px_rgba(0,0,0,0.16)] border border-[#E0E2E0] dark:border-neutral-700"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-[18px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
                                Đặt lại mật khẩu
                            </h2>
                            <button
                                type="button"
                                onClick={() => !isResettingPw && setResetPwUser(null)}
                                className="w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#444746] flex items-center justify-center cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <p className="text-[12.5px] text-[#747775] mb-4">
                            Tài khoản: {resetPwUser.name} ({resetPwUser.email})
                        </p>
                        <form onSubmit={handleResetPassword} className="space-y-4">
                            <div>
                                <label className="block text-[12.5px] text-[#444746] dark:text-[#C4C7C5] mb-1">
                                    Mật khẩu mới (tối thiểu 6 ký tự)
                                </label>
                                <input
                                    type="password"
                                    minLength={6}
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="Nhập mật khẩu mới..."
                                    required
                                    className="w-full px-3.5 py-2 text-[13px] rounded-xl bg-white dark:bg-[#282A2C] text-[#1F1F1F] dark:text-[#E3E3E3] border border-[#747775]/40 focus:border-[#0B57D0] focus:outline-none"
                                />
                            </div>
                            <div className="flex items-center justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => !isResettingPw && setResetPwUser(null)}
                                    className="h-9 px-4 rounded-full text-[13px] text-[#0B57D0] hover:bg-[#E8F0FE] dark:hover:bg-slate-800 cursor-pointer"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="submit"
                                    disabled={isResettingPw || newPassword.trim().length < 6}
                                    className="h-9 px-5 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[13px] cursor-pointer disabled:opacity-50"
                                >
                                    {isResettingPw ? 'Đang cập nhật...' : 'Xác nhận'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Thêm người dùng chuẩn Material 3 */}
            {showCreateModal && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
                    onClick={closeCreateModal}
                >
                    <div
                        className="bg-white dark:bg-[#1E1F20] rounded-[24px] w-full max-w-md p-6 shadow-[0_4px_24px_rgba(0,0,0,0.16)] border border-[#E0E2E0] dark:border-neutral-700"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-[20px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">Thêm nhân viên mới</h2>
                            <button
                                type="button"
                                onClick={closeCreateModal}
                                disabled={isCreating}
                                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-gray-100 dark:hover:bg-neutral-700 text-gray-500 transition cursor-pointer disabled:opacity-50"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <form onSubmit={handleCreateUser} className="flex flex-col gap-3.5">
                            <div>
                                <label className="text-[12px] font-medium text-[#444746] dark:text-neutral-400">Họ và tên</label>
                                <input
                                    autoFocus
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Nhập họ và tên..."
                                    className="w-full px-3.5 py-2 border border-[#DADCE0] dark:border-neutral-700 rounded-lg text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3] placeholder:text-[#747775] mt-1 outline-none focus:border-[#0B57D0] transition bg-transparent"
                                    required
                                />
                            </div>
                            <div>
                                <label className="text-[12px] font-medium text-[#444746] dark:text-neutral-400">Email</label>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="user@enterprise.ai"
                                    className="w-full px-3.5 py-2 border border-[#DADCE0] dark:border-neutral-700 rounded-lg text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3] placeholder:text-[#747775] mt-1 outline-none focus:border-[#0B57D0] transition bg-transparent"
                                    required
                                />
                            </div>
                            <div>
                                <label className="text-[12px] font-medium text-[#444746] dark:text-neutral-400">Mật khẩu</label>
                                <input
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    minLength={6}
                                    className="w-full px-3.5 py-2 border border-[#DADCE0] dark:border-neutral-700 rounded-lg text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3] placeholder:text-[#747775] mt-1 outline-none focus:border-[#0B57D0] transition bg-transparent"
                                    required
                                />
                            </div>
                            <div>
                                <label className="text-[12px] font-medium text-[#444746] dark:text-neutral-400">Vai trò</label>
                                <div className="relative mt-1" ref={roleMenuRef}>
                                    <button
                                        type="button"
                                        onClick={() => setRoleMenuOpen((prev) => !prev)}
                                        className="w-full px-3.5 py-2 border border-[#DADCE0] dark:border-neutral-700 rounded-lg text-[13px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] outline-none focus:border-[#0B57D0] transition bg-transparent flex items-center justify-between cursor-pointer"
                                    >
                                        <span>
                                            {role === 'ADMIN' ? 'Quản trị viên' : role === 'MANAGER' ? 'Quản lý' : 'Nhân viên'}
                                        </span>
                                        <ChevronDown className={`w-4 h-4 text-[#747775] transition-transform ${roleMenuOpen ? 'rotate-180' : ''}`} />
                                    </button>
                                    {roleMenuOpen && (
                                        <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-[#282A2C] rounded-2xl shadow-xl border border-gray-200 dark:border-slate-800 py-1.5 z-50">
                                            {[
                                                { value: 'USER', label: 'Nhân viên' },
                                                { value: 'MANAGER', label: 'Quản lý' },
                                                { value: 'ADMIN', label: 'Quản trị viên' },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.value}
                                                    type="button"
                                                    onClick={() => {
                                                        setRole(opt.value);
                                                        setRoleMenuOpen(false);
                                                    }}
                                                    className={`w-full px-3.5 py-2 text-left text-[12.5px] font-normal flex items-center justify-between transition cursor-pointer ${
                                                        role === opt.value
                                                            ? 'bg-[#e8f0fe] text-[#0b57d0] dark:bg-sky-950/60 dark:text-sky-300'
                                                            : 'text-[#1F1F1F] dark:text-[#E3E3E3] hover:bg-[#F0F4F9] dark:hover:bg-neutral-700/60'
                                                    }`}
                                                >
                                                    <span>{opt.label}</span>
                                                    {role === opt.value && <Check className="w-3.5 h-3.5" />}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="flex justify-end gap-2 mt-4 pt-2">
                                <button
                                    type="button"
                                    onClick={closeCreateModal}
                                    className="px-4 py-2 rounded-full text-[13px] font-normal text-[#0B57D0] hover:bg-[#EDF2FA] dark:hover:bg-neutral-800 transition cursor-pointer"
                                    disabled={isCreating}
                                >
                                    Hủy
                                </button>
                                <button
                                    type="submit"
                                    disabled={isCreating}
                                    className="px-5 py-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[13px] font-normal inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                                >
                                    {isCreating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                    <span>Tạo nhân viên</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
