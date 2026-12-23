'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { usePageBreadcrumb } from '@/lib/breadcrumb-context';
import DepartmentList from '@/components/departments/DepartmentList';
import DepartmentMembersPanel from '@/components/departments/DepartmentMembersPanel';
import { CreateDepartmentModal, AddMemberModal, ConfirmDeleteMemberModal, RenameDepartmentModal, ConfirmDeleteDepartmentModal } from '@/components/departments/DepartmentModals';
import departmentService, { DepartmentDto } from '@/services/department/departmentService';
import userService, { UserDto } from '@/services/user/userService';
import type { Department, DepartmentRole } from '@/lib/types';
import toast from 'react-hot-toast';

function mapDepartmentDto(d: DepartmentDto): Department {
    return {
        id: d.id,
        name: d.name,
        members: (d.members || []).map((m) => ({
            userId: m.userId,
            name: m.name,
            email: m.email,
            role: m.role as DepartmentRole,
            avatarInitial: m.name ? m.name.charAt(0).toUpperCase() : '?',
            avatarColor: 'bg-blue-100 text-blue-700',
            avatarUrl: m.avatarUrl,
            status: m.status,
        })),
    };
}

export default function DepartmentsPage() {
    usePageBreadcrumb(['Quản lý phòng ban']);
    const router = useRouter();
    const [authorized, setAuthorized] = useState<boolean | null>(null);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [selectedId, setSelectedId] = useState<string | number>('');
    const [allUsers, setAllUsers] = useState<UserDto[]>([]);
    const [loading, setLoading] = useState(true);
    const loadSeqRef = useRef(0);

    // Modals state
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showAddMemberModal, setShowAddMemberModal] = useState(false);
    const [memberToDelete, setMemberToDelete] = useState<{ userId: string | number; name: string } | null>(null);
    const [departmentToRename, setDepartmentToRename] = useState<{ id: string | number; name: string } | null>(null);
    const [departmentToDelete, setDepartmentToDelete] = useState<{ id: string | number; name: string } | null>(null);

    useEffect(() => {
        try {
            const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
            const parsed = raw ? JSON.parse(raw) : null;
            const normalizedRole = String(parsed?.role || '').replace(/^ROLE_/i, '').toUpperCase();
            if (!parsed || normalizedRole !== 'ADMIN') {
                setAuthorized(false);
                toast.error('Bạn không có quyền truy cập trang Quản lý phòng ban', { id: 'dept-forbidden' });
                router.replace('/home');
                return;
            }
            setAuthorized(true);
        } catch {
            setAuthorized(false);
            router.replace('/home');
        }
    }, [router]);

    const loadDepartments = useCallback(async (preferredId?: string | number | null) => {
        const seq = ++loadSeqRef.current;
        setLoading(true);
        try {
            const [deptData, userData] = await Promise.allSettled([
                departmentService.getDepartments(),
                userService.getUsers()
            ]);

            if (seq !== loadSeqRef.current) return;

            if (userData.status === 'fulfilled') {
                setAllUsers(userData.value);
            } else {
                toast.error('Không thể tải danh sách nhân viên');
            }

            if (deptData.status === 'fulfilled') {
                const mapped = deptData.value.map(mapDepartmentDto);
                setDepartments(mapped);
                setSelectedId((prev) => {
                    if (preferredId !== undefined && preferredId !== null && preferredId !== '') {
                        return preferredId;
                    }
                    if (prev && mapped.some((d) => d.id.toString() === prev.toString())) {
                        return prev;
                    }
                    return mapped.length > 0 ? mapped[0].id : '';
                });
            } else {
                toast.error('Không thể tải danh sách phòng ban');
            }
        } finally {
            if (seq === loadSeqRef.current) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        if (authorized) {
            loadDepartments(null);
        }
    }, [authorized, loadDepartments]);

    const selectedDept = departments.find((d) => d.id.toString() === selectedId.toString()) ?? departments[0];

    async function handleAddMember(userId: string | number, role: DepartmentRole) {
        if (!selectedDept) return;
        const targetDeptId = selectedDept.id;
        try {
            const updatedDto = await departmentService.addMember(targetDeptId, userId, role);
            const updated = mapDepartmentDto(updatedDto);
            // Cập nhật lại phòng ban đích và loại user khỏi phòng ban cũ (nếu chuyển phòng)
            setDepartments((prev) =>
                prev.map((d) =>
                    d.id.toString() === targetDeptId.toString()
                        ? updated
                        : { ...d, members: d.members.filter((m) => m.userId.toString() !== userId.toString()) }
                )
            );
            toast.success('Đã thêm thành viên vào phòng ban!');
        } catch (err: any) {
            toast.error('Thêm thành viên thất bại: ' + (err?.message || err));
            throw err;
        }
    }

    async function handleRemoveMemberConfirm() {
        if (!selectedDept || !memberToDelete) return;
        const targetDeptId = selectedDept.id;
        const targetUserId = memberToDelete.userId;
        try {
            await departmentService.removeMember(targetDeptId, targetUserId);
            setDepartments((prev) =>
                prev.map((d) =>
                    d.id.toString() === targetDeptId.toString()
                        ? { ...d, members: d.members.filter((m) => m.userId.toString() !== targetUserId.toString()) }
                        : d
                )
            );
            setMemberToDelete(null);
            toast.success('Đã xóa thành viên khỏi phòng ban!');
        } catch (err: any) {
            toast.error('Xóa thành viên thất bại: ' + (err?.message || err));
            throw err;
        }
    }

    async function handleChangeRole(userId: string | number, role: DepartmentRole) {
        if (!selectedDept) return;
        const targetDeptId = selectedDept.id;
        try {
            const updatedDto = await departmentService.updateMemberRole(targetDeptId, userId, role);
            const updated = mapDepartmentDto(updatedDto);
            setDepartments((prev) =>
                prev.map((d) => (d.id.toString() === targetDeptId.toString() ? updated : d))
            );
            toast.success('Đã cập nhật vai trò thành viên!');
        } catch (err: any) {
            toast.error('Cập nhật vai trò thất bại: ' + (err?.message || err));
        }
    }

    async function handleCreateDepartment(name: string) {
        try {
            const newDto = await departmentService.createDepartment(name);
            const created = mapDepartmentDto(newDto);
            setDepartments((prev) => [...prev, created]);
            setSelectedId(created.id);
            toast.success('Tạo phòng ban thành công!');
        } catch (err: any) {
            toast.error('Tạo phòng ban thất bại: ' + (err?.message || err));
            throw err;
        }
    }

    async function handleRenameDepartment(newName: string) {
        if (!departmentToRename) return;
        try {
            const updatedDto = await departmentService.updateDepartmentName(departmentToRename.id, newName);
            const updated = mapDepartmentDto(updatedDto);
            setDepartments((prev) =>
                prev.map((d) => (d.id.toString() === updated.id.toString() ? updated : d))
            );
            setDepartmentToRename(null);
            toast.success('Cập nhật tên phòng ban thành công!');
        } catch (err: any) {
            toast.error('Cập nhật tên thất bại: ' + (err?.message || err));
            throw err;
        }
    }

    async function handleDeleteDepartmentConfirm() {
        if (!departmentToDelete) return;
        const targetId = departmentToDelete.id;
        try {
            await departmentService.deleteDepartment(targetId);
            setDepartments((prev) => {
                const remaining = prev.filter((d) => d.id.toString() !== targetId.toString());
                if (selectedId.toString() === targetId.toString()) {
                    setSelectedId(remaining.length > 0 ? remaining[0].id : '');
                }
                return remaining;
            });
            setDepartmentToDelete(null);
            toast.success('Đã xóa phòng ban thành công!');
        } catch (err: any) {
            toast.error('Xóa phòng ban thất bại: ' + (err?.message || err));
            throw err;
        }
    }

    if (authorized !== true) {
        return null;
    }

    return (
        <div className="px-6 pt-3 pb-6 relative h-full overflow-y-auto flex flex-col bg-white dark:bg-[#1E1F20]">

            {/* Header chuẩn Google Drive */}
            <div className="flex items-center justify-between pb-3 shrink-0 select-none">
                <h1 className="text-[20px] font-normal text-[#1F1F1F] dark:text-slate-100 tracking-normal">
                    Quản lý phòng ban
                </h1>
            </div>

            {loading && departments.length === 0 ? (
                <div className="flex gap-6 items-start animate-pulse flex-1 pt-2">
                    <div className="w-72 h-[420px] bg-slate-100 dark:bg-neutral-800 rounded-2xl"></div>
                    <div className="flex-1 h-[420px] bg-slate-100 dark:bg-neutral-800 rounded-2xl"></div>
                </div>
            ) : (
                <div className="flex gap-0 items-stretch flex-1 min-h-[480px] border-t border-[#E0E2E0] dark:border-neutral-800">
                    <DepartmentList
                        departments={departments}
                        selectedId={selectedDept?.id ?? ''}
                        onSelect={setSelectedId}
                        onCreate={() => setShowCreateModal(true)}
                        onRename={(dept) => setDepartmentToRename({ id: dept.id, name: dept.name })}
                        onDelete={(dept) => setDepartmentToDelete({ id: dept.id, name: dept.name })}
                    />
                    {selectedDept ? (
                        <DepartmentMembersPanel
                            department={selectedDept}
                            onOpenAddMember={() => setShowAddMemberModal(true)}
                            onOpenRemoveMember={(member) => setMemberToDelete({ userId: member.userId, name: member.name })}
                            onChangeRole={handleChangeRole}
                            onRename={(dept) => setDepartmentToRename({ id: dept.id, name: dept.name })}
                        />
                    ) : (
                        <div className="flex-1 bg-white dark:bg-[#1E1F20] rounded-2xl border border-[#E0E0E0] dark:border-neutral-800 p-8 flex flex-col items-center justify-center text-center select-none">
                            <Building2 className="w-10 h-10 text-[#747775]/60 mb-3 stroke-[1.5]" />
                            <p className="text-[14px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">Chưa có phòng ban nào</p>
                            <p className="text-[12.5px] text-[#747775] mt-1">Tạo phòng ban mới ở cột bên trái để bắt đầu quản lý nhân sự</p>
                        </div>
                    )}
                </div>
            )}

            {/* ── Modals ── */}
            {showCreateModal && (
                <CreateDepartmentModal
                    onClose={() => setShowCreateModal(false)}
                    onCreate={handleCreateDepartment}
                />
            )}

            {departmentToRename && (
                <RenameDepartmentModal
                    department={departmentToRename}
                    onClose={() => setDepartmentToRename(null)}
                    onRename={handleRenameDepartment}
                />
            )}

            {departmentToDelete && (
                <ConfirmDeleteDepartmentModal
                    department={departmentToDelete}
                    onClose={() => setDepartmentToDelete(null)}
                    onConfirm={handleDeleteDepartmentConfirm}
                />
            )}

            {showAddMemberModal && selectedDept && (
                <AddMemberModal
                    departmentName={selectedDept.name}
                    existingMemberIds={(selectedDept.members || []).map((m: any) => m.userId)}
                    allUsers={allUsers}
                    onClose={() => setShowAddMemberModal(false)}
                    onAdd={handleAddMember}
                />
            )}

            {memberToDelete && selectedDept && (
                <ConfirmDeleteMemberModal
                    memberName={memberToDelete.name}
                    departmentName={selectedDept.name}
                    onClose={() => setMemberToDelete(null)}
                    onConfirm={handleRemoveMemberConfirm}
                />
            )}
        </div>
    );
}
