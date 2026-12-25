'use client';

import { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
    RotateCcw,
    Trash2,
    X,
    Check,
    List,
    LayoutGrid,
    Info,
    Folder,
    MoreVertical,
    FileText,
    FileSpreadsheet,
    Presentation,
    Video,
    Image as ImageIcon,
    FileArchive,
    Headphones,
    FileCode,
    FileBox,
    ChevronDown,
    SlidersHorizontal,
    ArrowDown,
    ArrowUp,
    UserPlus,
    Download,
    Pencil,
    Star,
    ChevronRight,
    Eye,
    History,
    Search,
} from 'lucide-react';
import { usePageBreadcrumb } from '@/lib/breadcrumb-context';
import fileManagementService, { TrashItemDto } from '@/services/files/fileManagementService';
import apiClient, { API_ROOT, normalizeUrl } from '@/utils/api/apiClientFixed';
import toast from 'react-hot-toast';

import FileThumbnailPreview from '@/components/files/FileThumbnailPreview';
import FileActivityDrawerTab from '@/components/files/FileActivityDrawerTab';
import UserAvatar from '@/components/common/UserAvatar';

// File Type Configuration (Matches Google Drive & Home page)
function getFileTypeConfig(extOrType: string) {
    const ext = (extOrType || '').toLowerCase().replace(/^\./, '');

    if (['xlsx', 'xls', 'xlsm', 'csv'].includes(ext)) {
        return {
            icon: FileSpreadsheet,
            color: 'text-emerald-700 dark:text-emerald-400',
            bgColor: 'bg-emerald-100/90 dark:bg-emerald-950/60',
            category: 'Spreadsheets',
            label: 'Bảng tính',
        };
    }
    if (['docx', 'doc'].includes(ext)) {
        return {
            icon: FileText,
            color: 'text-blue-600 dark:text-blue-400',
            bgColor: 'bg-blue-100/90 dark:bg-blue-950/60',
            category: 'Documents',
            label: 'Tài liệu',
        };
    }
    if (['pdf'].includes(ext)) {
        return {
            icon: FileText,
            color: 'text-rose-600 dark:text-rose-400',
            bgColor: 'bg-rose-100/90 dark:bg-rose-950/60',
            category: 'PDFs',
            label: 'PDF',
        };
    }
    if (['pptx', 'ppt'].includes(ext)) {
        return {
            icon: Presentation,
            color: 'text-amber-600 dark:text-amber-400',
            bgColor: 'bg-amber-100/90 dark:bg-amber-950/60',
            category: 'Presentations',
            label: 'Bản trình bày',
        };
    }
    if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
        return {
            icon: Video,
            color: 'text-purple-600 dark:text-purple-400',
            bgColor: 'bg-purple-100/90 dark:bg-purple-950/60',
            category: 'Videos',
            label: 'Video',
        };
    }
    if (['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'].includes(ext)) {
        return {
            icon: ImageIcon,
            color: 'text-rose-500 dark:text-rose-400',
            bgColor: 'bg-rose-100/90 dark:bg-rose-950/60',
            category: 'Photos & images',
            label: 'Ảnh & hình ảnh',
        };
    }
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
        return {
            icon: FileArchive,
            color: 'text-amber-700 dark:text-amber-400',
            bgColor: 'bg-amber-100/90 dark:bg-amber-950/60',
            category: 'Archives',
            label: 'Tệp nén',
        };
    }
    if (['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) {
        return {
            icon: Headphones,
            color: 'text-orange-500 dark:text-orange-400',
            bgColor: 'bg-orange-100/90 dark:bg-orange-950/60',
            category: 'Audio',
            label: 'Âm thanh',
        };
    }
    if (['md', 'markdown'].includes(ext)) {
        return {
            icon: FileCode,
            color: 'text-blue-500 dark:text-blue-400',
            bgColor: 'bg-blue-100/90 dark:bg-blue-950/60',
            category: 'Markdown',
            label: 'Markdown',
        };
    }
    if (['html', 'htm', 'js', 'ts', 'jsx', 'tsx', 'json', 'py', 'java', 'css'].includes(ext)) {
        return {
            icon: FileCode,
            color: 'text-indigo-600 dark:text-indigo-400',
            bgColor: 'bg-indigo-100/90 dark:bg-indigo-950/60',
            category: 'Code',
            label: 'Mã nguồn',
        };
    }

    return {
        icon: FileBox,
        color: 'text-sky-600 dark:text-sky-400',
        bgColor: 'bg-sky-100/90 dark:bg-sky-950/60',
        category: 'File',
        label: 'Tệp',
    };
}

function parseTrashDateObj(dateStr?: string | number | null): Date | null {
    if (!dateStr) return null;
    const str = String(dateStr).trim();
    const ddmmyyyyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[\sT](\d{1,2}):(\d{1,2}))?/);
    let date: Date;
    if (ddmmyyyyMatch) {
        const d = parseInt(ddmmyyyyMatch[1], 10);
        const m = parseInt(ddmmyyyyMatch[2], 10) - 1;
        const y = parseInt(ddmmyyyyMatch[3], 10);
        const h = ddmmyyyyMatch[4] ? parseInt(ddmmyyyyMatch[4], 10) : 0;
        const min = ddmmyyyyMatch[5] ? parseInt(ddmmyyyyMatch[5], 10) : 0;
        date = new Date(y, m, d, h, min);
    } else {
        date = new Date(str);
    }
    return isNaN(date.getTime()) ? null : date;
}

// Google Drive Trash Date Formatter
function formatTrashDate(dateStr?: string): string {
    if (!dateStr) return '—';
    const date = parseTrashDateObj(dateStr);
    if (!date) return dateStr;

    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    if (isToday) {
        const hours = date.getHours().toString().padStart(2, '0');
        const mins = date.getMinutes().toString().padStart(2, '0');
        return `${hours}:${mins}`;
    }

    const day = date.getDate();
    const month = date.getMonth() + 1;
    const isThisYear = date.getFullYear() === now.getFullYear();

    if (isThisYear) {
        return `${day} thg ${month}`;
    }
    return `${day} thg ${month}, ${date.getFullYear()}`;
}

// Full detail date format: "3 thg 10, 2026"
function formatTrashDetailDate(dateStr?: string | number | null): string {
    if (!dateStr) return '—';
    const str = String(dateStr).trim();
    const d = parseTrashDateObj(str);
    if (!d) return str;
    return `${d.getDate()} thg ${d.getMonth() + 1}, ${d.getFullYear()}`;
}

export default function TrashPage() {
    usePageBreadcrumb(['Thùng rác']);
    const router = useRouter();

    const [trashItems, setTrashItems] = useState<TrashItemDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [isBulkProcessing, setIsBulkProcessing] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<string | number>>(new Set());
        
    // Layout & Google Drive state
    const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
    const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
    const [detailFileId, setDetailFileId] = useState<string | number | null>(null);
    const [detailActiveTab, setDetailActiveTab] = useState<'details' | 'activity'>('details');

    // Filter states
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [filterType, setFilterType] = useState<string>('all');
    const [filterDate, setFilterDate] = useState<string>('all');
    const [filterSource, setFilterSource] = useState<string>('all');
    const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
    const [openDropdown, setOpenDropdown] = useState<'type' | 'date' | 'source' | 'sort' | null>(null);

    // Empty trash confirmation modal state
    const [showEmptyTrashModal, setShowEmptyTrashModal] = useState(false);
    const [permanentDeleteTarget, setPermanentDeleteTarget] = useState<
        | { type: 'single'; id: string | number }
        | { type: 'bulk'; ids: (string | number)[] }
        | null
    >(null);

    // Current user context
    const [currentUser, setCurrentUser] = useState<{ name?: string; email?: string; role?: string } | null>(null);

    // Active 3-dots action menu item
    const [activeMenuId, setActiveMenuId] = useState<string | number | null>(null);

    // Dropdown container ref for click outside
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const savedView = window.localStorage.getItem('trash_view_mode');
            if (savedView === 'list' || savedView === 'grid') {
                setViewMode(savedView);
            }
            const stored = window.localStorage.getItem('user') || window.sessionStorage.getItem('user');
            if (stored) {
                try {
                    const parsed = JSON.parse(stored);
                    setCurrentUser(parsed);
                } catch {}
            }
            apiClient
                .get(`${API_ROOT}/api/v1/auth/me`)
                .then((res) => (res.ok ? res.json() : null))
                .then((data) => {
                    if (data?.authenticated && data?.user) {
                        setCurrentUser({
                            name: data.user.name,
                            email: data.user.email,
                            role: data.user.role ? data.user.role.replace('ROLE_', '') : 'USER',
                        });
                    }
                })
                .catch(() => {});
        }
    }, []);

    // Close menus when clicking outside
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            if (dropdownRef.current && !dropdownRef.current.contains(target)) {
                setOpenDropdown(null);
            }
            if (!target.closest('.trash-item-menu-btn') && !target.closest('.trash-action-menu')) {
                setActiveMenuId(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const loadTrash = async (silent = false) => {
        if (!silent) setLoading(true);
        setLoadError(null);
        try {
            const data = await fileManagementService.getTrash();
            setTrashItems(data || []);
            setSelectedIds(new Set());
            if (data && data.length > 0 && !detailFileId) {
                setDetailFileId(data[0].id);
            }
        } catch (err: any) {
            console.warn('Cannot fetch trash:', err);
            const msg = err?.message || 'Không thể tải danh sách thùng rác';
            setLoadError(msg);
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadTrash();
    }, []);

    const handleChangeViewMode = (mode: 'list' | 'grid') => {
        setViewMode(mode);
        try {
            localStorage.setItem('trash_view_mode', mode);
        } catch {}
    };

    const isItemOwnedByMe = (item: TrashItemDto) => {
        if (!currentUser) return false;
        const curEmail = (currentUser.email || '').trim().toLowerCase();
        const itemEmail = (item.uploadedByEmail || '').trim().toLowerCase();
        if (curEmail && itemEmail && curEmail === itemEmail) return true;
        const ownerStr = (item.owner || '').trim().toLowerCase();
        if (ownerStr === 'tôi' || ownerStr === 'me') return true;
        if (currentUser.name && (ownerStr === currentUser.name.trim().toLowerCase() || item.deletedBy?.trim().toLowerCase() === currentUser.name.trim().toLowerCase())) {
            return true;
        }
        return false;
    };

    // Filter and Sort Logic
    const filteredTrashItems = useMemo(() => {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const sevenDaysAgo = now.getTime() - 7 * 86400000;
        const thirtyDaysAgo = now.getTime() - 30 * 86400000;
        const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();
        const q = searchQuery.trim().toLowerCase();

        return trashItems
            .filter((item) => {
                if (q) {
                    const hay = `${item.name} ${item.folderName || ''} ${item.originalLocation || ''} ${item.owner || ''}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                // Filter by type
                if (filterType !== 'all') {
                    const config = getFileTypeConfig(item.fileType);
                    if (filterType === 'docs' && config.category !== 'Documents') return false;
                    if (filterType === 'sheets' && config.category !== 'Spreadsheets') return false;
                    if (filterType === 'slides' && config.category !== 'Presentations') return false;
                    if (filterType === 'pdfs' && config.category !== 'PDFs') return false;
                    if (filterType === 'images' && config.category !== 'Photos & images') return false;
                    if (filterType === 'videos' && config.category !== 'Videos') return false;
                }

                // Filter by date
                if (filterDate !== 'all') {
                    const d = parseTrashDateObj(item.deletedAt);
                    if (!d) return false;
                    const ts = d.getTime();
                    if (filterDate === 'today' && ts < startOfToday) return false;
                    if (filterDate === '7days' && ts < sevenDaysAgo) return false;
                    if (filterDate === '30days' && ts < thirtyDaysAgo) return false;
                    if (filterDate === 'thisyear' && ts < startOfYear) return false;
                }

                // Filter by source (của tôi vs được chia sẻ)
                if (filterSource !== 'all') {
                    const owned = isItemOwnedByMe(item);
                    if (filterSource === 'mydrive' && !owned) return false;
                    if (filterSource === 'shared' && owned) return false;
                }

                return true;
            })
            .sort((a, b) => {
                const dateA = parseTrashDateObj(a.deletedAt)?.getTime() || 0;
                const dateB = parseTrashDateObj(b.deletedAt)?.getTime() || 0;
                return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
            });
    }, [trashItems, searchQuery, filterType, filterDate, filterSource, sortOrder, currentUser]);

    // Grouping by Date (Hôm nay / Trước đó) matching Google Drive
    const groupedItems = useMemo(() => {
        const todayItems: TrashItemDto[] = [];
        const earlierItems: TrashItemDto[] = [];
        const now = new Date();

        filteredTrashItems.forEach((item) => {
            const itemDate = parseTrashDateObj(item.deletedAt);
            if (itemDate && itemDate.toDateString() === now.toDateString()) {
                todayItems.push(item);
            } else {
                earlierItems.push(item);
            }
        });

        return {
            today: todayItems,
            earlier: earlierItems
        };
    }, [filteredTrashItems]);

    // Selection handler (supports Ctrl/Meta multi-select)
    const handleSelectRow = (id: string | number, e?: React.MouseEvent) => {
        if (e && (e.ctrlKey || e.metaKey)) {
            setSelectedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) {
                    next.delete(id);
                } else {
                    next.add(id);
                }
                return next;
            });
        } else {
            setSelectedIds(new Set([id]));
        }
        setDetailFileId(id);
    };

    const handleDownloadTrashItem = async (item: TrashItemDto) => {
        const toastId = `dl-trash-${item.id}`;
        toast.loading(`Đang tải xuống "${item.name}"...`, { id: toastId });
        try {
            const response = await apiClient.get(`${API_ROOT}/api/v1/files/${item.id}/stream`);
            if (!response.ok) {
                throw new Error('Không thể tải xuống tệp từ thùng rác');
            }
            const blob = await response.blob();
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = item.name;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(blobUrl);
            toast.success(`Đã tải xuống "${item.name}"`, { id: toastId });
        } catch (err: any) {
            toast.error(err?.message || 'Không thể tải xuống tệp', { id: toastId });
        }
    };

    // Restore File
    const handleRestore = async (id: string | number, e?: React.MouseEvent) => {
        e?.stopPropagation();
        if (isBulkProcessing) return;
        setIsBulkProcessing(true);
        try {
            await fileManagementService.restore(id);
            toast.success('Đã khôi phục file thành công!');
            window.dispatchEvent(new CustomEvent('folder_tree_updated'));
            await loadTrash(true);
            if (detailFileId === id) {
                setDetailFileId(null);
                setIsDetailDrawerOpen(false);
            }
        } catch (err: any) {
            toast.error('Khôi phục thất bại: ' + (err?.message || err));
        } finally {
            setIsBulkProcessing(false);
        }
    };

    // Permanent Delete Single File (opens in-app confirmation modal)
    const handleDeletePermanent = (id: string | number, e?: React.MouseEvent) => {
        e?.stopPropagation();
        if (isBulkProcessing) return;
        setPermanentDeleteTarget({ type: 'single', id });
    };

    // Bulk Restore
    const handleBulkRestore = async () => {
        if (selectedIds.size === 0 || isBulkProcessing) return;
        const ids = Array.from(selectedIds);
        setIsBulkProcessing(true);
        try {
            await fileManagementService.restoreBatch(ids);
            toast.success(`Đã khôi phục thành công ${ids.length} file!`);
            window.dispatchEvent(new CustomEvent('folder_tree_updated'));
            await loadTrash(true);
            setSelectedIds(new Set());
        } catch (err: any) {
            toast.error('Khôi phục hàng loạt thất bại: ' + (err?.message || err));
        } finally {
            setIsBulkProcessing(false);
        }
    };

    // Bulk Delete Permanent (opens in-app confirmation modal)
    const handleBulkDeletePermanent = () => {
        if (selectedIds.size === 0 || isBulkProcessing) return;
        const ids = Array.from(selectedIds);
        setPermanentDeleteTarget({ type: 'bulk', ids });
    };

    const confirmPermanentDelete = async () => {
        if (!permanentDeleteTarget || isBulkProcessing) return;
        setIsBulkProcessing(true);
        try {
            if (permanentDeleteTarget.type === 'single') {
                await fileManagementService.deletePermanently(permanentDeleteTarget.id);
                toast.success('Đã xóa vĩnh viễn tệp!');
                if (detailFileId === permanentDeleteTarget.id) {
                    setDetailFileId(null);
                    setIsDetailDrawerOpen(false);
                }
            } else {
                await fileManagementService.deletePermanentlyBatch(permanentDeleteTarget.ids);
                toast.success(`Đã xóa vĩnh viễn ${permanentDeleteTarget.ids.length} tệp!`);
                setSelectedIds(new Set());
            }
            setPermanentDeleteTarget(null);
            await loadTrash(true);
        } catch (err: any) {
            toast.error('Xóa vĩnh viễn thất bại: ' + (err?.message || err));
        } finally {
            setIsBulkProcessing(false);
        }
    };

    // Empty All Trash
    const handleEmptyTrash = async () => {
        if (trashItems.length === 0 || isBulkProcessing) return;
        setIsBulkProcessing(true);
        const allIds = trashItems.map((i) => i.id);
        try {
            await fileManagementService.deletePermanentlyBatch(allIds);
            setShowEmptyTrashModal(false);
            toast.success('Đã dọn sạch thùng rác thành công!');
            await loadTrash(true);
            setSelectedIds(new Set());
            setIsDetailDrawerOpen(false);
            setDetailFileId(null);
        } catch (err: any) {
            toast.error('Dọn sạch thùng rác thất bại: ' + (err?.message || err));
        } finally {
            setIsBulkProcessing(false);
        }
    };

    // Effective item for Details Drawer
    const effectiveDetailItem = useMemo(() => {
        if (detailFileId) {
            const found = trashItems.find((t) => t.id === detailFileId);
            if (found) return found;
        }
        if (selectedIds.size > 0) {
            const firstId = Array.from(selectedIds)[0];
            return trashItems.find((t) => t.id === firstId) || null;
        }
        return trashItems[0] || null;
    }, [trashItems, detailFileId, selectedIds]);

    return (
        <div className="h-full flex flex-col overflow-hidden bg-white dark:bg-slate-900 select-none">
            

            {/* ── TOP HEADER (TITLE & CONTROLS) ── */}
            <div className="px-6 pt-3 pb-2 shrink-0 flex items-center justify-between border-b border-transparent">
                <div>
                    <h1 className="text-[22px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] tracking-tight">
                        Thùng rác
                    </h1>
                </div>

                <div className="flex items-center gap-2">
                    {/* View Switcher: List vs Grid - Pill shape */}
                    <div className="flex items-center border border-gray-300 dark:border-slate-700 rounded-full p-0.5 bg-white dark:bg-slate-900 shadow-2xs h-8">
                        <button
                            type="button"
                            onClick={() => handleChangeViewMode('list')}
                            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] transition cursor-pointer ${
                                viewMode === 'list'
                                    ? 'bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff] font-medium'
                                    : 'text-[#444746] hover:text-[#1F1F1F] dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                            title="Chế độ danh sách"
                        >
                            {viewMode === 'list' && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                            <List className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => handleChangeViewMode('grid')}
                            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] transition cursor-pointer ${
                                viewMode === 'grid'
                                    ? 'bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff] font-medium'
                                    : 'text-[#444746] hover:text-[#1F1F1F] dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                            title="Chế độ lưới"
                        >
                            {viewMode === 'grid' && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                            <LayoutGrid className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    {/* Details Info Drawer Toggle Button */}
                    <button
                        type="button"
                        onClick={() => setIsDetailDrawerOpen(!isDetailDrawerOpen)}
                        className={`w-8.5 h-8.5 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                            isDetailDrawerOpen
                                ? 'bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]'
                                : 'text-[#444746] dark:text-slate-400 hover:bg-[#F0F4F9] dark:hover:bg-slate-800'
                        }`}
                        title="Xem chi tiết"
                    >
                        <Info className="w-4.5 h-4.5" />
                    </button>
                </div>
            </div>

            {/* ── FILTER CHIPS ROW ── */}
            <div ref={dropdownRef} className="px-6 py-2 shrink-0 flex flex-wrap items-center gap-2 relative">
                {/* Quick Search */}
                <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#5f6368] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Tìm tên tệp, vị trí gốc..."
                        className="h-[34px] pl-8 pr-7 w-52 rounded-lg border border-[#747775]/40 dark:border-slate-700 bg-white dark:bg-[#1E1F20] hover:bg-[#F2F6FC] dark:hover:bg-slate-800 text-[13px] font-normal text-[#1f1f1f] dark:text-slate-200 placeholder:text-[#5f6368] focus:outline-none focus:border-[#0b57d0] focus:bg-white transition-colors"
                        aria-label="Tìm kiếm trong thùng rác"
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

                {/* 1. Loại ▾ */}
                <div className="relative">
                    <button
                        type="button"
                        onClick={() => setOpenDropdown(openDropdown === 'type' ? null : 'type')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition cursor-pointer ${
                            filterType !== 'all'
                                ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30'
                                : 'border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800 text-[#444746] dark:text-slate-300 bg-white dark:bg-[#1E1F20]'
                        }`}
                    >
                        <span>
                            {filterType === 'all'
                                ? 'Loại'
                                : filterType === 'docs'
                                ? 'Tài liệu Word'
                                : filterType === 'sheets'
                                ? 'Bảng tính Excel'
                                : filterType === 'slides'
                                ? 'Bài trình chiếu'
                                : filterType === 'pdfs'
                                ? 'Tài liệu PDF'
                                : filterType === 'images'
                                ? 'Hình ảnh'
                                : filterType === 'videos'
                                ? 'Video'
                                : 'Loại'}
                        </span>
                        {filterType !== 'all' ? (
                            <span
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setFilterType('all');
                                }}
                                className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/60 rounded-full transition-colors ml-0.5"
                                title="Xóa lọc loại tệp"
                            >
                                <X className="w-3 h-3 text-[#001D35] dark:text-[#C2E7FF]" />
                            </span>
                        ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400" />
                        )}
                    </button>

                    {openDropdown === 'type' && (
                        <div className="absolute left-0 mt-1 w-52 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-lg py-1.5 z-30 text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200">
                            {[
                                { key: 'all', label: 'Tất cả loại tệp' },
                                { key: 'docs', label: 'Tài liệu Word' },
                                { key: 'sheets', label: 'Bảng tính Excel' },
                                { key: 'slides', label: 'Bài trình chiếu' },
                                { key: 'pdfs', label: 'Tài liệu PDF' },
                                { key: 'images', label: 'Hình ảnh' },
                                { key: 'videos', label: 'Video' },
                            ].map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => {
                                        setFilterType(opt.key);
                                        setOpenDropdown(null);
                                    }}
                                    className={`w-full text-left px-3.5 py-1.5 font-normal flex items-center justify-between hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer ${
                                        filterType === opt.key ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100 font-medium' : 'text-gray-700 dark:text-slate-200'
                                    }`}
                                >
                                    <span>{opt.label}</span>
                                    {filterType === opt.key && <Check className="w-3.5 h-3.5 text-[#0b57d0]" />}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* 2. Ngày xóa ▾ */}
                <div className="relative">
                    <button
                        type="button"
                        onClick={() => setOpenDropdown(openDropdown === 'date' ? null : 'date')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition cursor-pointer ${
                            filterDate !== 'all'
                                ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30'
                                : 'border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800 text-[#444746] dark:text-slate-300 bg-white dark:bg-[#1E1F20]'
                        }`}
                    >
                        <span>
                            {filterDate === 'all'
                                ? 'Ngày xóa'
                                : filterDate === 'today'
                                ? 'Hôm nay'
                                : filterDate === '7days'
                                ? '7 ngày qua'
                                : filterDate === '30days'
                                ? '30 ngày qua'
                                : filterDate === 'thisyear'
                                ? 'Năm nay'
                                : 'Ngày xóa'}
                        </span>
                        {filterDate !== 'all' ? (
                            <span
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setFilterDate('all');
                                }}
                                className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/60 rounded-full transition-colors ml-0.5"
                                title="Xóa lọc ngày xóa"
                            >
                                <X className="w-3 h-3 text-[#001D35] dark:text-[#C2E7FF]" />
                            </span>
                        ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400" />
                        )}
                    </button>

                    {openDropdown === 'date' && (
                        <div className="absolute left-0 mt-1 w-48 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-lg py-1.5 z-30 text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200">
                            {[
                                { key: 'all', label: 'Mọi lúc' },
                                { key: 'today', label: 'Hôm nay' },
                                { key: '7days', label: '7 ngày qua' },
                                { key: '30days', label: '30 ngày qua' },
                                { key: 'thisyear', label: 'Năm nay' },
                            ].map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => {
                                        setFilterDate(opt.key);
                                        setOpenDropdown(null);
                                    }}
                                    className={`w-full text-left px-3.5 py-1.5 font-normal flex items-center justify-between hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer ${
                                        filterDate === opt.key ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100 font-medium' : 'text-gray-700 dark:text-slate-200'
                                    }`}
                                >
                                    <span>{opt.label}</span>
                                    {filterDate === opt.key && <Check className="w-3.5 h-3.5 text-[#0b57d0]" />}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* 3. Nguồn ▾ */}
                <div className="relative">
                    <button
                        type="button"
                        onClick={() => setOpenDropdown(openDropdown === 'source' ? null : 'source')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition cursor-pointer ${
                            filterSource !== 'all'
                                ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30'
                                : 'border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800 text-[#444746] dark:text-slate-300 bg-white dark:bg-[#1E1F20]'
                        }`}
                    >
                        <span>
                            {filterSource === 'all'
                                ? 'Nguồn'
                                : filterSource === 'mydrive'
                                ? 'Kho dữ liệu'
                                : 'Được chia sẻ với tôi'}
                        </span>
                        {filterSource !== 'all' ? (
                            <span
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setFilterSource('all');
                                }}
                                className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/60 rounded-full transition-colors ml-0.5"
                                title="Xóa lọc nguồn"
                            >
                                <X className="w-3 h-3 text-[#001D35] dark:text-[#C2E7FF]" />
                            </span>
                        ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400" />
                        )}
                    </button>

                    {openDropdown === 'source' && (
                        <div className="absolute left-0 mt-1 w-48 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-lg py-1.5 z-30 text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200">
                            {[
                                { key: 'all', label: 'Tất cả nguồn' },
                                { key: 'mydrive', label: 'Kho dữ liệu' },
                                { key: 'shared', label: 'Được chia sẻ với tôi' },
                            ].map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => {
                                        setFilterSource(opt.key);
                                        setOpenDropdown(null);
                                    }}
                                    className={`w-full text-left px-3.5 py-1.5 font-normal flex items-center justify-between hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer ${
                                        filterSource === opt.key ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100 font-medium' : 'text-gray-700 dark:text-slate-200'
                                    }`}
                                >
                                    <span>{opt.label}</span>
                                    {filterSource === opt.key && <Check className="w-3.5 h-3.5 text-[#0b57d0]" />}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Reset filters if any active */}
                {(searchQuery.trim() !== '' || filterType !== 'all' || filterDate !== 'all' || filterSource !== 'all') && (
                    <button
                        type="button"
                        onClick={() => {
                            setSearchQuery('');
                            setFilterType('all');
                            setFilterDate('all');
                            setFilterSource('all');
                        }}
                        className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-[#0b57d0] hover:bg-[#e8f0fe] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                        Xóa bộ lọc
                    </button>
                )}
            </div>

            {/* ── NOTICE BANNER (Các mục trong thùng rác sẽ bị xoá vĩnh viễn sau 30 ngày) ── */}
            <div className="px-6 py-2 shrink-0">
                <div className="bg-[#EDF2FA] dark:bg-slate-800/80 rounded-2xl px-5 py-3 flex items-center justify-between border border-transparent">
                    <p className="text-[13px] text-[#444746] dark:text-slate-300 font-normal">
                        Các mục trong thùng rác sẽ bị xóa vĩnh viễn sau 30 ngày
                    </p>
                    <button
                        type="button"
                        onClick={() => setShowEmptyTrashModal(true)}
                        disabled={trashItems.length === 0}
                        className="text-[13px] font-medium text-[#0B57D0] dark:text-blue-400 hover:bg-blue-100/50 dark:hover:bg-slate-700/60 px-4 py-1.5 rounded-full transition cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                    >
                        Dọn sạch thùng rác
                    </button>
                </div>
            </div>

            {/* ── FLOATING SELECTION TOOLBAR ── */}
            {selectedIds.size > 0 && (
                <div className="px-6 py-1 shrink-0">
                    <div className="px-4 py-2 bg-[#E9EEF6] dark:bg-slate-800 rounded-full flex items-center justify-between shadow-xs border border-gray-200/60 dark:border-slate-700">
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setSelectedIds(new Set())}
                                className="p-1 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-full transition cursor-pointer"
                                title="Bỏ chọn tất cả"
                            >
                                <X className="w-4 h-4 text-[#444746] dark:text-slate-300" />
                            </button>
                            <span className="text-[12.5px] font-medium text-[#1F1F1F] dark:text-slate-100">
                                Đã chọn {selectedIds.size} mục
                            </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={handleBulkRestore}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium text-[#0B57D0] hover:bg-blue-50 dark:hover:bg-slate-700 transition cursor-pointer"
                                title="Khôi phục các mục đã chọn"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Khôi phục</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleBulkDeletePermanent}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
                                title="Xóa vĩnh viễn"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Xóa vĩnh viễn</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── MAIN BODY CONTENT (TABLE / GRID + DETAILS DRAWER) ── */}
            <div className="flex-1 flex min-h-0 overflow-hidden">
                {/* File list / Grid Container with independent scroll */}
                <div className="flex-1 overflow-y-auto px-6 pb-8 scrollbar-thin">
                    {loading ? (
                        /* Skeletons */
                        <div className="pt-4 divide-y divide-gray-100 dark:divide-slate-800">
                            {[1, 2, 3, 4, 5].map((i) => (
                                <div key={i} className="py-3 flex items-center justify-between animate-pulse">
                                    <div className="flex items-center gap-3 w-1/3">
                                        <div className="w-5 h-5 rounded bg-gray-200 dark:bg-slate-800" />
                                        <div className="h-4 bg-gray-200 dark:bg-slate-800 rounded w-48" />
                                    </div>
                                    <div className="h-3.5 bg-gray-100 dark:bg-slate-800/60 rounded w-24" />
                                    <div className="h-3.5 bg-gray-100 dark:bg-slate-800/60 rounded w-20" />
                                    <div className="h-3.5 bg-gray-100 dark:bg-slate-800/60 rounded w-16" />
                                    <div className="h-3.5 bg-gray-100 dark:bg-slate-800/60 rounded w-20" />
                                </div>
                            ))}
                        </div>
                    ) : loadError ? (
                        <div className="py-24 flex flex-col items-center justify-center text-center select-none">
                            <Trash2 className="w-7 h-7 text-red-400 stroke-[1.5] mb-2.5" />
                            <p className="text-[13px] text-[#444746] dark:text-slate-400 mb-3">{loadError}</p>
                            <button
                                type="button"
                                onClick={() => loadTrash()}
                                className="px-3.5 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition cursor-pointer"
                            >
                                Thử lại
                            </button>
                        </div>
                    ) : filteredTrashItems.length === 0 ? (
                        /* Google Drive Basic Empty State */
                        <div className="py-24 flex flex-col items-center justify-center text-center select-none">
                            <Trash2 className="w-7 h-7 text-[#747775] dark:text-slate-400 stroke-[1.5] mb-2.5" />
                            <p className="text-[13px] font-normal text-[#444746] dark:text-slate-400">
                                {trashItems.length === 0
                                    ? 'Thùng rác trống'
                                    : 'Không tìm thấy tệp nào phù hợp với bộ lọc'}
                            </p>
                        </div>
                    ) : viewMode === 'list' ? (
                        /* ── TABLE LIST VIEW (Exact match to Google Drive screenshot) ── */
                        <div className="w-full pt-1">
                            <table className="w-full table-fixed text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-gray-200/90 dark:border-slate-800 text-[11.5px] font-medium text-[#444746] dark:text-slate-400 select-none h-10">
                                        <th className="py-2 px-3 w-[32%] min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span>Tên</span>
                                            </div>
                                        </th>
                                        <th className="py-2 px-3 w-[14%] min-w-0">
                                            <span>Chủ sở hữu</span>
                                        </th>
                                        <th className="py-2 px-3 w-[20%] min-w-0">
                                            <button
                                                type="button"
                                                onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
                                                className="inline-flex items-center gap-1.5 hover:text-[#1F1F1F] dark:hover:text-slate-200 transition cursor-pointer whitespace-nowrap"
                                            >
                                                <span>Ngày chuyển vào thùng rác</span>
                                                <div className="w-4 h-4 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-600 flex items-center justify-center shrink-0">
                                                    {sortOrder === 'desc' ? (
                                                        <ArrowDown className="w-2.5 h-2.5" />
                                                    ) : (
                                                        <ArrowUp className="w-2.5 h-2.5" />
                                                    )}
                                                </div>
                                            </button>
                                        </th>
                                        <th className="py-2 px-3 w-[10%] min-w-0">
                                            <span>Kích cỡ tệp</span>
                                        </th>
                                        <th className="py-2 px-3 w-[11%] min-w-0">
                                            <span>Vị trí gốc</span>
                                        </th>
                                        <th className="py-2 pr-3 w-[13%] text-right">
                                            <button
                                                type="button"
                                                onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
                                                className="p-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-full transition cursor-pointer"
                                                title="Sắp xếp"
                                            >
                                                <SlidersHorizontal className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400" />
                                            </button>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {/* GROUP 1: Hôm nay */}
                                    {groupedItems.today.length > 0 && (
                                        <>
                                            <tr>
                                                <td colSpan={6} className="pt-3 pb-1 px-3 text-[11.5px] font-medium text-[#444746] dark:text-slate-400">
                                                    Hôm nay
                                                </td>
                                            </tr>
                                            {groupedItems.today.map((item) => renderTableRow(item))}
                                        </>
                                    )}

                                    {/* GROUP 2: Trước đó */}
                                    {groupedItems.earlier.length > 0 && (
                                        <>
                                            <tr>
                                                <td colSpan={6} className="pt-4 pb-1 px-3 text-[11.5px] font-medium text-[#444746] dark:text-slate-400">
                                                    Trước đó
                                                </td>
                                            </tr>
                                            {groupedItems.earlier.map((item) => renderTableRow(item))}
                                        </>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        /* ── GRID VIEW (Card View) ── */
                        <div className="pt-3 space-y-5">
                            {[
                                { key: 'today', label: 'Hôm nay', list: groupedItems.today },
                                { key: 'earlier', label: 'Trước đó', list: groupedItems.earlier },
                            ].map((grp) => grp.list.length > 0 && (
                                <div key={grp.key}>
                                    <h4 className="text-[12px] font-medium text-[#444746] dark:text-slate-400 mb-3 px-1">
                                        {grp.label}
                                    </h4>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                                        {grp.list.map((item) => {
                                            const config = getFileTypeConfig(item.fileType);
                                            const Icon = config.icon;
                                            const isSelected = selectedIds.has(item.id);
                                            const isOwnerMe = isItemOwnedByMe(item);

                                            return (
                                                <div
                                                    key={item.id}
                                                    onClick={(e) => handleSelectRow(item.id, e)}
                                                    onDoubleClick={() => {
                                                setDetailFileId(item.id);
                                                setIsDetailDrawerOpen(true);
                                            }}
                                            className={`rounded-2xl border p-3 flex flex-col justify-between h-44 cursor-pointer transition select-none group relative ${
                                                isSelected
                                                    ? 'bg-[#C2E7FF]/60 dark:bg-[#004A77]/40 border-blue-400 dark:border-blue-500'
                                                    : 'bg-white dark:bg-slate-800/80 border-gray-200 dark:border-slate-700/80 hover:bg-[#F0F4F9] dark:hover:bg-slate-750'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between mb-2">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <div className={`w-6 h-6 rounded flex items-center justify-center shrink-0 ${config.bgColor} ${config.color}`}>
                                                        <Icon className="w-3.5 h-3.5" />
                                                    </div>
                                                    <span className="text-[12.5px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] truncate">
                                                        {item.name}
                                                    </span>
                                                </div>
                                                <div className="relative">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setActiveMenuId(activeMenuId === item.id ? null : item.id);
                                                        }}
                                                        className="trash-item-menu-btn p-1 hover:bg-gray-200/80 dark:hover:bg-slate-700 rounded-full transition"
                                                    >
                                                        <MoreVertical className="w-3.5 h-3.5 text-[#444746]" />
                                                    </button>
                                                    {activeMenuId === item.id && renderActionMenu(item)}
                                                </div>
                                            </div>

                                            {/* Thumbnail card center */}
                                            <div className="flex-1 rounded-xl bg-gray-50 dark:bg-slate-900/60 border border-gray-100 dark:border-slate-800 flex items-center justify-center overflow-hidden">
                                                <FileThumbnailPreview
                                                    id={item.id}
                                                    name={item.name}
                                                    fileType={item.fileType}
                                                />
                                            </div>

                                            {/* Bottom row */}
                                            <div className="flex items-center justify-between mt-2 pt-1 border-t border-gray-100 dark:border-slate-800/60 text-[11px] text-[#444746] dark:text-slate-400">
                                                <div className="flex items-center gap-1.5 truncate">
                                                    <UserAvatar
                                                        name={isOwnerMe ? 'tôi' : item.deletedBy}
                                                        email={item.uploadedByEmail}
                                                        avatarUrl={item.avatarUrl}
                                                        isCurrentUser={Boolean(isOwnerMe)}
                                                        size="xs"
                                                    />
                                                    <span className="truncate">{isOwnerMe ? 'tôi' : item.deletedBy}</span>
                                                </div>
                                                <span className="shrink-0">{item.size || '—'}</span>
                                            </div>
                                        </div>
                                    );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* ── RIGHT DETAILS DRAWER (Google Drive details panel) ── */}
                {isDetailDrawerOpen && (
                    <aside className="w-80 border-l border-gray-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full shrink-0 select-none animate-in slide-in-from-right duration-200">
                        {/* Drawer Header */}
                        <div className="px-4 py-3 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-2 min-w-0">
                                {effectiveDetailItem ? (
                                    <>
                                        {(() => {
                                            const config = getFileTypeConfig(effectiveDetailItem.fileType);
                                            const Icon = config.icon;
                                            return (
                                                <div className={`w-5 h-5 rounded flex items-center justify-center shrink-0 ${config.bgColor} ${config.color}`}>
                                                    <Icon className="w-3 h-3" />
                                                </div>
                                            );
                                        })()}
                                        <h3 className="font-normal text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3] truncate">
                                            {effectiveDetailItem.name}
                                        </h3>
                                    </>
                                ) : (
                                    <span className="font-normal text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3]">Thùng rác</span>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsDetailDrawerOpen(false)}
                                className="p-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-full transition text-[#444746] dark:text-slate-400 cursor-pointer"
                                title="Đóng bảng chi tiết"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Drawer Tabs: Chi tiết / Hoạt động */}
                        <div className="px-4 flex border-b border-gray-100 dark:border-slate-800 shrink-0">
                            <button
                                type="button"
                                onClick={() => setDetailActiveTab('details')}
                                className={`py-2 px-3 text-[12px] font-medium border-b-2 transition cursor-pointer ${
                                    detailActiveTab === 'details'
                                        ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                                        : 'border-transparent text-[#444746] dark:text-slate-400 hover:text-[#1F1F1F]'
                                }`}
                            >
                                Chi tiết
                            </button>
                            <button
                                type="button"
                                onClick={() => setDetailActiveTab('activity')}
                                className={`py-2 px-3 text-[12px] font-medium border-b-2 transition cursor-pointer ${
                                    detailActiveTab === 'activity'
                                        ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                                        : 'border-transparent text-[#444746] dark:text-slate-400 hover:text-[#1F1F1F]'
                                }`}
                            >
                                Hoạt động
                            </button>
                        </div>

                        {/* Drawer Body - Scrollable independently */}
                        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 text-xs scrollbar-thin">
                            {effectiveDetailItem ? (
                                detailActiveTab === 'activity' ? (
                                    <FileActivityDrawerTab
                                        file={effectiveDetailItem as any}
                                        folder={null}
                                    />
                                ) : (
                                <>
                                    {/* 1. Miniature Thumbnail */}
                                    <div className="w-full h-36 rounded-xl border border-gray-200 dark:border-slate-800 overflow-hidden relative bg-white dark:bg-slate-950 shadow-none">
                                        <FileThumbnailPreview
                                            id={effectiveDetailItem.id}
                                            name={effectiveDetailItem.name}
                                            fileType={effectiveDetailItem.fileType}
                                        />
                                    </div>

                                    {/* 2. Trash status notice badge */}
                                    <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl text-[11.5px] text-amber-800 dark:text-amber-300 leading-relaxed">
                                        Tệp này đang ở trong thùng rác và sẽ bị xóa vĩnh viễn sau 30 ngày.
                                    </div>

                                    {/* 3. Action buttons in drawer */}
                                    <div className="flex items-center gap-2 pt-1">
                                        <button
                                            type="button"
                                            onClick={(e) => handleRestore(effectiveDetailItem.id, e)}
                                            className="flex-1 py-1.5 px-3 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-medium flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
                                        >
                                            <RotateCcw className="w-3.5 h-3.5" />
                                            <span>Khôi phục</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => handleDeletePermanent(effectiveDetailItem.id, e)}
                                            className="py-1.5 px-3 rounded-full border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 text-[12px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
                                            title="Xóa vĩnh viễn"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>

                                    {/* 4. Thông tin chi tiết về tệp */}
                                    <div className="space-y-3 pt-2">
                                        <h4 className="text-[12.5px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                                            Thông tin chi tiết về tệp
                                        </h4>

                                        <div className="space-y-2.5 text-[12px]">
                                            {/* Loại */}
                                            <div>
                                                <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Loại</p>
                                                <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5 uppercase">
                                                    {effectiveDetailItem.fileType || 'Không rõ'}
                                                </p>
                                            </div>

                                            {/* Kích thước */}
                                            <div>
                                                <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Kích thước</p>
                                                <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                    {effectiveDetailItem.size || '—'}
                                                </p>
                                            </div>

                                            {/* Ngày chuyển vào thùng rác */}
                                            <div>
                                                <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Ngày chuyển vào thùng rác</p>
                                                <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                    {formatTrashDetailDate(effectiveDetailItem.deletedAt)}
                                                </p>
                                            </div>

                                            {/* Vị trí gốc */}
                                            <div>
                                                <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Vị trí gốc</p>
                                                <div className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-[#747775]/40 bg-white dark:bg-slate-800 text-[11px] font-normal text-[#1F1F1F] dark:text-slate-200">
                                                    <Folder className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400" />
                                                    <span className="truncate max-w-[180px]">
                                                        {effectiveDetailItem.folderName || effectiveDetailItem.originalLocation || 'Kho dữ liệu'}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Chủ sở hữu */}
                                            <div>
                                                <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Chủ sở hữu</p>
                                                <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                    {effectiveDetailItem.owner || 'tôi'}
                                                </p>
                                            </div>

                                            {/* Mô tả (chỉ đọc trong thùng rác) */}
                                            <div className="pt-0.5 pb-2">
                                                <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium mb-1">Mô tả</p>
                                                <p className="text-[12px] leading-snug text-[#444746] dark:text-slate-300">
                                                    {effectiveDetailItem.description || 'Chưa có mô tả'}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </>
                                )
                            ) : (
                                <div className="py-12 text-center text-[#747775] dark:text-slate-400 text-xs">
                                    Chọn một tệp để xem thông tin chi tiết.
                                </div>
                            )}
                        </div>
                    </aside>
                )}
            </div>

            {/* ── EMPTY TRASH CONFIRMATION MODAL ── */}
            {permanentDeleteTarget && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 animate-in fade-in duration-150"
                >
                    <div className="bg-white dark:bg-[#1E1F20] rounded-[24px] p-6 max-w-[400px] w-full shadow-[0_8px_30px_rgba(0,0,0,0.18)] animate-in zoom-in-95 duration-150 text-[#1F1F1F] dark:text-[#E3E3E3]">
                        <h3 className="text-[20px] font-normal leading-snug text-[#1F1F1F] dark:text-[#E3E3E3]">
                            {permanentDeleteTarget.type === 'bulk'
                                ? `Xóa vĩnh viễn ${permanentDeleteTarget.ids.length} mục?`
                                : 'Xóa vĩnh viễn tệp này?'}
                        </h3>

                        <p className="text-[14px] text-[#444746] dark:text-slate-300 leading-relaxed mt-3 mb-6">
                            {permanentDeleteTarget.type === 'bulk'
                                ? `${permanentDeleteTarget.ids.length} mục đã chọn sẽ bị xóa vĩnh viễn và không thể khôi phục.`
                                : 'Tệp này sẽ bị xóa vĩnh viễn và bạn sẽ không thể khôi phục lại.'}
                        </p>

                        <div className="flex items-center justify-end gap-2">
                            <button
                                type="button"
                                disabled={isBulkProcessing}
                                onClick={() => setPermanentDeleteTarget(null)}
                                className="px-5 py-2 text-[14px] font-normal text-[#0B57D0] dark:text-[#A8C7FA] hover:bg-[#0B57D0]/10 dark:hover:bg-blue-950/40 rounded-full transition cursor-pointer disabled:opacity-50"
                            >
                                Hủy
                            </button>
                            <button
                                type="button"
                                disabled={isBulkProcessing}
                                onClick={confirmPermanentDelete}
                                className="px-5 py-2 text-[14px] font-normal text-white bg-red-600 hover:bg-red-700 rounded-full transition cursor-pointer disabled:opacity-50"
                            >
                                {isBulkProcessing ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showEmptyTrashModal && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 animate-in fade-in duration-150">
                    <div className="bg-white dark:bg-[#1E1F20] rounded-[24px] p-6 max-w-[400px] w-full shadow-[0_8px_30px_rgba(0,0,0,0.18)] animate-in zoom-in-95 duration-150 text-[#1F1F1F] dark:text-[#E3E3E3]">
                        <h3 className="text-[20px] font-normal leading-snug text-[#1F1F1F] dark:text-[#E3E3E3]">
                            Dọn sạch thùng rác?
                        </h3>

                        <p className="text-[14px] text-[#444746] dark:text-slate-300 leading-relaxed mt-3 mb-6">
                            Tất cả các mục trong thùng rác sẽ bị xóa vĩnh viễn và không thể khôi phục.
                        </p>

                        <div className="flex items-center justify-end gap-2">
                            <button
                                type="button"
                                disabled={isBulkProcessing}
                                onClick={() => setShowEmptyTrashModal(false)}
                                className="px-5 py-2 text-[14px] font-normal text-[#0B57D0] dark:text-[#A8C7FA] hover:bg-[#0B57D0]/10 dark:hover:bg-blue-950/40 rounded-full transition cursor-pointer disabled:opacity-50"
                            >
                                Hủy
                            </button>
                            <button
                                type="button"
                                disabled={isBulkProcessing}
                                onClick={handleEmptyTrash}
                                className="px-5 py-2 text-[14px] font-normal text-white bg-red-600 hover:bg-red-700 rounded-full transition cursor-pointer disabled:opacity-50"
                            >
                                {isBulkProcessing ? 'Đang xóa...' : 'Dọn sạch thùng rác'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );

    // Render Table Row Helper (Exact Google Drive row)
    function renderTableRow(item: TrashItemDto) {
        const config = getFileTypeConfig(item.fileType);
        const Icon = config.icon;
        const isSelected = selectedIds.has(item.id);
        const isOwnerMe = isItemOwnedByMe(item);
        const ownerDisplay = isOwnerMe ? 'tôi' : item.deletedBy || item.owner || 'Thành viên';

        return (
            <tr
                key={item.id}
                onClick={(e) => handleSelectRow(item.id, e)}
                onDoubleClick={() => {
                    setDetailFileId(item.id);
                    setIsDetailDrawerOpen(true);
                }}
                className={`group transition-colors select-none cursor-pointer h-11 border-b border-gray-100/80 dark:border-slate-800/60 ${
                    isSelected
                        ? 'bg-[#c2e7ff] dark:bg-[#004a77] text-[#001d35] dark:text-[#c2e7ff] font-medium'
                        : 'hover:bg-[#f0f4f9] dark:hover:bg-slate-800/50 text-[#1f1f1f] dark:text-slate-200'
                }`}
            >
                {/* 1. Tên Column */}
                <td className="py-2 px-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        {/* File icon with color background */}
                        <div className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${config.bgColor} ${config.color}`}>
                            <Icon className="w-3 h-3" />
                        </div>

                        {/* File name */}
                        <span className="truncate text-[12.5px]" title={item.name}>
                            {item.name}
                        </span>
                    </div>
                </td>

                {/* 2. Chủ sở hữu Column */}
                <td className="py-2 px-3">
                    <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar
                            name={ownerDisplay}
                            email={item.uploadedByEmail}
                            avatarUrl={item.avatarUrl}
                            isCurrentUser={Boolean(isOwnerMe)}
                            size="sm"
                        />
                        <span className="truncate text-[12px] text-[#444746] dark:text-slate-300">
                            {ownerDisplay}
                        </span>
                    </div>
                </td>

                {/* 3. Ngày chuyển vào thùng rác Column */}
                <td className="py-2 px-3 text-[12px] text-[#444746] dark:text-slate-400">
                    <span>{formatTrashDate(item.deletedAt)}</span>
                </td>

                {/* 4. Kích cỡ tệp Column */}
                <td className="py-2 px-3 text-[12px] text-[#444746] dark:text-slate-400">
                    <span>{item.size || '—'}</span>
                </td>

                {/* 5. Vị trí gốc Column */}
                <td className="py-2 px-3">
                    <div className="flex items-center gap-1.5 text-[12px] text-[#444746] dark:text-slate-300 truncate">
                        <Folder className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400 shrink-0" />
                        <span className="truncate">
                            {item.folderName || item.originalLocation || 'Kho dữ liệu'}
                        </span>
                    </div>
                </td>

                {/* 6. Action Column (Quick actions on hover + 3 dots) */}
                <td className="py-2 pr-3 text-right relative">
                    <div className="flex items-center gap-0.5 justify-end">
                        {/* Quick action buttons (show on hover, select, or menu open) */}
                        <div className={`items-center gap-0.5 ${isSelected || activeMenuId === item.id ? 'flex' : 'hidden group-hover:flex'}`}>
                            <span title="Không thể chia sẻ tệp trong thùng rác" className="inline-flex">
                                <button
                                    type="button"
                                    disabled
                                    className="p-1.5 rounded-full text-gray-400 dark:text-slate-500 opacity-40 cursor-not-allowed"
                                >
                                    <UserPlus className="w-3.5 h-3.5" />
                                </button>
                            </span>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleDownloadTrashItem(item);
                                }}
                                className="p-1.5 rounded-full hover:bg-gray-200/80 dark:hover:bg-slate-700 transition cursor-pointer text-[#444746] dark:text-slate-300"
                                title="Tải xuống"
                            >
                                <Download className="w-3.5 h-3.5" />
                            </button>
                            <span title="Không thể đổi tên tệp trong thùng rác" className="inline-flex">
                                <button
                                    type="button"
                                    disabled
                                    className="p-1.5 rounded-full text-gray-400 dark:text-slate-500 opacity-40 cursor-not-allowed"
                                >
                                    <Pencil className="w-3.5 h-3.5" />
                                </button>
                            </span>
                            <span title="Không thể gắn dấu sao tệp trong thùng rác" className="inline-flex">
                                <button
                                    type="button"
                                    disabled
                                    className="p-1.5 rounded-full text-gray-400 dark:text-slate-500 opacity-40 cursor-not-allowed"
                                >
                                    <Star className="w-3.5 h-3.5" />
                                </button>
                            </span>
                        </div>

                        {/* 3-dots button */}
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuId(activeMenuId === item.id ? null : item.id);
                            }}
                            className={`trash-item-menu-btn p-1.5 rounded-full transition cursor-pointer text-[#444746] dark:text-slate-300 ${
                                activeMenuId === item.id ? 'bg-[#001D35]/15 dark:bg-white/15' : 'hover:bg-gray-200/80 dark:hover:bg-slate-700'
                            }`}
                            title="Tùy chọn khác"
                        >
                            <MoreVertical className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    {activeMenuId === item.id && renderActionMenu(item)}
                </td>
            </tr>
        );
    }

    // Render 3-dots Context Menu (Google Drive Trash style)
    function renderActionMenu(item: TrashItemDto) {
        return (
            <div
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="trash-action-menu absolute right-0 top-10 w-56 bg-white dark:bg-[#282A2C] rounded-xl shadow-[0_2px_6px_2px_rgba(60,64,67,0.15)] border border-[#E0E2E0] dark:border-neutral-700 py-1.5 z-50 animate-in fade-in zoom-in-95 text-left select-none"
            >
                {/* 1. Thông tin về tệp */}
                <div className="relative group/subinfo">
                    <button
                        type="button"
                        onClick={() => {
                            setActiveMenuId(null);
                            setDetailFileId(item.id);
                            setDetailActiveTab('details');
                            setIsDetailDrawerOpen(true);
                        }}
                        className="w-full text-left px-4 py-2 text-[13px] text-[#1F1F1F] dark:text-slate-200 hover:bg-[#E9EEF6] dark:hover:bg-slate-700/70 flex items-center justify-between transition cursor-pointer"
                    >
                        <div className="flex items-center gap-3">
                            <Info className="w-4 h-4 text-[#444746] dark:text-slate-400" />
                            <span>Thông tin về tệp</span>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400" />
                    </button>

                    {/* Submenu for Thông tin về tệp */}
                    <div className="hidden group-hover/subinfo:block absolute right-full top-0 mr-1 w-44 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-gray-100 dark:border-slate-700/80 py-1.5 z-50">
                        <button
                            type="button"
                            onClick={() => {
                                setActiveMenuId(null);
                                setDetailFileId(item.id);
                                setDetailActiveTab('details');
                                setIsDetailDrawerOpen(true);
                            }}
                            className="w-full text-left px-3.5 py-1.5 text-[12px] text-[#1F1F1F] dark:text-slate-200 hover:bg-[#E9EEF6] dark:hover:bg-slate-700/70 flex items-center gap-2.5 transition cursor-pointer"
                        >
                            <FileText className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400" />
                            <span>Chi tiết</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setActiveMenuId(null);
                                setDetailFileId(item.id);
                                setDetailActiveTab('activity');
                                setIsDetailDrawerOpen(true);
                            }}
                            className="w-full text-left px-3.5 py-1.5 text-[12px] text-[#1F1F1F] dark:text-slate-200 hover:bg-[#E9EEF6] dark:hover:bg-slate-700/70 flex items-center gap-2.5 transition cursor-pointer"
                        >
                            <History className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400" />
                            <span>Hoạt động</span>
                        </button>
                    </div>
                </div>

                {/* 3. Khôi phục */}
                <button
                    type="button"
                    onClick={(e) => {
                        setActiveMenuId(null);
                        handleRestore(item.id, e);
                    }}
                    className="w-full text-left px-4 py-2 text-[13px] text-[#1F1F1F] dark:text-slate-200 hover:bg-[#E9EEF6] dark:hover:bg-slate-700/70 flex items-center gap-3 transition cursor-pointer"
                >
                    <History className="w-4 h-4 text-[#444746] dark:text-slate-400" />
                    <span>Khôi phục</span>
                </button>

                <div className="border-t border-gray-100 dark:border-slate-700/80 my-1" />

                {/* 4. Xóa vĩnh viễn */}
                <button
                    type="button"
                    onClick={(e) => {
                        setActiveMenuId(null);
                        handleDeletePermanent(item.id, e);
                    }}
                    className="w-full text-left px-4 py-2 text-[13px] text-[#1F1F1F] dark:text-slate-200 hover:bg-[#E9EEF6] dark:hover:bg-slate-700/70 flex items-center gap-3 transition cursor-pointer"
                >
                    <Trash2 className="w-4 h-4 text-[#444746] dark:text-slate-400" />
                    <span>Xóa vĩnh viễn</span>
                </button>
            </div>
        );
    }
}
