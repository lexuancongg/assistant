'use client';

import React, { useEffect, useState, useMemo, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import {
    Check,
    List,
    LayoutGrid,
    Info,
    Folder,
    Download,
    Edit3,
    MoreVertical,
    Trash2,
    ExternalLink,
    X,
    Users,
    UserPlus,
    FileSpreadsheet,
    FileText,
    FileCode,
    FileBox,
    Presentation,
    Video,
    Archive,
    Image as ImageIcon,
    Headphones,
    Sparkles,
    Copy,
    Mic,
    FolderInput,
    Link2,
    SlidersHorizontal,
    ChevronRight,
    ChevronDown,
    Search,
    ArrowDown,
    ArrowUp,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { usePageBreadcrumb } from '@/lib/breadcrumb-context';
import fileManagementService, { FileItemDto } from '@/services/files/fileManagementService';
import folderService from '@/services/folder/folderService';
import ShareModal from '@/components/files/permissions/ShareModal';
import OnlyOfficeEditorModal from '@/components/files/OnlyOfficeEditorModal';
import { recordFileOpened } from '@/utils/fileOpenedTracker';
import apiClient, { API_ROOT, normalizeUrl } from '@/utils/api/apiClientFixed';
import FileThumbnailPreview from '@/components/files/FileThumbnailPreview';
import UserAvatar from '@/components/common/UserAvatar';

// Interface for Shared Item from real Database
interface SharedItem {
    id: string | number;
    name: string;
    isFolder?: boolean;
    fileType?: string;
    size?: string;
    folderId?: string | number | null;
    folderName?: string | null;
    sharedByEmail: string;
    sharedByName?: string;
    sharedDate: string;
    sharedTimestamp: number;
    group: string;
    thumbnailPath?: string;
}

function getItemKey(item: Pick<SharedItem, 'id' | 'isFolder'>): string {
    return `${item.isFolder ? 'folder' : 'file'}-${item.id}`;
}

// File Type visual configuration matching Google Drive
function getFileTypeConfig(extOrType: string, isFolder = false) {
    if (isFolder) {
        return {
            icon: Folder,
            color: 'text-[#444746] dark:text-slate-300',
            bgColor: 'bg-transparent',
            category: 'Thư mục',
        };
    }

    const ext = (extOrType || '').toLowerCase().replace(/^\./, '');

    if (['xlsx', 'xls', 'xlsm', 'csv'].includes(ext)) {
        return {
            icon: FileSpreadsheet,
            color: 'text-[#0f9d58] dark:text-emerald-400',
            bgColor: 'bg-emerald-100/90 dark:bg-emerald-950/60',
            category: 'Bảng tính',
        };
    }
    if (['docx', 'doc', 'txt', 'rtf'].includes(ext)) {
        return {
            icon: FileText,
            color: 'text-[#1a73e8] dark:text-blue-400',
            bgColor: 'bg-blue-100/90 dark:bg-blue-950/60',
            category: 'Tài liệu',
        };
    }
    if (['pptx', 'ppt'].includes(ext)) {
        return {
            icon: Presentation,
            color: 'text-[#f29900] dark:text-amber-400',
            bgColor: 'bg-amber-100/90 dark:bg-amber-950/60',
            category: 'Trình bày',
        };
    }
    if (ext === 'pdf') {
        return {
            icon: FileText,
            color: 'text-[#ea4335] dark:text-red-400',
            bgColor: 'bg-red-100/90 dark:bg-red-950/60',
            category: 'PDF',
        };
    }
    if (['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'].includes(ext)) {
        return {
            icon: ImageIcon,
            color: 'text-rose-700 dark:text-rose-400',
            bgColor: 'bg-rose-100/90 dark:bg-rose-950/60',
            category: 'Hình ảnh',
        };
    }
    if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
        return {
            icon: Video,
            color: 'text-purple-700 dark:text-purple-400',
            bgColor: 'bg-purple-100/90 dark:bg-purple-950/60',
            category: 'Video',
        };
    }
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
        return {
            icon: Archive,
            color: 'text-amber-600 dark:text-amber-400',
            bgColor: 'bg-amber-100/90 dark:bg-amber-950/60',
            category: 'Tệp nén',
        };
    }
    if (['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) {
        return {
            icon: Headphones,
            color: 'text-orange-500 dark:text-orange-400',
            bgColor: 'bg-orange-100/90 dark:bg-orange-950/60',
            category: 'Âm thanh',
        };
    }
    if (['html', 'htm', 'js', 'ts', 'jsx', 'tsx', 'json', 'py', 'java', 'css'].includes(ext)) {
        return {
            icon: FileCode,
            color: 'text-indigo-600 dark:text-indigo-400',
            bgColor: 'bg-indigo-100/90 dark:bg-indigo-950/60',
            category: 'Mã nguồn',
        };
    }

    return {
        icon: FileBox,
        color: 'text-sky-600 dark:text-sky-400',
        bgColor: 'bg-sky-100/90 dark:bg-sky-950/60',
        category: 'Tệp',
    };
}

// Generate colored avatar based on email/name
function getAvatarColor(identifier: string) {
    const colors = [
        'bg-[#0b57d0] text-white',
        'bg-[#7c3aed] text-white',
        'bg-[#0284c7] text-white',
        'bg-[#059669] text-white',
        'bg-[#dc2626] text-white',
        'bg-[#d97706] text-white',
        'bg-[#4f46e5] text-white',
        'bg-[#db2777] text-white',
        'bg-[#0891b2] text-white',
        'bg-[#65a30d] text-white',
    ];
    let hash = 0;
    for (let i = 0; i < identifier.length; i++) {
        hash = identifier.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
}

// Categorize date into Google Drive section headers
function getGroupFromDate(dateStr?: string): string {
    if (!dateStr) return 'Gần đây';
    try {
        let d: Date;
        if (dateStr.includes('/')) {
            const parts = dateStr.split(' ')[0].split('/');
            d = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
        } else {
            d = new Date(dateStr);
        }
        if (isNaN(d.getTime())) return 'Gần đây';

        const now = new Date();
        const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
        const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);

        if (diffDays <= 7) {
            return 'Gần đây';
        }
        if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
            return 'Tháng này';
        }
        if (d.getFullYear() === prevMonthDate.getFullYear() && d.getMonth() === prevMonthDate.getMonth()) {
            return 'Tháng trước';
        }
        if (d.getFullYear() === now.getFullYear()) {
            return 'Trước đó trong năm nay';
        }
        if (d.getFullYear() === now.getFullYear() - 1) {
            return 'Năm ngoái';
        }
        return 'Cũ hơn';
    } catch {
        return 'Gần đây';
    }
}

// Format date into Vietnamese format matching Google Drive (e.g., "23 thg 8")
function formatSharedDate(dateStr?: string): string {
    if (!dateStr) return 'Gần đây';
    try {
        let d: Date;
        if (dateStr.includes('/')) {
            const parts = dateStr.split(' ')[0].split('/');
            d = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
        } else {
            d = new Date(dateStr);
        }
        if (isNaN(d.getTime())) return dateStr;
        return `${d.getDate()} thg ${d.getMonth() + 1}`;
    } catch {
        return dateStr;
    }
}

function SharedWithMeContent() {
    usePageBreadcrumb(['Drive', 'Được chia sẻ với tôi']);
    const router = useRouter();

    const [items, setItems] = useState<SharedItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [showInfoPanel, setShowInfoPanel] = useState(false);
    const [sortDirection, setSortDirection] = useState<'desc' | 'asc'>('desc');
    const [sortField, setSortField] = useState<'date' | 'name'>('date');
    const [folderBreadcrumbs, setFolderBreadcrumbs] = useState<{ id: string | number; name: string }[]>([]);
    const [currentUserEmail, setCurrentUserEmail] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [filterType, setFilterType] = useState<string>('all');
    const [openTypeDropdown, setOpenTypeDropdown] = useState(false);
    const [onlyOfficeModalFile, setOnlyOfficeModalFile] = useState<any | null>(null);
    const [shareTarget, setShareTarget] = useState<{
        isOpen: boolean;
        fileId?: string | number;
        fileName?: string;
        folderId?: string | number;
        folderName?: string;
    }>({ isOpen: false });

    // Restore persisted viewMode
    useEffect(() => {
        try {
            const saved = localStorage.getItem('shared_view_mode');
            if (saved === 'list' || saved === 'grid') setViewMode(saved);
        } catch {}
    }, []);

    const handleChangeViewMode = (mode: 'list' | 'grid') => {
        setViewMode(mode);
        try {
            localStorage.setItem('shared_view_mode', mode);
        } catch {}
    };

    // Context Menu State
    const [contextMenu, setContextMenu] = useState<{
        x: number;
        y: number;
        item: SharedItem;
    } | null>(null);

    // Current selected item for detail panel
    const selectedItem = useMemo(() => {
        if (selectedIds.length === 0) return null;
        return items.find((i) => getItemKey(i) === selectedIds[0]) || null;
    }, [selectedIds, items]);

    const loadSharedData = async () => {
        setLoading(true);
        try {
            // 1. Resolve current logged in user (localStorage, sessionStorage, or /api/v1/auth/me)
            let resolvedEmail = '';
            try {
                const storedUser = localStorage.getItem('user') || sessionStorage.getItem('user');
                if (storedUser) {
                    const u = JSON.parse(storedUser);
                    resolvedEmail = (u.email || '').toLowerCase().trim();
                }
                const storedName = localStorage.getItem('authUsername') || sessionStorage.getItem('authUsername');
                if (storedName && !resolvedEmail) {
                    resolvedEmail = storedName.toLowerCase().trim();
                }
            } catch (e) {}

            try {
                const meRes = await apiClient.get(`${API_ROOT}/api/v1/auth/me`);
                if (meRes.ok) {
                    const meData = await meRes.json();
                    if (meData?.authenticated && meData?.user?.email) {
                        resolvedEmail = meData.user.email.toLowerCase().trim();
                    }
                }
            } catch {}

            setCurrentUserEmail(resolvedEmail);

            // 2. Get list of items this specific user explicitly removed from their shared list
            const removedStorageKey = `shared_removed_ids_${resolvedEmail || 'anon'}`;
            let removedIds: string[] = [];
            try {
                const storedRemoved = localStorage.getItem(removedStorageKey);
                if (storedRemoved) removedIds = JSON.parse(storedRemoved);
            } catch (e) {}

            const activeFolderId =
                folderBreadcrumbs.length > 0 ? folderBreadcrumbs[folderBreadcrumbs.length - 1].id : null;

            const parseTimestamp = (dateStr?: string) => {
                if (!dateStr) return 0;
                try {
                    const dm = dateStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[\sT](\d{1,2}):(\d{1,2}))?/);
                    if (dm) {
                        const h = dm[4] ? parseInt(dm[4], 10) : 0;
                        const min = dm[5] ? parseInt(dm[5], 10) : 0;
                        const t = new Date(
                            parseInt(dm[3], 10),
                            parseInt(dm[2], 10) - 1,
                            parseInt(dm[1], 10),
                            h,
                            min
                        ).getTime();
                        return isNaN(t) ? 0 : t;
                    }
                    const t = new Date(dateStr).getTime();
                    return isNaN(t) ? 0 : t;
                } catch {
                    return 0;
                }
            };

            let mappedFolders: SharedItem[] = [];
            let mappedFiles: SharedItem[] = [];

            if (activeFolderId !== null) {
                // Đang mở bên trong một thư mục được chia sẻ: tải thư mục con và tệp con trực tiếp
                const [treeRes, filesRes] = await Promise.allSettled([
                    folderService.getFolderTree(),
                    fileManagementService.getActiveFiles(),
                ]);
                if (treeRes.status === 'rejected' && filesRes.status === 'rejected') {
                    toast.error('Không thể tải nội dung thư mục');
                }
                const treeNodes: any[] = treeRes.status === 'fulfilled' ? treeRes.value : [];
                const activeFiles: FileItemDto[] = filesRes.status === 'fulfilled' ? filesRes.value : [];

                const findNode = (nodes: any[], idStr: string): any | null => {
                    for (const n of nodes || []) {
                        if (String(n.id) === idStr) return n;
                        const subs = n.children || n.subForders || [];
                        if (subs.length > 0) {
                            const found = findNode(subs, idStr);
                            if (found) return found;
                        }
                    }
                    return null;
                };

                const currentFolderNode = findNode(treeNodes, String(activeFolderId));
                const childFolders: any[] = currentFolderNode?.children || currentFolderNode?.subForders || [];
                mappedFolders = childFolders.map((fld) => {
                    const dateVal = fld.updatedAt || fld.createdAt;
                    return {
                        id: fld.id,
                        name: fld.name,
                        isFolder: true,
                        size: '—',
                        sharedByEmail: fld.ownerEmail || fld.ownerName || 'Thành viên chia sẻ',
                        sharedByName: fld.ownerName || 'Thành viên',
                        sharedDate: formatSharedDate(dateVal),
                        sharedTimestamp: parseTimestamp(dateVal),
                        group: getGroupFromDate(dateVal),
                    };
                });

                mappedFiles = activeFiles
                    .filter((f) => f.folderId !== null && String(f.folderId) === String(activeFolderId))
                    .map((f) => ({
                        id: f.id,
                        name: f.name,
                        isFolder: false,
                        fileType: f.fileType,
                        size: f.size || '—',
                        folderId: f.folderId ?? null,
                        folderName: f.folderName ?? null,
                        sharedByEmail: f.uploadedByEmail || f.owner || 'Thành viên chia sẻ',
                        sharedByName: f.uploadedByName || f.owner || 'Thành viên',
                        sharedDate: formatSharedDate(f.updatedAt),
                        sharedTimestamp: parseTimestamp(f.updatedAt),
                        group: getGroupFromDate(f.updatedAt),
                        thumbnailPath: f.thumbnailPath,
                    }));
            } else {
                // Cấp ngoài của "Được chia sẻ với tôi": chỉ hiện các điểm chia sẻ gốc (chuẩn Google Drive)
                const [filesRes, foldersRes] = await Promise.allSettled([
                    fileManagementService.getSharedWithMeFiles(),
                    folderService.getSharedWithMeFolders(),
                ]);

                if (filesRes.status === 'rejected' && foldersRes.status === 'rejected') {
                    toast.error('Không thể tải danh sách tệp được chia sẻ từ máy chủ');
                }

                const filesFromDb: FileItemDto[] = filesRes.status === 'fulfilled' ? filesRes.value : [];
                const foldersFromDb: any[] = foldersRes.status === 'fulfilled' ? foldersRes.value : [];

                mappedFolders = foldersFromDb
                    .filter((fld) => {
                        const key = `folder-${fld.id}`;
                        if (removedIds.includes(key) || removedIds.includes(String(fld.id))) return false;
                        const ownerEmail = (fld.ownerEmail || '').toLowerCase().trim();
                        return !(resolvedEmail && ownerEmail && ownerEmail === resolvedEmail);
                    })
                    .map((fld) => {
                        const dateVal = fld.updatedAt || fld.createdAt;
                        return {
                            id: fld.id,
                            name: fld.name,
                            isFolder: true,
                            size: '—',
                            sharedByEmail: fld.ownerEmail || fld.ownerName || 'Thành viên chia sẻ',
                            sharedByName: fld.ownerName || 'Thành viên',
                            sharedDate: formatSharedDate(dateVal),
                            sharedTimestamp: parseTimestamp(dateVal),
                            group: getGroupFromDate(dateVal),
                        };
                    });

                mappedFiles = filesFromDb
                    .filter((f) => {
                        if (removedIds.includes(f.id.toString())) return false;
                        const fileOwnerEmail = (f.uploadedByEmail || '').toLowerCase().trim();
                        if (resolvedEmail && fileOwnerEmail && fileOwnerEmail === resolvedEmail) {
                            return false;
                        }
                        return true;
                    })
                    .map((f) => ({
                        id: f.id,
                        name: f.name,
                        isFolder: false,
                        fileType: f.fileType,
                        size: f.size || '—',
                        folderId: f.folderId ?? null,
                        folderName: f.folderName ?? null,
                        sharedByEmail: f.uploadedByEmail || f.owner || 'Thành viên chia sẻ',
                        sharedByName: f.uploadedByName || f.owner || 'Thành viên',
                        sharedDate: formatSharedDate(f.updatedAt),
                        sharedTimestamp: parseTimestamp(f.updatedAt),
                        group: getGroupFromDate(f.updatedAt),
                        thumbnailPath: f.thumbnailPath,
                    }));
            }

            const mappedItems = [...mappedFolders, ...mappedFiles];
            setItems(mappedItems);
            setSelectedIds([]);
        } catch (err) {
            console.error('Lỗi tải dữ liệu tệp được chia sẻ từ cơ sở dữ liệu:', err);
            toast.error('Lỗi tải danh sách tài liệu được chia sẻ');
            setItems([]);
            setSelectedIds([]);
        } finally {
            setLoading(false);
        }
    };

    // Load REAL DATA from Database via API
    useEffect(() => {
        loadSharedData();
    }, [folderBreadcrumbs]);

    // Close context menu & dropdown on global click or Escape
    useEffect(() => {
        const handleClick = (e: MouseEvent) => {
            setContextMenu(null);
            if (!(e.target as HTMLElement).closest('.shared-filter-dropdown')) {
                setOpenTypeDropdown(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setContextMenu(null);
                setOpenTypeDropdown(false);
            }
        };
        window.addEventListener('click', handleClick);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('click', handleClick);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    // Handle Item Click (Single click selects item)
    const handleItemClick = (itemKey: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (e.ctrlKey || e.metaKey) {
            setSelectedIds((prev) =>
                prev.includes(itemKey) ? prev.filter((i) => i !== itemKey) : [...prev, itemKey]
            );
        } else {
            setSelectedIds([itemKey]);
        }
    };

    // Handle Double Click (Open Folder inside /shared-with-me or Open File directly)
    const handleItemDoubleClick = async (item: SharedItem) => {
        setContextMenu(null);
        if (item.isFolder) {
            setFolderBreadcrumbs((prev) => [...prev, { id: item.id, name: item.name }]);
            return;
        }
        recordFileOpened(item.id);
        const ext = (item.fileType || item.name.split('.').pop() || '').toLowerCase().replace(/^\./, '');
        if (['xlsx', 'xls', 'xlsm'].includes(ext)) {
            setOnlyOfficeModalFile({ id: item.id, name: item.name, fileType: ext });
            return;
        }
        try {
            const previewData = await fileManagementService.getPreviewUrl(item.id);
            const targetUrl = previewData?.url;
            if (!targetUrl) {
                router.push(`/files?fileId=${item.id}&fileName=${encodeURIComponent(item.name)}`);
                return;
            }
            const isLocal = targetUrl.includes('localhost') || targetUrl.includes('127.0.0.1') || targetUrl.startsWith('/');
            const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext);
            if (!isLocal) {
                if (isImage) {
                    window.open(targetUrl, '_blank', 'noopener,noreferrer');
                } else {
                    window.open(`https://docs.google.com/viewer?url=${encodeURIComponent(targetUrl)}`, '_blank', 'noopener,noreferrer');
                }
                return;
            }
            if (['docx', 'doc', 'pptx', 'ppt', 'csv', 'odt', 'ods', 'odp'].includes(ext)) {
                setOnlyOfficeModalFile({ id: item.id, name: item.name, fileType: ext });
                return;
            }
            router.push(`/files?fileId=${item.id}&fileName=${encodeURIComponent(item.name)}`);
        } catch {
            router.push(`/files?fileId=${item.id}&fileName=${encodeURIComponent(item.name)}`);
        }
    };

    // Open Context Menu on Right Click or Toolbar Button
    const handleContextMenu = (item: SharedItem, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const key = getItemKey(item);
        if (!selectedIds.includes(key)) {
            setSelectedIds([key]);
        }

        const menuWidth = 260;
        const menuHeight = 320;
        let clientX = e.clientX;
        let clientY = e.clientY;
        if (clientX === 0 && clientY === 0 && e.currentTarget instanceof HTMLElement) {
            const rect = e.currentTarget.getBoundingClientRect();
            clientX = rect.left;
            clientY = rect.bottom + 4;
        }
        const x = clientX + menuWidth > window.innerWidth ? window.innerWidth - menuWidth - 10 : clientX;
        const y = clientY + menuHeight > window.innerHeight ? window.innerHeight - menuHeight - 10 : clientY;

        setContextMenu({ x, y, item });
    };

    // Handle remove from "Shared with me" (Gỡ bỏ khỏi danh sách)
    const handleRemoveFromShared = (itemToRemove?: SharedItem) => {
        const target = itemToRemove || selectedItem;
        if (!target) return;

        const targetIdStr = target.id.toString();
        const targetKey = getItemKey(target);
        const storageVal = target.isFolder ? `folder-${targetIdStr}` : targetIdStr;
        setItems((prev) => prev.filter((i) => getItemKey(i) !== targetKey));
        setSelectedIds((prev) => prev.filter((id) => id !== targetKey));
        setContextMenu(null);

        // Save removed ID scoped per user
        const removedStorageKey = `shared_removed_ids_${currentUserEmail || 'anon'}`;
        try {
            const stored = localStorage.getItem(removedStorageKey);
            const arr = stored ? JSON.parse(stored) : [];
            if (!arr.includes(storageVal)) {
                arr.push(storageVal);
                localStorage.setItem(removedStorageKey, JSON.stringify(arr));
            }
        } catch (e) {}

        toast.success(`Đã gỡ bỏ "${target.name}" khỏi danh sách được chia sẻ với bạn.`);
    };

    // Handle Ask Gemini (hỗ trợ cả chọn 1 hoặc nhiều tệp)
    const handleAskGemini = (targetItem?: SharedItem) => {
        setContextMenu(null);
        if (targetItem) {
            if (targetItem.isFolder) {
                router.push(`/ai?folderId=${targetItem.id}&folderName=${encodeURIComponent(targetItem.name)}`);
            } else {
                router.push(`/ai?fileId=${targetItem.id}&fileName=${encodeURIComponent(targetItem.name)}`);
            }
            return;
        }
        const selectedObjects = selectedIds
            .map((key) => items.find((i) => getItemKey(i) === key))
            .filter((x): x is SharedItem => Boolean(x));
        if (selectedObjects.length === 0) return;

        if (selectedObjects.length === 1) {
            const first = selectedObjects[0];
            if (first.isFolder) {
                router.push(`/ai?folderId=${first.id}&folderName=${encodeURIComponent(first.name)}`);
            } else {
                router.push(`/ai?fileId=${first.id}&fileName=${encodeURIComponent(first.name)}`);
            }
            return;
        }

        const fileItems = selectedObjects.filter((i) => !i.isFolder);
        if (fileItems.length > 0) {
            const idsParam = fileItems.map((f) => f.id).join(',');
            const namesParam = fileItems.map((f) => f.name).join(', ');
            router.push(`/ai?fileId=${fileItems[0].id}&fileIds=${encodeURIComponent(idsParam)}&fileName=${encodeURIComponent(namesParam)}`);
        } else {
            const firstFolder = selectedObjects[0];
            router.push(`/ai?folderId=${firstFolder.id}&folderName=${encodeURIComponent(firstFolder.name)}`);
        }
    };

    // Handle Download
    const handleDownload = async (item: SharedItem) => {
        setContextMenu(null);
        const toastId = `dl-shared-${item.isFolder ? 'folder' : 'file'}-${item.id}`;
        if (item.isFolder) {
            toast.loading(`Đang nén và tải xuống thư mục "${item.name}"...`, { id: toastId });
            try {
                await folderService.downloadFolder(item.id, item.name);
                toast.success(`Đã tải xuống thư mục "${item.name}"`, { id: toastId });
            } catch (err: any) {
                toast.error(err?.message || 'Không thể tải xuống thư mục', { id: toastId });
            }
        } else {
            toast.loading(`Đang tạo liên kết tải xuống "${item.name}"...`, { id: toastId });
            try {
                const tokenRes = await fileManagementService.createDownloadToken(item.id);
                const targetUrl = tokenRes.directUrl || normalizeUrl(tokenRes.downloadUrl);
                const a = document.createElement('a');
                a.href = targetUrl;
                a.download = tokenRes.fileName || item.name;
                a.target = '_blank';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                toast.success(`Đang tải xuống "${tokenRes.fileName || item.name}"`, { id: toastId });
            } catch (err: any) {
                toast.error(err?.message || 'Không thể tải xuống tài liệu', { id: toastId });
            }
        }
    };

    // Handle Copy Link
    const handleCopyLink = (item: SharedItem) => {
        const link = item.isFolder
            ? `${window.location.origin}/files?folderId=${item.id}&folderName=${encodeURIComponent(item.name)}`
            : `${window.location.origin}/files?fileId=${item.id}`;
        navigator.clipboard.writeText(link);
        toast.success('Đã sao chép đường liên kết vào khay nhớ tạm');
        setContextMenu(null);
    };

    // Handle Make a Copy
    const handleCopyFile = async (item: SharedItem) => {
        setContextMenu(null);
        if (item.isFolder) {
            toast('Chưa hỗ trợ tạo bản sao cho cả thư mục', { icon: '📁' });
            return;
        }
        const toastId = `copy-shared-${item.id}`;
        toast.loading(`Đang tạo bản sao "${item.name}"...`, { id: toastId });
        try {
            await fileManagementService.copyFile(item.id);
            toast.success(`Đã tạo bản sao của "${item.name}" trong Drive của bạn`, { id: toastId });
        } catch (err: any) {
            toast.error(err?.message || 'Không thể tạo bản sao tài liệu', { id: toastId });
        }
    };

    // Filter & Sort items
    const sortedItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const filtered = items.filter((item) => {
            if (q) {
                const hay = `${item.name} ${item.sharedByEmail} ${item.sharedByName || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            if (filterType !== 'all') {
                if (filterType === 'folder') return Boolean(item.isFolder);
                if (item.isFolder) return false;
                const ext = (item.fileType || item.name.split('.').pop() || '').toLowerCase().replace(/^\./, '');
                if (filterType === 'pdf') return ext === 'pdf';
                if (filterType === 'document') return ['docx', 'doc', 'rtf', 'odt'].includes(ext);
                if (filterType === 'spreadsheet') return ['xlsx', 'xls', 'xlsm', 'csv'].includes(ext);
                if (filterType === 'presentation') return ['pptx', 'ppt'].includes(ext);
                if (filterType === 'photo') return ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp'].includes(ext);
                if (filterType === 'markdown') return ['md', 'markdown', 'txt'].includes(ext);
            }
            return true;
        });

        return [...filtered].sort((a, b) => {
            if (sortField === 'name') {
                return sortDirection === 'asc'
                    ? a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' })
                    : b.name.localeCompare(a.name, 'vi', { numeric: true, sensitivity: 'base' });
            }
            return sortDirection === 'desc'
                ? b.sharedTimestamp - a.sharedTimestamp
                : a.sharedTimestamp - b.sharedTimestamp;
        });
    }, [items, searchQuery, filterType, sortDirection, sortField]);

    // Group sorted items into section headers (chỉ nhóm theo ngày khi xếp theo ngày ở cấp gốc)
    const groupedItems = useMemo(() => {
        if (folderBreadcrumbs.length > 0) {
            return { 'Nội dung thư mục': sortedItems };
        }
        if (sortField === 'name') {
            return { 'Sắp xếp theo tên': sortedItems };
        }
        const groups: { [key: string]: SharedItem[] } = {};
        sortedItems.forEach((item) => {
            const g = item.group || 'Khác';
            if (!groups[g]) groups[g] = [];
            groups[g].push(item);
        });
        return groups;
    }, [sortedItems, folderBreadcrumbs, sortField]);

    return (
        <div className="flex flex-col h-[calc(100vh-56px)] bg-white dark:bg-slate-900 font-sans select-none overflow-hidden">
            {/* ── ROW 1: TITLE / BREADCRUMB & RIGHT CONTROLS (ALWAYS VISIBLE) ── */}
            <div className="h-14 px-4 sm:px-6 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                    <button
                        type="button"
                        onClick={() => setFolderBreadcrumbs([])}
                        className={`text-[22px] font-normal truncate transition cursor-pointer ${
                            folderBreadcrumbs.length > 0
                                ? 'text-[#444746] hover:text-[#1F1F1F] dark:text-slate-400 dark:hover:text-slate-100'
                                : 'text-[#1F1F1F] dark:text-slate-100'
                        }`}
                    >
                        Được chia sẻ với tôi
                    </button>
                    {folderBreadcrumbs.map((crumb, idx) => {
                        const isLast = idx === folderBreadcrumbs.length - 1;
                        return (
                            <React.Fragment key={`${crumb.id}-${idx}`}>
                                <ChevronRight className="w-5 h-5 text-gray-400 shrink-0" />
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (!isLast) {
                                            setFolderBreadcrumbs((prev) => prev.slice(0, idx + 1));
                                        }
                                    }}
                                    className={`text-[20px] font-normal truncate max-w-[220px] transition ${
                                        isLast
                                            ? 'text-[#1F1F1F] dark:text-slate-100 cursor-default'
                                            : 'text-[#444746] hover:text-[#1F1F1F] dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer'
                                    }`}
                                    title={crumb.name}
                                >
                                    {crumb.name}
                                </button>
                            </React.Fragment>
                        );
                    })}
                </div>

                {/* Right controls: View mode pill + Info drawer toggle */}
                <div className="flex items-center gap-2">
                    {/* View Switcher: List vs Grid - Google Drive Pill shape */}
                    <div className="flex items-center border border-gray-300 dark:border-slate-700 rounded-full p-0.5 bg-white dark:bg-slate-900 shadow-2xs h-7">
                        <button
                            type="button"
                            onClick={() => handleChangeViewMode('list')}
                            className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] transition cursor-pointer ${
                                viewMode === 'list'
                                    ? 'bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff] font-medium'
                                    : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                            title="Chế độ danh sách"
                        >
                            {viewMode === 'list' && <Check className="w-3 h-3 stroke-[2.5]" />}
                            <List className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => handleChangeViewMode('grid')}
                            className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] transition cursor-pointer ${
                                viewMode === 'grid'
                                    ? 'bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff] font-medium'
                                    : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                            title="Chế độ lưới"
                        >
                            {viewMode === 'grid' && <Check className="w-3 h-3 stroke-[2.5]" />}
                            <LayoutGrid className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    {/* Details Panel Toggle Button (i) */}
                    <button
                        type="button"
                        onClick={() => setShowInfoPanel(!showInfoPanel)}
                        className={`p-2 rounded-full transition cursor-pointer ${
                            showInfoPanel
                                ? 'bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]'
                                : 'text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800'
                        }`}
                        title="Xem chi tiết"
                    >
                        <Info className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* ── ROW 1.5: SEARCH & TYPE FILTER BAR ── */}
            <div className="px-4 sm:px-6 pb-2 flex flex-wrap items-center gap-2 shrink-0">
                <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#5f6368] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Tìm tên tệp, người chia sẻ..."
                        className="h-[34px] pl-8 pr-7 w-56 rounded-lg border border-[#747775]/40 dark:border-slate-700 bg-white dark:bg-[#1E1F20] hover:bg-[#F2F6FC] dark:hover:bg-slate-800 text-[13px] font-normal text-[#1f1f1f] dark:text-slate-200 placeholder:text-[#5f6368] focus:outline-none focus:border-[#0b57d0] focus:bg-white transition-colors"
                        aria-label="Tìm kiếm mục được chia sẻ"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                            title="Xóa từ khóa"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                <div className="relative shared-filter-dropdown">
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            setOpenTypeDropdown((prev) => !prev);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition-all cursor-pointer select-none ${
                            filterType !== 'all'
                                ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30 shadow-2xs'
                                : 'bg-white dark:bg-[#1E1F20] text-[#444746] dark:text-[#C4C7C5] border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800'
                        }`}
                    >
                        <span>
                            {filterType === 'all' && 'Loại'}
                            {filterType === 'folder' && 'Thư mục'}
                            {filterType === 'pdf' && 'Tài liệu PDF'}
                            {filterType === 'document' && 'Tài liệu Word'}
                            {filterType === 'spreadsheet' && 'Bảng tính Excel'}
                            {filterType === 'presentation' && 'Bài trình chiếu'}
                            {filterType === 'photo' && 'Hình ảnh'}
                            {filterType === 'markdown' && 'Văn bản & Markdown'}
                        </span>
                        {filterType !== 'all' ? (
                            <span
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setFilterType('all');
                                }}
                                className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/60 rounded-full transition-colors ml-0.5"
                                title="Xóa lọc loại"
                            >
                                <X className="w-3 h-3 text-[#001D35] dark:text-[#C2E7FF]" />
                            </span>
                        ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5]" />
                        )}
                    </button>

                    {openTypeDropdown && (
                        <div className="absolute top-full left-0 mt-1 w-52 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-lg z-50 py-1.5 text-[12.5px] select-none text-gray-800 dark:text-slate-200">
                            {[
                                { key: 'all', label: 'Tất cả loại' },
                                { key: 'folder', label: 'Thư mục' },
                                { key: 'pdf', label: 'Tài liệu PDF' },
                                { key: 'document', label: 'Tài liệu Word' },
                                { key: 'spreadsheet', label: 'Bảng tính Excel' },
                                { key: 'presentation', label: 'Bài trình chiếu' },
                                { key: 'photo', label: 'Hình ảnh' },
                                { key: 'markdown', label: 'Văn bản & Markdown' },
                            ].map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => {
                                        setFilterType(opt.key);
                                        setOpenTypeDropdown(false);
                                    }}
                                    className={`w-full flex items-center justify-between gap-2 px-3.5 py-1.5 text-left font-normal transition cursor-pointer ${
                                        filterType === opt.key
                                            ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100 font-medium'
                                            : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    <span className="truncate">{opt.label}</span>
                                    {filterType === opt.key && <Check className="w-3.5 h-3.5 text-[#0b57d0] shrink-0" />}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {(searchQuery.trim() !== '' || filterType !== 'all') && (
                    <button
                        type="button"
                        onClick={() => {
                            setSearchQuery('');
                            setFilterType('all');
                        }}
                        className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-[#0b57d0] hover:bg-[#e8f0fe] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                        Xóa bộ lọc
                    </button>
                )}
            </div>

            {/* ── ROW 2: ACTION TOOLBAR (WHEN ITEMS ARE SELECTED) ── */}
            {selectedIds.length > 0 && (
                <div className="px-4 sm:px-6 py-1.5 flex items-center gap-3 shrink-0 animate-in fade-in duration-100">
                    <button
                        type="button"
                        onClick={() => setSelectedIds([])}
                        className="p-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-full text-gray-600 dark:text-slate-300 transition cursor-pointer"
                        title="Bỏ chọn"
                    >
                        <X className="w-4 h-4" />
                    </button>
                    <span className="text-[13px] font-normal text-gray-700 dark:text-slate-200">
                        đã chọn {selectedIds.length} mục
                    </span>

                    <div className="h-4 w-px bg-gray-300 dark:bg-slate-700 mx-0.5" />

                    {/* Pill: Hỏi Gemini */}
                    <button
                        type="button"
                        onClick={() => handleAskGemini()}
                        className="flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-blue-50 dark:bg-slate-800 dark:hover:bg-slate-700/80 border border-gray-300 dark:border-slate-700 rounded-full text-xs font-medium text-gray-800 dark:text-slate-100 shadow-2xs transition cursor-pointer"
                    >
                        <Sparkles className="w-3.5 h-3.5 text-[#0b57d0] dark:text-blue-400 fill-blue-500/20" />
                        <span>Hỏi Gemini</span>
                    </button>

                    {/* Action Icons */}
                    <div className="flex items-center gap-0.5 ml-1 text-gray-600 dark:text-slate-300">
                        <button
                            type="button"
                            onClick={() => {
                                if (selectedItem) {
                                    setShareTarget(
                                        selectedItem.isFolder
                                            ? { isOpen: true, folderId: selectedItem.id, folderName: selectedItem.name }
                                            : { isOpen: true, fileId: selectedItem.id, fileName: selectedItem.name }
                                    );
                                }
                            }}
                            className="p-1.5 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-full transition cursor-pointer"
                            title="Chia sẻ"
                        >
                            <UserPlus className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                selectedIds.forEach((key) => {
                                    const found = items.find((i) => getItemKey(i) === key);
                                    if (found) handleDownload(found);
                                });
                            }}
                            className="p-1.5 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-full transition cursor-pointer"
                            title="Tải xuống"
                        >
                            <Download className="w-4 h-4" />
                        </button>
                        {/* Disabled Trash button matching Google Drive */}
                        <button
                            type="button"
                            disabled
                            className="p-1.5 text-gray-300 dark:text-slate-600 cursor-not-allowed"
                            title="Bạn không có quyền chuyển tệp này vào thùng rác. Thay vào đó hãy chọn Gỡ khỏi danh sách."
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => selectedItem && handleCopyLink(selectedItem)}
                            className="p-1.5 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-full transition cursor-pointer"
                            title="Sao chép đường liên kết"
                        >
                            <Link2 className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={(e) => selectedItem && handleContextMenu(selectedItem, e)}
                            className="p-1.5 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-full transition cursor-pointer"
                            title="Tùy chọn khác"
                        >
                            <MoreVertical className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* ── MAIN CONTENT AREA ── */}
            <div className="flex-1 flex overflow-hidden min-h-0">
                <div className="flex-1 overflow-y-auto px-4 sm:px-6">
                    {loading ? (
                        <div className="py-12 flex flex-col items-center justify-center text-gray-400 gap-2">
                            <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                            <span className="text-xs">Đang tải danh sách tài liệu từ cơ sở dữ liệu...</span>
                        </div>
                    ) : sortedItems.length === 0 ? (
                        /* Google Drive Basic Empty State */
                        <div className="py-24 flex flex-col items-center justify-center text-center select-none">
                            <Users className="w-7 h-7 text-[#747775] dark:text-slate-400 stroke-[1.5] mb-2.5" />
                            <p className="text-[13px] font-normal text-[#444746] dark:text-slate-400">
                                {items.length === 0
                                    ? 'Chưa có tệp nào được chia sẻ với bạn'
                                    : 'Không tìm thấy mục nào phù hợp với bộ lọc'}
                            </p>
                        </div>
                    ) : viewMode === 'list' ? (
                        /* ── REAL DATA TABLE MATCHING GOOGLE DRIVE ── */
                        <div className="w-full pb-6">
                            <table className="w-full table-fixed text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-gray-200/80 dark:border-slate-800 text-[12px] font-normal text-[#444746] dark:text-slate-400 select-none h-10">
                                        <th className="py-2 px-3 w-[45%] min-w-0 font-normal">
                                            <span>Tên</span>
                                        </th>
                                        <th className="py-2 px-3 w-[27%] min-w-0 font-normal">
                                            <span>Người chia sẻ</span>
                                        </th>
                                        <th className="py-2 px-3 w-[18%] min-w-0 font-normal">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (sortField !== 'date') {
                                                        setSortField('date');
                                                        setSortDirection('desc');
                                                    } else {
                                                        setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                                                    }
                                                }}
                                                className="inline-flex items-center gap-1 hover:text-gray-900 dark:hover:text-white transition cursor-pointer"
                                            >
                                                <span>Ngày chia sẻ</span>
                                                {sortField === 'date' && (
                                                    <span className="p-0.5 rounded-full bg-[#c2e7ff] text-[#001d35] inline-flex items-center">
                                                        {sortDirection === 'desc' ? (
                                                            <ArrowDown className="w-3 h-3 text-[#0b57d0]" />
                                                        ) : (
                                                            <ArrowUp className="w-3 h-3 text-[#0b57d0]" />
                                                        )}
                                                    </span>
                                                )}
                                            </button>
                                        </th>
                                        <th className="py-2 pr-3 w-[10%] text-right font-normal">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSortField((prev) => (prev === 'date' ? 'name' : 'date'));
                                                    setSortDirection('asc');
                                                }}
                                                className="inline-flex items-center gap-1 text-[#444746] hover:text-gray-900 dark:text-slate-400 dark:hover:text-slate-200 transition cursor-pointer"
                                                title={sortField === 'date' ? 'Đang xếp theo ngày chia sẻ — nhấn để xếp theo tên' : 'Đang xếp theo tên — nhấn để xếp theo ngày'}
                                            >
                                                <SlidersHorizontal className="w-3 h-3 rotate-90" />
                                                <span className="text-[12px]">{sortField === 'name' ? 'Theo tên' : 'Sắp xếp'}</span>
                                            </button>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="text-[13px]">
                                    {Object.entries(groupedItems).map(([groupTitle, groupList]) => (
                                        <React.Fragment key={groupTitle}>
                                            {/* Section Heading Group */}
                                            <tr>
                                                <td
                                                    colSpan={4}
                                                    className="pt-4 pb-2 px-3 text-[13px] font-medium text-[#444746] dark:text-slate-300 select-none"
                                                >
                                                    {groupTitle}
                                                </td>
                                            </tr>

                                            {/* Real DB Items inside this Group */}
                                            {groupList.map((item) => {
                                                const itemKey = getItemKey(item);
                                                const isSelected = selectedIds.includes(itemKey);
                                                const config = getFileTypeConfig(item.fileType || '', item.isFolder);
                                                const Icon = config.icon;

                                                return (
                                                    <tr
                                                        key={itemKey}
                                                        onClick={(e) => handleItemClick(itemKey, e)}
                                                        onDoubleClick={() => handleItemDoubleClick(item)}
                                                        onContextMenu={(e) => handleContextMenu(item, e)}
                                                        className={`group transition-colors cursor-pointer select-none h-10 border-b border-gray-50/60 dark:border-slate-800/40 ${
                                                            isSelected
                                                                ? 'bg-[#c2e7ff] dark:bg-[#004a77]/60 text-[#001d35] dark:text-blue-100 font-normal'
                                                                : 'hover:bg-[#f2f6fc] dark:hover:bg-slate-800/60 text-gray-800 dark:text-slate-100'
                                                        }`}
                                                    >
                                                        {/* 1. Column: Tên */}
                                                        <td className="py-1 px-3">
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <div className="shrink-0 flex items-center justify-center">
                                                                    {item.isFolder ? (
                                                                        <Folder className="w-4 h-4 text-[#5f6368] dark:text-slate-400 fill-[#5f6368]/20" />
                                                                    ) : (
                                                                        <Icon className={`w-4 h-4 ${config.color}`} />
                                                                    )}
                                                                </div>
                                                                <span
                                                                    className="truncate text-[13px] font-normal"
                                                                    title={item.name}
                                                                >
                                                                    {item.name}
                                                                </span>
                                                                <span title="Được chia sẻ">
                                                                    <Users className="w-3.5 h-3.5 text-gray-500 shrink-0 ml-0.5" />
                                                                </span>
                                                            </div>
                                                        </td>

                                                        {/* 2. Column: Người chia sẻ */}
                                                        <td className="py-1 px-3 text-[#444746] dark:text-slate-400 font-normal">
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <UserAvatar
                                                                    name={item.sharedByName || item.sharedByEmail}
                                                                    email={item.sharedByEmail}
                                                                    avatarUrl={(item as any).sharedByAvatarUrl}
                                                                    size="sm"
                                                                />
                                                                <span
                                                                    className="truncate text-[12px]"
                                                                    title={item.sharedByEmail}
                                                                >
                                                                    {item.sharedByEmail}
                                                                </span>
                                                            </div>
                                                        </td>

                                                        {/* 3. Column: Ngày chia sẻ */}
                                                        <td className="py-1 px-3 text-[#444746] dark:text-slate-400 font-normal text-[12px] whitespace-nowrap">
                                                            {item.sharedDate}
                                                        </td>

                                                        {/* 4. Column: 3 dots action menu */}
                                                        <td className="py-1 pr-3 text-right">
                                                            <button
                                                                type="button"
                                                                onClick={(e) => handleContextMenu(item, e)}
                                                                className="p-1 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-slate-200 hover:bg-gray-200/60 dark:hover:bg-slate-700 transition cursor-pointer"
                                                                title="Tùy chọn khác"
                                                            >
                                                                <MoreVertical className="w-3.5 h-3.5" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </React.Fragment>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        /* ── GRID VIEW (CARDS) ── */
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 mt-2 pb-6">
                            {sortedItems.map((item) => {
                                const itemKey = getItemKey(item);
                                const isSelected = selectedIds.includes(itemKey);
                                const config = getFileTypeConfig(item.fileType || '', item.isFolder);
                                const Icon = config.icon;

                                return (
                                    <div
                                        key={itemKey}
                                        onClick={(e) => handleItemClick(itemKey, e)}
                                        onDoubleClick={() => handleItemDoubleClick(item)}
                                        onContextMenu={(e) => handleContextMenu(item, e)}
                                        className={`rounded-2xl p-3 flex flex-col justify-between transition-all duration-150 group relative shadow-2xs cursor-pointer select-none ${
                                            isSelected
                                                ? 'bg-[#c2e7ff] hover:bg-[#b5def7] dark:bg-blue-950/70 border-2 border-blue-500 shadow-xs'
                                                : 'bg-[#f0f4f9] hover:bg-[#e6edf7] dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-transparent hover:border-gray-200/90 dark:hover:border-slate-700/80'
                                        }`}
                                    >
                                        <div>
                                            <div className="flex items-center justify-between gap-1.5 min-w-0">
                                                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                    {item.isFolder ? (
                                                        <Folder className="w-4 h-4 text-[#5f6368] dark:text-slate-400 shrink-0" />
                                                    ) : (
                                                        <Icon className={`w-4 h-4 ${config.color} shrink-0`} />
                                                    )}
                                                    <span
                                                        className="text-xs font-medium text-gray-800 dark:text-slate-100 truncate hover:underline"
                                                        title={item.name}
                                                    >
                                                        {item.name}
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleContextMenu(item, e)}
                                                    className="p-1 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-slate-200 hover:bg-gray-200/60 dark:hover:bg-slate-700 transition"
                                                    title="Tùy chọn khác"
                                                >
                                                    <MoreVertical className="w-3.5 h-3.5 pointer-events-none" />
                                                </button>
                                            </div>

                                            {/* Preview Thumbnail Box */}
                                            <div className="w-full h-28 my-2 rounded-lg bg-white dark:bg-slate-950 border border-gray-200/80 dark:border-slate-800 overflow-hidden cursor-pointer shadow-2xs hover:shadow-xs transition relative">
                                                {item.isFolder ? (
                                                    <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                                                        <Folder className="w-10 h-10 text-blue-500/40 fill-blue-500/10" />
                                                        <span className="text-[10px] mt-1">Thư mục chia sẻ</span>
                                                    </div>
                                                ) : (
                                                    <FileThumbnailPreview id={item.id} name={item.name} fileType={item.fileType} />
                                                )}
                                            </div>
                                        </div>

                                        {/* Bottom Metadata: Avatar + Sharer email */}
                                        <div className="mt-1 flex items-center justify-between min-w-0">
                                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                <UserAvatar
                                                    name={item.sharedByName || item.sharedByEmail}
                                                    email={item.sharedByEmail}
                                                    avatarUrl={(item as any).sharedByAvatarUrl}
                                                    size="xs"
                                                />
                                                <span
                                                    className="text-[11px] text-gray-500 dark:text-slate-400 truncate"
                                                    title={item.sharedByEmail}
                                                >
                                                    {item.sharedByEmail}
                                                </span>
                                            </div>
                                            <span className="text-[10.5px] text-gray-400 shrink-0 ml-1">
                                                {item.sharedDate}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* ── RIGHT DETAILS PANEL (DRAWER) ── */}
                {showInfoPanel && (
                    <div className="w-80 border-l border-gray-200/80 dark:border-slate-800 bg-[#f8fafd] dark:bg-slate-900 flex flex-col shrink-0 transition-all select-none overflow-y-auto">
                        <div className="h-12 px-4 flex items-center justify-between border-b border-gray-200/80 dark:border-slate-800 shrink-0">
                            <span className="text-xs font-semibold text-gray-700 dark:text-slate-200 truncate">
                                {selectedItem ? selectedItem.name : 'Chi tiết'}
                            </span>
                            <button
                                type="button"
                                onClick={() => setShowInfoPanel(false)}
                                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 rounded-full"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-4 flex-1 text-xs space-y-4">
                            {selectedItem ? (
                                <div className="space-y-4">
                                    <div className="w-full h-36 bg-white dark:bg-slate-950 border border-gray-200/80 dark:border-slate-800 rounded-xl overflow-hidden shadow-2xs flex items-center justify-center">
                                        {selectedItem.isFolder ? (
                                            <Folder className="w-12 h-12 text-blue-500/40" />
                                        ) : (
                                            <FileThumbnailPreview
                                                id={selectedItem.id}
                                                name={selectedItem.name}
                                                fileType={selectedItem.fileType}
                                            />
                                        )}
                                    </div>

                                    <div className="space-y-2">
                                        <h3 className="font-semibold text-gray-800 dark:text-slate-100 text-sm">
                                            Ai có quyền truy cập
                                        </h3>
                                        <div className="p-3 bg-white dark:bg-slate-950 border border-gray-200/80 dark:border-slate-800 rounded-xl flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <UserAvatar
                                                    name={selectedItem.sharedByName || selectedItem.sharedByEmail}
                                                    email={selectedItem.sharedByEmail}
                                                    avatarUrl={(selectedItem as any).sharedByAvatarUrl}
                                                    size="base"
                                                />
                                                <div className="min-w-0">
                                                    <p className="font-medium text-gray-800 dark:text-slate-200 truncate">
                                                        {selectedItem.sharedByName || selectedItem.sharedByEmail}
                                                    </p>
                                                    <p className="text-[11px] text-gray-400 truncate">Chủ sở hữu</p>
                                                </div>
                                            </div>
                                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 font-medium">
                                                Đã chia sẻ
                                            </span>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <h3 className="font-semibold text-gray-800 dark:text-slate-100 text-sm">
                                            Chi tiết hệ thống
                                        </h3>
                                        <div className="bg-white dark:bg-slate-950 border border-gray-200/80 dark:border-slate-800 rounded-xl p-3 space-y-2.5 text-[11.5px]">
                                            <div className="flex justify-between">
                                                <span className="text-gray-400">Loại</span>
                                                <span className="font-medium text-gray-700 dark:text-slate-200">
                                                    {getFileTypeConfig(selectedItem.fileType || '', selectedItem.isFolder).category}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-gray-400">Kích thước</span>
                                                <span className="font-medium text-gray-700 dark:text-slate-200">
                                                    {selectedItem.size || '—'}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-gray-400">Ngày chia sẻ</span>
                                                <span className="font-medium text-gray-700 dark:text-slate-200">
                                                    {selectedItem.sharedDate}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-gray-400">Phạm vi</span>
                                                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                                    Được chia sẻ
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl">
                                        <p className="text-[11px] text-amber-800 dark:text-amber-300">
                                            Tệp này thuộc quyền sở hữu của {selectedItem.sharedByName || selectedItem.sharedByEmail}. Bạn không có quyền chuyển tệp này vào thùng rác nhưng có thể gỡ khỏi danh sách của bạn bất kỳ lúc nào.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <p className="text-gray-400 text-center py-10">Chọn một mục để xem chi tiết</p>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* ── ROW 3: BOTTOM BREADCRUMB INDICATOR ── */}
            <div className="h-8 px-4 sm:px-6 bg-[#f8fafd] dark:bg-slate-950 border-t border-gray-200/70 dark:border-slate-800 flex items-center text-[11.5px] text-gray-600 dark:text-slate-400 shrink-0 select-none">
                <div className="flex items-center gap-1.5 truncate">
                    <Users className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                    <span>Được chia sẻ với tôi</span>
                    {selectedItem && (
                        <>
                            <ChevronRight className="w-3 h-3 text-gray-400 shrink-0" />
                            {selectedItem.isFolder ? (
                                <Folder className="w-3.5 h-3.5 text-gray-500 fill-gray-500/20 shrink-0" />
                            ) : (
                                <FileText className="w-3.5 h-3.5 text-[#1a73e8] shrink-0" />
                            )}
                            <span className="font-normal text-gray-800 dark:text-slate-200 truncate">
                                {selectedItem.name}
                            </span>
                        </>
                    )}
                </div>
            </div>

            {/* ── CONTEXT MENU ── */}
            {contextMenu && (
                <div
                    style={{ left: contextMenu.x, top: contextMenu.y }}
                    className="fixed z-50 w-64 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-2xl py-1 text-xs select-none animate-in fade-in zoom-in-95 duration-100 divide-y divide-gray-100 dark:divide-slate-800"
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* Block 1: Open, Go to Files, Download, Copy */}
                    <div className="py-1">
                        <button
                            type="button"
                            onClick={() => handleItemDoubleClick(contextMenu.item)}
                            className="w-full px-3.5 py-1.5 flex items-center gap-2.5 text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                            <ExternalLink className="w-4 h-4 text-gray-500" />
                            <span>{contextMenu.item.isFolder ? 'Mở thư mục' : 'Mở tài liệu'}</span>
                        </button>

                        {!contextMenu.item.isFolder && (
                            <button
                                type="button"
                                onClick={() => {
                                    router.push(`/files?fileId=${contextMenu.item.id}&fileName=${encodeURIComponent(contextMenu.item.name)}`);
                                    setContextMenu(null);
                                }}
                                className="w-full px-3.5 py-1.5 flex items-center gap-2.5 text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                                <Folder className="w-4 h-4 text-gray-500" />
                                <span>Xem trong Kho dữ liệu</span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => handleDownload(contextMenu.item)}
                            className="w-full px-3.5 py-1.5 flex items-center gap-2.5 text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                            <Download className="w-4 h-4 text-gray-500" />
                            <span>Tải xuống</span>
                        </button>

                        {!contextMenu.item.isFolder && (
                            <button
                                type="button"
                                onClick={() => handleCopyFile(contextMenu.item)}
                                className="w-full px-3.5 py-1.5 flex items-center gap-2.5 text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                                <Copy className="w-4 h-4 text-gray-500" />
                                <span>Tạo bản sao</span>
                            </button>
                        )}
                    </div>

                    {/* Block 2: Hỏi Gemini */}
                    <div className="py-1">
                        <button
                            type="button"
                            onClick={() => handleAskGemini(contextMenu.item)}
                            className="w-full px-3.5 py-1.5 flex items-center justify-between text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                            <div className="flex items-center gap-2.5">
                                <Sparkles className="w-4 h-4 text-[#0b57d0] dark:text-blue-400 fill-blue-500/20" />
                                <span>Hỏi Gemini</span>
                            </div>
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#c2e7ff] text-[#001d35] dark:bg-blue-900/60 dark:text-blue-200">
                                Mới
                            </span>
                        </button>
                    </div>

                    {/* Block 3: Chia sẻ, Sao chép liên kết, Chi tiết */}
                    <div className="py-1">
                        <button
                            type="button"
                            onClick={() => {
                                const item = contextMenu.item;
                                setShareTarget(
                                    item.isFolder
                                        ? { isOpen: true, folderId: item.id, folderName: item.name }
                                        : { isOpen: true, fileId: item.id, fileName: item.name }
                                );
                                setContextMenu(null);
                            }}
                            className="w-full px-3.5 py-1.5 flex items-center justify-between text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                            <div className="flex items-center gap-2.5">
                                <UserPlus className="w-4 h-4 text-gray-500" />
                                <span>Chia sẻ</span>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
                        </button>

                        <button
                            type="button"
                            onClick={() => handleCopyLink(contextMenu.item)}
                            className="w-full px-3.5 py-1.5 flex items-center justify-between text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                            <div className="flex items-center gap-2.5">
                                <Link2 className="w-4 h-4 text-gray-500" />
                                <span>Sao chép đường liên kết</span>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setShowInfoPanel(true);
                                setContextMenu(null);
                            }}
                            className="w-full px-3.5 py-1.5 flex items-center justify-between text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                            <div className="flex items-center gap-2.5">
                                <Info className="w-4 h-4 text-gray-500" />
                                <span>Thông tin về tệp</span>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
                        </button>
                    </div>

                    {/* Block 4: Gỡ bỏ khỏi danh sách */}
                    <div className="py-1">
                        <button
                            type="button"
                            onClick={() => handleRemoveFromShared(contextMenu.item)}
                            className="w-full px-3.5 py-1.5 flex items-center gap-2.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer font-medium"
                        >
                            <Trash2 className="w-4 h-4 text-red-600 dark:text-red-400" />
                            <span>Gỡ khỏi danh sách của tôi</span>
                        </button>
                    </div>
                </div>
            )}

            {onlyOfficeModalFile && (
                <OnlyOfficeEditorModal
                    isOpen={!!onlyOfficeModalFile}
                    onClose={() => setOnlyOfficeModalFile(null)}
                    file={onlyOfficeModalFile}
                />
            )}

            {shareTarget.isOpen && (
                <ShareModal
                    isOpen={shareTarget.isOpen}
                    onClose={() => setShareTarget({ isOpen: false })}
                    folderId={shareTarget.folderId}
                    folderName={shareTarget.folderName}
                    fileId={shareTarget.fileId}
                    fileName={shareTarget.fileName}
                    onSuccess={() => loadSharedData()}
                />
            )}
        </div>
    );
}

export default function SharedWithMePage() {
    return (
        <Suspense
            fallback={
                <div className="p-8 text-center text-gray-400 flex items-center justify-center gap-2">
                    <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                    <span>Đang tải...</span>
                </div>
            }
        >
            <SharedWithMeContent />
        </Suspense>
    );
}
