'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
    Activity,
    ChevronDown,
    ChevronRight,
    List,
    LayoutGrid,
    Check,
    Info,
    Folder,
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
    Users,
    MoreVertical,
    ExternalLink,
    Download,
    Trash2,
    X,
    RefreshCw,
    Edit3,
    UserPlus,
    Link2,
    Copy,
    FolderInput,
    Star,
    Shield,
    History,
    Building2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { usePageBreadcrumb } from '@/lib/breadcrumb-context';
import fileManagementService, { FileItemDto, FilePermissionDto } from '@/services/files/fileManagementService';
import forderService from '@/services/forder/forderService';
import activityService, { ActivityLogDto } from '@/services/activity/activityService';
import FileThumbnailPreview from '@/components/files/FileThumbnailPreview';
import OnlyOfficeEditorModal from '@/components/files/OnlyOfficeEditorModal';
import FileExtractionModal from '@/components/files/FileExtractionModal';
import { BrainCircuit } from 'lucide-react';
import VersionManagementModal from '@/components/files/VersionManagementModal';
import FolderActionMenu from '@/components/files/FolderActionMenu';
import UserAvatar from '@/components/common/UserAvatar';
import ShareModal from '@/components/files/permissions/ShareModal';
import FileActivityDrawerTab from '@/components/files/FileActivityDrawerTab';
import { normalizeUrl } from '@/utils/api/apiClientFixed';
import { recordFileOpened, getFileLastOpened, syncOpenedFiles } from '@/utils/fileOpenedTracker';

// Visual configuration helper for file types
function getFileTypeConfig(extOrType: string) {
    const ext = extOrType.toLowerCase();

    if (['xlsx', 'xls', 'csv'].includes(ext)) {
        return {
            icon: FileSpreadsheet,
            color: 'text-emerald-700 dark:text-emerald-400',
            bgColor: 'bg-emerald-100/90 dark:bg-emerald-950/60',
            category: 'Spreadsheets',
        };
    }
    if (['docx', 'doc'].includes(ext)) {
        return {
            icon: FileText,
            color: 'text-blue-600 dark:text-blue-400',
            bgColor: 'bg-blue-100/90 dark:bg-blue-950/60',
            category: 'Documents',
        };
    }
    if (['pdf'].includes(ext)) {
        return {
            icon: FileText,
            color: 'text-rose-600 dark:text-rose-400',
            bgColor: 'bg-rose-100/90 dark:bg-rose-950/60',
            category: 'PDFs',
        };
    }
    if (['pptx', 'ppt'].includes(ext)) {
        return {
            icon: Presentation,
            color: 'text-amber-600 dark:text-amber-400',
            bgColor: 'bg-amber-100/90 dark:bg-amber-950/60',
            category: 'Presentations',
        };
    }
    if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
        return {
            icon: Video,
            color: 'text-purple-600 dark:text-purple-400',
            bgColor: 'bg-purple-100/90 dark:bg-purple-950/60',
            category: 'Videos',
        };
    }
    if (['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'].includes(ext)) {
        return {
            icon: ImageIcon,
            color: 'text-rose-500 dark:text-rose-400',
            bgColor: 'bg-rose-100/90 dark:bg-rose-950/60',
            category: 'Photos & images',
        };
    }
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
        return {
            icon: Archive,
            color: 'text-amber-700 dark:text-amber-400',
            bgColor: 'bg-amber-100/90 dark:bg-amber-950/60',
            category: 'Archives (zip)',
        };
    }
    if (['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) {
        return {
            icon: Headphones,
            color: 'text-orange-500 dark:text-orange-400',
            bgColor: 'bg-orange-100/90 dark:bg-orange-950/60',
            category: 'Audio',
        };
    }
    if (['md', 'markdown'].includes(ext)) {
        return {
            icon: FileCode,
            color: 'text-blue-500 dark:text-blue-400',
            bgColor: 'bg-blue-100/90 dark:bg-blue-950/60',
            category: 'Markdown',
        };
    }
    if (['html', 'htm', 'js', 'ts', 'jsx', 'tsx', 'json', 'py', 'java', 'css'].includes(ext)) {
        return {
            icon: FileCode,
            color: 'text-indigo-600 dark:text-indigo-400',
            bgColor: 'bg-indigo-100/90 dark:bg-indigo-950/60',
            category: 'Code',
        };
    }

    return {
        icon: FileBox,
        color: 'text-sky-600 dark:text-sky-400',
        bgColor: 'bg-sky-100/90 dark:bg-sky-950/60',
        category: 'File',
    };
}

// Generate pastel avatar background color based on name
function getAvatarColor(name: string) {
    const colors = [
        'bg-blue-600 text-white',
        'bg-indigo-600 text-white',
        'bg-purple-600 text-white',
        'bg-rose-600 text-white',
        'bg-amber-600 text-white',
        'bg-emerald-600 text-white',
        'bg-teal-600 text-white',
        'bg-slate-700 text-white',
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
}

// Format date relative like Google Drive (Vietnamese: "15 thg 11" hoac "Hom nay", "Hom qua")
function formatGoogleDriveDate(dateStr?: string | number | null): string {
    if (!dateStr) {
        const now = new Date();
        return `${now.getDate()} thg ${now.getMonth() + 1}`;
    }
    const str = String(dateStr).trim();
    const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmyMatch) {
        return `${parseInt(dmyMatch[1], 10)} thg ${parseInt(dmyMatch[2], 10)}`;
    }
    const date = typeof dateStr === 'number' ? new Date(dateStr) : new Date(str);
    if (isNaN(date.getTime())) return str;

    const now = new Date();
    if (date.toDateString() === now.toDateString()) {
        return 'Hôm nay';
    }
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) {
        return 'Hôm qua';
    }

    const day = date.getDate();
    const month = date.getMonth() + 1;
    return `${day} thg ${month}`;
}

function formatGoogleDriveDetailDate(dateStr?: string | number | null): string {
    if (!dateStr) {
        const now = new Date();
        return `${now.getDate()} thg ${now.getMonth() + 1}, ${now.getFullYear()}`;
    }
    const str = String(dateStr).trim();
    const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmyMatch) {
        return `${parseInt(dmyMatch[1], 10)} thg ${parseInt(dmyMatch[2], 10)}, ${dmyMatch[3]}`;
    }
    const d = typeof dateStr === 'number' ? new Date(dateStr) : new Date(str);
    if (isNaN(d.getTime())) return str;
    return `${d.getDate()} thg ${d.getMonth() + 1}, ${d.getFullYear()}`;
}

// Unified suggested file item
interface UnifiedSuggestedFile {
    id: string | number;
    name: string;
    fileType: string;
    reasonSuggested: string;
    owner: string;
    isMe: boolean;
    isSharedWithMe: boolean;
    ownerAvatar: string;
    location: string;
    department: string;
    locationType: 'shared' | 'folder';
    folderId?: number | null;
    folderName?: string | null;
    rawDate: number;
    size?: string;
    updatedAt?: string;
    createdAt?: string;
    uploadedByName?: string;
    uploadedByEmail?: string;
    uploadedByAvatarUrl?: string;
    avatarUrl?: string;
    visibility?: string;
    aiIndexed?: boolean;
    description?: string;
}

export default function HomePage() {
    usePageBreadcrumb(['Home']);
    const router = useRouter();

    const [files, setFiles] = useState<FileItemDto[]>([]);
    const [openedHistoryVersion, setOpenedHistoryVersion] = useState(0);

    useEffect(() => {
        const handleOpened = () => setOpenedHistoryVersion((v) => v + 1);
        window.addEventListener('file_opened_history_updated', handleOpened);
        return () => window.removeEventListener('file_opened_history_updated', handleOpened);
    }, []);
    const [folders, setFolders] = useState<any[]>([]);
    const [activityLogs, setActivityLogs] = useState<ActivityLogDto[]>([]);
    const [loading, setLoading] = useState(true);

    // View & Collapse controls
    const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
    const [foldersCollapsed, setFoldersCollapsed] = useState(false);
    const [filesCollapsed, setFilesCollapsed] = useState(false);
    const [showInfoPanel, setShowInfoPanel] = useState(false);
    const [activeDetailFileId, setActiveDetailFileId] = useState<string | null>(null);
    const [activeDetailFolder, setActiveDetailFolder] = useState<any | null>(null);
    const [detailActiveTab, setDetailActiveTab] = useState<'details' | 'activity'>('details');
    const [detailPermissions, setDetailPermissions] = useState<FilePermissionDto[]>([]);
    const [folderDetailPermissions, setFolderDetailPermissions] = useState<any[]>([]);

    // Modals
    const [shareTarget, setShareTarget] = useState<{
        isOpen: boolean;
        fileId?: number | string;
        fileName?: string;
        folderId?: number | string;
        folderName?: string;
    }>({ isOpen: false });

    // Multi-selection state (Google Drive multiple row selection)
    const [selectedFileIds, setSelectedFileIds] = useState<(string | number)[]>([]);
    const [lastSelectedId, setLastSelectedId] = useState<string | number | null>(null);
    const [contextMenu, setContextMenu] = useState<{
        x: number;
        y: number;
        file: UnifiedSuggestedFile;
    } | null>(null);
    const [showOpenWithSubmenu, setShowOpenWithSubmenu] = useState(false);
    const [showFileInfoSubmenu, setShowFileInfoSubmenu] = useState(false);
    const [versionModalFile, setVersionModalFile] = useState<UnifiedSuggestedFile | null>(null);
    const [onlyOfficeModalFile, setOnlyOfficeModalFile] = useState<UnifiedSuggestedFile | null>(null);
    const [extractModalFile, setExtractModalFile] = useState<any | null>(null);
    const [renamingFile, setRenamingFile] = useState<UnifiedSuggestedFile | null>(null);
    const [renameName, setRenameName] = useState('');
    const [isRenaming, setIsRenaming] = useState(false);

    // Starred files state (persistent in localStorage with key 'starred_file_ids')
    const [starredFileIds, setStarredFileIds] = useState<string[]>([]);

    // Delete confirmation modal state (replaces window.confirm/alert)
    const [deleteModal, setDeleteModal] = useState<{
        type: 'files' | 'folder';
        title: string;
        message: string;
        targetIds?: (string | number)[];
        targetFolder?: any;
    } | null>(null);
    const [isDeletingItem, setIsDeletingItem] = useState(false);

    // Folder context menu states (media_1791046489059.png)
    const [folderContextMenu, setFolderContextMenu] = useState<{
        x: number;
        y: number;
        folder: any;
    } | null>(null);
    const [renamingFolder, setRenamingFolder] = useState<any | null>(null);
    const [renameFolderName, setRenameFolderName] = useState('');
    const [isRenamingFolder, setIsRenamingFolder] = useState(false);

    // Google Drive style snackbar toast for rename: Đã đổi tên “...” thành “...”
    const [renameToast, setRenameToast] = useState<{
        id: string | number;
        type: 'folder' | 'file';
        oldName: string;
        newName: string;
    } | null>(null);
    const renameToastTimerRef = useRef<NodeJS.Timeout | null>(null);

    const dismissRenameToast = () => {
        if (renameToastTimerRef.current) {
            clearTimeout(renameToastTimerRef.current);
            renameToastTimerRef.current = null;
        }
        setRenameToast(null);
    };

    const triggerRenameToast = (info: { id: string | number; type: 'folder' | 'file'; oldName: string; newName: string }) => {
        if (renameToastTimerRef.current) {
            clearTimeout(renameToastTimerRef.current);
        }
        setRenameToast(info);
        renameToastTimerRef.current = setTimeout(() => {
            setRenameToast(null);
            renameToastTimerRef.current = null;
        }, 8000);
    };

    const handleUndoRename = async () => {
        if (!renameToast) return;
        const { id, type, oldName, newName } = renameToast;
        dismissRenameToast();

        if (type === 'folder') {
            const updateFolderTree = (items: any[], targetName: string): any[] => {
                return items.map((item) => {
                    if (item.id === id) {
                        return { ...item, name: targetName };
                    }
                    if (item.subForders && item.subForders.length > 0) {
                        return { ...item, subForders: updateFolderTree(item.subForders, targetName) };
                    }
                    return item;
                });
            };
            setFolders((prev) => updateFolderTree(prev, oldName));
            try {
                await forderService.renameFolder(id, oldName);
            } catch (e: any) {
                console.error('Failed to undo rename folder:', e);
                setFolders((prev) => updateFolderTree(prev, newName));
                toast.error('Không thể hoàn tác đổi tên thư mục');
            }
        } else {
            setFiles((prev) =>
                prev.map((f) => (f.id.toString() === id.toString() ? { ...f, name: oldName } : f))
            );
            try {
                await fileManagementService.renameFile(id, oldName);
            } catch (e: any) {
                console.error('Failed to undo rename file:', e);
                setFiles((prev) =>
                    prev.map((f) => (f.id.toString() === id.toString() ? { ...f, name: newName } : f))
                );
                toast.error('Không thể hoàn tác đổi tên tệp');
            }
        }
    };

    // Current user
    const [currentUser, setCurrentUser] = useState<{ id?: string; name: string; email: string; role: string }>({
        name: 'Người dùng',
        email: '',
        role: 'USER',
    });

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const stored = window.localStorage.getItem('user');
            if (stored) {
                try {
                    const parsed = JSON.parse(stored);
                    if (parsed.name || parsed.username || parsed.email) {
                        setCurrentUser({
                            id: parsed.id ? String(parsed.id) : undefined,
                            name: parsed.name || parsed.username || 'Người dùng',
                            email: parsed.email || '',
                            role: parsed.role || (Array.isArray(parsed.roles) ? parsed.roles[0] : '') || 'USER',
                        });
                    }
                } catch (e) {}
            } else {
                const authUser = window.localStorage.getItem('authUsername') || window.sessionStorage.getItem('authUsername');
                if (authUser) {
                    setCurrentUser({
                        name: authUser,
                        email: '',
                        role: 'USER',
                    });
                }
            }

            // Load Starred files from localStorage
            try {
                const storedStarred = window.localStorage.getItem('starred_file_ids');
                if (storedStarred) {
                    const parsedStarred = JSON.parse(storedStarred);
                    if (Array.isArray(parsedStarred)) {
                        setStarredFileIds(parsedStarred.map(String));
                    }
                }
            } catch (e) {
                console.error('Failed to load starred files from localStorage:', e);
            }
        }
        return () => {
            if (renameToastTimerRef.current) clearTimeout(renameToastTimerRef.current);
            if (moveToastTimerRef.current) clearTimeout(moveToastTimerRef.current);
        };
    }, []);

    // Close dropdowns & context menu on outside click or scroll
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            // Never close context menu if clicking the trigger button itself or inside the menu
            if (
                target.closest('.menu-trigger-btn') ||
                target.closest('.context-menu-container') ||
                target.closest('.folder-menu-trigger') ||
                target.closest('.folder-context-menu-container')
            ) {
                return;
            }
            setContextMenu(null);
            setFolderContextMenu(null);
            setShowOpenWithSubmenu(false);
            setShowFileInfoSubmenu(false);
        };
        const handleScroll = () => {
            setContextMenu(null);
            setFolderContextMenu(null);
        };
        document.addEventListener('click', handleClickOutside);
        window.addEventListener('scroll', handleScroll, true);
        return () => {
            document.removeEventListener('click', handleClickOutside);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, []);

    // Fetch all home data
    const fetchHomeData = async (showLoading: boolean | any = true) => {
        const shouldShowLoading = showLoading === false ? false : true;
        if (shouldShowLoading) setLoading(true);
        try {
            const [filesData, treeData, logsData, dbStarredIds, openedMap] = await Promise.all([
                fileManagementService.getActiveFiles().catch(() => []),
                forderService.getFolderTree().catch(() => []),
                activityService.getActivityLogs().catch(() => []),
                fileManagementService.getStarredFileIds().catch(() => []),
                fileManagementService.getOpenedFilesMap().catch(() => null),
            ]);

            if (openedMap) {
                syncOpenedFiles(openedMap);
            }
            setFiles(filesData);
            setFolders(treeData);
            setActivityLogs(logsData);
            if (Array.isArray(dbStarredIds)) {
                setStarredFileIds(dbStarredIds.map(String));
                try {
                    window.localStorage.setItem('starred_file_ids', JSON.stringify(dbStarredIds.map(String)));
                } catch (e) {}
            }
        } catch (err) {
            console.error('Failed to load home data:', err);
        } finally {
            if (shouldShowLoading) setLoading(false);
        }
    };

    // Drag over suggested folder state
    const [dragOverSuggestedFolderId, setDragOverSuggestedFolderId] = useState<string | number | null>(null);

    // Drag start for file items (supports single file or multi-selection)
    // Google Drive style snackbar toast for file move: Đã di chuyển “...” vào “...”
    const [moveToast, setMoveToast] = useState<{
        message: string;
        fileIds: (string | number)[];
        oldFolderId: number | string | null;
    } | null>(null);
    const moveToastTimerRef = useRef<NodeJS.Timeout | null>(null);

    const dismissMoveToast = () => {
        if (moveToastTimerRef.current) {
            clearTimeout(moveToastTimerRef.current);
            moveToastTimerRef.current = null;
        }
        setMoveToast(null);
    };

    const triggerMoveToast = (info: {
        message: string;
        fileIds: (string | number)[];
        oldFolderId: number | string | null;
    }) => {
        if (moveToastTimerRef.current) {
            clearTimeout(moveToastTimerRef.current);
        }
        setMoveToast(info);
        moveToastTimerRef.current = setTimeout(() => {
            setMoveToast(null);
            moveToastTimerRef.current = null;
        }, 8000);
    };

    const handleUndoMove = async () => {
        if (!moveToast) return;
        const { fileIds, oldFolderId } = moveToast;
        dismissMoveToast();
        try {
            if (fileIds.length > 1) {
                await fileManagementService.moveFilesBatch(fileIds, oldFolderId);
            } else {
                await fileManagementService.moveFile(fileIds[0], oldFolderId);
            }
            fetchHomeData(false);
            window.dispatchEvent(new CustomEvent('folder_tree_updated'));
        } catch (err: any) {
            console.error('Failed to undo move:', err);
            toast.error('Không thể hoàn tác di chuyển tệp');
        }
    };

    const handleFileDragStart = (file: UnifiedSuggestedFile, e: React.DragEvent) => {
        const isSelected = selectedFileIds.includes(file.id.toString());
        const idsToMove = isSelected && selectedFileIds.length > 1
            ? selectedFileIds.map(String)
            : [file.id.toString()];

        const payload = {
            fileIds: idsToMove,
            sourceName: file.name,
            count: idsToMove.length,
            oldFolderId: file.folderId || null,
        };

        e.dataTransfer.setData('application/json', JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', file.id.toString());
        e.dataTransfer.effectAllowed = 'move';

        // Google Drive style floating drag badge (XSS-safe textContent)
        const dragBadge = document.createElement('div');
        dragBadge.className = 'fixed -top-96 left-0 bg-[#0b57d0] text-white px-3.5 py-1.5 rounded-full shadow-lg text-[12px] font-normal flex items-center gap-2 pointer-events-none z-[99999]';
        dragBadge.textContent = `Di chuyển ${idsToMove.length > 1 ? idsToMove.length + ' tệp' : file.name}`;
        document.body.appendChild(dragBadge);
        e.dataTransfer.setDragImage(dragBadge, 15, 15);
        setTimeout(() => {
            if (document.body.contains(dragBadge)) {
                document.body.removeChild(dragBadge);
            }
        }, 0);
    };

    // Drop file directly into suggested folder chip
    const handleDropToSuggestedFolder = async (targetFolderId: number | string, targetFolderName: string, e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOverSuggestedFolderId(null);

        let fileIds: (number | string)[] = [];
        let sourceName = '';
        let oldFolderId: number | string | null = null;
        try {
            const jsonStr = e.dataTransfer.getData('application/json');
            if (jsonStr) {
                const parsed = JSON.parse(jsonStr);
                if (Array.isArray(parsed.fileIds)) fileIds = parsed.fileIds;
                if (parsed.sourceName) sourceName = parsed.sourceName;
                if (parsed.oldFolderId !== undefined) oldFolderId = parsed.oldFolderId;
            }
        } catch (err) {}

        if (fileIds.length === 0) {
            const plain = e.dataTransfer.getData('text/plain');
            if (plain) fileIds = [plain];
        }

        if (fileIds.length === 0) return;

        // Tránh gọi API thừa nếu kéo thả vào đúng thư mục hiện đang chứa tệp
        if (
            fileIds.length === 1 &&
            oldFolderId != null &&
            String(oldFolderId) === String(targetFolderId)
        ) {
            toast(`Tệp đã nằm sẵn trong thư mục “${targetFolderName}”`);
            return;
        }

        try {
            if (fileIds.length > 1) {
                await fileManagementService.moveFilesBatch(fileIds, targetFolderId);
            } else {
                await fileManagementService.moveFile(fileIds[0], targetFolderId);
            }
            window.dispatchEvent(
                new CustomEvent('file_moved', {
                    detail: {
                        fileIds,
                        sourceName,
                        targetFolderId,
                        targetFolderName,
                        oldFolderId,
                    },
                })
            );
            window.dispatchEvent(new CustomEvent('folder_tree_updated'));
        } catch (err: any) {
            console.error('Failed to move file:', err);
            let msg = 'Không thể di chuyển tệp. Vui lòng kiểm tra quyền của bạn!';
            if (err?.status === 403 || err?.statusText === 'Forbidden') {
                msg = 'Bạn không có quyền di chuyển tệp này hoặc không có quyền tải lên thư mục đích!';
            } else if (err?.data?.message) {
                msg = err.data.message;
            } else if (err?.message) {
                msg = err.message;
            }
            toast.error(msg);
        }
    };

    useEffect(() => {
        fetchHomeData();

        const handleFileMoved = (e: any) => {
            fetchHomeData(false);
            if (e.detail?.targetFolderName) {
                const { fileIds, sourceName, targetFolderName, oldFolderId } = e.detail;
                const count = fileIds?.length || 1;
                const msg = count > 1
                    ? `Đã di chuyển ${count} tệp vào “${targetFolderName}”`
                    : `Đã di chuyển “${sourceName || 'tệp'}” vào “${targetFolderName}”`;
                triggerMoveToast({
                    message: msg,
                    fileIds: fileIds || [],
                    oldFolderId: oldFolderId ?? null,
                });
            }
        };
        window.addEventListener('file_moved', handleFileMoved);
        return () => {
            window.removeEventListener('file_moved', handleFileMoved);
        };
    }, []);

    // Helper to determine if a given name / email / username matches the logged in user
    const isCurrentUser = (val?: string | null): boolean => {
        if (!val) return false;
        const clean = val.trim().toLowerCase();
        if (!clean) return false;
        if (clean === 'me' || clean === 'tôi') return true;

        if (currentUser.id && clean === currentUser.id) return true;
        if (currentUser.email && clean === currentUser.email.toLowerCase().trim()) return true;
        if (currentUser.name && clean === currentUser.name.toLowerCase().trim()) return true;

        const removeAccents = (str: string) =>
            str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

        const cleanNoAccents = removeAccents(clean).replace(/\s+/g, '');
        const currentNameNoAccents = currentUser.name ? removeAccents(currentUser.name.toLowerCase()).replace(/\s+/g, '') : '';
        return Boolean(currentNameNoAccents && cleanNoAccents === currentNameNoAccents);
    };

    // Map folder id to folder name for quick lookup of parent folder
    const folderIdToNameMap = useMemo(() => {
        const map = new Map<number | string, string>();
        const traverse = (items: any[]) => {
            if (!Array.isArray(items)) return;
            for (const item of items) {
                if (item.id != null && item.name) {
                    map.set(item.id, item.name);
                    map.set(String(item.id), item.name);
                }
                const subItems = item.children || item.subForders;
                if (subItems && subItems.length > 0) {
                    traverse(subItems);
                }
            }
        };
        traverse(folders);
        return map;
    }, [folders]);

    const activityByFileMap = useMemo(() => {
        const byId = new Map<string, ActivityLogDto>();
        const byName = new Map<string, ActivityLogDto>();
        for (const log of activityLogs) {
            if (log.fileId != null && !byId.has(log.fileId.toString())) {
                byId.set(log.fileId.toString(), log);
            }
            if (log.targetName && !byName.has(log.targetName)) {
                byName.set(log.targetName, log);
            }
        }
        return { byId, byName };
    }, [activityLogs]);

    const selectedFileIdSet = useMemo(
        () => new Set(selectedFileIds.map((id) => id.toString())),
        [selectedFileIds]
    );
    const starredFileIdSet = useMemo(
        () => new Set(starredFileIds),
        [starredFileIds]
    );

    // Build unified suggested files list
    const unifiedSuggestedFiles: UnifiedSuggestedFile[] = useMemo(() => {
        const mapped = files.map((file) => {
            const safeName = file.name || '';
            const ext = ((safeName.includes('.') ? safeName.split('.').pop() : file.fileType) || '').toLowerCase();
            const matchingLog =
                activityByFileMap.byId.get(file.id.toString()) ||
                (safeName ? activityByFileMap.byName.get(safeName) : undefined);

            // Determine Owner & isMe
            const isMe = Boolean(
                isCurrentUser(file.owner) ||
                isCurrentUser(file.uploadedByName) ||
                isCurrentUser(file.uploadedByEmail) ||
                file.owner === 'me' ||
                file.owner === 'tôi'
            );
            const owner = isMe ? 'tôi' : (file.uploadedByName || file.owner || 'Tổ chức');

            // Business rule: Any file NOT uploaded by me that I have access to is "Shared with me"
            const isSharedWithMe = !isMe;
            const departmentOrFolder = file.folderName || file.ownerDepartmentName || 'Kho dữ liệu';

            // Determine Reason Suggested: So sánh mốc thời gian thực tế giữa lần mở, hoạt động gần nhất và updatedAt
            const openedTime = getFileLastOpened(file.id) || 0;
            const logTime = matchingLog?.timestamp ? new Date(matchingLog.timestamp).getTime() : 0;
            const updatedTime = file.updatedAt ? new Date(file.updatedAt).getTime() : 0;
            const safeOpenedTime = isNaN(openedTime) ? 0 : openedTime;
            const safeLogTime = isNaN(logTime) ? 0 : logTime;
            const safeUpdatedTime = isNaN(updatedTime) ? 0 : updatedTime;

            let reason = '';
            let rawDate = Math.max(safeOpenedTime, safeLogTime, safeUpdatedTime);

            if (safeOpenedTime > 0 && safeOpenedTime >= safeLogTime && safeOpenedTime >= safeUpdatedTime) {
                // Sự kiện mới nhất là người dùng vừa mở xem tệp
                const dateText = formatGoogleDriveDate(safeOpenedTime);
                reason = `Bạn đã mở • ${dateText}`;
            } else if (matchingLog && safeLogTime >= safeUpdatedTime) {
                const dateText = formatGoogleDriveDate(matchingLog.timestamp);
                const isActorMe = matchingLog.actorName ? isCurrentUser(matchingLog.actorName) : isMe;
                const actorLabel = matchingLog.actorName || owner;
                const logType = (matchingLog.type || '').toLowerCase();

                if (logType === 'share') {
                    reason = isActorMe ? `Bạn đã chia sẻ • ${dateText}` : `${actorLabel} đã chia sẻ • ${dateText}`;
                } else if (logType === 'comment') {
                    reason = isActorMe ? `Bạn đã nhận xét • ${dateText}` : `${actorLabel} đã nhận xét • ${dateText}`;
                } else if (logType === 'download') {
                    reason = isActorMe ? `Bạn đã tải xuống • ${dateText}` : `${actorLabel} đã tải xuống • ${dateText}`;
                } else if (logType === 'update') {
                    reason = isActorMe ? `Bạn đã chỉnh sửa • ${dateText}` : `${actorLabel} đã chỉnh sửa • ${dateText}`;
                } else if (logType === 'upload') {
                    reason = isActorMe ? `Bạn đã tải lên • ${dateText}` : `${actorLabel} đã tải lên • ${dateText}`;
                } else {
                    reason = isActorMe ? `Bạn đã cập nhật • ${dateText}` : `${actorLabel} đã cập nhật • ${dateText}`;
                }
            } else if (file.updatedAt) {
                const dateText = formatGoogleDriveDate(file.updatedAt);
                reason = isMe
                    ? `Bạn đã tải lên • ${dateText}`
                    : `${file.uploadedByName || owner} đã chia sẻ • ${dateText}`;
            } else {
                rawDate = Date.now();
                reason = isMe ? 'Bạn đã tải lên • Hôm nay' : `${file.uploadedByName || owner} đã chia sẻ • Hôm nay`;
            }

            // Determine Location: Tên thư mục cha của file đó, nếu không có thư mục cha thì ghi Drive
            let parentFolderName: string | null = null;
            if (file.folderName && file.folderName.trim()) {
                parentFolderName = file.folderName.trim();
            } else if (file.folderId != null && folderIdToNameMap.has(file.folderId)) {
                parentFolderName = folderIdToNameMap.get(file.folderId) || null;
            }

            const location = (parentFolderName && parentFolderName.trim()) ? parentFolderName.trim() : 'Kho dữ liệu';
            const locationType: 'shared' | 'folder' = isSharedWithMe ? 'shared' : 'folder';

            return {
                id: file.id,
                name: file.name,
                fileType: ext,
                reasonSuggested: reason,
                owner,
                isMe,
                isSharedWithMe,
                ownerAvatar: isMe ? 'T' : owner.charAt(0).toUpperCase(),
                location,
                department: departmentOrFolder,
                locationType,
                folderId: file.folderId,
                folderName: parentFolderName || file.folderName,
                rawDate: isNaN(rawDate) ? 0 : rawDate,
                size: file.size,
                updatedAt: file.updatedAt,
                createdAt: (file as any).createdAt,
                uploadedByName: file.uploadedByName,
                uploadedByEmail: file.uploadedByEmail,
                uploadedByAvatarUrl: (file as any).uploadedByAvatarUrl,
                avatarUrl: (file as any).avatarUrl,
                visibility: file.visibility,
                aiIndexed: file.aiIndexed,
                description: (file as any).description,
                _priority: (safeOpenedTime > 0 ? 1 : 0) + (starredFileIdSet.has(file.id.toString()) ? 1 : 0),
            };
        });

        // Xếp ưu tiên theo độ mới thực tế (sự kiện vừa tải lên / chỉnh sửa / mở gần nhất luôn lên đầu)
        mapped.sort((a, b) => {
            if (b.rawDate !== a.rawDate) return b.rawDate - a.rawDate;
            return b._priority - a._priority;
        });

        return mapped;
    }, [files, activityLogs, currentUser, folderIdToNameMap, openedHistoryVersion, starredFileIdSet]);

    // Rank suggested folders by recent file activity, ownership, and direct file presence
    const suggestedFolders = useMemo(() => {
        const folderActivityMap = new Map<string, { maxPriority: number; latestRawDate: number; fileCount: number }>();
        for (const f of unifiedSuggestedFiles as Array<UnifiedSuggestedFile & { _priority?: number }>) {
            if (f.folderId == null) continue;
            const fid = String(f.folderId);
            const p = f._priority ?? 0;
            const prev = folderActivityMap.get(fid);
            if (!prev) {
                folderActivityMap.set(fid, { maxPriority: p, latestRawDate: f.rawDate || 0, fileCount: 1 });
            } else {
                prev.maxPriority = Math.max(prev.maxPriority, p);
                prev.latestRawDate = Math.max(prev.latestRawDate, f.rawDate || 0);
                prev.fileCount += 1;
            }
        }

        const list: any[] = [];
        const traverse = (items: any[], parentName?: string) => {
            if (!Array.isArray(items)) return;
            for (const item of items) {
                const hasPersonalOwner = Boolean(item.ownerId != null || item.ownerName || item.ownerEmail);
                const isFolderOwner = Boolean(
                    hasPersonalOwner && (
                        (currentUser.id && item.ownerId != null && String(item.ownerId) === currentUser.id) ||
                        isCurrentUser(item.ownerEmail) ||
                        isCurrentUser(item.ownerName)
                    )
                );
                const activity = folderActivityMap.get(String(item.id));
                const hasFiles = Boolean(activity && activity.fileCount > 0);
                const score = (hasFiles ? 10 : 0) + (activity?.maxPriority ?? 0) + (isFolderOwner ? 1 : 0);

                list.push({
                    id: item.id,
                    name: item.name,
                    ownerId: item.ownerId,
                    ownerName: item.ownerName,
                    ownerEmail: item.ownerEmail,
                    createdAt: item.createdAt,
                    canUpload: Boolean(item.canUpload),
                    canManageOwner: Boolean(item.canManageOwner),
                    subtext: parentName
                        ? `trong ${parentName}`
                        : !hasPersonalOwner
                            ? 'Thư mục bộ phận'
                            : isFolderOwner
                                ? 'Kho dữ liệu'
                                : 'Được chia sẻ',
                    _score: score,
                    _latestRawDate: activity?.latestRawDate ?? 0,
                    _fileCount: activity?.fileCount ?? 0,
                });
                const childFolders = item.children || item.subForders;
                if (childFolders && childFolders.length > 0) {
                    traverse(childFolders, item.name);
                }
            }
        };
        traverse(folders);

        list.sort((a, b) => {
            if (b._score !== a._score) return b._score - a._score;
            if (b._latestRawDate !== a._latestRawDate) return b._latestRawDate - a._latestRawDate;
            return b._fileCount - a._fileCount;
        });

        return list.slice(0, 12);
    }, [folders, currentUser, unifiedSuggestedFiles]);

    // Cap suggested list to top 15
    const filteredFiles = useMemo(() => unifiedSuggestedFiles.slice(0, 15), [unifiedSuggestedFiles]);

    const effectiveDetailFile = useMemo(() => {
        if (activeDetailFileId) {
            const found = filteredFiles.find((f) => f.id.toString() === activeDetailFileId);
            if (found) return found;
        }
        if (selectedFileIds.length > 0) {
            return filteredFiles.find((f) => f.id.toString() === selectedFileIds[0].toString()) || null;
        }
        return filteredFiles[0] || null;
    }, [activeDetailFileId, selectedFileIds, filteredFiles]);

    // Load real permissions from DB only when the info panel is open
    useEffect(() => {
        if (!showInfoPanel) {
            setDetailPermissions([]);
            setFolderDetailPermissions([]);
            return;
        }
        let isCancelled = false;
        if (activeDetailFolder?.id) {
            forderService.getFolderPermissions(activeDetailFolder.id)
                .then((perms) => {
                    if (!isCancelled) setFolderDetailPermissions(perms || []);
                })
                .catch(() => {
                    if (!isCancelled) setFolderDetailPermissions([]);
                });
            setDetailPermissions([]);
        } else if (effectiveDetailFile?.id) {
            fileManagementService.getFilePermissions(effectiveDetailFile.id)
                .then((perms) => {
                    if (!isCancelled) setDetailPermissions(perms || []);
                })
                .catch(() => {
                    if (!isCancelled) setDetailPermissions([]);
                });
            setFolderDetailPermissions([]);
        }
        return () => {
            isCancelled = true;
        };
    }, [showInfoPanel, activeDetailFolder?.id, effectiveDetailFile?.id]);

    // Starred files toggle (optimistic update with rollback on API failure)
    const handleToggleStar = async (fileId: string | number, e?: React.MouseEvent) => {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        const idStr = fileId.toString();
        const wasStarred = starredFileIdSet.has(idStr);
        const persistStarIds = (ids: string[]) => {
            if (typeof window !== 'undefined') {
                try {
                    window.localStorage.setItem('starred_file_ids', JSON.stringify(ids));
                } catch (err) {
                    console.error('Failed to save starred files to localStorage:', err);
                }
            }
        };

        setStarredFileIds((prev) => {
            const next = prev.includes(idStr) ? prev.filter((id) => id !== idStr) : [...prev, idStr];
            persistStarIds(next);
            return next;
        });

        try {
            await fileManagementService.toggleStar(fileId);
        } catch (err) {
            console.warn('[handleToggleStar] Failed to persist star to database:', err);
            setStarredFileIds((prev) => {
                const reverted = wasStarred
                    ? (prev.includes(idStr) ? prev : [...prev, idStr])
                    : prev.filter((id) => id !== idStr);
                persistStarIds(reverted);
                return reverted;
            });
            toast.error('Không thể cập nhật trạng thái gắn sao');
        }
    };

    // Keyboard shortcuts: Escape to close modal/deselect, Delete to delete selected, Ctrl+Alt+E to rename
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (renamingFile) { setRenamingFile(null); return; }
                if (renamingFolder) { setRenamingFolder(null); return; }
                if (deleteModal && !isDeletingItem) { setDeleteModal(null); return; }
                if (versionModalFile) { setVersionModalFile(null); return; }
                if (onlyOfficeModalFile) { setOnlyOfficeModalFile(null); return; }
                if (extractModalFile) { setExtractModalFile(null); return; }
                setSelectedFileIds([]);
                setContextMenu(null);
                setFolderContextMenu(null);
                return;
            }

            const activeEl = document.activeElement as HTMLElement | null;
            const tag = (activeEl?.tagName || '').toLowerCase();
            const isTyping = tag === 'input' || tag === 'textarea' || Boolean(activeEl?.isContentEditable);
            if (isTyping) return;

            if (e.key === 'Delete' || (e.ctrlKey && e.key === 'Backspace')) {
                if (selectedFileIds.length > 0) {
                    e.preventDefault();
                    handleRequestDeleteFiles();
                }
            }
            if (e.ctrlKey && e.altKey && (e.key === 'e' || e.key === 'E')) {
                if (selectedFileIds.length === 1) {
                    const target = filteredFiles.find((f) => f.id.toString() === selectedFileIds[0].toString());
                    if (target) {
                        e.preventDefault();
                        handleStartRename(target);
                    }
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedFileIds, filteredFiles, renamingFile, renamingFolder, deleteModal, isDeletingItem, versionModalFile, onlyOfficeModalFile, extractModalFile]);

    // Handle single or multi row selection (Ctrl, Shift, Normal click)
    const handleFileRowClick = (fileId: string | number, e: React.MouseEvent) => {
        setFolderContextMenu(null);
        setActiveDetailFolder(null);
        const idStr = fileId.toString();
        setActiveDetailFileId(idStr);
        if (e.ctrlKey || e.metaKey) {
            setSelectedFileIds((prev) =>
                prev.includes(idStr) ? prev.filter((id) => id !== idStr) : [...prev, idStr]
            );
            setLastSelectedId(fileId);
        } else if (e.shiftKey && lastSelectedId) {
            const lastIdx = filteredFiles.findIndex((f) => f.id.toString() === lastSelectedId.toString());
            const curIdx = filteredFiles.findIndex((f) => f.id.toString() === idStr);
            if (lastIdx !== -1 && curIdx !== -1) {
                const start = Math.min(lastIdx, curIdx);
                const end = Math.max(lastIdx, curIdx);
                const rangeIds = filteredFiles.slice(start, end + 1).map((f) => f.id.toString());
                setSelectedFileIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
            } else {
                setSelectedFileIds([idStr]);
                setLastSelectedId(fileId);
            }
        } else {
            setSelectedFileIds([idStr]);
            setLastSelectedId(fileId);
        }
    };

    // Open context menu on row right click or 3 dots button
    const handleContextMenu = (file: UnifiedSuggestedFile, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveDetailFolder(null);
        setActiveDetailFileId(file.id.toString());
        setFolderContextMenu(null);
        const idStr = file.id.toString();
        if (!selectedFileIds.includes(idStr)) {
            setSelectedFileIds([idStr]);
            setLastSelectedId(file.id);
        }

        // Toggle off if clicking the 3-dots button for the same file when already open
        if (contextMenu && contextMenu.file.id === file.id) {
            setContextMenu(null);
            setShowOpenWithSubmenu(false);
            setShowFileInfoSubmenu(false);
            return;
        }

        setShowOpenWithSubmenu(false);
        setShowFileInfoSubmenu(false);
        const menuWidth = 280;
        const menuHeight = 440;
        const targetEl = e.currentTarget as HTMLElement;
        const isButtonClick = targetEl.tagName === 'BUTTON' || targetEl.classList.contains('menu-trigger-btn');
        const rect = targetEl.getBoundingClientRect();

        let x = e.clientX;
        let y = e.clientY;

        if (isButtonClick || (e.clientX === 0 && e.clientY === 0)) {
            x = rect.right - menuWidth;
            y = rect.bottom + 4;
        }

        const winWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;
        const winHeight = typeof window !== 'undefined' ? window.innerHeight : 800;

        if (x + menuWidth > winWidth) {
            x = winWidth - menuWidth - 16;
        }
        if (x < 10) x = 10;

        if (y + menuHeight > winHeight) {
            if (isButtonClick && rect.top - menuHeight > 0) {
                y = rect.top - menuHeight - 4;
            } else {
                y = Math.max(10, winHeight - menuHeight - 16);
            }
        }
        if (y < 10) y = 10;

        setContextMenu({ x, y, file });
    };

    // Open folder context menu on right click or 3-dots button (media_1791046489059.png)
    const handleFolderContextMenu = (folder: any, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setSelectedFileIds([]);
        setContextMenu(null);

        if (folderContextMenu && folderContextMenu.folder.id === folder.id) {
            setFolderContextMenu(null);
            return;
        }

        const menuWidth = 280;
        const menuHeight = 360;
        const targetEl = e.currentTarget as HTMLElement;
        const isButtonClick = targetEl.tagName === 'BUTTON' || targetEl.classList.contains('folder-menu-trigger');
        const rect = targetEl.getBoundingClientRect();

        let x = e.clientX;
        let y = e.clientY;

        if (isButtonClick || (e.clientX === 0 && e.clientY === 0)) {
            x = rect.right - menuWidth;
            y = rect.bottom + 4;
        }

        const winWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;
        const winHeight = typeof window !== 'undefined' ? window.innerHeight : 800;

        if (x + menuWidth > winWidth) {
            x = winWidth - menuWidth - 16;
        }
        if (x < 10) x = 10;

        if (y + menuHeight > winHeight) {
            if (isButtonClick && rect.top - menuHeight > 0) {
                y = rect.top - menuHeight - 4;
            } else {
                y = Math.max(10, winHeight - menuHeight - 16);
            }
        }
        if (y < 10) y = 10;

        setFolderContextMenu({ x, y, folder });
    };

    const handleDownloadFolder = async (folder: any) => {
        setFolderContextMenu(null);
        const toastId = `dl-folder-${folder.id}`;
        toast.loading(`Đang nén và tải xuống thư mục "${folder.name}"...`, { id: toastId });
        try {
            await forderService.downloadFolder(folder.id, folder.name);
            toast.success(`Đã tải xuống "${folder.name}.zip"`, { id: toastId });
        } catch (err: any) {
            toast.error('Lỗi khi tải xuống thư mục: ' + (err?.message || 'Vui lòng thử lại'), { id: toastId });
        }
    };

    const handleStartRenameFolder = (folder: any) => {
        setRenamingFolder(folder);
        setRenameFolderName(folder.name || '');
        setFolderContextMenu(null);
    };

    const handleRenameFolderSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!renamingFolder || !renameFolderName.trim() || renameFolderName.trim() === renamingFolder.name) {
            setRenamingFolder(null);
            return;
        }

        const folderId = renamingFolder.id;
        const oldName = renamingFolder.name || '';
        const newName = renameFolderName.trim();

        setIsRenamingFolder(true);
        // 1. Close modal immediately (no delay)
        setRenamingFolder(null);

        // 2. Optimistic update tree at 0ms so UI updates instantly
        const updateTree = (items: any[], targetName: string): any[] => {
            return items.map((item) => {
                if (item.id === folderId) {
                    return { ...item, name: targetName };
                }
                if (item.subForders && item.subForders.length > 0) {
                    return { ...item, subForders: updateTree(item.subForders, targetName) };
                }
                return item;
            });
        };
        setFolders((prev) => updateTree(prev, newName));
        setActiveDetailFolder((prev: any) =>
            prev && String(prev.id) === String(folderId) ? { ...prev, name: newName } : prev
        );

        // 3. Show Google Drive style dark snackbar toast: Đã đổi tên “...” thành “...”
        triggerRenameToast({
            id: folderId,
            type: 'folder',
            oldName,
            newName,
        });

        // 4. Call backend API in background silently (NO full-page loading or re-fetching)
        try {
            await forderService.renameFolder(folderId, newName);
        } catch (err: any) {
            dismissRenameToast();
            toast.error('Lỗi khi đổi tên thư mục: ' + (err?.message || err));
            setFolders((prev) => updateTree(prev, oldName));
        } finally {
            setIsRenamingFolder(false);
        }
    };

    // Yêu cầu xóa files (mở popup xác nhận)
    const handleRequestDeleteFiles = () => {
        if (selectedFileIds.length === 0) return;
        setDeleteModal({
            type: 'files',
            title: 'Chuyển vào thùng rác?',
            message: `${selectedFileIds.length} tệp đã chọn sẽ được chuyển vào thùng rác.`,
            targetIds: [...selectedFileIds],
        });
        setContextMenu(null);
    };

    // Yêu cầu xóa folder (mở popup xác nhận)
    const handleRequestDeleteFolder = (folder: any) => {
        setDeleteModal({
            type: 'folder',
            title: 'Chuyển vào thùng rác?',
            message: `Thư mục "${folder.name}" và các tệp bên trong sẽ được chuyển vào thùng rác.`,
            targetFolder: folder,
        });
        setFolderContextMenu(null);
    };

    // Thực hiện xóa khi nhấn nút xác nhận trong Popup
    const handleConfirmDelete = async () => {
        if (!deleteModal) return;
        setIsDeletingItem(true);
        if (deleteModal.type === 'files' && deleteModal.targetIds) {
            const targetIds = deleteModal.targetIds;
            const succeededIds: (string | number)[] = [];
            let lastError: any = null;
            try {
                for (const id of targetIds) {
                    try {
                        await fileManagementService.softDelete(id);
                        succeededIds.push(id);
                    } catch (err) {
                        lastError = err;
                    }
                }
                const succeededSet = new Set(succeededIds.map((id) => id.toString()));
                if (activeDetailFileId && succeededSet.has(activeDetailFileId)) {
                    setActiveDetailFileId(null);
                }
                if (succeededIds.length > 0) {
                    setSelectedFileIds((prev) => prev.filter((id) => !succeededSet.has(id.toString())));
                }
                if (lastError) {
                    const remaining = targetIds.filter((id) => !succeededSet.has(id.toString()));
                    if (remaining.length > 0) {
                        setDeleteModal({ ...deleteModal, targetIds: remaining });
                    } else {
                        setDeleteModal(null);
                    }
                    toast.error('Lỗi khi xóa một số tệp: ' + (lastError?.message || lastError));
                    fetchHomeData(false);
                } else {
                    toast.success(`Đã chuyển ${targetIds.length} tệp vào thùng rác thành công!`);
                    setContextMenu(null);
                    setDeleteModal(null);
                    fetchHomeData();
                }
            } finally {
                setIsDeletingItem(false);
            }
        } else if (deleteModal.type === 'folder' && deleteModal.targetFolder) {
            const folder = deleteModal.targetFolder;
            try {
                await forderService.deleteFolder(folder.id);
                toast.success(`Đã chuyển thư mục "${folder.name}" vào thùng rác!`);
                if (activeDetailFolder && String(activeDetailFolder.id) === String(folder.id)) {
                    setActiveDetailFolder(null);
                    setShowInfoPanel(false);
                }
                setFolderContextMenu(null);
                setDeleteModal(null);
                window.dispatchEvent(new CustomEvent('folder_tree_updated'));
                fetchHomeData();
            } catch (err: any) {
                toast.error(err?.message || 'Lỗi khi xóa thư mục');
            } finally {
                setIsDeletingItem(false);
            }
        }
    };


    // Tạo bản sao tệp tin
    const handleCopyFile = async (file: UnifiedSuggestedFile) => {
        try {
            toast.loading(`Đang tạo bản sao của "${file.name}"...`, { id: `copy-${file.id}` });
            const newFile = await fileManagementService.copyFile(file.id);
            toast.success(`Đã tạo bản sao: "${newFile.name}"`, { id: `copy-${file.id}` });
            fetchHomeData(false);
        } catch (err: any) {
            console.error('Error copying file:', err);
            toast.error('Lỗi khi tạo bản sao: ' + (err?.message || 'Không thể tạo bản sao'), { id: `copy-${file.id}` });
        } finally {
            setContextMenu(null);
        }
    };

    // Tải xuống 1 tệp tin thông qua cơ chế Token (Download Token)
    const handleDownloadSingleFile = async (fileId: string | number, fallbackName?: string) => {
        try {
            toast.loading('Đang tạo liên kết tải xuống...', { id: `dl-${fileId}` });
            const res = await fileManagementService.createDownloadToken(fileId);
            const fileName = res.fileName || fallbackName || 'downloaded_file';
            const targetUrl = res.directUrl || (res.downloadUrl ? normalizeUrl(res.downloadUrl) : '');
            if (!targetUrl) {
                throw new Error('Không tìm thấy liên kết tải xuống');
            }

            const a = document.createElement('a');
            a.href = targetUrl;
            a.download = fileName;
            a.target = '_blank';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);

            toast.success(`Đang tải xuống "${fileName}"`, { id: `dl-${fileId}` });
        } catch (err: any) {
            console.error('Download error:', err);
            toast.error('Lỗi khi tải tệp: ' + (err?.message || 'Không thể tạo liên kết tải xuống'), { id: `dl-${fileId}` });
        }
    };

    // Download selected file(s) thông qua token bảo mật
    const handleDownloadSelected = async () => {
        if (selectedFileIds.length === 0) return;
        setContextMenu(null);
        if (selectedFileIds.length === 1) {
            const f = filteredFiles.find((x) => x.id.toString() === selectedFileIds[0].toString());
            await handleDownloadSingleFile(selectedFileIds[0], f?.name);
            return;
        }

        toast(`Bắt đầu tải xuống ${selectedFileIds.length} tệp đã chọn...`);
        for (const id of selectedFileIds) {
            const f = filteredFiles.find((x) => x.id.toString() === id.toString());
            await handleDownloadSingleFile(id, f?.name);
            await new Promise((resolve) => setTimeout(resolve, 600));
        }
    };

    // Start rename (Only allowed when 1 file is selected)
    const handleStartRename = (file: UnifiedSuggestedFile) => {
        if (selectedFileIds.length > 1) {
            toast.error('Không thể đổi tên cùng lúc nhiều tệp!');
            return;
        }
        setRenamingFile(file);
        setRenameName(file.name);
        setContextMenu(null);
    };

    // Submit rename
    const handleRenameSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!renamingFile || !renameName.trim() || renameName.trim() === renamingFile.name) {
            setRenamingFile(null);
            return;
        }

        const fileId = renamingFile.id;
        const oldName = renamingFile.name || '';
        const newName = renameName.trim();

        setIsRenaming(true);
        // 1. Close modal immediately (no delay)
        setRenamingFile(null);

        // 2. Optimistic update files list at 0ms
        setFiles((prev) =>
            prev.map((f) => (f.id.toString() === fileId.toString() ? { ...f, name: newName } : f))
        );

        // 3. Show Google Drive style dark snackbar toast: Đã đổi tên “...” thành “...”
        triggerRenameToast({
            id: fileId,
            type: 'file',
            oldName,
            newName,
        });

        // 4. Call backend API in background silently (NO full-page loading or re-fetching)
        try {
            await fileManagementService.renameFile(fileId, newName);
        } catch (err: any) {
            dismissRenameToast();
            toast.error('Lỗi khi đổi tên: ' + (err?.message || err));
            setFiles((prev) =>
                prev.map((f) => (f.id.toString() === fileId.toString() ? { ...f, name: oldName } : f))
            );
        } finally {
            setIsRenaming(false);
        }
    };

    // Copy link of selected
    const handleCopyLinkSelected = async () => {
        if (selectedFileIds.length === 0) return;
        const firstId = selectedFileIds[0];
        const link = `${window.location.origin}/files?fileId=${firstId}`;
        try {
            if (!navigator.clipboard?.writeText) {
                throw new Error('Clipboard API unavailable');
            }
            await navigator.clipboard.writeText(link);
            toast.success(selectedFileIds.length > 1 ? `Đã sao chép liên kết tệp đầu tiên!` : 'Đã sao chép liên kết tệp!');
        } catch {
            toast.error('Không thể sao chép liên kết tự động');
        }
        setContextMenu(null);
    };

    // Share selected (or an explicitly clicked row file)
    const handleShareSelected = (overrideFile?: UnifiedSuggestedFile) => {
        const target = overrideFile ?? (
            selectedFileIds.length > 0
                ? filteredFiles.find((f) => f.id.toString() === selectedFileIds[0].toString())
                : effectiveDetailFile
        );
        if (target) {
            setShareTarget({
                isOpen: true,
                fileId: target.id,
                fileName: target.name,
            });
        }
        setContextMenu(null);
    };

    // Mở file trực tiếp trong Kho dữ liệu (hỗ trợ xem trước / OnlyOffice có xác thực đầy đủ)
    const handleOpenInGoogleDocs = async (file: UnifiedSuggestedFile) => {
        recordFileOpened(file.id);
        fileManagementService.markFileOpened(file.id).catch(() => {});
        try {
            const previewData = await fileManagementService.getPreviewUrl(file.id);
            const targetUrl = previewData?.url;
            if (!targetUrl) {
                toast.error('Không tìm thấy đường dẫn tệp để mở!');
                return;
            }
            const ext = (previewData?.fileType || file.fileType || file.name.split('.').pop() || '').toLowerCase();
            const isLocal = targetUrl.includes('localhost') || targetUrl.includes('127.0.0.1') || targetUrl.startsWith('/');
            const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext);

            if (!isLocal) {
                if (isImage) {
                    window.open(targetUrl, '_blank', 'noopener,noreferrer');
                    toast.success('Đã mở hình ảnh ' + file.name);
                } else {
                    const gDocsUrl = `https://docs.google.com/viewer?url=${encodeURIComponent(targetUrl)}`;
                    window.open(gDocsUrl, '_blank', 'noopener,noreferrer');
                    toast.success('Đã mở tài liệu trên Google Docs!');
                }
                return;
            }

            // Fallback khi tệp lưu cục bộ (Google Docs ngoài Internet không thể truy cập localhost)
            const isOnlyOfficeSupported = ['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'pdf', 'csv', 'odt', 'ods', 'odp'].includes(ext);
            if (isOnlyOfficeSupported) {
                toast('Tệp lưu cục bộ — đang mở bằng ONLYOFFICE Editor.', { id: `home-local-${file.id}` });
                setOnlyOfficeModalFile(file);
                return;
            }
            const params = new URLSearchParams();
            params.set('fileId', String(file.id));
            params.set('fileName', file.name);
            if (file.folderId) params.set('folderId', String(file.folderId));
            router.push(`/files?${params.toString()}`);
        } catch (err: any) {
            console.error('Lỗi khi mở bằng Google Docs:', err);
            toast.error('Không thể mở tài liệu trên Google Docs.');
        }
    };

    // Xử lý Double Click: mở trực tiếp bảng tính bằng ONLYOFFICE, các định dạng khác mở xem trước mượt
    const handleFileDoubleClick = (file: UnifiedSuggestedFile) => {
        recordFileOpened(file.id);
        fileManagementService.markFileOpened(file.id).catch(() => {});
        const ext = (file.fileType || file.name.split('.').pop() || '').toLowerCase();
        if (['xlsx', 'xls', 'xlsm'].includes(ext)) {
            setOnlyOfficeModalFile(file);
            return;
        }
        const isPreviewable = ['doc', 'docx', 'odt', 'rtf', 'pdf', 'pptx', 'ppt', 'md', 'markdown', 'txt', 'json', 'log', 'sql', 'py', 'java', 'ts', 'tsx', 'html', 'css', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext);
        if (isPreviewable) {
            handleOpenInGoogleDocs(file);
        } else {
            router.push('/files');
        }
    };

    return (
        <div className="w-full h-full flex flex-col overflow-hidden bg-white dark:bg-[#0B1120] text-gray-900 dark:text-slate-100 relative">
            {/* Main Body: Left Content Area + Right Details Drawer */}
            <div className="flex-1 flex min-w-0 min-h-0 h-full overflow-hidden">
                <div className="flex-1 min-w-0 h-full overflow-y-auto px-6 pt-3 pb-16 scrollbar-thin">
                    {/* 1. Header / In-place Selection Bar (fixed height to prevent layout shift on double-click) */}
                    {selectedFileIds.length === 0 ? (
                        <div className="h-[40px] mb-3 flex items-center justify-between shrink-0">
                            <h1 className="text-[20px] font-normal text-[#1f1f1f] dark:text-slate-100 tracking-normal select-none">
                                Chào mừng bạn đến với kho lưu trữ Rikai
                            </h1>
                            <button
                                type="button"
                                onClick={() => setShowInfoPanel(!showInfoPanel)}
                                className={`p-1.5 rounded-full transition cursor-pointer ${
                                    showInfoPanel
                                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600'
                                        : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800'
                                }`}
                                title="Chi tiết Drive & Bộ nhớ"
                            >
                                <Info className="w-4 h-4" />
                            </button>
                        </div>
                    ) : (
                        <div className="h-[40px] mb-3 flex items-center justify-between bg-[#edf2fa] dark:bg-slate-800/95 rounded-full px-4 shrink-0">
                            <div className="flex items-center gap-3">
                                <button
                                    type="button"
                                    onClick={() => setSelectedFileIds([])}
                                    className="p-1 hover:bg-gray-200/80 dark:hover:bg-slate-700 rounded-full transition cursor-pointer text-gray-600 dark:text-slate-300"
                                    title="Bỏ chọn"
                                >
                                    <X className="w-3.5 h-3.5 pointer-events-none" />
                                </button>
                                <span className="text-[12px] font-medium text-gray-800 dark:text-slate-100 select-none">
                                    Đã chọn {selectedFileIds.length}
                                </span>
                            </div>

                            <div className="flex items-center gap-1 text-gray-700 dark:text-slate-200">
                                {/* Share */}
                                <button
                                    type="button"
                                    onClick={() => handleShareSelected()}
                                    className="p-1.5 hover:bg-gray-200/80 dark:hover:bg-slate-700 rounded-full transition cursor-pointer"
                                    title="Chia sẻ"
                                >
                                    <UserPlus className="w-3.5 h-3.5 pointer-events-none" />
                                </button>

                                {/* Download */}
                                <button
                                    type="button"
                                    onClick={handleDownloadSelected}
                                    className="p-1.5 hover:bg-gray-200/80 dark:hover:bg-slate-700 rounded-full transition cursor-pointer"
                                    title="Tải xuống tất cả tệp đã chọn"
                                >
                                    <Download className="w-3.5 h-3.5 pointer-events-none" />
                                </button>

                                {/* Move to folder / Organize */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (selectedFileIds.length > 0) {
                                            router.push(`/files?highlightId=${selectedFileIds[0]}`);
                                        }
                                    }}
                                    className="p-1.5 hover:bg-gray-200/80 dark:hover:bg-slate-700 rounded-full transition cursor-pointer"
                                    title="Tổ chức / Xem vị trí"
                                >
                                    <FolderInput className="w-3.5 h-3.5 pointer-events-none" />
                                </button>

                                {/* Move to trash */}
                                <button
                                    type="button"
                                    onClick={handleRequestDeleteFiles}
                                    className="p-1.5 hover:bg-red-100 dark:hover:bg-red-950/60 hover:text-red-600 rounded-full transition cursor-pointer"
                                    title="Chuyển vào thùng rác (Delete)"
                                >
                                    <Trash2 className="w-3.5 h-3.5 pointer-events-none" />
                                </button>

                                {/* Copy link */}
                                <button
                                    type="button"
                                    onClick={handleCopyLinkSelected}
                                    className="p-1.5 hover:bg-gray-200/80 dark:hover:bg-slate-700 rounded-full transition cursor-pointer"
                                    title="Sao chép đường dẫn"
                                >
                                    <Link2 className="w-3.5 h-3.5 pointer-events-none" />
                                </button>

                                {/* Rename icon (ONLY when 1 file is selected) */}
                                {selectedFileIds.length === 1 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const target = filteredFiles.find((f) => f.id.toString() === selectedFileIds[0].toString());
                                            if (target) handleStartRename(target);
                                        }}
                                        className="p-1.5 hover:bg-gray-200/80 dark:hover:bg-slate-700 rounded-full transition cursor-pointer"
                                        title="Đổi tên"
                                    >
                                        <Edit3 className="w-3.5 h-3.5 pointer-events-none" />
                                    </button>
                                )}

                                {/* More options button */}
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        const firstFile = filteredFiles.find((f) => f.id.toString() === selectedFileIds[0].toString());
                                        if (firstFile) handleContextMenu(firstFile, e);
                                    }}
                                    className="menu-trigger-btn p-1.5 hover:bg-gray-200/80 dark:hover:bg-slate-700 rounded-full transition cursor-pointer"
                                    title="Tùy chọn khác"
                                >
                                    <MoreVertical className="w-3.5 h-3.5 pointer-events-none" />
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="space-y-4">
                        {/* SECTION 1: THƯ MỤC ĐỀ XUẤT */}
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <button
                                    type="button"
                                    onClick={() => setFoldersCollapsed(!foldersCollapsed)}
                                    className="flex items-center gap-1.5 text-[13px] font-medium text-[#1f1f1f] dark:text-slate-200 hover:text-gray-900 dark:hover:text-slate-100 transition cursor-pointer select-none"
                                >
                                    {foldersCollapsed ? (
                                        <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                                    ) : (
                                        <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
                                    )}
                                    <span>Thư mục đề xuất</span>
                                </button>
                            </div>

                            {!foldersCollapsed && (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                                    {loading
                                        ? [1, 2, 3, 4, 5, 6].map((i) => (
                                              <div
                                                  key={i}
                                                  className="h-[44px] bg-gray-100 dark:bg-slate-800/60 rounded-xl animate-pulse"
                                              />
                                          ))
                                        : suggestedFolders.slice(0, 6).map((f) => {
                                              const isFolderDragOver = dragOverSuggestedFolderId === f.id;
                                              return (
                                              <div
                                                  key={f.id}
                                                  onClick={() => router.push(`/files?folderId=${f.id}`)}
                                                  onDragOver={(e) => {
                                                      e.preventDefault();
                                                      e.stopPropagation();
                                                      e.dataTransfer.dropEffect = 'move';
                                                      if (dragOverSuggestedFolderId !== f.id) {
                                                          setDragOverSuggestedFolderId(f.id);
                                                      }
                                                  }}
                                                  onDragLeave={(e) => {
                                                      e.preventDefault();
                                                      e.stopPropagation();
                                                      const relatedTarget = e.relatedTarget as HTMLElement;
                                                      if (relatedTarget && e.currentTarget.contains(relatedTarget)) {
                                                          return;
                                                      }
                                                      if (dragOverSuggestedFolderId === f.id) {
                                                          setDragOverSuggestedFolderId(null);
                                                      }
                                                  }}
                                                  onDrop={(e) => handleDropToSuggestedFolder(f.id, f.name, e)}
                                                  onContextMenu={(e) => handleFolderContextMenu(f, e)}
                                                  className={`h-[44px] rounded-xl px-2.5 py-1 flex items-center justify-between transition-all cursor-pointer border group shadow-2xs min-w-0 select-none ${
                                                      isFolderDragOver
                                                          ? 'bg-blue-100 dark:bg-blue-900/80 text-blue-900 dark:text-blue-100 ring-2 ring-blue-500 border-blue-400 font-semibold scale-[1.02]'
                                                          : 'bg-[#f0f4f9] hover:bg-[#e4ebf5] dark:bg-slate-800/80 dark:hover:bg-slate-800 text-[#1f1f1f] dark:text-slate-100 border-transparent hover:border-gray-200/60 dark:hover:border-slate-700/60'
                                                  }`}
                                              >
                                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                                      <Folder className={`w-4 h-4 shrink-0 ${isFolderDragOver ? 'text-blue-600 fill-blue-500/30' : 'text-[#444746] dark:text-slate-300 fill-[#444746]/20'}`} />
                                                      <div className="min-w-0 flex-1 leading-tight">
                                                          <h4
                                                              className="text-[12px] font-medium truncate"
                                                              title={f.name}
                                                          >
                                                              {f.name}
                                                          </h4>
                                                          <p className="text-[10px] text-[#5f6368] dark:text-slate-400 truncate mt-0.5">
                                                              {f.subtext}
                                                          </p>
                                                      </div>
                                                  </div>

                                                  <button
                                                      type="button"
                                                      onClick={(e) => {
                                                          e.stopPropagation();
                                                          handleFolderContextMenu(f, e);
                                                      }}
                                                      className={`folder-menu-trigger p-1 rounded-full hover:bg-gray-200/60 dark:hover:bg-slate-700 transition shrink-0 ml-0.5 cursor-pointer ${
                                                          folderContextMenu?.folder.id === f.id
                                                              ? 'bg-gray-200 dark:bg-slate-700 text-gray-900 dark:text-white'
                                                              : 'text-gray-400 hover:text-gray-700 dark:hover:text-slate-200'
                                                      }`}
                                                      title="Tùy chọn khác"
                                                  >
                                                      <MoreVertical className="w-3.5 h-3.5 pointer-events-none" />
                                                  </button>
                                              </div>
                                          );
                                      })}
                                </div>
                            )}
                        </div>

                        {/* SECTION 2: TỆP ĐỀ XUẤT */}
                        <div>
                            <div className="flex items-center justify-between mb-2">
                            <button
                                type="button"
                                onClick={() => setFilesCollapsed(!filesCollapsed)}
                                className="flex items-center gap-1 text-[13px] font-medium text-[#1f1f1f] dark:text-slate-200 hover:text-gray-900 dark:hover:text-slate-100 transition cursor-pointer select-none"
                            >
                                {filesCollapsed ? (
                                    <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                                ) : (
                                    <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
                                )}
                                <span>Tệp đề xuất</span>
                            </button>

                            {/* View Switcher: List vs Grid - Pill shape */}
                            <div className="flex items-center border border-gray-300 dark:border-slate-700 rounded-full p-0.5 bg-white dark:bg-slate-900 shadow-2xs h-6">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('list')}
                                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] transition cursor-pointer ${
                                        viewMode === 'list'
                                            ? 'bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff] font-medium'
                                            : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                                    }`}
                                    title="Chế độ danh sách"
                                >
                                    {viewMode === 'list' && <Check className="w-3 h-3 stroke-[2.5]" />}
                                    <List className="w-3 h-3" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('grid')}
                                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] transition cursor-pointer ${
                                        viewMode === 'grid'
                                            ? 'bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff] font-medium'
                                            : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                                    }`}
                                    title="Chế độ lưới"
                                >
                                    {viewMode === 'grid' && <Check className="w-3 h-3 stroke-[2.5]" />}
                                    <LayoutGrid className="w-3 h-3" />
                                </button>
                            </div>
                        </div>

                        {!filesCollapsed && (
                            <>
                                {loading ? (
                                    /* Loading Skeletons */
                                    <div className="divide-y divide-gray-100 dark:divide-slate-800">
                                        {[1, 2, 3, 4, 5, 6].map((i) => (
                                            <div key={i} className="py-2.5 flex items-center justify-between animate-pulse">
                                                <div className="flex items-center gap-2.5 w-1/3">
                                                    <div className="w-4 h-4 rounded bg-gray-200 dark:bg-slate-800" />
                                                    <div className="h-3.5 bg-gray-200 dark:bg-slate-800 rounded w-48" />
                                                </div>
                                                <div className="h-3 bg-gray-100 dark:bg-slate-800/60 rounded w-36" />
                                                <div className="h-3 bg-gray-100 dark:bg-slate-800/60 rounded w-28" />
                                                <div className="h-3 bg-gray-100 dark:bg-slate-800/60 rounded w-24" />
                                            </div>
                                        ))}
                                    </div>
                                ) : filteredFiles.length === 0 ? (
                                    <div className="py-10 text-center text-gray-500 text-xs">
                                        Không tìm thấy tệp đề xuất nào.
                                    </div>
                                ) : viewMode === 'list' ? (
                                    /* TABLE LIST VIEW (Exact match to Google Drive screenshot) */
                                    <div className="w-full">
                                        <table className="w-full table-fixed text-left border-collapse">
                                            <thead>
                                                <tr className="border-b border-gray-200/80 dark:border-slate-800 text-[11.5px] font-medium text-[#444746] dark:text-slate-400 select-none h-9">
                                                    <th className="py-2 px-3 w-[34%] min-w-0">Tên</th>
                                                    <th className="py-2 px-3 w-[24%] min-w-0">Lý do tài liệu được đề xuất</th>
                                                    <th className="py-2 px-3 w-[16%] min-w-0">Chủ sở hữu</th>
                                                    <th className="py-2 px-3 w-[14%] min-w-0">Vị trí</th>
                                                    <th className="py-2 pr-3 w-[12%] text-right"></th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100/80 dark:divide-slate-800/60 text-[12.5px]">
                                                {filteredFiles.map((file) => {
                                                    const config = getFileTypeConfig(file.fileType);
                                                    const Icon = config.icon;
                                                    const avatarClass = getAvatarColor(file.owner);
                                                    const isSelected = selectedFileIds.includes(file.id.toString());
                                                    const canMove = true;

                                                    return (
                                                        <tr
                                                            key={file.id}
                                                            draggable={canMove}
                                                            onDragStart={(e) => {
                                                                if (!canMove) {
                                                                    e.preventDefault();
                                                                    return;
                                                                }
                                                                handleFileDragStart(file, e);
                                                            }}
                                                            onClick={(e) => handleFileRowClick(file.id, e)}
                                                            onContextMenu={(e) => handleContextMenu(file, e)}
                                                            onDoubleClick={() => handleFileDoubleClick(file)}
                                                            className={`group transition-colors select-none ${canMove ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} h-11 ${
                                                                isSelected
                                                                    ? 'bg-[#c2e7ff] dark:bg-[#004a77] text-[#001d35] dark:text-[#c2e7ff] font-medium'
                                                                    : 'hover:bg-[#f0f4f9] dark:hover:bg-slate-800/50 text-[#1f1f1f] dark:text-slate-200'
                                                            }`}
                                                        >
                                                            {/* 1. Tên Column */}
                                                            <td className="py-2 px-3">
                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                    <div
                                                                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${config.bgColor} ${config.color}`}
                                                                    >
                                                                        <Icon className="w-3 h-3" />
                                                                    </div>
                                                                    <span
                                                                        className="font-normal text-[#1f1f1f] dark:text-slate-100 truncate text-[12.5px]"
                                                                        title={file.name}
                                                                    >
                                                                        {file.name}
                                                                    </span>
                                                                    {file.locationType === 'shared' && (
                                                                        <span
                                                                            title={`Được chia sẻ bởi ${file.owner}`}
                                                                            className="text-gray-400 shrink-0 ml-0.5"
                                                                        >
                                                                            <Users className="w-3 h-3" />
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>

                                                            {/* 2. Lý do tài liệu được đề xuất Column */}
                                                            <td className="py-2 px-3 text-[#444746] dark:text-slate-400 font-normal">
                                                                <span className="truncate block text-[11.5px]">
                                                                    {file.reasonSuggested}
                                                                </span>
                                                            </td>

                                                            {/* 3. Chủ sở hữu Column */}
                                                            <td className="py-2 px-3 text-[#444746] dark:text-slate-400 font-normal">
                                                                <div className="flex items-center gap-1.5 min-w-0">
                                                                    <UserAvatar
                                                                        name={file.uploadedByName || file.owner}
                                                                        email={file.uploadedByEmail}
                                                                        avatarUrl={file.uploadedByAvatarUrl || file.avatarUrl}
                                                                        isCurrentUser={file.isMe}
                                                                        size="sm"
                                                                    />
                                                                    <span className="truncate text-[11.5px]">
                                                                        {file.owner}
                                                                    </span>
                                                                </div>
                                                            </td>

                                                            {/* 4. Vị trí Column */}
                                                            <td className="py-2 px-3 text-[#444746] dark:text-slate-400 font-normal">
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        if (file.folderId != null) {
                                                                            router.push(`/files?folderId=${file.folderId}`);
                                                                        } else {
                                                                            router.push('/files');
                                                                        }
                                                                    }}
                                                                    className="flex items-center gap-1.5 truncate max-w-full text-[11.5px] hover:text-[#0b57d0] dark:hover:text-blue-400 hover:underline transition cursor-pointer"
                                                                    title={`Mở thư mục: ${file.location}`}
                                                                >
                                                                    {file.location === 'Drive' || file.location === 'Kho dữ liệu' ? (
                                                                        <div className="w-3.5 h-3.5 rounded border border-gray-400/80 dark:border-slate-500 flex items-center justify-center text-[7px] font-bold text-gray-600 dark:text-slate-300 shrink-0">
                                                                            ▲
                                                                        </div>
                                                                    ) : (
                                                                        <Folder className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400 fill-[#444746]/20 shrink-0" />
                                                                    )}
                                                                    <span className="truncate">{file.location}</span>
                                                                </button>
                                                            </td>

                                                            {/* 5. Menu Action Column */}
                                                            <td className="py-2 pr-3 text-right">
                                                                <div className="flex items-center justify-end gap-0.5">
                                                                    {/* Quick action buttons - shown on hover or when row is selected */}
                                                                    <div className={`items-center gap-0.5 transition-opacity ${isSelected ? 'flex' : 'hidden group-hover:flex'}`}>
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                setSelectedFileIds([file.id.toString()]);
                                                                                handleShareSelected(file);
                                                                            }}
                                                                            className="p-1 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-slate-100 hover:bg-gray-200/70 dark:hover:bg-slate-700 transition cursor-pointer"
                                                                            title="Chia sẻ"
                                                                        >
                                                                            <UserPlus className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                handleDownloadSingleFile(file.id, file.name);
                                                                            }}
                                                                            className="p-1 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-slate-100 hover:bg-gray-200/70 dark:hover:bg-slate-700 transition cursor-pointer"
                                                                            title="Tải xuống"
                                                                        >
                                                                            <Download className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                handleStartRename(file);
                                                                            }}
                                                                            className="p-1 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-slate-100 hover:bg-gray-200/70 dark:hover:bg-slate-700 transition cursor-pointer"
                                                                            title="Đổi tên"
                                                                        >
                                                                            <Edit3 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => handleToggleStar(file.id, e)}
                                                                            className="p-1 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-slate-100 hover:bg-gray-200/70 dark:hover:bg-slate-700 transition cursor-pointer"
                                                                            title={starredFileIdSet.has(file.id.toString()) ? 'Bỏ gắn dấu sao' : 'Gắn dấu sao'}
                                                                        >
                                                                            <Star
                                                                                className={`w-3.5 h-3.5 transition-colors ${
                                                                                    starredFileIdSet.has(file.id.toString())
                                                                                        ? 'text-amber-500 fill-amber-400'
                                                                                        : 'text-gray-500 hover:text-amber-500'
                                                                                }`}
                                                                            />
                                                                        </button>
                                                                    </div>

                                                                    {/* 3 dots icon - ALWAYS VISIBLE for every row */}
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleContextMenu(file, e);
                                                                        }}
                                                                        className={`menu-trigger-btn p-1 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-slate-100 hover:bg-gray-200/70 dark:hover:bg-slate-700 transition cursor-pointer shrink-0 ${
                                                                            contextMenu?.file.id === file.id ? 'bg-gray-200 dark:bg-slate-700 text-gray-900 dark:text-white' : ''
                                                                        }`}
                                                                        title="Tùy chọn khác"
                                                                    >
                                                                        <MoreVertical className="w-3.5 h-3.5 pointer-events-none" />
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    /* GRID VIEW WITH MINIATURE PREVIEWS */
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3.5">
                                        {filteredFiles.map((file) => {
                                            const config = getFileTypeConfig(file.fileType);
                                            const Icon = config.icon;
                                            const avatarClass = getAvatarColor(file.owner);
                                            const isSelected = selectedFileIdSet.has(file.id.toString());

                                            return (
                                                <div
                                                    key={file.id}
                                                    draggable
                                                    onDragStart={(e) => handleFileDragStart(file, e)}
                                                    onClick={(e) => handleFileRowClick(file.id, e)}
                                                    onContextMenu={(e) => handleContextMenu(file, e)}
                                                    onDoubleClick={() => handleFileDoubleClick(file)}
                                                    className={`rounded-2xl p-3 flex flex-col justify-between transition-all duration-150 group relative shadow-2xs cursor-grab active:cursor-grabbing select-none ${
                                                        isSelected
                                                            ? 'bg-[#c2e7ff] hover:bg-[#b5def7] dark:bg-blue-950/70 border-2 border-blue-500 shadow-xs'
                                                            : 'bg-[#f0f4f9] hover:bg-[#e6edf7] dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-transparent hover:border-gray-200/90 dark:hover:border-slate-700/80'
                                                    }`}
                                                >
                                                    <div>
                                                         {/* Top Row: Icon + Title + Menu */}
                                                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                                                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                                <div
                                                                    className={`w-5 h-5 rounded flex items-center justify-center shrink-0 ${config.bgColor} ${config.color}`}
                                                                >
                                                                    <Icon className="w-3.5 h-3.5" />
                                                                </div>
                                                                <span
                                                                    className="text-xs font-medium text-gray-800 dark:text-slate-100 truncate cursor-pointer hover:underline"
                                                                    title={file.name}
                                                                >
                                                                    {file.name}
                                                                </span>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleContextMenu(file, e);
                                                                }}
                                                                className={`menu-trigger-btn p-1 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-slate-200 hover:bg-gray-200/60 dark:hover:bg-slate-700 transition cursor-pointer shrink-0 ${
                                                                    contextMenu?.file.id === file.id ? 'bg-gray-200 dark:bg-slate-700 text-gray-900 dark:text-white' : ''
                                                                }`}
                                                                title="Tùy chọn khác"
                                                            >
                                                                <MoreVertical className="w-3.5 h-3.5 pointer-events-none" />
                                                            </button>
                                                        </div>

                                                        {/* Preview Thumbnail Box (Snapshot preview) */}
                                                        <div
                                                            className="w-full h-32 my-2 rounded-lg bg-white dark:bg-slate-950 border border-gray-200/80 dark:border-slate-800 overflow-hidden cursor-pointer shadow-2xs hover:shadow-xs transition relative"
                                                        >
                                                            <FileThumbnailPreview id={file.id} name={file.name} fileType={file.fileType} />
                                                        </div>
                                                    </div>

                                                    {/* Bottom Metadata: Exactly like Google Drive (Avatar + Bạn đã mở • ...) */}
                                                    <div className="mt-1">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <div
                                                                className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[9px] shrink-0 shadow-2xs ${avatarClass}`}
                                                            >
                                                                {file.ownerAvatar}
                                                            </div>
                                                            <span
                                                                className="text-[11px] text-gray-600 dark:text-slate-300 truncate"
                                                                title={file.reasonSuggested}
                                                            >
                                                                {file.reasonSuggested}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </>
                        )}
                        </div>
                    </div>
                </div>

                {/* 5. Right Details / Slide-out Drawer (Matching Google Drive & media_1791054965760.png / media_1791055004477.png) */}
                {showInfoPanel && (
                    <div className="w-[320px] bg-white dark:bg-[#1E1F20] border-l border-[#E0E2E0]/70 dark:border-slate-800 flex flex-col shrink-0 h-full shadow-none z-20 overflow-hidden animate-in slide-in-from-right-4 duration-200">
                        {/* Drawer Header */}
                        <div className="px-4 py-3 border-b border-[#E0E2E0]/70 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                {activeDetailFolder ? (
                                    <div className="w-5 h-5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center shrink-0">
                                        <Folder className="w-3.5 h-3.5 fill-blue-600/30" />
                                    </div>
                                ) : effectiveDetailFile ? (
                                    (() => {
                                        const ext = effectiveDetailFile.fileType || effectiveDetailFile.name.split('.').pop() || '';
                                        const config = getFileTypeConfig(ext);
                                        const IconComponent = config.icon;
                                        return (
                                            <div className={`w-5 h-5 rounded flex items-center justify-center shrink-0 ${config.bgColor} ${config.color}`}>
                                                <IconComponent className="w-3.5 h-3.5" />
                                            </div>
                                        );
                                    })()
                                ) : (
                                    <div className="w-5 h-5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center shrink-0">
                                        <Folder className="w-3.5 h-3.5 fill-blue-600/30" />
                                    </div>
                                )}
                                <h3
                                    className="text-[13px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] truncate"
                                    title={activeDetailFolder ? activeDetailFolder.name : (effectiveDetailFile ? effectiveDetailFile.name : 'Kho dữ liệu')}
                                >
                                    {activeDetailFolder ? activeDetailFolder.name : (effectiveDetailFile ? effectiveDetailFile.name : 'Kho dữ liệu')}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowInfoPanel(false)}
                                className="p-1 rounded-full text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
                                title="Đóng bảng chi tiết"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Navigation Tabs: Chi tiết (Details) | Hoạt động (Activity) */}
                        <div className="flex items-center border-b border-[#E0E2E0]/70 dark:border-slate-800 px-4 text-[13px] shrink-0">
                            <button
                                type="button"
                                onClick={() => setDetailActiveTab('details')}
                                className={`py-2 px-3 border-b-2 font-medium transition cursor-pointer ${
                                    detailActiveTab === 'details'
                                        ? 'border-[#0B57D0] text-[#0B57D0] dark:text-[#7CBBF3] dark:border-[#7CBBF3]'
                                        : 'border-transparent text-[#444746] hover:text-[#1F1F1F] dark:text-[#C4C7C5] dark:hover:text-white'
                                }`}
                            >
                                Chi tiết
                            </button>
                            <button
                                type="button"
                                onClick={() => setDetailActiveTab('activity')}
                                className={`py-2 px-3 border-b-2 font-medium transition cursor-pointer ${
                                    detailActiveTab === 'activity'
                                        ? 'border-[#0B57D0] text-[#0B57D0] dark:text-[#7CBBF3] dark:border-[#7CBBF3]'
                                        : 'border-transparent text-[#444746] hover:text-[#1F1F1F] dark:text-[#C4C7C5] dark:hover:text-white'
                                }`}
                            >
                                Hoạt động
                            </button>
                        </div>

                        {/* Drawer Content - Scrollable independently without affecting page */}
                        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 text-xs scrollbar-thin">
                            {detailActiveTab === 'details' ? (
                                activeDetailFolder ? (
                                    (() => {
                                        const hasPersonalOwner = Boolean(activeDetailFolder.ownerId != null || activeDetailFolder.ownerName || activeDetailFolder.ownerEmail);
                                        const isFolderOwner = Boolean(
                                            hasPersonalOwner && (
                                                (currentUser.id && activeDetailFolder.ownerId != null && String(activeDetailFolder.ownerId) === currentUser.id) ||
                                                isCurrentUser(activeDetailFolder.ownerEmail) ||
                                                isCurrentUser(activeDetailFolder.ownerName)
                                            )
                                        );
                                        const fOwnerName = !hasPersonalOwner
                                            ? 'Trưởng bộ phận'
                                            : isFolderOwner
                                                ? 'tôi'
                                                : (activeDetailFolder.ownerName || 'Chủ sở hữu');
                                        const activeFolderPerms = folderDetailPermissions.filter((p) => p.level !== 'DENY');
                                        const fSharedDepts = activeFolderPerms.filter((p) => p.subjectType === 'DEPARTMENT');
                                        const fSharedUsers = activeFolderPerms.filter((p) => p.subjectType === 'USER');

                                        return (
                                            <>
                                                <div
                                                    onClick={() => router.push(`/files?folderId=${activeDetailFolder.id}&folderName=${encodeURIComponent(activeDetailFolder.name)}`)}
                                                    className="w-full h-28 rounded-xl border border-gray-200 dark:border-slate-800 bg-[#F0F4F9]/70 dark:bg-slate-800/40 flex flex-col items-center justify-center gap-1.5 text-blue-600 cursor-pointer hover:bg-[#e4ebf5] dark:hover:bg-slate-800 transition"
                                                    title="Nhấp để mở thư mục"
                                                >
                                                    <Folder className="w-9 h-9 fill-blue-500/20" />
                                                    <span className="font-medium text-[12.5px] text-gray-800 dark:text-slate-100 truncate max-w-[240px]">
                                                        {activeDetailFolder.name}
                                                    </span>
                                                </div>

                                                <div className="space-y-1.5 pt-0.5">
                                                    <h4 className="text-[12.5px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                                                        Người có quyền truy cập
                                                    </h4>
                                                    <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                                                        {hasPersonalOwner && (
                                                            <UserAvatar
                                                                name={fOwnerName}
                                                                email={activeDetailFolder.ownerEmail}
                                                                avatarUrl={(activeDetailFolder as any).ownerAvatarUrl}
                                                                isCurrentUser={isFolderOwner}
                                                                size="md"
                                                                title={`${fOwnerName} (Chủ sở hữu)`}
                                                            />
                                                        )}
                                                        {fSharedDepts.map((d) => (
                                                            <div
                                                                key={`f-dept-${d.id}-${d.subjectId}`}
                                                                className="h-6 px-2 rounded-full bg-[#EDF2FA] dark:bg-blue-950/50 text-[#0B57D0] dark:text-blue-300 flex items-center gap-1 text-[11px] font-medium shrink-0 border border-blue-200/60 dark:border-blue-800/60"
                                                                title={`Phòng ban: ${d.subjectName} (${d.level === 'EDITOR' ? 'Chỉnh sửa' : 'Xem'}${d.inherited ? ` - Kế thừa từ ${d.inheritedFromName || 'thư mục cha'}` : ''})`}
                                                            >
                                                                <Building2 className="w-3 h-3 shrink-0" />
                                                                <span className="truncate max-w-[80px]">{d.subjectName}</span>
                                                            </div>
                                                        ))}
                                                        {fSharedUsers.map((u) => (
                                                            <UserAvatar
                                                                key={`f-user-${u.id}-${u.subjectId}`}
                                                                name={u.subjectName}
                                                                email={u.subjectDetail}
                                                                avatarUrl={u.subjectAvatarUrl}
                                                                size="md"
                                                                title={`${u.subjectName} (${u.level === 'EDITOR' ? 'Chỉnh sửa' : 'Xem'}${u.inherited ? ` - Kế thừa từ ${u.inheritedFromName || 'thư mục cha'}` : ''})`}
                                                            />
                                                        ))}
                                                    </div>
                                                    <p className="text-[11.5px] text-[#444746] dark:text-[#C4C7C5] leading-normal pt-0.5">
                                                        {!hasPersonalOwner
                                                            ? (activeFolderPerms.length > 0
                                                                ? `Thư mục bộ phận (mặc định Trưởng bộ phận quản lý). Đã chia sẻ với ${fSharedDepts.length ? `${fSharedDepts.length} phòng ban` : ''}${fSharedDepts.length && fSharedUsers.length ? ', ' : ''}${fSharedUsers.length ? `${fSharedUsers.length} người dùng` : ''}.`
                                                                : 'Thư mục bộ phận (mặc định Trưởng bộ phận quản lý).')
                                                            : (activeFolderPerms.length > 0
                                                                ? `Do ${fOwnerName} sở hữu. Đã chia sẻ với ${fSharedDepts.length ? `${fSharedDepts.length} phòng ban` : ''}${fSharedDepts.length && fSharedUsers.length ? ', ' : ''}${fSharedUsers.length ? `${fSharedUsers.length} người dùng` : ''}.`
                                                                : `Do ${fOwnerName} sở hữu.`)}
                                                    </p>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setShareTarget({
                                                                isOpen: true,
                                                                folderId: activeDetailFolder.id,
                                                                folderName: activeDetailFolder.name,
                                                            });
                                                        }}
                                                        className="mt-1 inline-flex items-center justify-center px-3.5 py-1.5 rounded-full border border-[#747775]/60 dark:border-slate-600 text-[12px] font-medium text-[#0B57D0] dark:text-[#7CBBF3] hover:bg-[#0B57D0]/5 dark:hover:bg-blue-900/20 transition cursor-pointer"
                                                    >
                                                        Quản lý quyền truy cập
                                                    </button>
                                                </div>

                                                <div className="border-t border-[#E0E2E0]/70 dark:border-slate-800 my-1" />

                                                <div className="space-y-3">
                                                    <h4 className="text-[12.5px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                                                        Thông tin chi tiết về thư mục
                                                    </h4>
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Loại</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">Thư mục</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Địa điểm</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            {activeDetailFolder.subtext || 'Kho dữ liệu'}
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Chủ sở hữu</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            {fOwnerName}
                                                        </p>
                                                    </div>
                                                    {activeDetailFolder.createdAt && (
                                                        <div>
                                                            <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Ngày tạo</p>
                                                            <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                                {formatGoogleDriveDetailDate(activeDetailFolder.createdAt)}
                                                            </p>
                                                        </div>
                                                    )}
                                                </div>
                                            </>
                                        );
                                    })()
                                ) : (
                                <>
                                    {/* 1. Miniature Document Thumbnail Preview */}
                                    {effectiveDetailFile ? (
                                        <div
                                            onClick={() => router.push('/files')}
                                            className="w-full h-36 rounded-xl border border-gray-200 dark:border-slate-800 overflow-hidden relative bg-white dark:bg-slate-950 cursor-pointer shadow-none hover:shadow-xs transition group"
                                            title="Nhấp để chuyển sang danh sách tệp"
                                        >
                                            <FileThumbnailPreview
                                                id={effectiveDetailFile.id}
                                                name={effectiveDetailFile.name}
                                                fileType={effectiveDetailFile.fileType}
                                            />
                                        </div>
                                    ) : (
                                        <div className="w-full h-24 rounded-xl border border-gray-200 dark:border-slate-800 bg-[#F0F4F9]/60 dark:bg-slate-800/40 flex items-center justify-center gap-2 text-blue-600">
                                            <Folder className="w-6 h-6 fill-blue-500/20" />
                                            <span className="font-medium text-[12.5px]">Kho lưu trữ rikai</span>
                                        </div>
                                    )}

                                    {/* 2. Người có quyền truy cập (Who has access - theo dữ liệu thật từ DB) */}
                                    {(() => {
                                        const isEffectiveOwner = !!(
                                            (currentUser?.email && effectiveDetailFile?.uploadedByEmail && currentUser.email.toLowerCase() === effectiveDetailFile.uploadedByEmail.toLowerCase()) ||
                                            (currentUser?.name && (
                                                effectiveDetailFile?.owner?.toLowerCase() === currentUser.name.toLowerCase() ||
                                                effectiveDetailFile?.uploadedByName?.toLowerCase() === currentUser.name.toLowerCase()
                                            ))
                                        );

                                        const ownerName = isEffectiveOwner ? 'tôi' : (effectiveDetailFile?.uploadedByName || effectiveDetailFile?.owner || 'Chủ sở hữu');
                                        const visibility = effectiveDetailFile?.visibility || 'INHERIT';

                                        // Danh sách các phòng ban và user được cấp quyền từ DB (loại bỏ DENY)
                                        const activePerms = detailPermissions.filter((p) => p.level !== 'DENY');
                                        const sharedDepts = activePerms.filter((p) => p.subjectType === 'DEPARTMENT');
                                        const sharedUsers = activePerms.filter((p) => p.subjectType === 'USER');

                                        // Tạo câu mô tả quyền truy cập thực tế theo chuẩn Google Drive & DB
                                        let accessDescription = '';
                                        if (visibility === 'COMPANY') {
                                            accessDescription = isEffectiveOwner
                                                ? 'Do bạn sở hữu. Bất kỳ ai trong nội bộ công ty đều có thể truy cập.'
                                                : `Do ${ownerName} sở hữu. Toàn bộ nhân viên công ty có quyền xem.`;
                                        } else if (visibility === 'PRIVATE') {
                                            accessDescription = isEffectiveOwner
                                                ? 'Do bạn sở hữu. Chỉ mình bạn có quyền truy cập (Riêng tư).'
                                                : `Do ${ownerName} sở hữu. Được đặt ở chế độ riêng tư.`;
                                        } else if (visibility === 'RESTRICTED') {
                                            if (sharedDepts.length > 0 || sharedUsers.length > 0) {
                                                const parts = [];
                                                if (sharedDepts.length > 0) parts.push(`${sharedDepts.length} phòng ban`);
                                                if (sharedUsers.length > 0) parts.push(`${sharedUsers.length} người dùng`);
                                                accessDescription = `Do ${isEffectiveOwner ? 'bạn' : ownerName} sở hữu. Đã chia sẻ với ${parts.join(', ')}.`;
                                            } else {
                                                accessDescription = `Do ${isEffectiveOwner ? 'bạn' : ownerName} sở hữu. Chỉ những người và nhóm được cấp quyền mới có thể xem.`;
                                            }
                                        } else {
                                            // INHERIT (mặc định)
                                            if (effectiveDetailFile?.folderName) {
                                                accessDescription = `Do ${isEffectiveOwner ? 'bạn' : ownerName} sở hữu. Quyền truy cập được kế thừa từ thư mục "${effectiveDetailFile.folderName}".`;
                                            } else {
                                                accessDescription = `Do ${isEffectiveOwner ? 'bạn' : ownerName} sở hữu. Được bảo vệ trong Drive của bạn.`;
                                            }
                                        }

                                        return (
                                            <div className="space-y-1.5 pt-0.5">
                                                <h4 className="text-[12.5px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                                                    Người có quyền truy cập
                                                </h4>

                                                <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                                                    {/* Owner avatar */}
                                                    <UserAvatar
                                                        name={ownerName}
                                                        email={effectiveDetailFile?.uploadedByEmail}
                                                        avatarUrl={(effectiveDetailFile as any)?.uploadedByAvatarUrl || (effectiveDetailFile as any)?.avatarUrl}
                                                        isCurrentUser={isEffectiveOwner}
                                                        size="md"
                                                        title={`${ownerName} (Chủ sở hữu)`}
                                                    />

                                                    {/* Biểu tượng Toàn công ty nếu visibility là COMPANY */}
                                                    {visibility === 'COMPANY' && (
                                                        <div
                                                            className="w-6 h-6 rounded-full bg-[#E8DEF8] dark:bg-purple-950/60 text-[#1D192B] dark:text-purple-300 flex items-center justify-center text-[10px] font-medium shrink-0 shadow-2xs"
                                                            title="Toàn bộ nhân viên công ty"
                                                        >
                                                            <Building2 className="w-3.5 h-3.5" />
                                                        </div>
                                                    )}

                                                    {/* Danh sách phòng ban được chia sẻ (từ DB) */}
                                                    {sharedDepts.map((d) => (
                                                        <div
                                                            key={`dept-${d.id}-${d.subjectId}`}
                                                            className="h-6 px-2 rounded-full bg-[#EDF2FA] dark:bg-blue-950/50 text-[#0B57D0] dark:text-blue-300 flex items-center gap-1 text-[11px] font-medium shrink-0 border border-blue-200/60 dark:border-blue-800/60"
                                                            title={`Phòng ban: ${d.subjectName} (${d.level === 'EDITOR' ? 'Chỉnh sửa' : 'Xem'}${d.inherited ? ` - Kế thừa từ ${d.inheritedFromName || 'thư mục'}` : ''})`}
                                                        >
                                                            <Building2 className="w-3 h-3 shrink-0" />
                                                            <span className="truncate max-w-[80px]">{d.subjectName}</span>
                                                        </div>
                                                    ))}

                                                    {/* Danh sách user được chia sẻ (từ DB) */}
                                                    {sharedUsers.map((u) => (
                                                        <UserAvatar
                                                            key={`user-${u.id}-${u.subjectId}`}
                                                            name={u.subjectName}
                                                            email={u.subjectDetail}
                                                            avatarUrl={u.subjectAvatarUrl}
                                                            size="md"
                                                            title={`${u.subjectName} (${u.level === 'EDITOR' ? 'Chỉnh sửa' : 'Xem'}${u.inherited ? ` - Kế thừa từ ${u.inheritedFromName || 'thư mục'}` : ''})`}
                                                        />
                                                    ))}
                                                </div>

                                                <p className="text-[11.5px] text-[#444746] dark:text-[#C4C7C5] leading-normal pt-0.5">
                                                    {accessDescription}
                                                </p>

                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (effectiveDetailFile) {
                                                            setShareTarget({
                                                                isOpen: true,
                                                                fileId: effectiveDetailFile.id,
                                                                fileName: effectiveDetailFile.name,
                                                            });
                                                        }
                                                    }}
                                                    className="mt-1 inline-flex items-center justify-center px-3.5 py-1 rounded-full border border-gray-300 dark:border-slate-700 text-[11.5px] font-medium text-[#0B57D0] dark:text-[#7CBBF3] hover:bg-blue-50 dark:hover:bg-slate-800 transition cursor-pointer"
                                                >
                                                    Quản lý quyền truy cập
                                                </button>
                                            </div>
                                        );
                                    })()}

                                    {/* 3. Giới hạn về mức bảo mật (theo DB) */}
                                    {(() => {
                                        const visibility = effectiveDetailFile?.visibility || 'INHERIT';
                                        let securityNote = 'Không có giới hạn nào được áp dụng. Nếu quy định hạn chế được áp dụng thì sẽ xuất hiện tại đây.';
                                        if (visibility === 'PRIVATE') {
                                            securityNote = 'Tài liệu được bảo vệ riêng tư. Chỉ chủ sở hữu mới có quyền truy cập.';
                                        } else if (visibility === 'RESTRICTED') {
                                            securityNote = 'Tài liệu áp dụng quy định hạn chế (ACL) theo danh sách phòng ban và người dùng được cấp quyền cụ thể.';
                                        } else if (visibility === 'COMPANY') {
                                            securityNote = 'Áp dụng quy định truy cập nội bộ toàn công ty.';
                                        } else if (visibility === 'INHERIT') {
                                            securityNote = effectiveDetailFile?.folderName
                                                ? `Áp dụng quy định kế thừa phân quyền từ thư mục "${effectiveDetailFile.folderName}".`
                                                : 'Không có giới hạn riêng. Kế thừa theo cấu hình phân quyền trong Drive của bạn.';
                                        }

                                        return (
                                            <div className="space-y-1.5 pt-0.5">
                                                <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                                                    <Shield className="w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5]" />
                                                    <span>Giới hạn về mức bảo mật</span>
                                                </div>
                                                <div className="bg-[#F0F4F9] dark:bg-slate-800/60 rounded-xl p-3 text-[11px] text-[#444746] dark:text-[#C4C7C5] leading-relaxed">
                                                    {securityNote}
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {/* 4. Thông tin chi tiết về tệp */}
                                    {(() => {
                                        const isEffectiveOwner = effectiveDetailFile?.isMe || effectiveDetailFile?.owner === 'tôi';

                                        return (
                                            <div className="space-y-3 pt-0.5">
                                                <h4 className="text-[12.5px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                                                    Thông tin chi tiết về tệp
                                                </h4>

                                                <div className="space-y-2.5 text-[12px]">
                                                    {/* Loại */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Loại</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5 uppercase">
                                                            {effectiveDetailFile?.fileType || 'PDF'}
                                                        </p>
                                                    </div>

                                                    {/* Kích thước */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Kích thước</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            {effectiveDetailFile?.size || '—'}
                                                        </p>
                                                    </div>

                                                    {/* Bộ nhớ đã dùng */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Bộ nhớ đã dùng</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            {effectiveDetailFile?.size || '0 KB'}
                                                        </p>
                                                    </div>

                                                    {/* Địa điểm */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Địa điểm</p>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (effectiveDetailFile?.folderId) {
                                                                    router.push(`/files?highlightId=${effectiveDetailFile.id}`);
                                                                } else {
                                                                    router.push('/files');
                                                                }
                                                            }}
                                                            className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-[#747775]/40 bg-white dark:bg-slate-800 text-[11px] font-normal text-[#1F1F1F] dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-700 transition cursor-pointer"
                                                        >
                                                            {effectiveDetailFile?.location === 'Drive' || effectiveDetailFile?.location === 'Kho dữ liệu' ? (
                                                                <div className="w-3.5 h-3.5 rounded border border-gray-400/80 dark:border-slate-500 flex items-center justify-center text-[7px] font-bold text-gray-600 dark:text-slate-300 shrink-0">
                                                                    ▲
                                                                </div>
                                                            ) : (
                                                                <Folder className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400" />
                                                            )}
                                                            <span className="truncate max-w-[180px]">{effectiveDetailFile?.location || 'Drive'}</span>
                                                        </button>
                                                    </div>

                                                    {/* Chủ sở hữu */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Chủ sở hữu</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            {isEffectiveOwner ? 'tôi' : (effectiveDetailFile?.owner || 'tôi')}
                                                        </p>
                                                    </div>

                                                    {/* Lần sửa đổi gần đây nhất */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Lần sửa đổi gần đây nhất</p>
                                                        <div className="flex items-center gap-1 text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            <span>
                                                                {formatGoogleDriveDetailDate(effectiveDetailFile?.updatedAt)} bởi {isEffectiveOwner ? 'tôi' : (effectiveDetailFile?.owner || 'tôi')}
                                                            </span>
                                                            <History className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400 shrink-0" />
                                                        </div>
                                                    </div>

                                                    {/* Đã mở */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Đã mở</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            {(() => {
                                                                const openedAt = effectiveDetailFile?.id ? getFileLastOpened(effectiveDetailFile.id) : null;
                                                                return openedAt
                                                                    ? `${formatGoogleDriveDetailDate(openedAt)}, do tôi thực hiện`
                                                                    : 'Chưa mở gần đây';
                                                            })()}
                                                        </p>
                                                    </div>

                                                    {/* Ngày tạo */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-normal">Ngày tạo</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            {formatGoogleDriveDetailDate(effectiveDetailFile?.createdAt || effectiveDetailFile?.updatedAt)}
                                                        </p>
                                                    </div>

                                                    {/* Mô tả */}
                                                    <div className="pt-0.5 pb-2">
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium mb-1">Mô tả</p>
                                                        <p className="text-[12px] text-[#444746] dark:text-slate-400 italic">
                                                            {effectiveDetailFile?.description || 'Chưa có mô tả'}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </>
                                )
                            ) : (
                                /* ── TAB HOẠT ĐỘNG (GOOGLE DRIVE STANDARD) ── */
                                <FileActivityDrawerTab
                                    file={activeDetailFolder ? null : effectiveDetailFile}
                                    folder={activeDetailFolder}
                                    activityLogs={activityLogs}
                                />
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* FLOATING CONTEXT MENU (Exact match to media_1791044578283.png) */}
            {contextMenu && (
                <div
                    className="fixed z-50 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-xl py-1.5 w-72 text-[12.5px] context-menu-container animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200"
                    style={{ left: contextMenu.x, top: contextMenu.y }}
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* 1. Mở bằng > */}
                    <div
                        className="relative"
                        onMouseEnter={() => setShowOpenWithSubmenu(true)}
                        onMouseLeave={() => setShowOpenWithSubmenu(false)}
                    >
                        <button
                            type="button"
                            onClick={() => setShowOpenWithSubmenu((prev) => !prev)}
                            className="w-full px-3.5 py-1.5 flex items-center justify-between hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                            <div className="flex items-center gap-2.5">
                                <ExternalLink className="w-4 h-4 text-gray-500" />
                                <span>Mở bằng</span>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
                        </button>

                        {/* Submenu for Mở bằng */}
                        {showOpenWithSubmenu && (
                            <div
                                className={`absolute top-0 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-2xl py-1.5 w-64 z-50 text-[12.5px] animate-in fade-in zoom-in-95 duration-75 text-gray-800 dark:text-slate-200 before:content-[''] before:absolute before:top-0 before:bottom-0 before:w-4 ${
                                    contextMenu.x + 288 + 250 > (typeof window !== 'undefined' ? window.innerWidth : 1200)
                                        ? 'right-full mr-1.5 before:-right-4'
                                        : 'left-full ml-1.5 before:-left-4'
                                }`}
                            >
                                {/* 1. Google Tài liệu */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        handleOpenInGoogleDocs(contextMenu.file);
                                        setContextMenu(null);
                                        setShowOpenWithSubmenu(false);
                                    }}
                                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                                >
                                    <div className="flex items-center gap-2.5">
                                        <FileText className="w-4 h-4 text-[#0b57d0] dark:text-blue-400" />
                                        <span>Google Tài liệu</span>
                                    </div>
                                    <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
                                </button>

                                {/* 2. ONLYOFFICE Editor */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        recordFileOpened(contextMenu.file.id);
                                        fileManagementService.markFileOpened(contextMenu.file.id).catch(() => {});
                                        setOnlyOfficeModalFile(contextMenu.file);
                                        setContextMenu(null);
                                        setShowOpenWithSubmenu(false);
                                    }}
                                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                                >
                                    <div className="flex items-center gap-2.5">
                                        <FileText className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                                        <span>ONLYOFFICE Editor</span>
                                    </div>
                                    <span className="text-[10px] text-gray-400 font-medium">Trực tuyến</span>
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="my-1 border-t border-gray-100 dark:border-slate-800" />

                    {/* 2. Tải xuống */}
                    <button
                        type="button"
                        onClick={() => {
                            if (selectedFileIds.length > 1) {
                                handleDownloadSelected();
                            } else {
                                handleDownloadSingleFile(contextMenu.file.id, contextMenu.file.name);
                                setContextMenu(null);
                            }
                        }}
                        className="w-full px-3.5 py-1.5 flex items-center gap-2.5 text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                        <Download className="w-4 h-4 text-gray-500" />
                        <span>Tải xuống</span>
                    </button>

                    {/* 3. Đổi tên */}
                    <button
                        type="button"
                        disabled={selectedFileIds.length > 1}
                        onClick={() => handleStartRename(contextMenu.file)}
                        className={`w-full px-3.5 py-1.5 flex items-center justify-between transition ${
                            selectedFileIds.length > 1
                                ? 'opacity-40 text-gray-400 dark:text-gray-500 cursor-not-allowed select-none'
                                : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 cursor-pointer'
                        }`}
                        title={selectedFileIds.length > 1 ? 'Không thể đổi tên cùng lúc nhiều tệp' : 'Đổi tên'}
                    >
                        <div className="flex items-center gap-2.5">
                            <Edit3 className="w-4 h-4 text-gray-500" />
                            <span>Đổi tên</span>
                        </div>
                    </button>

                    {/* 4. Tạo bản sao */}
                    <button
                        type="button"
                        onClick={() => handleCopyFile(contextMenu.file)}
                        className="w-full px-3.5 py-1.5 flex items-center justify-between text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                        <div className="flex items-center gap-2.5">
                            <Copy className="w-4 h-4 text-gray-500" />
                            <span>Tạo bản sao</span>
                        </div>
                    </button>

                    <div className="my-1 border-t border-gray-100 dark:border-slate-800" />

                    {/* Hỏi Gemini */}
                    <button
                        type="button"
                        onClick={() => {
                            router.push(
                                `/ai?fileId=${contextMenu.file.id}&fileName=${encodeURIComponent(
                                    contextMenu.file.name
                                )}`
                            );
                            setContextMenu(null);
                        }}
                        className="w-full px-3.5 py-1.5 flex items-center justify-between text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                        <div className="flex items-center gap-2.5">
                            <Sparkles className="w-4 h-4 text-[#1a73e8] dark:text-blue-400 fill-[#1a73e8]/20" />
                            <span>Hỏi Gemini</span>
                        </div>
                    </button>

                    {/* 5.1 Bóc tách dữ liệu AI */}
                    <button
                        type="button"
                        onClick={() => {
                            setExtractModalFile(contextMenu.file);
                            setContextMenu(null);
                        }}
                        className="w-full px-3.5 py-1.5 flex items-center justify-between text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                        <div className="flex items-center gap-2.5">
                            <FileSpreadsheet className="w-4 h-4 text-gray-500 dark:text-slate-400" />
                            <span>Bóc tách dữ liệu AI</span>
                        </div>
                    </button>

                    <div className="my-1 border-t border-gray-100 dark:border-slate-800" />

                    {/* 6. Chia sẻ > */}
                    <button
                        type="button"
                        onClick={() => handleShareSelected(contextMenu.file)}
                        className="w-full px-3.5 py-1.5 flex items-center justify-between text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                        <div className="flex items-center gap-2.5">
                            <UserPlus className="w-4 h-4 text-gray-500" />
                            <span>Chia sẻ</span>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
                    </button>

                    {/* Gắn / Xóa dấu sao */}
                    <button
                        type="button"
                        onClick={(e) => {
                            handleToggleStar(contextMenu.file.id, e);
                            setContextMenu(null);
                        }}
                        className="w-full px-3.5 py-1.5 flex items-center gap-2.5 text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                        <Star
                            className={`w-4 h-4 ${
                                starredFileIds.includes(contextMenu.file.id.toString())
                                    ? 'text-amber-500 fill-amber-400'
                                    : 'text-gray-500'
                            }`}
                        />
                        <span>
                            {starredFileIds.includes(contextMenu.file.id.toString())
                                ? 'Xóa khỏi mục có gắn dấu sao'
                                : 'Thêm vào mục có gắn dấu sao'}
                        </span>
                    </button>

                    {/* 8. Thông tin về tệp > */}
                    <div
                        className="relative"
                        onMouseEnter={() => setShowFileInfoSubmenu(true)}
                        onMouseLeave={() => setShowFileInfoSubmenu(false)}
                    >
                        <button
                            type="button"
                            onClick={() => setShowFileInfoSubmenu((prev) => !prev)}
                            className="w-full px-3.5 py-1.5 flex items-center justify-between text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                            <div className="flex items-center gap-2.5">
                                <Info className="w-4 h-4 text-gray-500" />
                                <span>Thông tin về tệp</span>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
                        </button>

                        {/* Submenu for Thông tin về tệp (Exact match to Google Drive) */}
                        {showFileInfoSubmenu && (
                            <div
                                className={`absolute top-0 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-2xl py-1.5 w-64 z-50 text-[12.5px] animate-in fade-in zoom-in-95 duration-75 text-gray-800 dark:text-slate-200 before:content-[''] before:absolute before:top-0 before:bottom-0 before:w-4 ${
                                    contextMenu.x + 288 + 250 > (typeof window !== 'undefined' ? window.innerWidth : 1200)
                                        ? 'right-full mr-1.5 before:-right-4'
                                        : 'left-full ml-1.5 before:-left-4'
                                }`}
                            >
                                {/* Thông tin chi tiết */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveDetailFileId(contextMenu.file.id.toString());
                                        setDetailActiveTab('details');
                                        setShowInfoPanel(true);
                                        setContextMenu(null);
                                        setShowFileInfoSubmenu(false);
                                    }}
                                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                                >
                                    <div className="flex items-center gap-2.5">
                                        <Info className="w-4 h-4 text-gray-500" />
                                        <span>Thông tin chi tiết</span>
                                    </div>
                                    <span className="text-[10px] text-gray-400 font-mono tracking-tight">Alt+V rồi đến D</span>
                                </button>

                                {/* Hoạt động */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveDetailFileId(contextMenu.file.id.toString());
                                        setDetailActiveTab('activity');
                                        setShowInfoPanel(true);
                                        setContextMenu(null);
                                        setShowFileInfoSubmenu(false);
                                    }}
                                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                                >
                                    <div className="flex items-center gap-2.5">
                                        <Activity className="w-4 h-4 text-gray-500" />
                                        <span>Hoạt động</span>
                                    </div>
                                    <span className="text-[10px] text-gray-400 font-mono tracking-tight">Alt+V rồi đến A</span>
                                </button>

                                <div className="my-1 border-t border-gray-100 dark:border-slate-800" />

                                {/* Quản lý phiên bản */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setVersionModalFile(contextMenu.file);
                                        setContextMenu(null);
                                        setShowFileInfoSubmenu(false);
                                    }}
                                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                                >
                                    <History className="w-4 h-4 text-gray-500" />
                                    <span>Quản lý phiên bản</span>
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="my-1 border-t border-gray-100 dark:border-slate-800" />

                    {/* 10. Chuyển vào thùng rác */}
                    <button
                        type="button"
                        onClick={() => {
                            if (selectedFileIds.length > 1) {
                                handleRequestDeleteFiles();
                            } else {
                                setDeleteModal({
                                    type: 'files',
                                    title: 'Chuyển vào thùng rác?',
                                    message: `Tệp "${contextMenu.file.name}" sẽ được chuyển vào thùng rác.`,
                                    targetIds: [contextMenu.file.id],
                                });
                                setContextMenu(null);
                            }
                        }}
                        className="w-full px-3.5 py-1.5 flex items-center justify-between text-gray-700 dark:text-slate-200 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 transition cursor-pointer"
                    >
                        <div className="flex items-center gap-2.5">
                            <Trash2 className="w-4 h-4" />
                            <span>Chuyển vào thùng rác</span>
                        </div>
                        <span className="text-[10.5px] text-gray-400 font-mono tracking-tight">Delete</span>
                    </button>
                </div>
            )}

            {/* FLOATING FOLDER CONTEXT MENU (Exact match to media_1791046489059.png) */}
            <FolderActionMenu
                menu={folderContextMenu ? { x: folderContextMenu.x, y: folderContextMenu.y, folder: folderContextMenu.folder } : null}
                onClose={() => setFolderContextMenu(null)}
                onDownloadFolder={handleDownloadFolder}
                onRenameFolder={handleStartRenameFolder}
                onAskGemini={(f) => router.push(`/ai?folderId=${f.id}&folderName=${encodeURIComponent(f.name)}`)}
                onShareFolder={(f) => {
                    setShareTarget({
                        isOpen: true,
                        folderId: f.id,
                        folderName: f.name,
                    });
                }}
                onFolderInfo={(f) => {
                    setActiveDetailFolder(f);
                    setDetailActiveTab('details');
                    setShowInfoPanel(true);
                }}
                onDeleteFolder={handleRequestDeleteFolder}
            />

            
            
            {/* ONLYOFFICE Editor Modal */}
            {/* ONLYOFFICE Editor Modal */}
            {onlyOfficeModalFile && (
                <OnlyOfficeEditorModal
                    file={onlyOfficeModalFile}
                    onClose={() => setOnlyOfficeModalFile(null)}
                    onFileSaved={() => {
                        fetchHomeData(false);
                    }}
                />
            )}

            {extractModalFile && (
                <FileExtractionModal
                    file={extractModalFile}
                    onClose={() => setExtractModalFile(null)}
                />
            )}

            {/* Version Management Modal */}
            {versionModalFile && (
                <VersionManagementModal
                    file={versionModalFile}
                    onClose={() => setVersionModalFile(null)}
                    onVersionUploaded={() => fetchHomeData(false)}
                />
            )}

            {/* RENAME FOLDER MODAL */}
            {renamingFolder && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
                    <div className="bg-white dark:bg-[#1E1F20] rounded-[24px] shadow-[0_4px_24px_rgba(0,0,0,0.16)] border border-[#E0E2E0] dark:border-neutral-800 w-full max-w-[400px] p-6">
                        <h3 className="text-[18px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] mb-4">
                            Đổi tên thư mục
                        </h3>
                        <form onSubmit={handleRenameFolderSubmit}>
                            <input
                                type="text"
                                autoFocus
                                value={renameFolderName}
                                onChange={(e) => setRenameFolderName(e.target.value)}
                                className="w-full px-3.5 py-2.5 text-[13.5px] font-normal bg-transparent border border-[#DADCE0] dark:border-neutral-700 rounded-xl focus:border-[#0B57D0] outline-none text-[#1F1F1F] dark:text-[#E3E3E3] transition"
                                placeholder="Tên thư mục mới..."
                            />
                            <div className="flex items-center justify-end gap-2 mt-5">
                                <button
                                    type="button"
                                    onClick={() => setRenamingFolder(null)}
                                    className="px-4 py-2 text-[13px] font-normal text-[#0B57D0] dark:text-[#A8C7FA] hover:bg-[#EDF2FA] dark:hover:bg-slate-800 rounded-full transition cursor-pointer"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="submit"
                                    disabled={
                                        isRenamingFolder ||
                                        !renameFolderName.trim() ||
                                        renameFolderName.trim() === renamingFolder.name
                                    }
                                    className="px-5 py-2 text-[13px] font-normal text-white bg-[#0B57D0] hover:bg-[#0842A0] disabled:opacity-50 disabled:cursor-not-allowed rounded-full transition cursor-pointer flex items-center gap-1.5"
                                >
                                    {isRenamingFolder && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                                    Lưu
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* RENAME MODAL */}
            {renamingFile && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
                    <div className="bg-white dark:bg-[#1E1F20] rounded-[24px] shadow-[0_4px_24px_rgba(0,0,0,0.16)] border border-[#E0E2E0] dark:border-neutral-800 w-full max-w-[400px] p-6">
                        <h3 className="text-[18px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] mb-4">
                            Đổi tên tệp
                        </h3>
                        <form onSubmit={handleRenameSubmit}>
                            <input
                                type="text"
                                autoFocus
                                value={renameName}
                                onChange={(e) => setRenameName(e.target.value)}
                                className="w-full px-3.5 py-2.5 text-[13.5px] font-normal bg-transparent border border-[#DADCE0] dark:border-neutral-700 rounded-xl focus:border-[#0B57D0] outline-none text-[#1F1F1F] dark:text-[#E3E3E3] transition"
                                placeholder="Tên tệp mới..."
                            />
                            <div className="flex items-center justify-end gap-2 mt-5">
                                <button
                                    type="button"
                                    onClick={() => setRenamingFile(null)}
                                    className="px-4 py-2 text-[13px] font-normal text-[#0B57D0] dark:text-[#A8C7FA] hover:bg-[#EDF2FA] dark:hover:bg-slate-800 rounded-full transition cursor-pointer"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="submit"
                                    disabled={isRenaming || !renameName.trim() || renameName.trim() === renamingFile.name}
                                    className="px-5 py-2 text-[13px] font-normal text-white bg-[#0B57D0] hover:bg-[#0842A0] disabled:opacity-50 disabled:cursor-not-allowed rounded-full transition cursor-pointer flex items-center gap-1.5"
                                >
                                    {isRenaming && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                                    Lưu
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* CONFIRM DELETE MODAL (Chuẩn giao diện Google Drive / Material 3) */}
            {deleteModal && (
                <div
                    className="fixed inset-0 bg-black/35 backdrop-blur-[1px] flex items-center justify-center z-[100] p-4 animate-in fade-in duration-150"
                    onClick={() => !isDeletingItem && setDeleteModal(null)}
                >
                    <div
                        className="bg-white dark:bg-[#1E1F20] rounded-[24px] shadow-[0_8px_30px_rgba(0,0,0,0.18)] w-full max-w-[400px] p-6 animate-in zoom-in-95 duration-150 text-[#1F1F1F] dark:text-[#E3E3E3]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 className="text-[20px] font-normal leading-snug text-[#1F1F1F] dark:text-[#E3E3E3]">
                            {deleteModal.title}
                        </h3>
                        <p className="text-[14px] text-[#444746] dark:text-slate-300 mt-3 mb-6 leading-relaxed">
                            {deleteModal.message}
                        </p>

                        <div className="flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setDeleteModal(null)}
                                disabled={isDeletingItem}
                                className="px-5 py-2 text-[14px] font-normal text-[#0B57D0] dark:text-[#A8C7FA] hover:bg-[#0B57D0]/10 dark:hover:bg-blue-950/40 rounded-full transition cursor-pointer disabled:opacity-50"
                            >
                                Hủy
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmDelete}
                                disabled={isDeletingItem}
                                className="px-5 py-2 text-[14px] font-normal text-white bg-[#0B57D0] hover:bg-[#0842A0] disabled:opacity-50 rounded-full transition cursor-pointer flex items-center gap-2"
                            >
                                {isDeletingItem && <RefreshCw className="w-4 h-4 animate-spin" />}
                                <span>Chuyển vào thùng rác</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* GOOGLE DRIVE DARK SNACKBAR TOASTS (stacked cleanly so renameToast & moveToast never overlap) */}
            {(renameToast || moveToast) && (
                <div className="fixed bottom-4 left-4 z-[9999] flex flex-col gap-2 select-none">
                    {renameToast && (
                        <div className="flex items-center gap-4 bg-[#202124] text-white px-4 py-2.5 rounded-[4px] shadow-2xl border border-white/10 animate-in fade-in slide-in-from-bottom-2 duration-150">
                            <span className="text-[13.5px] font-normal text-[#e8eaed] tracking-tight">
                                Đã đổi tên “{renameToast.oldName}” thành “{renameToast.newName}”
                            </span>
                            <div className="flex items-center gap-3 shrink-0 ml-1">
                                <button
                                    type="button"
                                    onClick={handleUndoRename}
                                    className="text-white hover:text-[#8ab4f8] font-medium text-[13.5px] hover:underline cursor-pointer transition px-1 py-0.5"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="button"
                                    onClick={dismissRenameToast}
                                    className="p-1 text-gray-400 hover:text-white rounded-full transition cursor-pointer hover:bg-white/10"
                                    title="Đóng"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    )}
                    {moveToast && (
                        <div className="flex items-center gap-4 bg-[#202124] text-white px-4 py-2.5 rounded-[4px] shadow-2xl border border-white/10 animate-in fade-in slide-in-from-bottom-2 duration-150">
                            <span className="text-[13.5px] font-normal text-[#e8eaed] tracking-tight">
                                {moveToast.message}
                            </span>
                            <div className="flex items-center gap-3 shrink-0 ml-1">
                                <button
                                    type="button"
                                    onClick={handleUndoMove}
                                    className="text-white hover:text-[#8ab4f8] font-medium text-[13.5px] hover:underline cursor-pointer transition px-1 py-0.5"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="button"
                                    onClick={dismissMoveToast}
                                    className="p-1 text-gray-400 hover:text-white rounded-full transition cursor-pointer hover:bg-white/10"
                                    title="Đóng"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Share / RBAC Permissions Modal */}
            {shareTarget.isOpen && (
                <ShareModal
                    isOpen={shareTarget.isOpen}
                    onClose={() => setShareTarget({ isOpen: false })}
                    folderId={shareTarget.folderId}
                    folderName={shareTarget.folderName}
                    fileId={shareTarget.fileId}
                    fileName={shareTarget.fileName}
                    onSuccess={() => {
                        if (activeDetailFolder && activeDetailFolder.id) {
                            forderService.getFolderPermissions(activeDetailFolder.id)
                                .then((perms) => setFolderDetailPermissions(perms || []))
                                .catch(() => {});
                        } else if (effectiveDetailFile && effectiveDetailFile.id) {
                            fileManagementService.getFilePermissions(effectiveDetailFile.id)
                                .then((perms) => setDetailPermissions(perms || []))
                                .catch(() => {});
                        }
                    }}
                />
            )}
        </div>
    );
}
