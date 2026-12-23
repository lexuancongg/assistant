'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
    X,
    Building2,
    Lock,
    Globe,
    Link2,
    Check,
    ChevronDown,
    ChevronUp,
    HelpCircle,
    Settings,
    Crown,
    Search,
} from 'lucide-react';
import departmentService, { DepartmentDto } from '@/services/department/departmentService';
import userService, { UserDto } from '@/services/user/userService';
import forderService, { FolderPermissionDto } from '@/services/forder/forderService';
import fileManagementService from '@/services/files/fileManagementService';
import toast from 'react-hot-toast';
import UserAvatar from '@/components/common/UserAvatar';

interface ShareModalProps {
    isOpen: boolean;
    onClose: () => void;
    folderId?: string | number;
    folderName?: string;
    fileId?: string | number;
    fileName?: string;
    onSuccess?: () => void;
}

type AccessScope = 'Riêng tư' | 'Hạn chế' | 'Toàn công ty';

interface SelectedDept {
    id: string | number;
    name: string;
    memberCount: number;
    level: 'VIEWER' | 'EDITOR';
    isInherited?: boolean;
    inheritedFromName?: string;
}

interface SelectedUser {
    id: string | number;
    name: string;
    email: string;
    level: 'VIEWER' | 'EDITOR' | 'DENY';
    isInherited?: boolean;
    inheritedFromName?: string;
}

export default function ShareModal({
    isOpen,
    onClose,
    folderId,
    folderName,
    fileId,
    fileName,
    onSuccess,
}: ShareModalProps) {
    const isFile = !!fileId;
    const targetId = isFile ? fileId : folderId;
    const titleName = isFile ? (fileName || 'Tài liệu') : (folderName || 'Thư mục');

    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const [departments, setDepartments] = useState<DepartmentDto[]>([]);
    const [users, setUsers] = useState<UserDto[]>([]);
    const [owner, setOwner] = useState<any>(null);
    const [hasExplicitOwner, setHasExplicitOwner] = useState(false);
    const [hasManualOwnerTransfer, setHasManualOwnerTransfer] = useState(false);
    const [canManageOwner, setCanManageOwner] = useState(false);
    const [ownerSearchQuery, setOwnerSearchQuery] = useState('');

    const [scope, setScope] = useState<AccessScope>('Hạn chế');
    const [generalRole, setGeneralRole] = useState<'VIEWER' | 'EDITOR'>('VIEWER');
    const [directDepts, setDirectDepts] = useState<SelectedDept[]>([]);
    const [directUsers, setDirectUsers] = useState<SelectedUser[]>([]);

    const defaultDeptManager = useMemo(() => {
        if (isFile || directDepts.length === 0) return null;
        for (const d of directDepts) {
            const fullDept = departments.find((dept) => String(dept.id) === String(d.id));
            const manager = fullDept?.members?.find(
                (m) => m.role === 'Quản lý' || m.role === 'MANAGER'
            );
            if (manager) {
                const matchedUser = users.find((u) => String(u.id) === String(manager.userId));
                return {
                    id: manager.userId,
                    name: matchedUser?.name || manager.name,
                    email: matchedUser?.email || manager.email,
                    avatarUrl: matchedUser?.avatarUrl,
                    role: 'MANAGER',
                };
            }
        }
        return null;
    }, [isFile, directDepts, departments, users]);

    const displayedOwner = useMemo(() => {
        if (isFile) return owner;
        if (directDepts.length === 0) return null;
        if (hasManualOwnerTransfer || hasExplicitOwner) return owner;
        if (owner && owner.id !== 'owner') {
            const matchedOwner = users.find((u) => String(u.id) === String(owner.id));
            const isOwnerAdmin = matchedOwner?.role === 'ADMIN' || owner.role === 'ADMIN';
            if (!isOwnerAdmin) {
                return owner;
            }
        }
        return defaultDeptManager;
    }, [isFile, owner, directDepts.length, hasManualOwnerTransfer, hasExplicitOwner, users, defaultDeptManager]);

    const isCurrentUserOwner = useMemo(() => {
        try {
            const stored = localStorage.getItem('user');
            if (stored && displayedOwner) {
                const u = JSON.parse(stored);
                return String(u.id) === String(displayedOwner.id) || (u.email && displayedOwner.email && u.email.toLowerCase() === displayedOwner.email.toLowerCase());
            }
        } catch (e) {}
        return false;
    }, [displayedOwner]);

    const deptMemberUserIds = useMemo(() => {
        const ids = new Set<string>();
        directDepts.forEach((d) => {
            const fullDept = departments.find((x) => String(x.id) === String(d.id));
            fullDept?.members?.forEach((m) => ids.add(String(m.userId)));
        });
        return ids;
    }, [directDepts, departments]);

    // Lưu các override cá nhân cho thành viên trong phòng ban: userId -> 'INHERIT' | 'EDITOR' | 'VIEWER' | 'DENY'
    const [memberOverrides, setMemberOverrides] = useState<Record<string, 'INHERIT' | 'EDITOR' | 'VIEWER' | 'DENY'>>({});

    // Trạng thái mở rộng danh sách thành viên của phòng ban (hiển thị panel bên trái)
    const [activeLeftDeptId, setActiveLeftDeptId] = useState<string | null>(null);
    // Trạng thái mở panel chọn Chủ sở hữu bên phải (độc lập với dropdown)
    const [isOwnerPickerOpen, setIsOwnerPickerOpen] = useState(false);

    // Tìm kiếm thêm người/phòng ban
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const searchRef = useRef<HTMLDivElement>(null);

    // Custom Dropdown Menus State (để không dùng <select> xấu)
    const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

    // Đóng dropdown khi click ra ngoài
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
                setIsSearchOpen(false);
            }
            // Đóng menu nổi nếu click bên ngoài
            const target = e.target as HTMLElement;
            if (!target.closest('[data-dropdown-container]')) {
                setOpenDropdownId(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const loadData = useCallback(async () => {
        if (!isOpen || !targetId) return;
        setIsLoading(true);
        setHasExplicitOwner(false);
        setHasManualOwnerTransfer(false);
        setActiveLeftDeptId(null);
        setIsOwnerPickerOpen(false);
        try {
            const [deptsData, usersData] = await Promise.all([
                departmentService.getDepartments().catch(() => []),
                userService.getUsers().catch(() => []),
            ]);
            setDepartments(deptsData);
            setUsers(usersData);

            if (isFile) {
                const [perms, fileDetail] = await Promise.all([
                    fileManagementService.getFilePermissions(Number(targetId)).catch(() => []),
                    fileManagementService.getFileDetail(Number(targetId)).catch(() => null),
                ]);

                if (fileDetail?.uploadedByName) {
                    setOwner({
                        id: 'owner',
                        name: fileDetail.uploadedByName,
                        email: fileDetail.uploadedByEmail || '',
                        role: 'USER',
                    });
                } else if (usersData.length > 0) {
                    setOwner(usersData[0]);
                }

                let isAuthorizedToManageOwner = false;
                try {
                    const stored = localStorage.getItem('user');
                    if (stored) {
                        const u = JSON.parse(stored);
                        const normalizedRole = String(u.role || '').replace(/^ROLE_/i, '').toUpperCase();
                        if (normalizedRole === 'ADMIN' || (fileDetail?.uploadedByEmail && u.email === fileDetail.uploadedByEmail)) {
                            isAuthorizedToManageOwner = true;
                        }
                    }
                } catch (e) {}
                setCanManageOwner(isAuthorizedToManageOwner);

                if (fileDetail?.visibility === 'COMPANY') setScope('Toàn công ty');
                else if (fileDetail?.visibility === 'PRIVATE') setScope('Riêng tư');
                else setScope('Hạn chế');
                setGeneralRole((fileDetail as any)?.generalRole === 'EDITOR' ? 'EDITOR' : 'VIEWER');

                const depts: SelectedDept[] = [];
                const uList: SelectedUser[] = [];
                const overrides: Record<string, 'INHERIT' | 'EDITOR' | 'VIEWER' | 'DENY'> = {};

                perms.forEach((p: any) => {
                    if (p.subjectType === 'DEPARTMENT') {
                        const d = deptsData.find((x) => String(x.id) === String(p.subjectId));
                        depts.push({
                            id: p.subjectId,
                            name: d ? d.name : p.subjectName || 'Phòng ban',
                            memberCount: d?.members ? d.members.length : 0,
                            level: p.level === 'EDITOR' ? 'EDITOR' : 'VIEWER',
                            isInherited: p.inherited,
                            inheritedFromName: p.inheritedFromName,
                        });
                    } else if (p.subjectType === 'USER') {
                        const u = usersData.find((x) => String(x.id) === String(p.subjectId));
                        overrides[String(p.subjectId)] = p.level as any;
                        uList.push({
                            id: p.subjectId,
                            name: u ? u.name : p.subjectName || 'Người dùng',
                            email: u ? u.email : p.subjectDetail || '',
                            avatarUrl: (p as any).subjectAvatarUrl || u?.avatarUrl || '',
                            level: p.level as any,
                            isInherited: p.inherited,
                            inheritedFromName: p.inheritedFromName,
                        } as any);
                    }
                });
                setDirectDepts(depts);
                setDirectUsers(uList);
                setMemberOverrides(overrides);
            } else {
                const [folderData, perms] = await Promise.all([
                    forderService.getFolderById(String(targetId)).catch(() => null),
                    forderService.getFolderPermissions(String(targetId)).catch(() => []),
                ]);

                setHasExplicitOwner(Boolean((folderData as any)?.hasExplicitOwner));
                if (folderData?.ownerName || folderData?.ownerEmail) {
                    const matchedFolderOwner = usersData.find((u) => String(u.id) === String(folderData.ownerId));
                    setOwner({
                        id: folderData.ownerId || 'owner',
                        name: folderData.ownerName || 'Chủ sở hữu',
                        email: folderData.ownerEmail || '',
                        avatarUrl: (folderData as any).ownerAvatarUrl || matchedFolderOwner?.avatarUrl || '',
                        role: matchedFolderOwner?.role || 'USER',
                    });
                } else if (folderData?.createdBy) {
                    const matchedCreator = usersData.find((u) => String(u.id) === String(folderData.createdBy.id));
                    setOwner({
                        id: folderData.createdBy.id,
                        name: folderData.createdBy.name,
                        email: folderData.createdBy.email,
                        avatarUrl: folderData.createdBy.avatarUrl || matchedCreator?.avatarUrl || '',
                        role: matchedCreator?.role || 'USER',
                    });
                } else {
                    setOwner(null);
                }

                let isAuthorizedToManageOwner = false;
                if (folderData?.canManageOwner !== undefined) {
                    isAuthorizedToManageOwner = Boolean(folderData.canManageOwner);
                } else {
                    try {
                        const stored = localStorage.getItem('user');
                        if (stored) {
                            const u = JSON.parse(stored);
                            const normalizedRole = String(u.role || '').replace(/^ROLE_/i, '').toUpperCase();
                            if (normalizedRole === 'ADMIN' || (folderData?.ownerId && String(u.id) === String(folderData.ownerId))) {
                                isAuthorizedToManageOwner = true;
                            }
                        }
                    } catch (e) {}
                }
                setCanManageOwner(isAuthorizedToManageOwner);

                if (folderData?.accessScope === 'COMPANY_WIDE') setScope('Toàn công ty');
                else if (folderData?.accessScope === 'PRIVATE') setScope('Riêng tư');
                else setScope('Hạn chế');
                setGeneralRole(folderData?.generalRole === 'EDITOR' ? 'EDITOR' : 'VIEWER');

                const depts: SelectedDept[] = [];
                const uList: SelectedUser[] = [];
                const overrides: Record<string, 'INHERIT' | 'EDITOR' | 'VIEWER' | 'DENY'> = {};

                perms.forEach((p: FolderPermissionDto) => {
                    if (p.subjectType === 'DEPARTMENT') {
                        const d = deptsData.find((x) => String(x.id) === String(p.subjectId));
                        depts.push({
                            id: p.subjectId,
                            name: d ? d.name : p.subjectName || 'Phòng ban',
                            memberCount: d?.members ? d.members.length : 0,
                            level: p.level === 'EDITOR' ? 'EDITOR' : 'VIEWER',
                            isInherited: p.inherited,
                            inheritedFromName: p.inheritedFromName,
                        });
                    } else if (p.subjectType === 'USER') {
                        const u = usersData.find((x) => String(x.id) === String(p.subjectId));
                        overrides[String(p.subjectId)] = p.level as any;
                        uList.push({
                            id: p.subjectId,
                            name: u ? u.name : p.subjectName || 'Người dùng',
                            email: u ? u.email : p.subjectDetail || '',
                            avatarUrl: (p as any).subjectAvatarUrl || u?.avatarUrl || '',
                            level: p.level as any,
                            isInherited: p.inherited,
                            inheritedFromName: p.inheritedFromName,
                        } as any);
                    }
                });
                setDirectDepts(depts);
                setDirectUsers(uList);
                setMemberOverrides(overrides);
            }
        } catch (err) {
            console.error('Failed to load permissions:', err);
            toast.error('Không thể tải thông tin phân quyền');
        } finally {
            setIsLoading(false);
        }
    }, [isOpen, targetId, isFile]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Gợi ý tìm kiếm
    const searchSuggestions = useMemo(() => {
        if (!searchQuery.trim()) return { depts: [], users: [] };
        const q = searchQuery.toLowerCase();

        const filteredDepts = departments
            .filter((d) => d.name.toLowerCase().includes(q))
            .filter((d) => !directDepts.some((item) => String(item.id) === String(d.id)));

        const filteredUsers = users
            .filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
            .filter((u) => !displayedOwner || String(u.id) !== String(displayedOwner.id))
            .filter((u) => !directUsers.some((item) => String(item.id) === String(u.id)));

        return { depts: filteredDepts, users: filteredUsers };
    }, [searchQuery, departments, users, directDepts, directUsers, displayedOwner]);

    const handleAddDepartment = (dept: DepartmentDto) => {
        setDirectDepts((prev) => [
            ...prev,
            {
                id: dept.id,
                name: dept.name,
                memberCount: dept.members ? dept.members.length : 0,
                level: 'VIEWER',
            },
        ]);
        setSearchQuery('');
        setIsSearchOpen(false);
    };

    const handleAddUser = (user: UserDto) => {
        setDirectUsers((prev) => [
            ...prev,
            {
                id: user.id,
                name: user.name,
                email: user.email,
                level: 'VIEWER',
            },
        ]);
        setMemberOverrides((prev) => ({
            ...prev,
            [String(user.id)]: 'VIEWER',
        }));
        setSearchQuery('');
        setIsSearchOpen(false);
    };

    const handleRemoveDepartment = (deptId: string | number) => {
        if (activeLeftDeptId === String(deptId)) {
            setActiveLeftDeptId(null);
        }
        setDirectDepts((prev) => {
            const next = prev.filter((d) => String(d.id) !== String(deptId));
            if (next.length === 0) {
                setHasManualOwnerTransfer(false);
            }
            return next;
        });
        const dept = departments.find((d) => String(d.id) === String(deptId));
        if (dept?.members) {
            setMemberOverrides((prev) => {
                const next = { ...prev };
                dept.members.forEach((m) => {
                    if (!directUsers.some((du) => String(du.id) === String(m.userId))) {
                        delete next[String(m.userId)];
                    }
                });
                return next;
            });
        }
    };

    const handleRemoveUser = (userId: string | number) => {
        setDirectUsers((prev) => prev.filter((u) => String(u.id) !== String(userId)));
        setMemberOverrides((prev) => {
            const next = { ...prev };
            delete next[String(userId)];
            return next;
        });
    };

    const handleDeptLevelChange = (deptId: string | number, level: 'VIEWER' | 'EDITOR') => {
        setDirectDepts((prev) =>
            prev.map((d) => (String(d.id) === String(deptId) ? { ...d, level } : d))
        );
        setOpenDropdownId(null);
    };

    const handleUserLevelChange = (userId: string | number, level: 'VIEWER' | 'EDITOR' | 'DENY') => {
        setDirectUsers((prev) =>
            prev.map((u) => (String(u.id) === String(userId) ? { ...u, level } : u))
        );
        setMemberOverrides((prev) => ({
            ...prev,
            [String(userId)]: level,
        }));
        setOpenDropdownId(null);
    };

    const handleMemberOverride = (userId: string | number, override: 'INHERIT' | 'EDITOR' | 'VIEWER' | 'DENY') => {
        setMemberOverrides((prev) => {
            const next = { ...prev };
            if (override === 'INHERIT') {
                delete next[String(userId)];
                setDirectUsers((du) => du.filter((u) => String(u.id) !== String(userId)));
            } else {
                next[String(userId)] = override;
                const targetU = users.find((u) => String(u.id) === String(userId));
                if (targetU && !directUsers.some((du) => String(du.id) === String(userId))) {
                    setDirectUsers((du) => [
                        ...du,
                        {
                            id: targetU.id,
                            name: targetU.name,
                            email: targetU.email,
                            level: override,
                        },
                    ]);
                } else {
                    setDirectUsers((du) =>
                        du.map((u) => (String(u.id) === String(userId) ? { ...u, level: override } : u))
                    );
                }
            }
            return next;
        });
        setOpenDropdownId(null);
    };

    const toggleDeptExpand = (deptId: string | number) => {
        const key = String(deptId);
        setActiveLeftDeptId((prev) => (prev === key ? null : key));
    };

    const handleCopyLink = () => {
        const link = isFile
            ? `${window.location.origin}/files?fileId=${targetId}${titleName ? `&fileName=${encodeURIComponent(titleName)}` : ''}`
            : `${window.location.origin}/files?folderId=${targetId}${titleName ? `&folderName=${encodeURIComponent(titleName)}` : ''}`;
        navigator.clipboard.writeText(link);
        toast.success(
            isFile
                ? 'Đã sao chép đường liên kết tệp vào bộ nhớ tạm'
                : 'Đã sao chép đường liên kết thư mục vào bộ nhớ tạm'
        );
    };

    const handleTransferOwner = (newUser: { id: number | string; name: string; email: string }) => {
        if (!canManageOwner) {
            toast.error('Bạn không có quyền chuyển quyền sở hữu của thư mục này!');
            return;
        }
        const oldOwner = displayedOwner;
        setHasManualOwnerTransfer(true);
        setOwner({
            id: newUser.id,
            name: newUser.name,
            email: newUser.email,
            role: 'USER',
        });

        // Chuyển chủ sở hữu cũ thành Editor nếu có
        if (oldOwner && String(oldOwner.id) !== String(newUser.id) && oldOwner.id !== 'owner') {
            setDirectUsers((prev) => {
                if (prev.some((u) => String(u.id) === String(oldOwner.id))) {
                    return prev.map((u) => String(u.id) === String(oldOwner.id) ? { ...u, level: 'EDITOR' } : u);
                }
                return [...prev, {
                    id: oldOwner.id,
                    name: oldOwner.name,
                    email: oldOwner.email,
                    level: 'EDITOR',
                }];
            });
        }

        // Xóa newUser khỏi directUsers (vì đã là owner)
        setDirectUsers((prev) => prev.filter((u) => String(u.id) !== String(newUser.id)));
        setOpenDropdownId(null);
        setIsOwnerPickerOpen(false);
        toast.success(`Đã chọn "${newUser.name}" làm Chủ sở hữu mới`);
    };

    const handleSave = async () => {
        if (!targetId) return;
        setIsSaving(true);
        try {
            const permissionsPayload: Array<{
                subjectType: 'DEPARTMENT' | 'USER';
                subjectId: number | string;
                level: 'VIEWER' | 'EDITOR' | 'DENY';
            }> = [];

            directDepts.forEach((d) => {
                permissionsPayload.push({
                    subjectType: 'DEPARTMENT',
                    subjectId: d.id,
                    level: d.level,
                });
            });

            const userIdsDone = new Set<string>();
            directUsers.forEach((u) => {
                userIdsDone.add(String(u.id));
                permissionsPayload.push({
                    subjectType: 'USER',
                    subjectId: u.id,
                    level: u.level,
                });
            });

            Object.entries(memberOverrides).forEach(([uId, lvl]) => {
                if (lvl !== 'INHERIT' && !userIdsDone.has(String(uId))) {
                    userIdsDone.add(String(uId));
                    permissionsPayload.push({
                        subjectType: 'USER',
                        subjectId: uId,
                        level: lvl,
                    });
                }
            });

            let backendScope = 'RESTRICTED';
            if (scope === 'Toàn công ty') backendScope = 'COMPANY_WIDE';
            if (scope === 'Riêng tư') backendScope = 'PRIVATE';

            if (isFile) {
                let fileVisibility = 'RESTRICTED';
                if (scope === 'Toàn công ty') fileVisibility = 'COMPANY';
                if (scope === 'Riêng tư') fileVisibility = 'PRIVATE';

                await fileManagementService.updateFilePermissions(Number(targetId), {
                    visibility: fileVisibility,
                    generalRole: scope === 'Toàn công ty' ? generalRole : 'VIEWER',
                    permissions: permissionsPayload.map((p) => ({
                        subjectType: p.subjectType,
                        subjectId: Number(p.subjectId),
                        level: p.level,
                    })),
                });
            } else {
                await forderService.updateFolderPermissions(String(targetId), {
                    accessScope: backendScope,
                    generalRole: scope === 'Toàn công ty' ? generalRole : 'VIEWER',
                    ownerId: displayedOwner?.id && !isNaN(Number(displayedOwner.id)) ? Number(displayedOwner.id) : undefined,
                    permissions: permissionsPayload.map((p) => ({
                        subjectType: p.subjectType,
                        subjectId: Number(p.subjectId),
                        level: p.level,
                    })),
                });
            }

            toast.success('Đã lưu quyền truy cập');
            onSuccess?.();
            onClose();
        } catch (err) {
            console.error('Failed to save permissions:', err);
            toast.error('Lưu phân quyền thất bại');
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div 
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/35 backdrop-blur-[1px] p-4 animate-in fade-in duration-150"
            onClick={onClose}
        >
            <div
                className="flex items-stretch justify-center max-w-[95vw] transition-all duration-300 ease-out"
                onClick={(e) => e.stopPropagation()}
            >
            {/* Panel mở rộng bên trái để xem & chỉnh quyền từng thành viên trong phòng ban */}
            {(() => {
                const activeDept = activeLeftDeptId
                    ? directDepts.find((d) => String(d.id) === String(activeLeftDeptId))
                    : null;
                const fullActiveDept = activeDept
                    ? departments.find((d) => String(d.id) === String(activeDept.id))
                    : null;
                const leftDeptMembers = fullActiveDept?.members || [];
                const isLeftOpen = !!activeDept;

                return (
                    <div
                        className={`transition-all duration-300 ease-out overflow-hidden shrink-0 flex ${
                            isLeftOpen
                                ? 'w-[340px] opacity-100 mr-3'
                                : 'w-0 opacity-0 mr-0 pointer-events-none'
                        }`}
                    >
                        <div className="w-[340px] bg-white dark:bg-[#1E1F20] rounded-[12px] shadow-[0_4px_24px_rgba(0,0,0,0.18)] border border-gray-100 dark:border-slate-700/80 flex flex-col max-h-[540px] text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3]">
                            <div className="px-4 pt-4 pb-3 border-b border-gray-100 dark:border-slate-800 shrink-0 flex items-center justify-between">
                                <div className="min-w-0">
                                    <div className="text-[14px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] truncate">
                                        Thành viên {activeDept?.name || ''}
                                    </div>
                                    <div className="text-[11.5px] font-normal text-[#444746] dark:text-slate-400">
                                        {leftDeptMembers.length} thành viên • Quyền mặc định: {activeDept?.level === 'EDITOR' ? 'Chỉnh sửa' : 'Xem'}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setActiveLeftDeptId(null)}
                                    className="w-7 h-7 flex items-center justify-center rounded-full text-[#444746] dark:text-slate-400 hover:bg-[#F0F4F9] dark:hover:bg-slate-800 transition cursor-pointer shrink-0 ml-2"
                                    title="Đóng"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto py-2 px-2 space-y-1">
                                {leftDeptMembers.length === 0 ? (
                                    <div className="px-3 py-8 text-center text-xs text-[#444746] dark:text-slate-400">
                                        Không có thành viên nào khác trong phòng ban này
                                    </div>
                                ) : (
                                    leftDeptMembers.map((member) => {
                                        const currentOverride = memberOverrides[String(member.userId)] || 'INHERIT';
                                        const memberDropdownKey = `member-${member.userId}`;
                                        const matchedUser = users.find((u) => String(u.id) === String(member.userId));

                                        let roleLabel = activeDept?.level === 'EDITOR' ? 'Chỉnh sửa' : 'Xem';
                                        if (currentOverride === 'EDITOR') roleLabel = 'Chỉnh sửa';
                                        if (currentOverride === 'VIEWER') roleLabel = 'Xem';
                                        if (currentOverride === 'DENY') roleLabel = 'Xóa';

                                        const isMemberOwner = displayedOwner && String(displayedOwner.id) === String(member.userId);

                                        return (
                                            <div
                                                key={member.userId}
                                                className={`flex items-center justify-between px-2.5 py-2 rounded-[8px] transition ${
                                                    !isMemberOwner && currentOverride === 'DENY'
                                                        ? 'bg-red-50/60 dark:bg-red-950/20'
                                                        : 'hover:bg-[#F0F4F9]/70 dark:hover:bg-slate-800/50'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <UserAvatar
                                                        name={member.name}
                                                        email={member.email}
                                                        avatarUrl={(member as any).avatarUrl || matchedUser?.avatarUrl}
                                                        size="md"
                                                    />
                                                    <div className="min-w-0">
                                                        <div className={`truncate font-normal text-[13px] ${!isMemberOwner && currentOverride === 'DENY' ? 'line-through text-red-600 dark:text-red-400' : 'text-[#1F1F1F] dark:text-[#E3E3E3]'}`}>
                                                            {member.name}
                                                        </div>
                                                        <div className="truncate font-normal text-[11.5px] text-[#444746] dark:text-slate-400">
                                                            {member.email}
                                                        </div>
                                                    </div>
                                                </div>

                                                {isMemberOwner ? (
                                                    <span className="shrink-0 ml-2 px-2 py-1 text-[12px] text-[#0B57D0] dark:text-[#7CBBF3] font-normal">
                                                        Chủ sở hữu
                                                    </span>
                                                ) : (
                                                <div className="relative shrink-0 ml-2" data-dropdown-container>
                                                    <button
                                                        type="button"
                                                        onClick={() => setOpenDropdownId(openDropdownId === memberDropdownKey ? null : memberDropdownKey)}
                                                        className={`h-[30px] px-2.5 rounded-[6px] text-[12.5px] font-normal flex items-center gap-1 transition cursor-pointer ${
                                                            currentOverride === 'DENY'
                                                                ? 'text-red-600 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-400'
                                                                : 'text-[#1F1F1F] dark:text-[#E3E3E3] hover:bg-white dark:hover:bg-slate-700 border border-transparent hover:border-gray-200 dark:hover:border-slate-600'
                                                        }`}
                                                    >
                                                        <span>{roleLabel}</span>
                                                        <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                                                    </button>

                                                    {openDropdownId === memberDropdownKey && (
                                                        <div className="absolute right-0 top-full mt-1 bg-white dark:bg-[#282A2C] rounded-[6px] shadow-[0_4px_12px_rgba(0,0,0,0.18)] border border-gray-100 dark:border-slate-700 py-1.5 z-[70] w-40 animate-in fade-in duration-100">
                                                            {activeDept?.level === 'VIEWER' ? (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleMemberOverride(member.userId, 'INHERIT')}
                                                                        className="w-full flex items-center justify-between px-3.5 py-2 text-left text-[13px] font-normal hover:bg-[#F0F4F9] dark:hover:bg-slate-700 cursor-pointer"
                                                                    >
                                                                        <span>Xem</span>
                                                                        {(currentOverride === 'INHERIT' || currentOverride === 'VIEWER') && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleMemberOverride(member.userId, 'EDITOR')}
                                                                        className="w-full flex items-center justify-between px-3.5 py-2 text-left text-[13px] font-normal hover:bg-[#F0F4F9] dark:hover:bg-slate-700 cursor-pointer"
                                                                    >
                                                                        <span>Chỉnh sửa</span>
                                                                        {currentOverride === 'EDITOR' && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                                                    </button>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleMemberOverride(member.userId, 'INHERIT')}
                                                                        className="w-full flex items-center justify-between px-3.5 py-2 text-left text-[13px] font-normal hover:bg-[#F0F4F9] dark:hover:bg-slate-700 cursor-pointer"
                                                                    >
                                                                        <span>Chỉnh sửa</span>
                                                                        {(currentOverride === 'INHERIT' || currentOverride === 'EDITOR') && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleMemberOverride(member.userId, 'VIEWER')}
                                                                        className="w-full flex items-center justify-between px-3.5 py-2 text-left text-[13px] font-normal hover:bg-[#F0F4F9] dark:hover:bg-slate-700 cursor-pointer"
                                                                    >
                                                                        <span>Xem</span>
                                                                        {currentOverride === 'VIEWER' && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                                                    </button>
                                                                </>
                                                            )}

                                                            <div className="border-t border-gray-100 dark:border-slate-700 my-1" />
                                                            <button
                                                                type="button"
                                                                onClick={() => handleMemberOverride(member.userId, 'DENY')}
                                                                className="w-full flex items-center justify-between px-3.5 py-2 text-left text-[13px] font-normal hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 cursor-pointer"
                                                            >
                                                                <span>Xóa</span>
                                                                {currentOverride === 'DENY' && <Check className="w-4 h-4 text-red-600" />}
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </div>
                );
            })()}
            <div
                className="w-[512px] max-w-full bg-white dark:bg-[#1E1F20] rounded-[12px] shadow-[0_4px_24px_rgba(0,0,0,0.18)] flex flex-col text-[#1F1F1F] dark:text-[#E3E3E3] transition-all duration-300 shrink-0"
            >
                {/* 1. Header Google Drive Chuẩn (text-[22px] font-normal) */}
                <div className="px-6 pt-5 pb-3 flex items-center justify-between">
                    <h2 className="text-[22px] font-normal leading-tight text-[#1F1F1F] dark:text-[#E3E3E3] truncate tracking-tight">
                        Chia sẻ &quot;{titleName}&quot;
                    </h2>
                    <div className="flex items-center gap-1 shrink-0 -mr-2">
                        <button
                            type="button"
                            title="Trợ giúp"
                            className="w-10 h-10 flex items-center justify-center text-[#444746] dark:text-slate-400 hover:bg-[#F0F4F9] dark:hover:bg-slate-800 rounded-full transition cursor-pointer"
                        >
                            <HelpCircle className="w-5 h-5 stroke-[1.75]" />
                        </button>
                        <button
                            type="button"
                            title="Cài đặt"
                            className="w-10 h-10 flex items-center justify-center text-[#444746] dark:text-slate-400 hover:bg-[#F0F4F9] dark:hover:bg-slate-800 rounded-full transition cursor-pointer"
                        >
                            <Settings className="w-5 h-5 stroke-[1.75]" />
                        </button>
                    </div>
                </div>

                {/* Body có khoảng cách thoáng tự nhiên */}
                <div className="px-6 py-2.5 space-y-6">
                    {/* 2. Ô input thêm người/phòng ban chuẩn Drive (border viền xám mảnh, không icon thừa) */}
                    <div ref={searchRef} className="relative">
                        <div className="relative flex items-center h-[48px] border border-[#747775] hover:border-[#1F1F1F] dark:border-slate-600 dark:hover:border-slate-400 focus-within:!border-[#0B57D0] focus-within:ring-1 focus-within:ring-[#0B57D0] rounded-[8px] px-4 transition bg-white dark:bg-[#1E1F20]">
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setIsSearchOpen(true);
                                }}
                                onFocus={() => setIsSearchOpen(true)}
                                placeholder="Thêm người, nhóm, không gian và sự kiện trên lịch"
                                className="w-full text-[14px] text-[#1F1F1F] dark:text-[#E3E3E3] placeholder-[#444746] dark:placeholder-slate-400 bg-transparent outline-none"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    className="p-1 text-[#444746] hover:text-[#1F1F1F] cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                        </div>

                        {/* Gợi ý tìm kiếm */}
                        {isSearchOpen && (searchSuggestions.depts.length > 0 || searchSuggestions.users.length > 0) && (
                            <div className="absolute top-full left-0 right-0 mt-1.5 bg-white dark:bg-[#282A2C] rounded-[12px] shadow-[0_4px_12px_rgba(0,0,0,0.15)] border border-gray-100 dark:border-slate-700 py-2 z-30 max-h-60 overflow-y-auto animate-in fade-in duration-100">
                                {searchSuggestions.depts.length > 0 && (
                                    <div className="px-3 py-1">
                                        <div className="text-[11px] font-medium text-[#444746] dark:text-slate-400 uppercase tracking-wider mb-1 px-1">
                                            Phòng ban
                                        </div>
                                        {searchSuggestions.depts.map((dept) => (
                                            <button
                                                key={dept.id}
                                                type="button"
                                                onClick={() => handleAddDepartment(dept)}
                                                className="w-full flex items-center justify-between px-2.5 py-2 hover:bg-[#F0F4F9] dark:hover:bg-slate-700/60 rounded-lg text-left transition cursor-pointer"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-8 h-8 rounded-full bg-[#E8DEF8] dark:bg-purple-950/60 text-[#1D192B] dark:text-purple-300 flex items-center justify-center shrink-0">
                                                        <Building2 className="w-4 h-4" />
                                                    </div>
                                                    <div className="truncate text-[13.5px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                                                        {dept.name}
                                                    </div>
                                                </div>
                                                <span className="text-[12px] text-[#444746] dark:text-slate-400 shrink-0">
                                                    {dept.members ? dept.members.length : 0} người
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {searchSuggestions.users.length > 0 && (
                                    <div className="px-3 py-1 border-t border-gray-100 dark:border-slate-800">
                                        <div className="text-[11px] font-medium text-[#444746] dark:text-slate-400 uppercase tracking-wider my-1 px-1">
                                            Cá nhân
                                        </div>
                                        {searchSuggestions.users.map((user) => (
                                            <button
                                                key={user.id}
                                                type="button"
                                                onClick={() => handleAddUser(user)}
                                                className="w-full flex items-center justify-between px-2.5 py-2 hover:bg-[#F0F4F9] dark:hover:bg-slate-700/60 rounded-lg text-left transition cursor-pointer"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <UserAvatar
                                                        name={user.name}
                                                        email={user.email}
                                                        avatarUrl={(user as any).avatarUrl}
                                                        size="lg"
                                                    />
                                                    <div className="min-w-0 truncate">
                                                        <div className="truncate text-[13.5px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                                                            {user.name}
                                                        </div>
                                                        <div className="truncate text-[12px] text-[#444746] dark:text-slate-400">
                                                            {user.email}
                                                        </div>
                                                    </div>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* 3. Section: Những người có quyền truy cập */}
                    <div>
                        <h3 className="text-[14px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3] mb-3">
                            Những người có quyền truy cập
                        </h3>

                        {isLoading ? (
                            <div className="py-6 flex items-center justify-center">
                                <div className="w-6 h-6 border-2 border-[#0B57D0] border-t-transparent rounded-full animate-spin" />
                            </div>
                        ) : (
                            <div className="space-y-3.5">
                                {/* Chủ sở hữu */}
                                {(displayedOwner || (!isFile && directDepts.length > 0)) && (
                                    <div className="flex items-center justify-between py-0.5">
                                        {displayedOwner ? (
                                            <div className="flex items-center gap-3 min-w-0">
                                                <UserAvatar
                                                    name={displayedOwner.name}
                                                    email={displayedOwner.email}
                                                    avatarUrl={displayedOwner.avatarUrl}
                                                    isCurrentUser={isCurrentUserOwner}
                                                    size="lg"
                                                />
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-[13.5px] text-[#1F1F1F] dark:text-[#E3E3E3] truncate">
                                                            {displayedOwner.name}
                                                        </span>
                                                        {isCurrentUserOwner && (
                                                            <span className="text-[13px] text-[#444746] dark:text-slate-400 font-normal">
                                                                (you)
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-[12px] text-[#444746] dark:text-slate-400 truncate">
                                                        {displayedOwner.email}
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-9 h-9 rounded-full bg-[#F0F4F9] dark:bg-slate-800 flex items-center justify-center shrink-0">
                                                    <Crown className="w-4 h-4 text-[#444746] dark:text-slate-400" />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-[13.5px] text-[#1F1F1F] dark:text-[#E3E3E3] truncate">
                                                        Chưa có chủ sở hữu
                                                    </div>
                                                    <div className="text-[12px] text-[#444746] dark:text-slate-400 truncate">
                                                        Chọn chủ sở hữu cho bộ phận
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                        
                                        {!isFile && canManageOwner ? (
                                            <div className="relative shrink-0" data-dropdown-container>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setOwnerSearchQuery('');
                                                        setIsOwnerPickerOpen((prev) => !prev);
                                                    }}
                                                    className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-[13.5px] font-medium transition cursor-pointer select-none ${
                                                        isOwnerPickerOpen
                                                            ? 'bg-[#E8F0FE] dark:bg-blue-950/60 text-[#0B57D0] dark:text-[#7CBBF3]'
                                                            : 'hover:bg-[#F0F4F9] dark:hover:bg-slate-800 text-[#0B57D0] dark:text-[#7CBBF3]'
                                                    }`}
                                                    title="Chuyển quyền sở hữu thư mục"
                                                >
                                                    <span>{displayedOwner ? 'Chủ sở hữu' : 'Chọn chủ sở hữu'}</span>
                                                    <ChevronDown className={`w-4 h-4 text-[#0B57D0] dark:text-[#7CBBF3] transition-transform duration-200 ${isOwnerPickerOpen ? '-rotate-90' : ''}`} />
                                                </button>
                                            </div>
                                        ) : (
                                            <span className="text-[13.5px] text-[#444746] dark:text-slate-400 shrink-0 font-normal">
                                                Chủ sở hữu
                                            </span>
                                        )}
                                    </div>
                                )}

                                {/* Danh sách Phòng ban */}
                                {directDepts.map((dept) => {
                                    const fullDept = departments.find((d) => String(d.id) === String(dept.id));
                                    // Loại trừ Chủ sở hữu (Owner) khỏi danh sách thành viên phòng ban vì chủ sở hữu luôn có toàn quyền
                                    const deptMembers = (fullDept?.members || []).filter(
                                        (m) => !displayedOwner || String(m.userId) !== String(displayedOwner.id)
                                    );
                                    const isLeftActive = activeLeftDeptId === String(dept.id);
                                    const dropdownKey = `dept-${dept.id}`;
                                    const isDeptDropdownActive = openDropdownId === dropdownKey;

                                    return (
                                        <div key={dept.id} className={`space-y-1.5 relative ${isDeptDropdownActive ? 'z-50' : 'z-20'}`}>
                                            <div
                                                onClick={() => toggleDeptExpand(dept.id)}
                                                className={`flex items-center justify-between py-1 px-2 -mx-2 rounded-[8px] cursor-pointer transition ${
                                                    isLeftActive
                                                        ? 'bg-[#E8F0FE]/70 dark:bg-blue-950/30'
                                                        : 'hover:bg-[#F0F4F9]/70 dark:hover:bg-slate-800/50'
                                                }`}
                                                title="Bấm để xem và chỉnh quyền từng thành viên"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-8 h-8 rounded-full bg-[#E8DEF8] dark:bg-purple-950/60 text-[#1D192B] dark:text-purple-300 flex items-center justify-center shrink-0">
                                                        <Building2 className="w-4 h-4" />
                                                    </div>
                                                    <div className="min-w-0" title={dept.isInherited ? `Kế thừa từ ${dept.inheritedFromName || 'thư mục cha'}` : undefined}>
                                                        <div className="text-[13.5px] text-[#1F1F1F] dark:text-[#E3E3E3] truncate font-normal flex items-center gap-1.5">
                                                            <span>{dept.name}</span>
                                                            <span className="text-[11px] text-[#0B57D0] dark:text-[#7CBBF3] font-normal">
                                                                {isLeftActive ? '(Đang xem)' : ''}
                                                            </span>
                                                        </div>
                                                        <div className="text-[12px] text-[#444746] dark:text-slate-400 truncate">
                                                            Nhóm • {dept.memberCount || deptMembers.length || 0} thành viên
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Custom Material Dropdown cho Phòng ban */}
                                                <div className="flex items-center gap-1 shrink-0 relative" data-dropdown-container onClick={(e) => e.stopPropagation()}>
                                                    <button
                                                        type="button"
                                                        onClick={() => setOpenDropdownId(openDropdownId === dropdownKey ? null : dropdownKey)}
                                                        className="h-[32px] px-2 rounded-[4px] hover:bg-[#F0F4F9] dark:hover:bg-slate-800 text-[13.5px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-1 transition cursor-pointer"
                                                    >
                                                        <span>{dept.level === 'EDITOR' ? 'Chỉnh sửa' : 'Xem'}</span>
                                                        <ChevronDown className="w-4 h-4 text-[#444746]" />
                                                    </button>

                                                    {openDropdownId === dropdownKey && (
                                                        <div className="absolute right-0 top-full mt-1 bg-white dark:bg-[#282A2C] rounded-2xl shadow-xl border border-gray-200 dark:border-slate-800 py-1.5 z-[60] w-48 animate-in fade-in duration-100">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeptLevelChange(dept.id, 'VIEWER')}
                                                                className="w-full flex items-center justify-between px-4 py-2 text-left text-[13.5px] hover:bg-[#F0F4F9] dark:hover:bg-slate-700 text-[#1F1F1F] dark:text-[#E3E3E3] cursor-pointer"
                                                            >
                                                                <span>Xem</span>
                                                                {dept.level === 'VIEWER' && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeptLevelChange(dept.id, 'EDITOR')}
                                                                className="w-full flex items-center justify-between px-4 py-2 text-left text-[13.5px] hover:bg-[#F0F4F9] dark:hover:bg-slate-700 text-[#1F1F1F] dark:text-[#E3E3E3] cursor-pointer"
                                                            >
                                                                <span>Chỉnh sửa</span>
                                                                {dept.level === 'EDITOR' && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                                            </button>
                                                            <div className="border-t border-gray-100 dark:border-slate-700 my-1" />
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    handleRemoveDepartment(dept.id);
                                                                    setOpenDropdownId(null);
                                                                }}
                                                                className="w-full px-4 py-2 text-left text-[13.5px] hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 cursor-pointer"
                                                            >
                                                                Xóa quyền
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}

                                {/* Danh sách Cá nhân trực tiếp */}
                                {directUsers
                                    .filter((u) => !directDepts.some((d) => {
                                        const fd = departments.find((x) => String(x.id) === String(d.id));
                                        return fd?.members?.some((m) => String(m.userId) === String(u.id));
                                    }))
                                    .map((user) => {
                                        const userDropdownKey = `user-${user.id}`;
                                        let userRoleText = 'Xem';
                                        if (user.level === 'EDITOR') userRoleText = 'Chỉnh sửa';
                                        if (user.level === 'DENY') userRoleText = 'Chặn truy cập';

                                        return (
                                            <div key={user.id} className="flex items-center justify-between py-0.5">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <UserAvatar
                                                        name={user.name}
                                                        email={user.email}
                                                        avatarUrl={(user as any).avatarUrl}
                                                        size="lg"
                                                    />
                                                    <div className="min-w-0" title={user.isInherited ? `Kế thừa từ ${user.inheritedFromName || 'thư mục cha'}` : undefined}>
                                                        <div className="text-[13.5px] text-[#1F1F1F] dark:text-[#E3E3E3] truncate font-normal">
                                                            {user.name}
                                                        </div>
                                                        <div className="text-[12px] text-[#444746] dark:text-slate-400 truncate">
                                                            {user.email}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1 shrink-0 relative" data-dropdown-container>
                                                    <button
                                                        type="button"
                                                        onClick={() => setOpenDropdownId(openDropdownId === userDropdownKey ? null : userDropdownKey)}
                                                        className="h-[32px] px-3 rounded-[4px] hover:bg-[#F0F4F9] dark:hover:bg-slate-800 text-[13.5px] text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-1 transition cursor-pointer"
                                                    >
                                                        <span>{userRoleText}</span>
                                                        <ChevronDown className="w-4 h-4 text-[#444746]" />
                                                    </button>

                                                    {openDropdownId === userDropdownKey && (
                                                        <div className="absolute right-0 top-full mt-1 bg-white dark:bg-[#282A2C] rounded-2xl shadow-xl border border-gray-200 dark:border-slate-800 py-1.5 z-50 w-44 animate-in fade-in duration-100">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleUserLevelChange(user.id, 'VIEWER')}
                                                                className="w-full flex items-center justify-between px-3.5 py-2 text-left text-[13px] hover:bg-[#F0F4F9] dark:hover:bg-slate-700 text-[#1F1F1F] dark:text-[#E3E3E3] cursor-pointer"
                                                            >
                                                                <span>Xem</span>
                                                                {user.level === 'VIEWER' && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleUserLevelChange(user.id, 'EDITOR')}
                                                                className="w-full flex items-center justify-between px-3.5 py-2 text-left text-[13px] hover:bg-[#F0F4F9] dark:hover:bg-slate-700 text-[#1F1F1F] dark:text-[#E3E3E3] cursor-pointer"
                                                            >
                                                                <span>Chỉnh sửa</span>
                                                                {user.level === 'EDITOR' && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                                            </button>

                                                            <div className="border-t border-gray-100 dark:border-slate-700 my-1" />
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    handleRemoveUser(user.id);
                                                                    setOpenDropdownId(null);
                                                                }}
                                                                className="w-full px-3.5 py-2 text-left text-[13px] hover:bg-red-50 text-red-600 cursor-pointer"
                                                            >
                                                                Xóa quyền
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                            </div>
                        )}
                    </div>

                    {/* 4. Section: Quyền truy cập chung (General access) Chuẩn Google Drive */}
                    <div className="pt-1 relative z-10">
                        <h3 className="text-[14px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3] mb-3">
                            Quyền truy cập chung
                        </h3>

                        <div className="flex items-center justify-between py-1">
                            <div className="flex items-center gap-3 min-w-0">
                                {/* Icon tròn nằm ở GIỮA theo chiều dọc so với 2 dòng chữ bên cạnh */}
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                    scope === 'Toàn công ty' 
                                        ? 'bg-[#CBF0D8] text-[#146C2E] dark:bg-emerald-950 dark:text-emerald-300' 
                                        : 'bg-[#E0E2EC] text-[#444746] dark:bg-slate-800 dark:text-slate-300'
                                }`}>
                                    {scope === 'Toàn công ty' ? (
                                        <Globe className="w-4 h-4" />
                                    ) : (
                                        <Lock className="w-4 h-4" />
                                    )}
                                </div>

                                {/* Hai dòng chữ thẳng hàng tuyệt đối với nhau theo chiều dọc */}
                                <div className="flex flex-col min-w-0">
                                    {/* Dòng 1: Dropdown phạm vi (Bị hạn chế / Toàn công ty) */}
                                    <div className="relative inline-block" data-dropdown-container>
                                        <button
                                            type="button"
                                            onClick={() => setOpenDropdownId(openDropdownId === 'scope-dropdown' ? null : 'scope-dropdown')}
                                            className="h-[28px] -ml-2 px-2 rounded-[4px] hover:bg-[#F0F4F9] dark:hover:bg-slate-800 text-[13.5px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-1 transition cursor-pointer"
                                        >
                                            <span>
                                                {scope === 'Toàn công ty' ? 'Toàn công ty' : (scope === 'Riêng tư' ? 'Riêng tư' : 'Hạn chế')}
                                            </span>
                                            <ChevronDown className="w-4 h-4 text-[#444746]" />
                                        </button>

                                        {openDropdownId === 'scope-dropdown' && (
                                            <div className="absolute left-0 top-full mt-1 bg-white dark:bg-[#282A2C] rounded-2xl shadow-xl border border-gray-200 dark:border-slate-800 py-1.5 z-50 w-56 animate-in fade-in duration-100">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setScope('Hạn chế');
                                                        setOpenDropdownId(null);
                                                    }}
                                                    className="w-full flex items-center justify-between px-4 py-2.5 text-left text-[13.5px] hover:bg-[#F0F4F9] dark:hover:bg-slate-700 text-[#1F1F1F] dark:text-[#E3E3E3] cursor-pointer"
                                                >
                                                    <span>Hạn chế</span>
                                                    {scope === 'Hạn chế' && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setScope('Toàn công ty');
                                                        setOpenDropdownId(null);
                                                    }}
                                                    className="w-full flex items-center justify-between px-4 py-2.5 text-left text-[13.5px] hover:bg-[#F0F4F9] dark:hover:bg-slate-700 text-[#1F1F1F] dark:text-[#E3E3E3] cursor-pointer"
                                                >
                                                    <span>Toàn công ty</span>
                                                    {scope === 'Toàn công ty' && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {/* Dòng 2: Chú thích (thẳng hàng chuẩn với chữ dòng 1) */}
                                    <div className="text-[12px] text-[#444746] dark:text-slate-400 leading-snug">
                                        {scope === 'Toàn công ty' && 'Bất kỳ ai trong công ty có đường liên kết này đều có thể truy cập'}
                                        {scope === 'Hạn chế' && 'Chỉ những người có quyền truy cập mới có thể mở bằng đường liên kết này'}
                                        {scope === 'Riêng tư' && 'Chỉ duy nhất người tạo và quản trị viên mới có quyền'}
                                    </div>
                                </div>
                            </div>

                            {/* Vai trò bên phải: Chỉ hiện khi chọn "Toàn công ty" (chuẩn Google Drive) */}
                            {scope === 'Toàn công ty' && (
                            <div className="relative shrink-0 ml-2" data-dropdown-container>
                                <button
                                    type="button"
                                    onClick={() => setOpenDropdownId(openDropdownId === 'general-role-dropdown' ? null : 'general-role-dropdown')}
                                    className="h-[32px] px-2 rounded-[4px] hover:bg-[#F0F4F9] dark:hover:bg-slate-800 text-[13.5px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-1 transition cursor-pointer"
                                >
                                    <span>{generalRole === 'EDITOR' ? 'Chỉnh sửa' : 'Xem'}</span>
                                    <ChevronDown className="w-4 h-4 text-[#444746]" />
                                </button>

                                {openDropdownId === 'general-role-dropdown' && (
                                    <div className="absolute right-0 top-full mt-1 bg-white dark:bg-[#282A2C] rounded-2xl shadow-xl border border-gray-200 dark:border-slate-800 py-1.5 z-50 w-44 animate-in fade-in duration-100">
                                        <div className="px-4 pt-1 pb-1.5 text-[11px] font-semibold text-[#444746] dark:text-slate-400 tracking-wider uppercase">
                                            VAI TRÒ
                                        </div>

                                        {/* Tùy chọn 1: Xem */}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setGeneralRole('VIEWER');
                                                setOpenDropdownId(null);
                                            }}
                                            className="w-full flex items-center justify-between px-4 py-2 text-left text-[13.5px] hover:bg-[#F0F4F9] dark:hover:bg-slate-700 text-[#1F1F1F] dark:text-[#E3E3E3] cursor-pointer"
                                        >
                                            <span>Xem</span>
                                            {generalRole === 'VIEWER' && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                        </button>

                                        {/* Tùy chọn 2: Chỉnh sửa */}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setGeneralRole('EDITOR');
                                                setOpenDropdownId(null);
                                            }}
                                            className="w-full flex items-center justify-between px-4 py-2 text-left text-[13.5px] hover:bg-[#F0F4F9] dark:hover:bg-slate-700 text-[#1F1F1F] dark:text-[#E3E3E3] cursor-pointer"
                                        >
                                            <span>Chỉnh sửa</span>
                                            {generalRole === 'EDITOR' && <Check className="w-4 h-4 text-[#0B57D0]" />}
                                        </button>
                                    </div>
                                )}
                            </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* 5. Footer Google Drive Chuẩn (Chỉ 2 nút: Sao chép liên kết bên trái, Xong bên phải) */}
                <div className="px-6 pt-3 pb-5 flex items-center justify-between border-t border-transparent">
                    <button
                        type="button"
                        onClick={handleCopyLink}
                        className="inline-flex items-center gap-2 text-[#0B57D0] dark:text-[#A8C7FA] hover:bg-[#0B57D0]/10 dark:hover:bg-blue-950/40 border border-[#747775] dark:border-slate-600 rounded-full px-5 py-2 text-[14px] font-medium transition cursor-pointer shrink-0"
                    >
                        <Link2 className="w-4 h-4 rotate-[-45deg]" />
                        <span>Sao chép đường liên kết</span>
                    </button>

                    <button
                        type="button"
                        disabled={isSaving}
                        onClick={handleSave}
                        className="px-6 py-2 text-[14px] font-medium bg-[#0B57D0] hover:bg-[#0842A0] text-white rounded-full shadow-none hover:shadow transition disabled:opacity-50 cursor-pointer shrink-0"
                    >
                        {isSaving ? 'Đang lưu...' : 'Xong'}
                    </button>
                </div>
            </div>

            {/* Panel mở rộng bên phải để chọn Chủ sở hữu */}
            {!isFile && canManageOwner && (
                <div
                    className={`transition-all duration-300 ease-out overflow-hidden shrink-0 flex ${
                        isOwnerPickerOpen
                            ? 'w-[320px] opacity-100 ml-3'
                            : 'w-0 opacity-0 ml-0 pointer-events-none'
                    }`}
                >
                    <div className="w-[320px] bg-white dark:bg-[#1E1F20] rounded-[12px] shadow-[0_4px_24px_rgba(0,0,0,0.18)] border border-gray-100 dark:border-slate-700/80 flex flex-col max-h-[540px] text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3]">
                        <div className="px-4 pt-4 pb-3 border-b border-gray-100 dark:border-slate-800 shrink-0">
                            <div className="flex items-center justify-between mb-2.5">
                                <span className="text-[14px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
                                    Chọn Chủ sở hữu mới
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setIsOwnerPickerOpen(false)}
                                    className="w-7 h-7 flex items-center justify-center rounded-full text-[#444746] dark:text-slate-400 hover:bg-[#F0F4F9] dark:hover:bg-slate-800 transition cursor-pointer"
                                    title="Đóng"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <div className="relative">
                                <input
                                    type="text"
                                    value={ownerSearchQuery}
                                    onChange={(e) => setOwnerSearchQuery(e.target.value)}
                                    placeholder="Tìm nhân viên..."
                                    className="w-full pl-8 pr-3 py-1.5 bg-[#F0F4F9] dark:bg-slate-800 rounded-[8px] text-[13px] border border-transparent focus:border-[#0B57D0] focus:bg-white dark:focus:bg-slate-900 outline-none transition"
                                />
                                <Search className="w-4 h-4 text-[#444746] dark:text-slate-400 absolute left-2.5 top-2" />
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto py-1.5 divide-y divide-gray-100 dark:divide-slate-800 max-h-[420px]">
                            {(() => {
                                const q = ownerSearchQuery.toLowerCase().trim();
                                const deptGroups = directDepts
                                    .map((d) => {
                                        const fullDept = departments.find((x) => String(x.id) === String(d.id));
                                        const memberIds = new Set((fullDept?.members || []).map((m) => String(m.userId)));
                                        const matched = users
                                            .filter((u) => memberIds.has(String(u.id)))
                                            .filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
                                        return { id: d.id, name: d.name, list: matched };
                                    })
                                    .filter((g) => g.list.length > 0);
                                const otherUsers = users
                                    .filter((u) => !deptMemberUserIds.has(String(u.id)))
                                    .filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));

                                return (
                                    <>
                                        {deptGroups.map((group) => (
                                            <div key={group.id} className="py-1">
                                                <div className="px-4 py-1 text-[11px] font-normal text-[#0B57D0] dark:text-[#7CBBF3] bg-[#F0F4F9]/70 dark:bg-blue-950/20 uppercase tracking-wider flex items-center justify-between">
                                                    <span>Thành viên {group.name}</span>
                                                    <span className="text-[10px] font-normal lowercase">({group.list.length} người)</span>
                                                </div>
                                                {group.list.map((u) => {
                                                    const isCurrentOwner = displayedOwner && String(displayedOwner.id) === String(u.id);
                                                    return (
                                                        <button
                                                            key={`${group.id}-${u.id}`}
                                                            type="button"
                                                            onClick={() => handleTransferOwner(u)}
                                                            className={`w-full px-4 py-2 flex items-center justify-between text-left hover:bg-[#F0F4F9] dark:hover:bg-slate-800/80 transition cursor-pointer ${
                                                                isCurrentOwner ? 'bg-blue-50/70 dark:bg-blue-950/40 text-[#0B57D0] font-normal' : 'text-[#1F1F1F] dark:text-[#E3E3E3]'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <UserAvatar
                                                                    name={u.name}
                                                                    email={u.email}
                                                                    avatarUrl={u.avatarUrl}
                                                                    size="md"
                                                                />
                                                                <div className="min-w-0">
                                                                    <div className="truncate font-normal text-[13px]">{u.name}</div>
                                                                    <div className="truncate text-[11.5px] text-[#444746] dark:text-slate-400">{u.email}</div>
                                                                </div>
                                                            </div>
                                                            {isCurrentOwner && <Check className="w-4 h-4 text-[#0B57D0] shrink-0 ml-2" />}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        ))}

                                        {otherUsers.length > 0 && (
                                            <div className="py-1">
                                                <div className="px-4 py-1 text-[11px] font-normal text-[#444746] dark:text-slate-400 bg-gray-50/80 dark:bg-slate-800/40 uppercase tracking-wider">
                                                    Nhân sự khác trong công ty
                                                </div>
                                                {otherUsers.map((u) => {
                                                    const isCurrentOwner = displayedOwner && String(displayedOwner.id) === String(u.id);
                                                    return (
                                                        <button
                                                            key={u.id}
                                                            type="button"
                                                            onClick={() => handleTransferOwner(u)}
                                                            className={`w-full px-4 py-2 flex items-center justify-between text-left hover:bg-[#F0F4F9] dark:hover:bg-slate-800/80 transition cursor-pointer ${
                                                                isCurrentOwner ? 'bg-blue-50/70 dark:bg-blue-950/40 text-[#0B57D0] font-normal' : 'text-[#1F1F1F] dark:text-[#E3E3E3]'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <UserAvatar
                                                                    name={u.name}
                                                                    email={u.email}
                                                                    avatarUrl={u.avatarUrl}
                                                                    size="md"
                                                                />
                                                                <div className="min-w-0">
                                                                    <div className="truncate font-normal text-[13px]">{u.name}</div>
                                                                    <div className="truncate text-[11.5px] text-[#444746] dark:text-slate-400">{u.email}</div>
                                                                </div>
                                                            </div>
                                                            {isCurrentOwner && <Check className="w-4 h-4 text-[#0B57D0] shrink-0 ml-2" />}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {deptGroups.length === 0 && otherUsers.length === 0 && (
                                            <div className="px-4 py-6 text-center text-xs text-gray-400">
                                                Không tìm thấy nhân viên phù hợp
                                            </div>
                                        )}
                                    </>
                                );
                            })()}
                        </div>
                    </div>
                </div>
            )}
            </div>
        </div>
    );
}
