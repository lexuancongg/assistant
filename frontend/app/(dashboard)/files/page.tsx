'use client';
import { useEffect, useMemo, useState, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
    FolderPlus,
    Upload,
    Search,
    ShieldCheck,
    Shield,
    Building2,
    Trash2,
    Loader2,
    RefreshCw,
    KeyRound,
    Tag,
    X,
    Edit3,
    Sparkles,
    CheckSquare,
    Square,
    SlidersHorizontal,
    Folder,
    FileText,
    GripVertical,
    Lock,
    MoreVertical,
    ChevronRight,
    Star,
    Download,
    UserPlus,
    Info,
    LayoutGrid,
    List,
    ArrowUpDown,
    ExternalLink,
    Copy,
    Check,
    Eye,
    HardDrive,
    Bot,
    History,
    Calendar,
    Users,
    ChevronDown,
    ArrowDown,
    ArrowUp,
    Menu,
    Share2,
    ChevronLeft,
    Clock,
    FileCode,
    FileSpreadsheet,
    FileBox,
    CheckCircle2,
    Image as ImageIcon,
    FileArchive,
    Film,
    Headphones,
    User,
    Presentation,
    Video
} from 'lucide-react';
import { usePageBreadcrumb } from '@/lib/breadcrumb-context';
import FileTypeIcon from '@/components/files/FileTypeIcon';
import PermissionModal from '@/components/files/PermissionModal';
import RequestAccessModal from '@/components/files/RequestAccessModal';
import {
    CreateFolderModal,
    UploadFileModal,
    RenameFolderModal,
    RenameFileModal,
    MoveFileModal
} from '@/components/files/FileModals';
import TagManagementModal, { getTagColorClass } from '@/components/files/TagManagementModal';
import FileThumbnailPreview from '@/components/files/FileThumbnailPreview';
import FolderContextMenu, { FolderContextTarget } from '@/components/common/FolderContextMenu';
import { generateFileThumbnail } from '@/utils/thumbnailGenerator';
import forderService from '@/services/forder/forderService';
import fileManagementService, { FileItemDto, FilePermissionDto } from '@/services/files/fileManagementService';
import { ForderCreateRequest } from '@/models/forder/forder';
import toast from 'react-hot-toast';
import ShareModal from '@/components/files/permissions/ShareModal';
import FolderActionMenu, { calculateFolderMenuPosition, FolderMenuData } from '@/components/files/FolderActionMenu';
import FileContextMenu, { calculateMenuPosition, FileContextMenuData } from '@/components/files/FileContextMenu';
import { recordFileOpened } from '@/utils/fileOpenedTracker';
import VersionManagementModal from '@/components/files/VersionManagementModal';
import OnlyOfficeEditorModal from '@/components/files/OnlyOfficeEditorModal';
import UserAvatar from '@/components/common/UserAvatar';
import FileActivityDrawerTab from '@/components/files/FileActivityDrawerTab';
import FileExtractionModal from '@/components/files/FileExtractionModal';

import apiClient, { API_ROOT, normalizeUrl } from '@/utils/api/apiClientFixed';

// Visual configuration helper for file types (Identical to Home page)
function getFileTypeConfig(extOrType: string) {
    const ext = (extOrType || '').toLowerCase().replace(/^\./, '');

    if (['xlsx', 'xls', 'xlsm', 'csv'].includes(ext)) {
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
            icon: FileArchive,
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

function getAvatarColor(name?: string) {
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
    if (!name) return colors[0];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
}

function formatGoogleDriveDate(dateStr?: string): string {
    if (!dateStr) return '—';

    const ddmmyyyyMatch = dateStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[\sT](\d{1,2}):(\d{1,2}))?/);
    let date: Date;
    if (ddmmyyyyMatch) {
        const d = parseInt(ddmmyyyyMatch[1], 10);
        const m = parseInt(ddmmyyyyMatch[2], 10) - 1;
        const y = parseInt(ddmmyyyyMatch[3], 10);
        const h = ddmmyyyyMatch[4] ? parseInt(ddmmyyyyMatch[4], 10) : 0;
        const min = ddmmyyyyMatch[5] ? parseInt(ddmmyyyyMatch[5], 10) : 0;
        date = new Date(y, m, d, h, min);
    } else {
        date = new Date(dateStr);
    }

    if (isNaN(date.getTime())) return '—';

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

function formatGoogleDriveDetailDate(dateStr?: string | number | null): string {
    if (!dateStr) return '—';
    const str = String(dateStr).trim();
    const ddmmyyyyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (ddmmyyyyMatch) {
        return `${parseInt(ddmmyyyyMatch[1], 10)} thg ${parseInt(ddmmyyyyMatch[2], 10)}, ${ddmmyyyyMatch[3]}`;
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return str;
    return `${d.getDate()} thg ${d.getMonth() + 1}, ${d.getFullYear()}`;
}

function FilesContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    usePageBreadcrumb(['Kho dữ liệu']);
    const [selectedFolder, setSelectedFolder] = useState('all');
    const [selectedFolderName, setSelectedFolderName] = useState('Kho dữ liệu');
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'pdf' | 'docx' | 'xlsx' | 'indexed' | 'pending'>('all');
    const [tagFilter, setTagFilter] = useState('all');
    const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);

    // Google Drive Filters (Type, People, Modified, Source)
    const [filterType, setFilterType] = useState<string>('all');
    const [filterPeople, setFilterPeople] = useState<'all' | 'me' | 'not_me'>('all');
    const [filterModified, setFilterModified] = useState<'all' | 'today' | '7days' | '30days' | 'year'>('all');
    const [filterSource, setFilterSource] = useState<'all' | 'starred' | 'shared'>('all');
    const [openFilterDropdown, setOpenFilterDropdown] = useState<'type' | 'people' | 'modified' | 'source' | 'tag' | null>(null);

    // Google Drive View Mode: List vs Grid
    const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

    // Right Details & Activity Panel State (Google Drive Info Drawer)
    const [showDetailsDrawer, setShowDetailsDrawer] = useState(false);
    const [detailActiveTab, setDetailActiveTab] = useState<'details' | 'activity'>('details');
    const [activeDetailFile, setActiveDetailFile] = useState<FileItemDto | null>(null);
    const [activeDetailFolder, setActiveDetailFolder] = useState<any | null>(null);
    const [detailPermissions, setDetailPermissions] = useState<FilePermissionDto[]>([]);
    const [folderDetailPermissions, setFolderDetailPermissions] = useState<any[]>([]);
    const [isLoadingDetailPermissions, setIsLoadingDetailPermissions] = useState(false);
    const [isDeletingItem, setIsDeletingItem] = useState(false);
    const [deleteModal, setDeleteModal] = useState<{
        type: 'file' | 'files' | 'folder';
        title: string;
        message: string;
        targetId?: string | number;
        targetIds?: (string | number)[];
        targetFolder?: any;
    } | null>(null);

    // Row Action Menu (3-dot)
    const [activeRowMenuId, setActiveRowMenuId] = useState<string | number | null>(null);
    const [folderActionMenu, setFolderActionMenu] = useState<FolderMenuData | null>(null);

    const handleOpenFolderContextMenu = (subFolder: any, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveRowMenuId(null);
        setContextMenu(null);
        if (folderActionMenu && folderActionMenu.folder.id === subFolder.id) {
            setFolderActionMenu(null);
            return;
        }
        const pos = calculateFolderMenuPosition(e);
        setFolderActionMenu({ x: pos.x, y: pos.y, folder: subFolder });
    };
    const [contextMenu, setContextMenu] = useState<FileContextMenuData | null>(null);
    const [versionModalFile, setVersionModalFile] = useState<any | null>(null);
    const [onlyOfficeModalFile, setOnlyOfficeModalFile] = useState<any | null>(null);
    const [extractModalFile, setExtractModalFile] = useState<any | null>(null);
    const [previewModal, setPreviewModal] = useState<{
        id: string | number;
        name: string;
        ext: string;
        blobUrl?: string;
        textContent?: string;
    } | null>(null);
    const [dragOverFolderId, setDragOverFolderId] = useState<string | number | null>(null);

    // Google Drive style snackbar toast for file move: Đã di chuyển “...” vào “...”
    const [moveToast, setMoveToast] = useState<{
        message: string;
        fileIds: (string | number)[];
        oldFolderId: number | string | null;
    } | null>(null);
    const moveToastTimerRef = useRef<NodeJS.Timeout | null>(null);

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
        }, 8000);
    };

    const handleUndoMove = async () => {
        if (!moveToast) return;
        const { fileIds, oldFolderId } = moveToast;
        setMoveToast(null);
        try {
            if (fileIds.length > 1) {
                await fileManagementService.moveFilesBatch(fileIds, oldFolderId);
            } else {
                await fileManagementService.moveFile(fileIds[0], oldFolderId);
            }
            await loadData(false);
            window.dispatchEvent(new CustomEvent('folder_tree_updated'));
        } catch (err: any) {
            console.error('Failed to undo move:', err);
            toast.error('Không thể hoàn tác di chuyển tệp');
        }
    };

    // Google Drive context menu handler
    const handleContextMenu = (file: any, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveDetailFile(file);
        setActiveRowMenuId(null);
        const idStr = file.id.toString();
        if (!selectedFileIds.includes(idStr)) {
            setSelectedFileIds([idStr]);
        }
        if (contextMenu && contextMenu.file.id === file.id) {
            setContextMenu(null);
            return;
        }
        const pos = calculateMenuPosition(e);
        setContextMenu({ x: pos.x, y: pos.y, file });
    };

    // Google Drive file drag start with payload and floating drag badge
    const handleFileDragStart = (file: any, e: React.DragEvent) => {
        const isSelected = selectedFileIds.includes(file.id.toString());
        const idsToMove = isSelected && selectedFileIds.length > 1
            ? selectedFileIds
            : [file.id.toString()];

        const payload = {
            fileIds: idsToMove,
            sourceName: file.name,
            count: idsToMove.length,
            oldFolderId: file.folderId || (selectedFolder !== 'all' ? selectedFolder : null),
        };

        e.dataTransfer.setData('application/json', JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', file.id.toString());
        e.dataTransfer.effectAllowed = 'move';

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

    // Open file in Google Docs Viewer or new tab
    const handleOpenInGoogleDocs = async (file: any) => {
        recordFileOpened(file.id);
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
            const isExcelSpreadsheet = ['xlsx', 'xls', 'xlsm'].includes(ext);

            // Google Docs Viewer thường lỗi "Could not preview" với file Excel S3 -> mở trực tiếp bằng ONLYOFFICE Editor
            if (isExcelSpreadsheet) {
                setOnlyOfficeModalFile(file);
                return;
            }

            // Nếu có URL S3 / Public HTTPS -> mở thẳng qua Google Docs Viewer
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

            // Nếu tệp lưu cục bộ (localhost) -> Google Docs ngoài Internet không tải được localhost:
            const isDirectLocalPreview = ['pdf', 'md', 'markdown', 'txt', 'json', 'log', 'sql', 'py', 'java', 'ts', 'tsx', 'html', 'css', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext);
            if (isDirectLocalPreview && targetUrl.includes('/api/v1/files/')) {
                const token = typeof window !== 'undefined'
                    ? (localStorage.getItem('accessToken') || sessionStorage.getItem('accessToken'))
                    : null;
                const res = await fetch(targetUrl, {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                });
                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`);
                }
                const rawBlob = await res.blob();
                const mimeMap: Record<string, string> = {
                    pdf: 'application/pdf',
                    txt: 'text/plain; charset=utf-8',
                    md: 'text/plain; charset=utf-8',
                    markdown: 'text/plain; charset=utf-8',
                    json: 'application/json; charset=utf-8',
                    png: 'image/png',
                    jpg: 'image/jpeg',
                    jpeg: 'image/jpeg',
                    webp: 'image/webp',
                    gif: 'image/gif',
                    svg: 'image/svg+xml',
                };
                const typedBlob = mimeMap[ext] ? new Blob([rawBlob], { type: mimeMap[ext] }) : rawBlob;
                const isText = ['txt', 'md', 'markdown', 'json', 'log', 'sql', 'py', 'java', 'ts', 'tsx', 'html', 'css'].includes(ext);
                if (isText) {
                    const textContent = await typedBlob.text();
                    setPreviewModal({ id: file.id, name: file.name, ext, textContent });
                } else {
                    const blobUrl = URL.createObjectURL(typedBlob);
                    setPreviewModal({ id: file.id, name: file.name, ext, blobUrl });
                }
                toast.success('Đã mở tệp ' + file.name, { id: `preview-${file.id}` });
                return;
            }

            // Fallback cho Office lưu cục bộ (.docx, .xlsx, .xlsm, .pptx) -> mở ngay bằng ONLYOFFICE Editor
            const isOnlyOfficeSupported = ['docx', 'doc', 'xlsx', 'xls', 'xlsm', 'pptx', 'ppt', 'csv', 'odt', 'ods', 'odp'].includes(ext);
            if (isOnlyOfficeSupported) {
                toast('Tệp lưu cục bộ — đang mở bằng ONLYOFFICE Editor.', { id: `preview-local-${file.id}` });
                setOnlyOfficeModalFile(file);
                return;
            }

            toast('Tệp đang lưu cục bộ — đang mở bản xem trước chi tiết.', { id: `preview-local-${file.id}` });
            handleRowClick(file);
            setShowDetailsDrawer(true);
            return;
        } catch (err: any) {
            if (err?.message?.includes('HTTP 404')) {
                toast.error('Không tìm thấy tệp vật lý trên hệ thống lưu trữ.', { id: `preview-404-${file.id}` });
            } else {
                console.error('Lỗi khi mở tài liệu:', err);
                toast.error('Không thể mở tài liệu.', { id: `preview-err-${file.id}` });
            }
            handleRowClick(file);
            setShowDetailsDrawer(true);
        }
    };

    // Duplicate/Copy file
    const handleCopyFile = async (file: any) => {
        try {
            toast.loading(`Đang tạo bản sao của "${file.name}"...`, { id: `copy-${file.id}` });
            const newFile = await fileManagementService.copyFile(file.id);
            toast.success(`Đã tạo bản sao: "${newFile.name}"`, { id: `copy-${file.id}` });
            await loadData(false);
        } catch (err: any) {
            console.error('Error copying file:', err);
            toast.error('Lỗi khi tạo bản sao: ' + (err?.message || 'Không thể tạo bản sao'), { id: `copy-${file.id}` });
        }
    };

    // Starred Files (persistent in localStorage)
    const [starredIds, setStarredIds] = useState<string[]>([]);
    const [filterStarredOnly, setFilterStarredOnly] = useState(false);

    // Sorting
    const [sortBy, setSortBy] = useState<'name' | 'updatedAt' | 'size'>('name');
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
    const [showSortMenu, setShowSortMenu] = useState(false);

    // Modals
    const [showCreateFolder, setShowCreateFolder] = useState(false);
    const [showUploadFile, setShowUploadFile] = useState(false);
    const [showPermissionModal, setShowPermissionModal] = useState(false);
    const [showRequestAccessModal, setShowRequestAccessModal] = useState(false);
    const [requestAccessTarget, setRequestAccessTarget] = useState<{
        folderId?: number | string;
        folderName?: string;
        fileId?: number | string;
        fileName?: string;
    } | null>(null);
    const [editingTagsFile, setEditingTagsFile] = useState<FileItemDto | null>(null);
    const [renamingFolder, setRenamingFolder] = useState<{ id: string | number; name: string } | null>(null);
    const [renamingFile, setRenamingFile] = useState<FileItemDto | null>(null);
    const [shareTarget, setShareTarget] = useState<{
        isOpen: boolean;
        folderId?: string | number;
        folderName?: string;
        fileId?: string | number;
        fileName?: string;
    }>({ isOpen: false });

    // Tự động mở ShareModal nếu URL có param share=true
    useEffect(() => {
        const isShare = searchParams.get('share') === 'true';
        const sFolderId = searchParams.get('folderId');
        const sFolderName = searchParams.get('name');
        const sFileId = searchParams.get('fileId');
        const sFileName = searchParams.get('fileName');

        if (isShare) {
            if (sFileId) {
                setShareTarget({
                    isOpen: true,
                    fileId: sFileId,
                    fileName: sFileName || undefined,
                });
            } else if (sFolderId) {
                setShareTarget({
                    isOpen: true,
                    folderId: sFolderId,
                    folderName: sFolderName || undefined,
                });
            }
        }
    }, [searchParams]);
    const [movingFile, setMovingFile] = useState<FileItemDto | null>(null);
    const [folderContextMenu, setFolderContextMenu] = useState<{
        isOpen: boolean;
        position: { x: number; y: number };
        folder: FolderContextTarget | null;
    }>({
        isOpen: false,
        position: { x: 0, y: 0 },
        folder: null,
    });

    // Data states
    const [files, setFiles] = useState<FileItemDto[]>([]);
    const [folderTree, setFolderTree] = useState<any[]>([]);
    const [loadingFiles, setLoadingFiles] = useState(true);
    const [loadingTree, setLoadingTree] = useState(true);
    const [deletingId, setDeletingId] = useState<string | number | null>(null);
            const [showFolderMenu, setShowFolderMenu] = useState(false);
    const folderMenuRef = useRef<HTMLDivElement>(null);

    // Companion dock state
    const [companionDockOpen, setCompanionDockOpen] = useState(true);

    // Load Starred files from localStorage
    useEffect(() => {
        try {
            const stored = localStorage.getItem('starred_file_ids');
            if (stored) {
                setStarredIds(JSON.parse(stored));
            }
        } catch (e) {}

        // Fetch from backend DB
        fileManagementService.getStarredFileIds().then((dbIds) => {
            if (Array.isArray(dbIds)) {
                setStarredIds(dbIds.map(String));
                try {
                    localStorage.setItem('starred_file_ids', JSON.stringify(dbIds.map(String)));
                } catch (e) {}
            }
        }).catch(() => {});
    }, []);

    const toggleStar = async (fileId: string | number, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        const idStr = fileId.toString();
        const prevStarred = starredIds;
        const isCurrentlyStarred = prevStarred.includes(idStr);
        const nextStarred = isCurrentlyStarred
            ? prevStarred.filter((x) => x !== idStr)
            : [...prevStarred, idStr];

        setStarredIds(nextStarred);
        try {
            localStorage.setItem('starred_file_ids', JSON.stringify(nextStarred));
        } catch (err) {}
        toast.success(isCurrentlyStarred ? 'Đã bỏ đánh dấu sao' : 'Đã thêm vào mục có gắn dấu sao');

        // Persist to PostgreSQL database; rollback on failure
        try {
            await fileManagementService.toggleStar(fileId);
        } catch (err) {
            console.warn('[toggleStar] Failed to persist star to DB:', err);
            setStarredIds(prevStarred);
            try {
                localStorage.setItem('starred_file_ids', JSON.stringify(prevStarred));
            } catch (e2) {}
            toast.error('Không thể cập nhật dấu sao trên máy chủ');
        }
    };

    // Sync folder & file state from URL search params
    useEffect(() => {
        const folderIdParam = searchParams.get('folderId');
        const folderNameParam = searchParams.get('folderName');
        const fileIdParam = searchParams.get('fileId');

        if (fileIdParam) {
            fileManagementService.getFileDetail(Number(fileIdParam))
                .then((fileDetail) => {
                    
                    if (fileDetail) {
                        if (fileDetail.folderId) {
                            setSelectedFolder(String(fileDetail.folderId));
                            setSelectedFolderName(fileDetail.folderName || 'Thư mục');
                        } else {
                            setSelectedFolder('all');
                            setSelectedFolderName('Kho dữ liệu');
                        }
                        setSelectedFileIds([fileIdParam.toString()]);
                        setActiveDetailFile(fileDetail);
                        setShowDetailsDrawer(true);
                        toast.success(`Đang mở tài liệu: ${fileDetail.name}`, { id: `open-file-${fileDetail.id}` });
                    }
                })
                .catch(async (err) => {
                    console.warn('[Direct link] Access denied, fetching public info:', err);
                    let fetchedName = searchParams.get('fileName') || undefined;
                    try {
                        const publicInfo = await fileManagementService.getFilePublicInfo(Number(fileIdParam));
                        if (publicInfo && publicInfo.name) {
                            fetchedName = publicInfo.name;
                        }
                    } catch (e) {
                        // ignore
                    }
                    setRequestAccessTarget({
                        fileId: fileIdParam,
                        fileName: fetchedName,
                    });
                    setShowRequestAccessModal(true);
                });
        } else if (folderIdParam && folderIdParam !== 'all') {
            setSelectedFolder(folderIdParam);
            if (folderNameParam) {
                setSelectedFolderName(decodeURIComponent(folderNameParam));
                
            } else {
                forderService.getFolderById(folderIdParam)
                    .then((f) => {
                        
                        if (f && f.name) setSelectedFolderName(f.name);
                    })
                    .catch(async (err) => {
                        console.warn('[Direct link] Folder access denied, fetching public info:', err);
                        let fetchedName = searchParams.get('folderName') || undefined;
                        try {
                            const publicInfo = await forderService.getFolderPublicInfo(folderIdParam);
                            if (publicInfo && publicInfo.name) {
                                fetchedName = publicInfo.name;
                            }
                        } catch (e) {
                            // ignore
                        }
                        setRequestAccessTarget({
                            folderId: folderIdParam,
                            folderName: fetchedName,
                        });
                        setShowRequestAccessModal(true);
                    });
            }
        } else {
            
            setSelectedFolder('all');
            setSelectedFolderName('Kho dữ liệu');
        }
        if (searchParams.get('action') === 'new_folder') {
            setShowCreateFolder(true);
        }
    }, [searchParams]);

    // Listen to global folder tree updates (Sidebar + Modals)
    useEffect(() => {
        const handleTreeUpdated = () => {
            loadData(true);
        };
        window.addEventListener('folder_tree_updated', handleTreeUpdated);

        const handleFileMoved = (e: any) => {
            loadData(false);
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
            window.removeEventListener('folder_tree_updated', handleTreeUpdated);
            window.removeEventListener('file_moved', handleFileMoved);
        };
    }, []);

    const navigateToFolder = (folderId: string | number, folderName: string) => {
        setSelectedFileIds([]);
        setActiveDetailFile(null);
        if (folderId === 'all') {
            setSelectedFolder('all');
            setSelectedFolderName('Kho dữ liệu');
            router.push('/files');
        } else {
            setSelectedFolder(folderId.toString());
            setSelectedFolderName(folderName);
            router.push(`/files?folderId=${folderId}&folderName=${encodeURIComponent(folderName)}`);
        }
    };

    // Tự động xóa vùng chọn tệp khi chuyển sang thư mục khác (tránh thao tác nhầm tệp ở thư mục cũ)
    useEffect(() => {
        setSelectedFileIds([]);
    }, [selectedFolder]);

    const handleDeleteFolder = (folderId: string | number, folderName: string) => {
        setDeleteModal({
            type: 'folder',
            title: 'Chuyển vào thùng rác?',
            message: `Thư mục "${folderName}" và các tệp bên trong sẽ được chuyển vào thùng rác.`,
            targetFolder: { id: folderId, name: folderName },
        });
    };

    // Close menus when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (folderMenuRef.current && !folderMenuRef.current.contains(event.target as Node)) {
                setShowFolderMenu(false);
            }
            if (!(event.target as HTMLElement).closest('.row-action-menu-container')) {
                setActiveRowMenuId(null);
            }
            if (!(event.target as HTMLElement).closest('.sort-menu-container')) {
                setShowSortMenu(false);
            }
            if (!(event.target as HTMLElement).closest('.filter-dropdown-container')) {
                setOpenFilterDropdown(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Shortcut Ctrl+Alt+E to rename selected file
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.ctrlKey && e.altKey && (e.key === 'e' || e.key === 'E')) {
                if (selectedFileIds.length === 1) {
                    const target = files.find((f) => f.id.toString() === selectedFileIds[0]);
                    if (target) {
                        e.preventDefault();
                        setRenamingFile(target);
                    }
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedFileIds, files]);

    const [currentUser, setCurrentUser] = useState<{
        name?: string;
        email?: string;
        role?: string;
        avatarUrl?: string;
        department?: { name: string };
    }>({
        name: '',
        role: '',
    });

    const loadData = async (silent = false) => {
        if (!silent) {
            setLoadingFiles(true);
            setLoadingTree(true);
        }

        try {
            const [filesRes, treeRes] = await Promise.allSettled([
                fileManagementService.getActiveFiles(),
                forderService.getFolderTree(),
            ]);

            const activeFiles = filesRes.status === 'fulfilled' ? filesRes.value : [];
            const folderData = treeRes.status === 'fulfilled' ? treeRes.value : [];

            if (filesRes.status === 'fulfilled') {
                setFiles(activeFiles);
            }

            const filesByFolderMap = new Map<string, any[]>();
            for (const f of activeFiles) {
                if (!f.folderId) continue;
                const key = f.folderId.toString();
                const list = filesByFolderMap.get(key);
                const mappedFile = {
                    id: f.id,
                    name: f.name,
                    type: 'file' as const,
                    fileType: f.fileType,
                    size: f.size,
                    uploadedByName: f.uploadedByName,
                    uploadedByEmail: f.uploadedByEmail,
                    owner: f.owner,
                };
                if (list) {
                    list.push(mappedFile);
                } else {
                    filesByFolderMap.set(key, [mappedFile]);
                }
            }

            const mapTree = (nodes: any[]): any[] => {
                return (nodes || []).map((n) => {
                    const folderIdStr = n.id ? n.id.toString() : '';
                    const childFolders = mapTree(n.children || []);
                    const childFiles = filesByFolderMap.get(folderIdStr) || [];

                    return {
                        ...n,
                        id: folderIdStr,
                        name: n.name,
                        type: 'folder' as const,
                        ownerId: n.ownerId,
                        ownerName: n.ownerName,
                        ownerEmail: n.ownerEmail,
                        updatedAt: n.createdAt || n.updatedAt,
                        children: [...childFolders, ...childFiles],
                    };
                });
            };

            setFolderTree(mapTree(folderData));
        } catch (err) {
            console.warn('Cannot fetch files data:', err);
        } finally {
            setLoadingFiles(false);
            setLoadingTree(false);
        }
    };

    useEffect(() => {
        loadData();

        if (typeof window !== 'undefined') {
            const stored = localStorage.getItem('user');
            if (stored) {
                try {
                    const parsed = JSON.parse(stored);
                    if (parsed) {
                        const dept =
                            parsed.departmentName ||
                            (typeof parsed.department === 'object' ? parsed.department?.name : parsed.department);
                        setCurrentUser({
                            name: parsed.name,
                            email: parsed.email,
                            role: parsed.role ? parsed.role.replace('ROLE_', '') : 'USER',
                            avatarUrl: parsed.avatarUrl || '',
                            department: dept ? { name: dept } : undefined,
                        });
                    }
                } catch (e) {}
            }
        }

        apiClient
            .get(`${API_ROOT}/api/v1/auth/me`)
            .then((res) => res.json())
            .then((data) => {
                if (data?.authenticated && data?.user) {
                    let prevStored: any = {};
                    try {
                        const rawPrev = localStorage.getItem('user');
                        if (rawPrev) prevStored = JSON.parse(rawPrev) || {};
                    } catch {}
                    const verifiedUser = {
                        ...prevStored,
                        id: data.user.id ?? prevStored.id,
                        name: data.user.name,
                        email: data.user.email,
                        role: data.user.role ? data.user.role.replace('ROLE_', '') : 'USER',
                        avatarUrl: data.user.avatarUrl || prevStored.avatarUrl || '',
                        department: data.user.departmentName ? { name: data.user.departmentName } : prevStored.department,
                    };
                    setCurrentUser(verifiedUser);
                    localStorage.setItem('user', JSON.stringify(verifiedUser));
                }
            })
            .catch(() => {});
    }, []);

    const isAdmin =
        currentUser?.role?.toUpperCase() === 'ADMIN' ||
        currentUser?.role?.toUpperCase() === 'ROLE_ADMIN';

    const isFileOwner = (file?: FileItemDto | null) => {
        if (!file || !currentUser) return false;
        if (currentUser.email && file.uploadedByEmail && currentUser.email.toLowerCase() === file.uploadedByEmail.toLowerCase()) {
            return true;
        }
        if (currentUser.name && (file.uploadedByName?.toLowerCase() === currentUser.name.toLowerCase() || file.owner?.toLowerCase() === currentUser.name.toLowerCase())) {
            return true;
        }
        return false;
    };

    const breadcrumbs = useMemo(() => {
        if (selectedFolder === 'all') {
            return [];
        }

        const findPath = (
            nodes: any[],
            targetId: string,
            currentPath: { id: string; name: string }[]
        ): { id: string; name: string }[] | null => {
            for (const node of nodes) {
                if (node.type === 'folder') {
                    const nextPath = [...currentPath, { id: node.id, name: node.name }];
                    if (node.id.toString() === targetId.toString()) {
                        return nextPath;
                    }
                    if (node.children) {
                        const found = findPath(node.children, targetId, nextPath);
                        if (found) return found;
                    }
                }
            }
            return null;
        };

        const path = findPath(folderTree, selectedFolder, []);
        return path || [{ id: selectedFolder, name: selectedFolderName }];
    }, [selectedFolder, selectedFolderName, folderTree]);

    const usedGb = 2.4;
    const totalGb = 10;
    const usedPct = Math.round((usedGb / totalGb) * 100);

    const activeFolderIds = useMemo(() => {
        if (selectedFolder === 'all') return null;

        const ids: string[] = [selectedFolder.toString()];
        const findAndCollect = (list: any[]): boolean => {
            for (const item of list) {
                if (item.type === 'folder') {
                    if (item.id.toString() === selectedFolder.toString()) {
                        const collectAll = (children: any[]) => {
                            for (const c of children) {
                                if (c.type === 'folder') {
                                    ids.push(c.id.toString());
                                    if (c.children) collectAll(c.children);
                                }
                            }
                        };
                        if (item.children) collectAll(item.children);
                        return true;
                    }
                    if (item.children && findAndCollect(item.children)) {
                        return true;
                    }
                }
            }
            return false;
        };
        findAndCollect(folderTree);
        return ids;
    }, [selectedFolder, folderTree]);

    const currentSubFolders = useMemo(() => {
        if (selectedFolder === 'all') {
            return folderTree.filter((item) => item.type === 'folder');
        }
        const findNode = (list: any[]): any | null => {
            for (const item of list) {
                if (item.type === 'folder') {
                    if (item.id.toString() === selectedFolder.toString()) {
                        return item;
                    }
                    if (item.children) {
                        const found = findNode(item.children);
                        if (found) return found;
                    }
                }
            }
            return null;
        };
        const node = findNode(folderTree);
        if (!node || !node.children) return [];
        return node.children.filter((c: any) => c.type === 'folder');
    }, [selectedFolder, folderTree]);

    const displayedSubFolders = useMemo(() => {
        if (filterType !== 'all' && filterType !== 'folder') {
            return [];
        }
        let list = currentSubFolders;
        if (searchTerm.trim()) {
            list = list.filter((f: any) =>
                f.name.toLowerCase().includes(searchTerm.toLowerCase().trim())
            );
        }
        return [...list].sort((a: any, b: any) => {
            let comp = 0;
            if (sortBy === 'name') {
                comp = a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' });
            } else if (sortBy === 'updatedAt') {
                const parseFolderDate = (d?: string) => {
                    if (!d) return 0;
                    const vnMatch = d.match(/^(\d{1,2})\s*thg\s*(\d{1,2})(?:,\s*(\d{4}))?/i);
                    if (vnMatch) {
                        const year = vnMatch[3] ? parseInt(vnMatch[3], 10) : new Date().getFullYear();
                        return new Date(year, parseInt(vnMatch[2], 10) - 1, parseInt(vnMatch[1], 10)).getTime();
                    }
                    const parsed = new Date(d).getTime();
                    return isNaN(parsed) ? 0 : parsed;
                };
                comp = parseFolderDate(a.updatedAt) - parseFolderDate(b.updatedAt);
            }
            return sortDirection === 'asc' ? comp : -comp;
        });
    }, [currentSubFolders, filterType, searchTerm, sortBy, sortDirection]);

    const countFilesInSubtree = (folderId: string): number => {
        const ids: string[] = [folderId.toString()];
        const collect = (list: any[]): boolean => {
            for (const item of list) {
                if (item.type === 'folder') {
                    if (item.id.toString() === folderId.toString()) {
                        const rec = (children: any[]) => {
                            for (const c of children) {
                                if (c.type === 'folder') {
                                    ids.push(c.id.toString());
                                    if (c.children) rec(c.children);
                                }
                            }
                        };
                        if (item.children) rec(item.children);
                        return true;
                    }
                    if (item.children && collect(item.children)) return true;
                }
            }
            return false;
        };
        collect(folderTree);
        return files.filter((f) => f.folderId && ids.includes(f.folderId.toString())).length;
    };

    const folderPathMap = useMemo(() => {
        const map = new Map<string, string>();
        const traverse = (nodes: any[], trail: string[]) => {
            for (const node of nodes) {
                if (node.type === 'folder' && node.id != null) {
                    const nextTrail = [...trail, node.name];
                    map.set(node.id.toString(), nextTrail.join(' > '));
                    if (node.children?.length) {
                        traverse(node.children, nextTrail);
                    }
                }
            }
        };
        traverse(folderTree, []);
        return map;
    }, [folderTree]);

    const isCurrentUserOwner = (f: FileItemDto) => Boolean(
        (currentUser?.email && f.uploadedByEmail && currentUser.email.toLowerCase() === f.uploadedByEmail.toLowerCase()) ||
        (currentUser?.name && (
            (f.owner && currentUser.name.toLowerCase().includes(f.owner.toLowerCase())) ||
            (f.uploadedByName && currentUser.name.toLowerCase().includes(f.uploadedByName.toLowerCase())) ||
            (f.owner && f.owner.toLowerCase().includes(currentUser.name.toLowerCase())) ||
            (f.uploadedByName && f.uploadedByName.toLowerCase().includes(currentUser.name.toLowerCase()))
        )) ||
        f.owner === 'tôi' ||
        f.owner === 'me'
    );

    const filesInFolder = useMemo(() => {
        const isSearching = Boolean(searchTerm.trim());
        const isShowingShared = filterPeople === 'not_me' || filterSource === 'shared';

        if (selectedFolder === 'all' || !activeFolderIds) {
            return files.filter((f) => {
                // Khi đang tìm kiếm hoặc lọc theo tệp được chia sẻ / người khác: duyệt xuyên suốt mọi thư mục
                if (isSearching || isShowingShared) return true;
                // Khi duyệt ở thư mục gốc "Kho dữ liệu": CHỈ hiện các tệp nằm trực tiếp ở gốc (chưa nằm trong thư mục con nào)
                // để khi di chuyển tệp vào thư mục thì tệp biến mất khỏi vị trí cũ đúng chuẩn.
                if (f.folderId) return false;
                return isCurrentUserOwner(f);
            });
        }

        // Khi đang ở trong 1 thư mục cụ thể:
        // - Nếu đang tìm kiếm: tìm cả trong thư mục con (activeFolderIds)
        // - Nếu duyệt bình thường: CHỈ hiện các tệp nằm trực tiếp trong đúng thư mục hiện tại
        if (isSearching) {
            return files.filter((f) => f.folderId && activeFolderIds.includes(f.folderId.toString()));
        }
        return files.filter((f) => f.folderId && f.folderId.toString() === selectedFolder.toString());
    }, [files, selectedFolder, activeFolderIds, currentUser, searchTerm, filterPeople, filterSource]);

    const chipCounts = useMemo(() => {
        return {
            all: filesInFolder.length,
            pdf: filesInFolder.filter((f) => f.fileType?.toLowerCase() === 'pdf').length,
            docx: filesInFolder.filter((f) => ['docx', 'doc'].includes(f.fileType?.toLowerCase())).length,
            xlsx: filesInFolder.filter((f) => ['xlsx', 'xls', 'xlsm', 'csv'].includes(f.fileType?.toLowerCase())).length,
            indexed: filesInFolder.filter((f) => f.aiIndexed).length,
            pending: filesInFolder.filter((f) => !f.aiIndexed).length,
        };
    }, [filesInFolder]);

    const tagCounts = useMemo(() => {
        const counts: Record<string, number> = {};
        files.forEach((f) => {
            (f.tags || []).forEach((t) => {
                counts[t] = (counts[t] || 0) + 1;
            });
        });
        return counts;
    }, [files]);

    const uniqueTags = useMemo(() => Object.keys(tagCounts).sort(), [tagCounts]);

    const filteredFiles = useMemo(() => {
        const parseDate = (d?: string) => {
            if (!d) return 0;
            const ddmmyyyyMatch = d.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[\sT](\d{1,2}):(\d{1,2}))?/);
            if (ddmmyyyyMatch) {
                const h = ddmmyyyyMatch[4] ? parseInt(ddmmyyyyMatch[4], 10) : 0;
                const min = ddmmyyyyMatch[5] ? parseInt(ddmmyyyyMatch[5], 10) : 0;
                return new Date(parseInt(ddmmyyyyMatch[3], 10), parseInt(ddmmyyyyMatch[2], 10) - 1, parseInt(ddmmyyyyMatch[1], 10), h, min).getTime();
            }
            const vnMatch = d.match(/^(\d{1,2})\s*thg\s*(\d{1,2})(?:,\s*(\d{4}))?/i);
            if (vnMatch) {
                const year = vnMatch[3] ? parseInt(vnMatch[3], 10) : new Date().getFullYear();
                return new Date(year, parseInt(vnMatch[2], 10) - 1, parseInt(vnMatch[1], 10)).getTime();
            }
            const timeMatch = d.match(/^(\d{1,2}):(\d{2})$/);
            if (timeMatch) {
                const now = new Date();
                now.setHours(parseInt(timeMatch[1], 10), parseInt(timeMatch[2], 10), 0, 0);
                return now.getTime();
            }
            const parsed = new Date(d).getTime();
            return isNaN(parsed) ? 0 : parsed;
        };

        const parseSizeToBytes = (sizeStr?: string): number => {
            if (!sizeStr || sizeStr === '—' || sizeStr === '-') return -1;
            const clean = sizeStr.trim().toUpperCase();
            const match = clean.match(/^([\d.,]+)\s*(B|KB|MB|GB|TB)?$/);
            if (!match) return 0;
            const val = parseFloat(match[1].replace(/,/g, ''));
            const unit = match[2] || 'B';
            const mult: Record<string, number> = {
                'B': 1,
                'KB': 1024,
                'MB': 1024 * 1024,
                'GB': 1024 * 1024 * 1024,
                'TB': 1024 * 1024 * 1024 * 1024,
            };
            return val * (mult[unit] || 1);
        };

        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const startOfTodayMs = startOfToday.getTime();

        let result = filesInFolder.filter((file) => {
            const term = searchTerm.trim().toLowerCase();
            const matchesSearch =
                !term ||
                file.name.toLowerCase().includes(term) ||
                (file.tags && file.tags.some((t) => t.toLowerCase().includes(term)));

            // 1. Type filter
            let matchesType = true;
            const ext = (file.fileType || '').toLowerCase();
            if (filterType === 'folder') {
                matchesType = false;
            } else if (filterType === 'pdf') {
                matchesType = ext === 'pdf';
            } else if (filterType === 'document') {
                matchesType = ['docx', 'doc', 'rtf', 'odt'].includes(ext);
            } else if (filterType === 'spreadsheet') {
                matchesType = ['xlsx', 'xls', 'xlsm', 'csv'].includes(ext);
            } else if (filterType === 'presentation') {
                matchesType = ['pptx', 'ppt'].includes(ext);
            } else if (filterType === 'photo') {
                matchesType = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp'].includes(ext);
            } else if (filterType === 'markdown') {
                matchesType = ['md', 'markdown', 'txt'].includes(ext);
            }

            // 2. People filter
            let matchesPeople = true;
            const isOwner = isCurrentUserOwner(file);
            if (filterPeople === 'me') {
                matchesPeople = isOwner;
            } else if (filterPeople === 'not_me') {
                matchesPeople = !isOwner;
            }

            // 3. Modified date filter
            let matchesModified = true;
            if (filterModified !== 'all') {
                const fileTime = parseDate(file.updatedAt);
                if (fileTime <= 0) {
                    matchesModified = false;
                } else {
                    const now = Date.now();
                    const diffMs = now - fileTime;
                    if (filterModified === 'today') {
                        matchesModified = fileTime >= startOfTodayMs;
                    } else if (filterModified === '7days') {
                        matchesModified = diffMs <= 7 * 24 * 60 * 60 * 1000;
                    } else if (filterModified === '30days') {
                        matchesModified = diffMs <= 30 * 24 * 60 * 60 * 1000;
                    } else if (filterModified === 'year') {
                        const fileYear = new Date(fileTime).getFullYear();
                        const curYear = new Date().getFullYear();
                        matchesModified = fileYear === curYear;
                    }
                }
            }

            // 4. Source & Starred filter
            let matchesSource = true;
            const isStarred = starredIds.includes(file.id.toString());
            if (filterSource === 'starred' || filterStarredOnly) {
                matchesSource = isStarred;
            } else if (filterSource === 'shared') {
                matchesSource = !isOwner;
            }

            const matchesTag = tagFilter === 'all' || (file.tags && file.tags.includes(tagFilter));

            return matchesSearch && matchesType && matchesPeople && matchesModified && matchesSource && matchesTag;
        });

        // Sorting
        result.sort((a, b) => {
            let comp = 0;
            if (sortBy === 'name') {
                comp = a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' });
            } else if (sortBy === 'updatedAt') {
                comp = parseDate(a.updatedAt) - parseDate(b.updatedAt);
            } else if (sortBy === 'size') {
                const bytesA = parseSizeToBytes(a.size);
                const bytesB = parseSizeToBytes(b.size);
                comp = bytesA - bytesB;
            }
            return sortDirection === 'asc' ? comp : -comp;
        });

        return result;
    }, [
        filesInFolder,
        searchTerm,
        filterType,
        filterPeople,
        filterModified,
        filterSource,
        filterStarredOnly,
        starredIds,
        tagFilter,
        sortBy,
        sortDirection,
        currentUser
    ]);

    const toggleSelectAll = () => {
        if (selectedFileIds.length === filteredFiles.length && filteredFiles.length > 0) {
            setSelectedFileIds([]);
        } else {
            setSelectedFileIds(filteredFiles.map((f) => f.id.toString()));
        }
    };

    const toggleSelectFile = (file: FileItemDto, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        const idStr = file.id.toString();
        setSelectedFileIds((prev) => {
            const isCurrentlySelected = prev.includes(idStr);
            const next = isCurrentlySelected ? prev.filter((id) => id !== idStr) : [...prev, idStr];
            return next;
        });
        setActiveDetailFile(file);
    };

    const handleRowClick = (file: FileItemDto) => {
        setActiveDetailFile(file);
        // If details drawer is open, keep it open and synced
        setActiveDetailFolder(null);
        setSelectedFileIds([file.id.toString()]);
    };

    const handleDeleteFile = (id: number | string) => {
        const target = files.find((f) => String(f.id) === String(id));
        setDeleteModal({
            type: 'file',
            title: 'Chuyển vào thùng rác?',
            message: target
                ? `Tệp "${target.name}" sẽ được chuyển vào thùng rác.`
                : 'Tệp đã chọn sẽ được chuyển vào thùng rác.',
            targetId: id,
        });
    };

    const handleBulkDelete = () => {
        if (selectedFileIds.length === 0) return;
        setDeleteModal({
            type: 'files',
            title: 'Chuyển vào thùng rác?',
            message: `${selectedFileIds.length} tệp đã chọn sẽ được chuyển vào thùng rác.`,
            targetIds: [...selectedFileIds],
        });
    };

    const handleConfirmDelete = async () => {
        if (!deleteModal) return;
        setIsDeletingItem(true);
        try {
            if (deleteModal.type === 'folder' && deleteModal.targetFolder) {
                const { id: folderId, name: folderName } = deleteModal.targetFolder;
                await forderService.deleteFolder(folderId);
                toast.success(`Đã chuyển thư mục "${folderName}" vào thùng rác!`);
                if (activeDetailFolder?.id?.toString() === folderId.toString()) {
                    setActiveDetailFolder(null);
                    setShowDetailsDrawer(false);
                }
                window.dispatchEvent(new CustomEvent('folder_tree_updated'));
                setDeleteModal(null);
                await loadData(true);
                if (selectedFolder === folderId.toString()) {
                    navigateToFolder('all', 'Kho dữ liệu');
                }
            } else if (deleteModal.type === 'file' && deleteModal.targetId != null) {
                const id = deleteModal.targetId;
                setDeletingId(id);
                await fileManagementService.softDelete(id);
                toast.success('Đã chuyển tài liệu vào thùng rác!');
                setSelectedFileIds((prev) => prev.filter((selectedId) => selectedId !== id.toString()));
                if (activeDetailFile?.id.toString() === id.toString()) {
                    setActiveDetailFile(null);
                }
                setDeleteModal(null);
                await loadData(true);
            } else if (deleteModal.type === 'files' && deleteModal.targetIds) {
                const results = await Promise.allSettled(
                    deleteModal.targetIds.map((id) => fileManagementService.softDelete(id))
                );
                const okCount = results.filter((r) => r.status === 'fulfilled').length;
                const failCount = results.length - okCount;
                if (okCount > 0 && failCount === 0) {
                    toast.success(`Đã chuyển ${okCount} tài liệu vào thùng rác!`);
                } else if (okCount > 0 && failCount > 0) {
                    toast.error(`Đã xóa ${okCount} tệp, ${failCount} tệp không thể xóa (thiếu quyền).`);
                } else {
                    toast.error('Không thể xóa các tài liệu đã chọn (thiếu quyền hoặc lỗi máy chủ).');
                }
                setSelectedFileIds([]);
                setActiveDetailFile(null);
                setDeleteModal(null);
                await loadData(true);
            }
        } catch (err: any) {
            toast.error(err?.message || 'Chuyển vào thùng rác thất bại');
        } finally {
            setDeletingId(null);
            setIsDeletingItem(false);
        }
    };

    const handleDownloadFile = async (fileId: string | number, fileName: string) => {
        try {
            toast.loading('Đang chuẩn bị tải xuống...', { id: `dl-${fileId}` });
            const tokenRes = await fileManagementService.createDownloadToken(fileId);
            const targetUrl = tokenRes.directUrl || normalizeUrl(tokenRes.downloadUrl);
            const a = document.createElement('a');
            a.href = targetUrl;
            a.download = tokenRes.fileName || fileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            toast.success(`Đang tải xuống "${tokenRes.fileName || fileName}"`, { id: `dl-${fileId}` });
        } catch (err: any) {
            console.error('Download error:', err);
            toast.error('Lỗi khi tải tài liệu: ' + (err?.message || 'Không thể tạo liên kết tải xuống'), { id: `dl-${fileId}` });
        }
    };

    const handleCopyLink = (fileId: string | number) => {
        const link = `${window.location.origin}/files?fileId=${fileId}`;
        navigator.clipboard.writeText(link);
        toast.success('Đã sao chép liên kết tệp vào bộ nhớ tạm!');
    };

    const handleMoveFiles = async (
        fileIds: (string | number)[] | string | number,
        targetFolderId: string | number | null,
        targetFolderName: string = 'Kho tri thức chung'
    ) => {
        const rawList = Array.isArray(fileIds) ? fileIds : [fileIds];
        const ids = rawList.map((x) => x.toString());
        const targetFolderKey = targetFolderId != null ? String(targetFolderId) : '';
        const validFileIds = ids.filter((id) => {
            if (!id || id.trim() === '') return false;
            const fileObj = files.find((f) => f.id.toString() === id);
            const currentFolderKey = fileObj?.folderId != null ? String(fileObj.folderId) : '';
            // Bỏ qua nếu tệp đã nằm sẵn trong đúng thư mục đích (tránh gọi API & toast thừa)
            return currentFolderKey !== targetFolderKey;
        });
        if (validFileIds.length === 0) return;

        const count = validFileIds.length;
        const firstFile = files.find((f) => f.id.toString() === validFileIds[0]);
        const firstFileName = firstFile?.name || 'tài liệu';

        const loadingTitle = 'Đang di chuyển tài liệu';
        const loadingDesc =
            count === 1
                ? `Đang chuyển "${firstFileName}" vào thư mục "${targetFolderName}"...`
                : `Đang chuyển ${count} tài liệu vào thư mục "${targetFolderName}"...`;

        
        try {
            if (count === 1) {
                await fileManagementService.moveFile(validFileIds[0], targetFolderId);
            } else {
                await fileManagementService.moveFilesBatch(validFileIds, targetFolderId);
            }

            const msg = count > 1
                ? `Đã di chuyển ${count} tệp vào “${targetFolderName}”`
                : `Đã di chuyển “${firstFileName}” vào “${targetFolderName}”`;

            triggerMoveToast({
                message: msg,
                fileIds: validFileIds,
                oldFolderId: firstFile?.folderId || (selectedFolder !== 'all' ? selectedFolder : null),
            });
            setSelectedFileIds([]);
            await loadData(false);
            window.dispatchEvent(new CustomEvent('folder_tree_updated'));
        } catch (err: any) {
            let errorTitle = 'Di chuyển tài liệu thất bại';
            let errorMsg = `Không thể di chuyển vào thư mục "${targetFolderName}".`;
            if (err?.status === 403 || err?.statusCode === 403) {
                errorTitle = 'Không có quyền truy cập';
                errorMsg = `Bạn không có quyền chuyển tài liệu vào thư mục "${targetFolderName}".`;
            } else if (err?.data?.message) {
                errorMsg = err.data.message;
            } else if (err?.message) {
                errorMsg = err.message;
            }
            toast.error(`${errorTitle}\n${errorMsg}`, { duration: 4500 });
        }
    };

    const handleBatchReindex = async () => {
        const targetIds = selectedFileIds.length > 0
            ? selectedFileIds
            : filteredFiles.map((f) => f.id.toString());
        if (targetIds.length === 0) {
            toast.error('Không có tài liệu nào để bóc tách & đồng bộ AI');
            return;
        }
        const tId = toast.loading(`Đang bóc tách & đồng bộ AI cho ${targetIds.length} tài liệu...`);
        try {
            const results = await Promise.allSettled(
                targetIds.map((id) => fileManagementService.extractFileData(id, true))
            );
            const okCount = results.filter((r) => r.status === 'fulfilled').length;
            const failCount = results.length - okCount;
            if (okCount > 0 && failCount === 0) {
                toast.success(`Đã bóc tách & đồng bộ AI thành công cho ${okCount} tài liệu.`, { id: tId });
            } else if (okCount > 0 && failCount > 0) {
                toast.error(`Đồng bộ xong ${okCount} tài liệu, ${failCount} tài liệu gặp lỗi.`, { id: tId });
            } else {
                toast.error('Không thể đồng bộ AI cho các tài liệu đã chọn.', { id: tId });
            }
            setSelectedFileIds([]);
            await loadData(true);
        } catch (err: any) {
            toast.error(err?.message || 'Lỗi khi đồng bộ AI hàng loạt', { id: tId });
        }
    };

    const handleRenameFolder = async (newName: string) => {
        if (!renamingFolder) return;
        const trimmedName = newName.trim();
        const duplicate = currentSubFolders.some(
            (f: any) =>
                f.id.toString() !== renamingFolder.id.toString() &&
                f.name?.trim().toLowerCase() === trimmedName.toLowerCase()
        );
        if (duplicate) {
            const msg = `Thư mục "${trimmedName}" đã tồn tại trong ${selectedFolderName}`;
            toast.error(msg);
            throw new Error(msg);
        }

        
        try {
            await forderService.renameFolder(renamingFolder.id, trimmedName);
            toast.success(`Đã đổi tên thư mục thành "${trimmedName}"!`);
            setRenamingFolder(null);
            if (selectedFolder === renamingFolder.id.toString()) {
                setSelectedFolderName(trimmedName);
            }
            window.dispatchEvent(new CustomEvent('folder_tree_updated'));
            await loadData(true);
        } catch (err: any) {
            toast.error(err?.message || `Đổi tên thư mục thất bại`);
            throw err;
        } 
    };

    const handleRenameFileSubmit = async (newName: string) => {
        if (!renamingFile) return;
                        try {
            const updated = await fileManagementService.renameFile(renamingFile.id, newName);
            toast.success(`Đã đổi tên tệp thành "${newName}"`);
            setFiles((prev) => prev.map((f) => (f.id === renamingFile.id ? { ...f, name: newName } : f)));
            if (activeDetailFile?.id === renamingFile.id) {
                setActiveDetailFile({ ...activeDetailFile, name: newName });
            }
            setRenamingFile(null);
            await loadData(true);
        } catch (err: any) {
            toast.error(`Đổi tên tệp thất bại: ${err?.message || 'Tên tệp không hợp lệ hoặc đã tồn tại'}`);
        } 
    };

    // Active detail target (either activeDetailFile or first selected file; null if viewing a folder)
    const effectiveDetailFile = useMemo(() => {
        if (activeDetailFolder) return null;
        if (activeDetailFile) return activeDetailFile;
        if (selectedFileIds.length > 0) {
            return files.find((f) => f.id.toString() === selectedFileIds[0]) || null;
        }
        return null;
    }, [activeDetailFolder, activeDetailFile, selectedFileIds, files]);

    // Fetch real file or folder permissions from DB whenever detail target changes
    useEffect(() => {
        let isCancelled = false;
        if (activeDetailFolder?.id) {
            setDetailPermissions([]);
            forderService.getFolderPermissions(activeDetailFolder.id)
                .then((perms) => {
                    if (!isCancelled) setFolderDetailPermissions(perms || []);
                })
                .catch(() => {
                    if (!isCancelled) setFolderDetailPermissions([]);
                });
            return () => { isCancelled = true; };
        }
        setFolderDetailPermissions([]);
        if (!effectiveDetailFile?.id) {
            setDetailPermissions([]);
            return;
        }
        setIsLoadingDetailPermissions(true);
        fileManagementService.getFilePermissions(effectiveDetailFile.id)
            .then((perms) => {
                if (!isCancelled) {
                    setDetailPermissions(perms || []);
                }
            })
            .catch(() => {
                if (!isCancelled) {
                    setDetailPermissions([]);
                }
            })
            .finally(() => {
                if (!isCancelled) {
                    setIsLoadingDetailPermissions(false);
                }
            });

        return () => {
            isCancelled = true;
        };
    }, [activeDetailFolder?.id, effectiveDetailFile?.id]);



    return (
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#F8FAFD] dark:bg-[#0B1120] text-gray-900 dark:text-slate-100">
            

            {/* Main Content Area: Center Files Container + Right Slide-out Details Drawer + Far-Right Companion Dock */}
            <div className="flex-1 flex min-w-0 h-full p-3 pt-3 gap-3 overflow-hidden">
                {/* Center: File Management Container (Full Width) */}
                <div className="flex-1 bg-white dark:bg-[#1E1F20] rounded-[24px] border border-gray-200/50 dark:border-slate-800/80 flex flex-col min-w-0 h-full shadow-none overflow-hidden">
                    {/* Top Breadcrumb & Google Drive Action Bar */}
                    <div className="px-6 py-2 border-b border-[#E0E2E0]/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                        {/* Current Path / Title Dropdown */}
                        <div className="relative min-w-0" ref={folderMenuRef}>
                            {selectedFolder === 'all' ? (
                                <button
                                    type="button"
                                    onClick={() => setShowFolderMenu(!showFolderMenu)}
                                    className="flex items-center gap-1.5 px-2 py-1 -ml-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[18px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] cursor-pointer select-none transition"
                                >
                                    <span>Kho dữ liệu</span>
                                    <ChevronDown className="w-4 h-4 text-[#444746] dark:text-[#C4C7C5] shrink-0" />
                                </button>
                            ) : (
                                <div className="flex items-center gap-1 text-[18px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] min-w-0 flex-wrap">
                                    <button
                                        type="button"
                                        onClick={() => navigateToFolder('all', 'Kho dữ liệu')}
                                        className="px-1.5 py-0.5 rounded-md text-[#444746] dark:text-[#C4C7C5] hover:text-[#1F1F1F] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition text-[18px]"
                                    >
                                        Kho dữ liệu
                                    </button>
                                    {breadcrumbs.map((crumb, idx) => {
                                        const isLast = idx === breadcrumbs.length - 1;
                                        return (
                                            <div key={crumb.id} className="flex items-center gap-1 min-w-0">
                                                <ChevronRight className="w-4 h-4 text-[#747775] dark:text-[#8E918F] shrink-0" />
                                                {isLast ? (
                                                    <div className="flex items-center gap-1 min-w-0">
                                                        <span
                                                            className="truncate max-w-[220px] sm:max-w-[340px] px-1.5 py-0.5 text-[18px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]"
                                                            title={crumb.name}
                                                        >
                                                            {crumb.name}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowFolderMenu(!showFolderMenu)}
                                                            className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#444746] dark:text-[#C4C7C5] transition cursor-pointer"
                                                            title="Tùy chọn thư mục"
                                                        >
                                                            <ChevronDown className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => navigateToFolder(crumb.id, crumb.name)}
                                                        className="truncate max-w-[180px] sm:max-w-[260px] px-1.5 py-0.5 rounded-md text-[18px] font-normal text-[#444746] dark:text-[#C4C7C5] hover:text-[#1F1F1F] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition"
                                                        title={crumb.name}
                                                    >
                                                        {crumb.name}
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {showFolderMenu && (
                                <div className="absolute left-0 mt-1.5 w-56 bg-white dark:bg-slate-900 rounded-xl shadow-lg border border-gray-200 dark:border-slate-800 py-1.5 z-50 text-[13px] font-normal animate-in fade-in zoom-in-95 duration-100 divide-y divide-gray-100 dark:divide-slate-800">
                                    <div className="py-0.5">
                                        <button
                                            onClick={() => {
                                                setShowFolderMenu(false);
                                                setShowCreateFolder(true);
                                            }}
                                            className="w-full flex items-center gap-3 px-3.5 py-2 text-[13px] font-normal text-[#1F1F1F] dark:text-slate-200 hover:bg-[#F0F4F9] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                        >
                                            <FolderPlus className="w-4 h-4 text-[#444746] dark:text-slate-400 shrink-0" strokeWidth={1.75} />
                                            <span>Thư mục mới</span>
                                        </button>
                                        <button
                                            onClick={() => {
                                                setShowFolderMenu(false);
                                                setShowUploadFile(true);
                                            }}
                                            className="w-full flex items-center gap-3 px-3.5 py-2 text-[13px] font-normal text-[#1F1F1F] dark:text-slate-200 hover:bg-[#F0F4F9] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                        >
                                            <Upload className="w-4 h-4 text-[#444746] dark:text-slate-400 shrink-0" strokeWidth={1.75} />
                                            <span>Tải tệp lên</span>
                                        </button>

                                        {selectedFolder !== 'all' && (
                                            <>
                                                {isAdmin ? (
                                                    <>
                                                        <button
                                                            onClick={() => {
                                                                setShowFolderMenu(false);
                                                                setRenamingFolder({
                                                                    id: selectedFolder,
                                                                    name: selectedFolderName,
                                                                });
                                                            }}
                                                            className="w-full flex items-center gap-3 px-3.5 py-2 text-[13px] font-normal text-[#1F1F1F] dark:text-slate-200 hover:bg-[#F0F4F9] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                                        >
                                                            <Edit3 className="w-4 h-4 text-[#444746] dark:text-slate-400 shrink-0" strokeWidth={1.75} />
                                                            <span>Đổi tên thư mục</span>
                                                        </button>
                                                        <button
                                                            onClick={() => {
                                                                setShowFolderMenu(false);
                                                                setShareTarget({
                                                                    isOpen: true,
                                                                    folderId: selectedFolder,
                                                                    folderName: selectedFolderName,
                                                                });
                                                            }}
                                                            className="w-full flex items-center gap-3 px-3.5 py-2 text-[13px] font-normal text-[#1F1F1F] dark:text-slate-200 hover:bg-[#F0F4F9] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                                        >
                                                            <ShieldCheck className="w-4 h-4 text-[#444746] dark:text-slate-400 shrink-0" strokeWidth={1.75} />
                                                            <span>Phân quyền (RBAC)</span>
                                                        </button>
                                                    </>
                                                ) : (
                                                    <button
                                                        onClick={() => {
                                                            setShowFolderMenu(false);
                                                            setShowRequestAccessModal(true);
                                                        }}
                                                        className="w-full flex items-center gap-3 px-3.5 py-2 text-[13px] font-normal text-[#1F1F1F] dark:text-slate-200 hover:bg-[#F0F4F9] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                                    >
                                                        <KeyRound className="w-4 h-4 text-[#444746] dark:text-slate-400 shrink-0" strokeWidth={1.75} />
                                                        <span>Xin quyền truy cập</span>
                                                    </button>
                                                )}
                                            </>
                                        )}
                                    </div>

                                    <div className="py-0.5">
                                        <button
                                            onClick={() => {
                                                setShowFolderMenu(false);
                                                handleBatchReindex();
                                            }}
                                            className="w-full flex items-center gap-3 px-3.5 py-2 text-[13px] font-normal text-[#1F1F1F] dark:text-slate-200 hover:bg-[#F0F4F9] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                        >
                                            <Sparkles className="w-4 h-4 text-[#444746] dark:text-slate-400 shrink-0" strokeWidth={1.75} />
                                            <span>Bóc tách & đồng bộ AI</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Top Right Controls: Google Drive View Switcher & Info Toggle */}
                        <div className="flex items-center gap-2">
                            {/* View Switcher: List vs Grid (Google Drive Segmented Control with ✓ checkmark) */}
                            <div className="flex items-center bg-[#EDF2FA] dark:bg-slate-800 p-0.5 rounded-full border border-gray-200/80 dark:border-slate-700">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('list')}
                                    className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-all cursor-pointer ${
                                        viewMode === 'list'
                                            ? 'bg-[#D3E3FD] dark:bg-blue-900/60 text-[#041E49] dark:text-blue-200 shadow-2xs font-semibold'
                                            : 'text-gray-600 hover:text-gray-900 dark:text-slate-400'
                                    }`}
                                    title="Dạng danh sách"
                                >
                                    {viewMode === 'list' && <Check className="w-3.5 h-3.5 text-[#041E49] dark:text-[#C2E7FF]" />}
                                    <List className="w-3.5 h-3.5" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('grid')}
                                    className={`flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer ${
                                        viewMode === 'grid'
                                            ? 'bg-[#D3E3FD] dark:bg-[#004A77] text-[#041E49] dark:text-[#C2E7FF] shadow-2xs'
                                            : 'text-[#444746] dark:text-[#C4C7C5] hover:bg-[#E0E7F1] dark:hover:bg-slate-700'
                                    }`}
                                    title="Dạng lưới"
                                >
                                    {viewMode === 'grid' && <Check className="w-3.5 h-3.5 text-[#041E49] dark:text-[#C2E7FF]" />}
                                    <LayoutGrid className="w-3.5 h-3.5" />
                                </button>
                            </div>

                            {/* Google Drive Info Button: Toggle Right Details Drawer */}
                            <button
                                type="button"
                                onClick={() => {
                                    if (!showDetailsDrawer && !effectiveDetailFile && filteredFiles.length > 0) {
                                        setActiveDetailFile(filteredFiles[0]);
                                    }
                                    setShowDetailsDrawer(!showDetailsDrawer);
                                }}
                                className={`w-9 h-9 flex items-center justify-center rounded-full transition-all cursor-pointer ${
                                    showDetailsDrawer
                                        ? 'bg-[#D3E3FD] dark:bg-[#004A77] text-[#041E49] dark:text-[#C2E7FF]'
                                        : 'text-[#444746] dark:text-[#C4C7C5] hover:bg-[#EDF2FA] dark:hover:bg-slate-800'
                                }`}
                                title="Xem chi tiết (Details)"
                            >
                                <Info className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* Filter & Search Bar */}
                    <div className="px-6 py-1.5 border-b border-[#E0E2E0]/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#1E1F20]">
                        {/* Google Drive Filter Pills */}
                        <div className="flex items-center gap-2 flex-wrap text-[13px]">
                            {/* Google Drive Gemini AI Action Pill */}
                            <button
                                type="button"
                                onClick={() => {
                                    if (selectedFolder && selectedFolder !== 'all') {
                                        router.push(`/ai?folderId=${selectedFolder}&folderName=${encodeURIComponent(selectedFolderName)}`);
                                    } else {
                                        router.push('/ai');
                                    }
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#747775]/40 hover:bg-[#F2F2F2] dark:hover:bg-slate-800 text-[#1F1F1F] dark:text-[#E3E3E3] text-[13px] font-normal transition-all cursor-pointer active:scale-95"
                                title="Hỏi Gemini với dữ liệu trong Drive"
                            >
                                <Sparkles className="w-3.5 h-3.5 text-[#1A73E8]" />
                                <span>Hỏi Gemini</span>
                            </button>

                            <div className="h-4 w-px bg-[#E0E2E0] dark:bg-slate-700 mx-0.5" />
                            {/* 1. Type Dropdown */}
                            <div className="relative filter-dropdown-container">
                                <button
                                    type="button"
                                    onClick={() => setOpenFilterDropdown(openFilterDropdown === 'type' ? null : 'type')}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition-all cursor-pointer select-none ${
                                        filterType !== 'all'
                                            ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30 shadow-2xs'
                                            : 'bg-white dark:bg-[#1E1F20] text-[#444746] dark:text-[#C4C7C5] border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800'
                                    }`}
                                >
                                    <span>
                                        {filterType === 'all' && 'Loại'}
                                        {filterType === 'document' && 'Tài liệu Word'}
                                        {filterType === 'spreadsheet' && 'Bảng tính Excel'}
                                        {filterType === 'presentation' && 'Bài trình chiếu'}
                                        {filterType === 'photo' && 'Hình ảnh'}
                                        {filterType === 'pdf' && 'Tài liệu PDF'}
                                        {filterType === 'markdown' && 'Văn bản & Markdown'}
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
                                        <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5]" />
                                    )}
                                </button>

                                {openFilterDropdown === 'type' && (
                                    <div className="absolute top-full left-0 mt-1 w-52 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-lg z-50 py-1.5 max-h-84 overflow-y-auto text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200">
                                        {[
                                            { key: 'all', label: 'Tất cả loại tệp' },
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
                                                    setOpenFilterDropdown(null);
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

                            {/* 2. People Dropdown */}
                            <div className="relative filter-dropdown-container">
                                <button
                                    type="button"
                                    onClick={() => setOpenFilterDropdown(openFilterDropdown === 'people' ? null : 'people')}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition-all cursor-pointer select-none ${
                                        filterPeople !== 'all'
                                            ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30 shadow-2xs'
                                            : 'bg-white dark:bg-[#1E1F20] text-[#444746] dark:text-[#C4C7C5] border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800'
                                    }`}
                                >
                                    <span>
                                        {filterPeople === 'all' && 'Người'}
                                        {filterPeople === 'me' && 'Do tôi sở hữu'}
                                        {filterPeople === 'not_me' && 'Không do tôi sở hữu'}
                                    </span>
                                    {filterPeople !== 'all' ? (
                                        <span
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setFilterPeople('all');
                                            }}
                                            className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/60 rounded-full transition-colors ml-0.5"
                                            title="Xóa lọc người sở hữu"
                                        >
                                            <X className="w-3 h-3 text-[#001D35] dark:text-[#C2E7FF]" />
                                        </span>
                                    ) : (
                                        <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5]" />
                                    )}
                                </button>

                                {openFilterDropdown === 'people' && (
                                    <div className="absolute top-full left-0 mt-1 w-52 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-lg z-50 py-1.5 text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200">
                                        {[
                                            { key: 'all' as const, label: 'Mọi người' },
                                            { key: 'me' as const, label: 'Do tôi sở hữu' },
                                            { key: 'not_me' as const, label: 'Không do tôi sở hữu' },
                                        ].map((opt) => (
                                            <button
                                                key={opt.key}
                                                type="button"
                                                onClick={() => {
                                                    setFilterPeople(opt.key);
                                                    setOpenFilterDropdown(null);
                                                }}
                                                className={`w-full flex items-center justify-between gap-2 px-3.5 py-1.5 text-left font-normal transition cursor-pointer ${
                                                    filterPeople === opt.key
                                                        ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100 font-medium'
                                                        : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                                                }`}
                                            >
                                                <span className="truncate">{opt.label}</span>
                                                {filterPeople === opt.key && <Check className="w-3.5 h-3.5 text-[#0b57d0] shrink-0" />}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* 3. Modified Dropdown */}
                            <div className="relative filter-dropdown-container">
                                <button
                                    type="button"
                                    onClick={() => setOpenFilterDropdown(openFilterDropdown === 'modified' ? null : 'modified')}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition-all cursor-pointer select-none ${
                                        filterModified !== 'all'
                                            ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30 shadow-2xs'
                                            : 'bg-white dark:bg-[#1E1F20] text-[#444746] dark:text-[#C4C7C5] border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800'
                                    }`}
                                >
                                    <span>
                                        {filterModified === 'all' && 'Lần sửa đổi gần đây nhất'}
                                        {filterModified === 'today' && 'Hôm nay'}
                                        {filterModified === '7days' && '7 ngày qua'}
                                        {filterModified === '30days' && '30 ngày qua'}
                                        {filterModified === 'year' && 'Năm nay'}
                                    </span>
                                    {filterModified !== 'all' ? (
                                        <span
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setFilterModified('all');
                                            }}
                                            className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/60 rounded-full transition-colors ml-0.5"
                                            title="Xóa lọc thời gian sửa đổi"
                                        >
                                            <X className="w-3 h-3 text-[#001D35] dark:text-[#C2E7FF]" />
                                        </span>
                                    ) : (
                                        <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5]" />
                                    )}
                                </button>

                                {openFilterDropdown === 'modified' && (
                                    <div className="absolute top-full left-0 mt-1 w-48 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-lg z-50 py-1.5 text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200">
                                        {[
                                            { key: 'all' as const, label: 'Mọi lúc' },
                                            { key: 'today' as const, label: 'Hôm nay' },
                                            { key: '7days' as const, label: '7 ngày qua' },
                                            { key: '30days' as const, label: '30 ngày qua' },
                                            { key: 'year' as const, label: 'Năm nay' },
                                        ].map((opt) => (
                                            <button
                                                key={opt.key}
                                                type="button"
                                                onClick={() => {
                                                    setFilterModified(opt.key);
                                                    setOpenFilterDropdown(null);
                                                }}
                                                className={`w-full flex items-center justify-between gap-2 px-3.5 py-1.5 text-left font-normal transition cursor-pointer ${
                                                    filterModified === opt.key
                                                        ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100 font-medium'
                                                        : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                                                }`}
                                            >
                                                <span className="truncate">{opt.label}</span>
                                                {filterModified === opt.key && <Check className="w-3.5 h-3.5 text-[#0b57d0] shrink-0" />}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* 4. Source Dropdown */}
                            <div className="relative filter-dropdown-container">
                                <button
                                    type="button"
                                    onClick={() => setOpenFilterDropdown(openFilterDropdown === 'source' ? null : 'source')}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition-all cursor-pointer select-none ${
                                        filterSource !== 'all' || filterStarredOnly
                                            ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30 shadow-2xs'
                                            : 'bg-white dark:bg-[#1E1F20] text-[#444746] dark:text-[#C4C7C5] border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800'
                                    }`}
                                >
                                    <span>
                                        {filterSource === 'all' && !filterStarredOnly && 'Nguồn'}
                                        {(filterSource === 'starred' || filterStarredOnly) && 'Có gắn dấu sao'}
                                        {filterSource === 'shared' && !filterStarredOnly && 'Được chia sẻ với tôi'}
                                    </span>
                                    {filterSource !== 'all' || filterStarredOnly ? (
                                        <span
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setFilterSource('all');
                                                setFilterStarredOnly(false);
                                            }}
                                            className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/60 rounded-full transition-colors ml-0.5"
                                            title="Xóa lọc nguồn"
                                        >
                                            <X className="w-3 h-3 text-[#001D35] dark:text-[#C2E7FF]" />
                                        </span>
                                    ) : (
                                        <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5]" />
                                    )}
                                </button>

                                {openFilterDropdown === 'source' && (
                                    <div className="absolute top-full left-0 mt-1 w-52 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-lg z-50 py-1.5 text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200">
                                        {[
                                            { key: 'all' as const, label: 'Tất cả nguồn' },
                                            { key: 'starred' as const, label: 'Có gắn dấu sao' },
                                            { key: 'shared' as const, label: 'Được chia sẻ với tôi' },
                                        ].map((opt) => {
                                            const isSelected =
                                                (opt.key === 'starred' && (filterSource === 'starred' || filterStarredOnly)) ||
                                                (filterSource === opt.key && !filterStarredOnly);
                                            return (
                                                <button
                                                    key={opt.key}
                                                    type="button"
                                                    onClick={() => {
                                                        setFilterSource(opt.key);
                                                        setFilterStarredOnly(opt.key === 'starred');
                                                        setOpenFilterDropdown(null);
                                                    }}
                                                    className={`w-full flex items-center justify-between gap-2 px-3.5 py-1.5 text-left font-normal transition cursor-pointer ${
                                                        isSelected
                                                            ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100 font-medium'
                                                            : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                                                    }`}
                                                >
                                                    <span className="truncate">{opt.label}</span>
                                                    {isSelected && <Check className="w-3.5 h-3.5 text-[#0b57d0] shrink-0" />}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* 5. Tag Filter Chip */}
                            {uniqueTags.length > 0 && (
                                <div className="relative filter-dropdown-container">
                                    <button
                                        type="button"
                                        onClick={() => setOpenFilterDropdown(openFilterDropdown === 'tag' ? null : 'tag')}
                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition-all cursor-pointer select-none ${
                                            tagFilter !== 'all'
                                                ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30 shadow-2xs'
                                                : 'bg-white dark:bg-[#1E1F20] text-[#444746] dark:text-[#C4C7C5] border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800'
                                        }`}
                                    >
                                        <span className="truncate max-w-[120px]">
                                            {tagFilter === 'all' ? 'Nhãn' : tagFilter}
                                        </span>
                                        {tagFilter !== 'all' ? (
                                            <span
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setTagFilter('all');
                                                }}
                                                className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/60 rounded-full transition-colors ml-0.5"
                                                title="Xóa lọc nhãn"
                                            >
                                                <X className="w-3 h-3 text-[#001D35] dark:text-[#C2E7FF]" />
                                            </span>
                                        ) : (
                                            <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5]" />
                                        )}
                                    </button>

                                    {openFilterDropdown === 'tag' && (
                                        <div className="absolute top-full left-0 mt-1 w-56 max-h-64 overflow-y-auto bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-lg z-50 py-1.5 text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setTagFilter('all');
                                                    setOpenFilterDropdown(null);
                                                }}
                                                className={`w-full flex items-center justify-between px-3.5 py-1.5 text-left font-normal transition cursor-pointer ${
                                                    tagFilter === 'all'
                                                        ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100'
                                                        : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                                                }`}
                                            >
                                                <span>Tất cả nhãn</span>
                                                {tagFilter === 'all' && <Check className="w-3.5 h-3.5 text-[#0b57d0] shrink-0" />}
                                            </button>
                                            {uniqueTags.map((tg) => (
                                                <button
                                                    key={tg}
                                                    type="button"
                                                    onClick={() => {
                                                        setTagFilter(tg);
                                                        setOpenFilterDropdown(null);
                                                    }}
                                                    className={`w-full flex items-center justify-between gap-2 px-3.5 py-1.5 text-left font-normal transition cursor-pointer ${
                                                        tagFilter === tg
                                                            ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100'
                                                            : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                                                    }`}
                                                >
                                                    <span className="truncate">{tg}</span>
                                                    <span className="flex items-center gap-1.5 shrink-0 text-[11px] text-[#747775]">
                                                        <span>{tagCounts[tg] || 0}</span>
                                                        {tagFilter === tg && <Check className="w-3.5 h-3.5 text-[#0b57d0]" />}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Reset filters shortcut button */}
                            {(filterType !== 'all' || filterPeople !== 'all' || filterModified !== 'all' || filterSource !== 'all' || filterStarredOnly || tagFilter !== 'all') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFilterType('all');
                                        setFilterPeople('all');
                                        setFilterModified('all');
                                        setFilterSource('all');
                                        setFilterStarredOnly(false);
                                        setTagFilter('all');
                                    }}
                                    className="text-[13px] text-[#0B57D0] dark:text-[#A8C7FA] hover:underline font-normal ml-1 cursor-pointer transition-colors"
                                >
                                    Xóa bộ lọc
                                </button>
                            )}
                        </div>

                    </div>

                    {/* Google Drive Selection Bar (When items are selected) */}
                    {selectedFileIds.length > 0 && (
                        <div className="mx-5 my-2.5 px-4 py-2 bg-blue-50/90 dark:bg-slate-800/90 border border-blue-200/80 dark:border-slate-700 rounded-full flex items-center justify-between gap-4 animate-in fade-in slide-in-from-top-1 shadow-xs">
                            <div className="flex items-center gap-3">
                                <button
                                    type="button"
                                    onClick={() => setSelectedFileIds([])}
                                    className="p-1 rounded-full text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-gray-200/60 dark:hover:bg-slate-700 transition cursor-pointer"
                                    title="Bỏ chọn"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                                <span className="text-xs font-semibold text-gray-800 dark:text-slate-200">
                                    {selectedFileIds.length} đã chọn
                                </span>
                            </div>

                            <div className="flex items-center gap-1 sm:gap-2">
                                {/* Share / Permissions */}
                                <button
                                    onClick={() => {
                                        if (selectedFileIds.length === 1) {
                                            const f = files.find((x) => x.id.toString() === selectedFileIds[0]);
                                            if (isAdmin || isFileOwner(f)) {
                                                setShareTarget({
                                                    isOpen: true,
                                                    fileId: f?.id,
                                                    fileName: f?.name,
                                                });
                                            } else {
                                                setShowRequestAccessModal(true);
                                            }
                                        } else {
                                            toast('Vui lòng chọn 1 tệp để phân quyền chi tiết');
                                        }
                                    }}
                                    className="p-2 rounded-full hover:bg-blue-100 dark:hover:bg-slate-700 text-gray-600 dark:text-slate-300 hover:text-blue-600 transition cursor-pointer"
                                    title="Chia sẻ / Phân quyền"
                                >
                                    <UserPlus className="w-4 h-4" />
                                </button>

                                {/* Download */}
                                <button
                                    onClick={() => {
                                        selectedFileIds.forEach((id) => {
                                            const f = files.find((x) => x.id.toString() === id);
                                            if (f) handleDownloadFile(f.id, f.name);
                                        });
                                    }}
                                    className="p-2 rounded-full hover:bg-blue-100 dark:hover:bg-slate-700 text-gray-600 dark:text-slate-300 hover:text-blue-600 transition cursor-pointer"
                                    title="Tải xuống"
                                >
                                    <Download className="w-4 h-4" />
                                </button>

                                {/* Move */}
                                <button
                                    onClick={() => {
                                        if (selectedFileIds.length === 1) {
                                            const f = files.find((x) => x.id.toString() === selectedFileIds[0]);
                                            if (f) setMovingFile(f);
                                        } else {
                                            toast('Kéo thả các tệp đã chọn vào cây thư mục bên trái để di chuyển!');
                                        }
                                    }}
                                    className="p-2 rounded-full hover:bg-blue-100 dark:hover:bg-slate-700 text-gray-600 dark:text-slate-300 hover:text-blue-600 transition cursor-pointer"
                                    title="Di chuyển"
                                >
                                    <Folder className="w-4 h-4 text-blue-600 fill-blue-500" />
                                </button>

                                {/* Delete */}
                                <button
                                    onClick={handleBulkDelete}
                                    className="p-2 rounded-full hover:bg-red-100 dark:hover:bg-red-950/60 text-gray-600 dark:text-slate-300 hover:text-red-600 transition cursor-pointer"
                                    title="Xóa vào thùng rác"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>

                                {/* Copy Link */}
                                <button
                                    onClick={() => {
                                        if (selectedFileIds.length > 0) {
                                            handleCopyLink(selectedFileIds[0]);
                                        }
                                    }}
                                    className="p-2 rounded-full hover:bg-blue-100 dark:hover:bg-slate-700 text-gray-600 dark:text-slate-300 hover:text-blue-600 transition cursor-pointer"
                                    title="Sao chép đường dẫn"
                                >
                                    <Copy className="w-4 h-4" />
                                </button>

                                {/* AI Re-index */}
                                <button
                                    onClick={handleBatchReindex}
                                    className="p-2 rounded-full hover:bg-purple-100 dark:hover:bg-slate-700 text-gray-600 dark:text-slate-300 hover:text-purple-600 transition cursor-pointer"
                                    title="Bóc tách & đồng bộ AI"
                                >
                                    <Sparkles className="w-4 h-4 text-purple-600" />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* View Container: List Table OR Grid Cards */}
                    <div className="flex-1 overflow-x-auto overflow-y-auto">
                        {viewMode === 'list' ? (
                            /* ── GOOGLE DRIVE LIST TABLE VIEW ── */
                            <table className="w-full text-[13px] border-collapse">
                                <thead>
                                    <tr className="border-b border-[#E0E2E0] dark:border-slate-800 text-[12.5px] font-medium text-[#444746] dark:text-[#C4C7C5] select-none h-10">
                                        <th className="px-3 py-2 w-12 text-center">
                                            <button
                                                type="button"
                                                onClick={toggleSelectAll}
                                                className={`transition-opacity cursor-pointer ${
                                                    selectedFileIds.length > 0
                                                        ? 'opacity-100 text-[#0B57D0]'
                                                        : 'opacity-0 hover:opacity-100 text-gray-400'
                                                }`}
                                                title="Chọn tất cả"
                                            >
                                                {selectedFileIds.length === filteredFiles.length &&
                                                filteredFiles.length > 0 ? (
                                                    <CheckSquare className="w-4 h-4 text-[#0B57D0]" />
                                                ) : (
                                                    <Square className="w-4 h-4" />
                                                )}
                                            </button>
                                        </th>
                                        <th
                                            onClick={() => {
                                                setSortBy('name');
                                                setSortDirection(sortBy === 'name' && sortDirection === 'asc' ? 'desc' : 'asc');
                                            }}
                                            className="px-4 py-2 min-w-[200px] cursor-pointer hover:text-[#1F1F1F] dark:hover:text-white select-none group text-left"
                                        >
                                            <div className="flex items-center gap-1.5 font-medium text-[#444746] dark:text-[#C4C7C5] text-[12.5px]">
                                                <span>Tên</span>
                                                {sortBy === 'name' ? (
                                                    <ArrowUp className={`w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5] transition-transform ${sortDirection === 'desc' ? 'rotate-180' : ''}`} />
                                                ) : (
                                                    <ArrowUp className="w-3.5 h-3.5 text-transparent group-hover:text-gray-400 transition-colors" />
                                                )}
                                            </div>
                                        </th>
                                        <th className="px-4 py-2 whitespace-nowrap w-36 font-medium text-[#444746] dark:text-[#C4C7C5] text-[12.5px] text-left">
                                            Chủ sở hữu
                                        </th>
                                        <th
                                            onClick={() => {
                                                setSortBy('updatedAt');
                                                setSortDirection(
                                                    sortBy === 'updatedAt' && sortDirection === 'desc' ? 'asc' : 'desc'
                                                );
                                            }}
                                            className="px-4 py-2 whitespace-nowrap w-40 cursor-pointer hover:text-[#1F1F1F] dark:hover:text-white select-none group text-left"
                                        >
                                            <div className="flex items-center gap-1.5 font-medium text-[#444746] dark:text-[#C4C7C5] text-[12.5px]">
                                                <span>Ngày sửa đổi</span>
                                                {sortBy === 'updatedAt' && (
                                                    <ArrowDown className={`w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5] transition-transform ${sortDirection === 'asc' ? 'rotate-180' : ''}`} />
                                                )}
                                            </div>
                                        </th>
                                        <th
                                            onClick={() => {
                                                setSortBy('size');
                                                setSortDirection(
                                                    sortBy === 'size' && sortDirection === 'desc' ? 'asc' : 'desc'
                                                );
                                            }}
                                            className="px-4 py-2 whitespace-nowrap w-28 cursor-pointer hover:text-[#1F1F1F] dark:hover:text-white select-none font-medium text-[#444746] dark:text-[#C4C7C5] text-[12.5px] group text-left"
                                        >
                                            <div className="flex items-center gap-1.5">
                                                <span>Kích cỡ tệp</span>
                                                {sortBy === 'size' && (
                                                    <ArrowDown className={`w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5] transition-transform ${sortDirection === 'asc' ? 'rotate-180' : ''}`} />
                                                )}
                                            </div>
                                        </th>
                                        <th className="px-4 py-2 whitespace-nowrap w-28 text-right font-normal">
                                            <div className="relative inline-block text-left sort-menu-container">
                                                <button
                                                    type="button"
                                                    onClick={() => setShowSortMenu(!showSortMenu)}
                                                    className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#444746] dark:text-[#C4C7C5] hover:text-[#1F1F1F] dark:hover:text-white cursor-pointer select-none"
                                                    title="Tùy chọn sắp xếp"
                                                >
                                                    <Menu className="w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5]" />
                                                    <span>Sắp xếp</span>
                                                </button>
                                                {showSortMenu && (
                                                    <div className="absolute right-0 mt-1.5 w-44 bg-white dark:bg-[#1E1F20] rounded-xl shadow-lg border border-[#E0E2E0] dark:border-slate-800 py-1.5 z-40 text-[13px] font-normal animate-in fade-in select-none">
                                                        <button
                                                            onClick={() => {
                                                                setSortBy('name');
                                                                setSortDirection(sortBy === 'name' && sortDirection === 'asc' ? 'desc' : 'asc');
                                                                setShowSortMenu(false);
                                                            }}
                                                            className="w-full px-3.5 py-2 flex items-center justify-between text-left font-normal text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3] hover:bg-[#F0F4F9] dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                                                        >
                                                            <span className="font-normal text-[13px]">Tên tài liệu</span>
                                                            {sortBy === 'name' && <Check className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA]" />}
                                                        </button>
                                                        <button
                                                            onClick={() => {
                                                                setSortBy('updatedAt');
                                                                setSortDirection(sortBy === 'updatedAt' && sortDirection === 'desc' ? 'asc' : 'desc');
                                                                setShowSortMenu(false);
                                                            }}
                                                            className="w-full px-3.5 py-2 flex items-center justify-between text-left font-normal text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3] hover:bg-[#F0F4F9] dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                                                        >
                                                            <span className="font-normal text-[13px]">Ngày sửa đổi</span>
                                                            {sortBy === 'updatedAt' && <Check className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA]" />}
                                                        </button>
                                                        <button
                                                            onClick={() => {
                                                                setSortBy('size');
                                                                setSortDirection(sortBy === 'size' && sortDirection === 'asc' ? 'desc' : 'asc');
                                                                setShowSortMenu(false);
                                                            }}
                                                            className="w-full px-3.5 py-2 flex items-center justify-between text-left font-normal text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3] hover:bg-[#F0F4F9] dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                                                        >
                                                            <span className="font-normal text-[13px]">Kích thước tệp</span>
                                                            {sortBy === 'size' && <Check className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA]" />}
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#F2F2F2] dark:divide-slate-800/50">
                                    {loadingFiles ? (
                                        [1, 2, 3, 4, 5].map((i) => (
                                            <tr key={i} className="animate-pulse">
                                                <td className="px-3 py-2 text-center">
                                                    <div className="w-4 h-4 bg-gray-200 rounded mx-auto" />
                                                </td>
                                                <td className="px-4 py-2">
                                                    <div className="h-4 bg-gray-200 rounded w-48 mb-1" />
                                                    <div className="h-3 bg-gray-100 rounded w-28" />
                                                </td>
                                                <td className="px-4 py-2">
                                                    <div className="h-4 bg-gray-100 rounded w-28" />
                                                </td>
                                                <td className="px-4 py-2">
                                                    <div className="h-4 bg-gray-100 rounded w-16" />
                                                </td>
                                                <td className="px-4 py-2">
                                                    <div className="h-4 bg-gray-100 rounded w-12" />
                                                </td>
                                                <td className="px-4 py-2 text-right">
                                                    <div className="h-4 bg-gray-100 rounded w-8 ml-auto" />
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <>
                                            {/* Subfolders Rendered First (Google Drive Style) */}
                                            {displayedSubFolders.map((subFolder: any) => {
                                                const isFolderMenuOpen = activeRowMenuId === `folder_${subFolder.id}`;
                                                return (
                                                    <tr
                                                        key={`folder_${subFolder.id}`}
                                                        onClick={() => navigateToFolder(subFolder.id, subFolder.name)}
                                                        onContextMenu={(e) => handleOpenFolderContextMenu(subFolder, e)}
                                                        onDragOver={(e) => {
                                                            e.preventDefault();
                                                            e.dataTransfer.dropEffect = 'move';
                                                            if (dragOverFolderId !== subFolder.id) setDragOverFolderId(subFolder.id);
                                                        }}
                                                        onDragLeave={() => {
                                                            if (dragOverFolderId === subFolder.id) setDragOverFolderId(null);
                                                        }}
                                                        onDrop={async (e) => {
                                                            e.preventDefault();
                                                            setDragOverFolderId(null);
                                                            try {
                                                                const rawJson = e.dataTransfer.getData('application/json');
                                                                let fileIds: (string | number)[] = [];
                                                                if (rawJson) {
                                                                    const parsed = JSON.parse(rawJson);
                                                                    fileIds = parsed.fileIds || [];
                                                                }
                                                                if (!fileIds.length) {
                                                                    const rawText = e.dataTransfer.getData('text/plain');
                                                                    if (rawText) fileIds = [rawText];
                                                                }
                                                                if (fileIds.length > 0) {
                                                                    await handleMoveFiles(fileIds, subFolder.id, subFolder.name);
                                                                }
                                                            } catch (err) {
                                                                console.error('Drop error:', err);
                                                            }
                                                        }}
                                                        className={`transition-colors group cursor-pointer border-b border-[#F2F2F2] dark:border-slate-800/50 h-10 ${
                                                            dragOverFolderId === subFolder.id
                                                                ? 'bg-[#c2e7ff]/60 dark:bg-blue-900/40 ring-2 ring-[#0b57d0]'
                                                                : 'hover:bg-[#F2F6FC] dark:hover:bg-slate-800/50'
                                                        }`}
                                                    >
                                                        {/* Checkbox */}
                                                        <td className="px-3 py-2 text-center w-12" onClick={(e) => e.stopPropagation()}>
                                                            <button
                                                                type="button"
                                                                onClick={() => navigateToFolder(subFolder.id, subFolder.name)}
                                                                className="text-gray-400 hover:text-[#0B57D0] transition-opacity cursor-pointer opacity-0 group-hover:opacity-100"
                                                            >
                                                                <Square className="w-4 h-4" />
                                                            </button>
                                                        </td>

                                                        {/* Folder Name */}
                                                        <td className="px-4 py-2 min-w-[220px]">
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <Folder className="w-4.5 h-4.5 text-[#444746] dark:text-slate-300 fill-[#444746] dark:fill-slate-400 shrink-0" />
                                                                <span
                                                                    className="font-normal text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3] truncate max-w-[280px] sm:max-w-[400px]"
                                                                    title={subFolder.name}
                                                                >
                                                                    {subFolder.name}
                                                                </span>
                                                            </div>
                                                        </td>

                                                        {/* Owner */}
                                                        <td className="px-4 py-2 whitespace-nowrap w-36 text-[#444746] dark:text-[#C4C7C5] font-normal">
                                                            {(() => {
                                                                const isFolderOwner = Boolean(
                                                                    (currentUser?.email && subFolder.ownerEmail && currentUser.email.toLowerCase() === subFolder.ownerEmail.toLowerCase()) ||
                                                                    (currentUser?.name && subFolder.ownerName && (
                                                                        currentUser.name.toLowerCase().includes(subFolder.ownerName.toLowerCase()) ||
                                                                        subFolder.ownerName.toLowerCase().includes(currentUser.name.toLowerCase())
                                                                    ))
                                                                );
                                                                const folderOwnerDisplayName = isFolderOwner ? 'tôi' : (subFolder.ownerName || 'Admin');
                                                                const folderOwnerAvatarLetter = isFolderOwner
                                                                    ? (currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : (subFolder.ownerName ? subFolder.ownerName.charAt(0).toUpperCase() : 'T'))
                                                                    : folderOwnerDisplayName.charAt(0).toUpperCase();
                                                                const folderAvatarColor = getAvatarColor(isFolderOwner ? (currentUser?.name || subFolder.ownerName || 'tôi') : folderOwnerDisplayName);

                                                                return (
                                                                    <div className="flex items-center gap-1.5 min-w-0" title={`Chủ sở hữu: ${subFolder.ownerName || folderOwnerDisplayName}`}>
                                                                        <UserAvatar
                                                                            name={folderOwnerDisplayName}
                                                                            email={subFolder.ownerEmail}
                                                                            avatarUrl={(subFolder as any).ownerAvatarUrl}
                                                                            isCurrentUser={isFolderOwner}
                                                                            size="sm"
                                                                        />
                                                                        <span className="truncate text-[12px] max-w-[120px]">{folderOwnerDisplayName}</span>
                                                                    </div>
                                                                );
                                                            })()}
                                                        </td>

                                                        {/* Date Modified */}
                                                        <td className="px-4 py-2 whitespace-nowrap text-[#444746] dark:text-[#C4C7C5] text-[12.5px] font-normal w-36">
                                                            {subFolder.updatedAt ? formatGoogleDriveDate(subFolder.updatedAt) : '—'}
                                                        </td>

                                                        {/* File size */}
                                                        <td className="px-4 py-2 whitespace-nowrap text-[#444746] dark:text-[#C4C7C5] text-[12.5px] font-normal">
                                                            —
                                                        </td>

                                                        {/* Action 3-dots */}
                                                        <td className="px-4 py-2 whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                                                            <div className="relative inline-block text-left">
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => handleOpenFolderContextMenu(subFolder, e)}
                                                                    className={`folder-menu-trigger p-1.5 rounded-full hover:bg-gray-200/70 dark:hover:bg-slate-700 text-gray-500 transition-colors cursor-pointer ${
                                                                        folderActionMenu?.folder.id === subFolder.id ? 'bg-gray-200 dark:bg-slate-700 text-blue-600' : ''
                                                                    }`}
                                                                    title="Tùy chọn thư mục"
                                                                >
                                                                    <MoreVertical className="w-4 h-4 pointer-events-none" />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}

                                            {/* Files List */}
                                            {filteredFiles.map((file) => {
                                                const isSelected = selectedFileIds.includes(file.id.toString());
                                                const isOwner = Boolean(
                                                    (currentUser?.email && file.uploadedByEmail && currentUser.email.toLowerCase() === file.uploadedByEmail.toLowerCase()) ||
                                                    (currentUser?.name && (
                                                        (file.owner && currentUser.name.toLowerCase().includes(file.owner.toLowerCase())) ||
                                                        (file.uploadedByName && currentUser.name.toLowerCase().includes(file.uploadedByName.toLowerCase())) ||
                                                        (file.owner && file.owner.toLowerCase().includes(currentUser.name.toLowerCase())) ||
                                                        (file.uploadedByName && file.uploadedByName.toLowerCase().includes(currentUser.name.toLowerCase()))
                                                    ))
                                                );
                                                const canMove = isAdmin || isOwner;
                                                const isStarred = starredIds.includes(file.id.toString());

                                                const ownerDisplayName = isOwner ? 'tôi' : (file.uploadedByName || file.owner || 'Admin');
                                                const ownerAvatarLetter = isOwner
                                                    ? (currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : (file.uploadedByName ? file.uploadedByName.charAt(0).toUpperCase() : 'T'))
                                                    : (ownerDisplayName.charAt(0).toUpperCase());
                                                const avatarClass = getAvatarColor(isOwner ? (currentUser?.name || file.uploadedByName || 'tôi') : ownerDisplayName);

                                                const fileExt = file.fileType || file.name.split('.').pop() || '';
                                                const typeConfig = getFileTypeConfig(fileExt);
                                                const TypeIcon = typeConfig.icon;

                                                return (
                                                <tr
                                                    key={file.id}
                                                    draggable={canMove}
                                                    onClick={() => handleRowClick(file)}
                                                    onDoubleClick={() => handleOpenInGoogleDocs(file)}
                                                    onContextMenu={(e) => handleContextMenu(file, e)}
                                                    onDragStart={(e) => {
                                                        if (!canMove) {
                                                            e.preventDefault();
                                                            return;
                                                        }
                                                        handleFileDragStart(file, e);
                                                    }}
                                                    className={`hover:bg-[#F2F6FC] dark:hover:bg-slate-800/50 transition-colors group cursor-pointer border-b border-[#F2F2F2] dark:border-slate-800/50 h-10 ${
                                                        isSelected ? 'bg-[#C2E7FF]/40 dark:bg-blue-950/40' : ''
                                                    }`}
                                                >
                                                    {/* Checkbox */}
                                                    <td
                                                        className="px-3 py-2 text-center w-12"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={(e) => toggleSelectFile(file, e)}
                                                            className={`hover:text-[#0B57D0] transition-opacity cursor-pointer ${
                                                                isSelected
                                                                    ? 'opacity-100 text-[#0B57D0]'
                                                                    : 'opacity-0 group-hover:opacity-100 text-gray-400'
                                                            }`}
                                                        >
                                                            {isSelected ? (
                                                                <CheckSquare className="w-4 h-4 text-[#0B57D0]" />
                                                            ) : (
                                                                <Square className="w-4 h-4" />
                                                            )}
                                                        </button>
                                                    </td>

                                                    {/* File Name & Format */}
                                                    <td className="px-4 py-2 min-w-[220px]">
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <div
                                                                className={`w-5 h-5 rounded flex items-center justify-center shrink-0 ${typeConfig.bgColor} ${typeConfig.color}`}
                                                            >
                                                                <TypeIcon className="w-3.5 h-3.5" />
                                                            </div>
                                                            <div className="flex flex-col min-w-0 flex-1">
                                                                <div className="flex items-center gap-2 min-w-0">
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleRowClick(file);
                                                                            handleOpenInGoogleDocs(file);
                                                                        }}
                                                                        onDoubleClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleOpenInGoogleDocs(file);
                                                                        }}
                                                                        className="font-normal text-[13px] text-[#1F1F1F] dark:text-[#E3E3E3] group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate max-w-[240px] sm:max-w-[340px] transition-colors hover:underline text-left cursor-pointer"
                                                                        title={file.name}
                                                                    >
                                                                        {file.name}
                                                                    </button>
                                                                    {file.tags && file.tags.length > 0 && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                setEditingTagsFile(file);
                                                                            }}
                                                                            title={`Nhãn: ${file.tags.join(', ')}`}
                                                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-normal text-[#5F6368] dark:text-slate-400 hover:bg-[#E8EEF7] dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                                                                        >
                                                                            <Tag className="w-3 h-3" />
                                                                            <span>{file.tags.length}</span>
                                                                        </button>
                                                                    )}
                                                                </div>
                                                                {selectedFolder === 'all' && file.folderId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            navigateToFolder(file.folderId!, file.folderName || 'Thư mục');
                                                                        }}
                                                                        className="inline-flex items-center gap-1 text-[11px] text-[#5f6368] dark:text-slate-400 hover:text-[#0B57D0] dark:hover:text-[#A8C7FA] truncate max-w-[320px] mt-0.5 text-left cursor-pointer"
                                                                        title={folderPathMap.get(file.folderId.toString()) || file.folderName || ''}
                                                                    >
                                                                        <Folder className="w-3 h-3 shrink-0" />
                                                                        <span className="truncate">
                                                                            {folderPathMap.get(file.folderId.toString()) || file.folderName}
                                                                        </span>
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* Owner (Chủ sở hữu) */}
                                                    <td className="px-4 py-2 whitespace-nowrap w-36 text-[#444746] dark:text-[#C4C7C5] font-normal">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <UserAvatar
                                                                name={ownerDisplayName}
                                                                email={file.uploadedByEmail}
                                                                avatarUrl={(file as any).uploadedByAvatarUrl || (file as any).avatarUrl}
                                                                isCurrentUser={isOwner}
                                                                size="sm"
                                                            />
                                                            <span className="truncate text-[12px] max-w-[120px]">
                                                                {ownerDisplayName}
                                                            </span>
                                                        </div>
                                                    </td>

                                                    {/* Date Modified (Ngày sửa đổi) */}
                                                    <td className="px-4 py-2 text-[#444746] dark:text-[#C4C7C5] whitespace-nowrap text-[12.5px] font-normal w-36">
                                                        {formatGoogleDriveDate(file.updatedAt)}
                                                    </td>

                                                    {/* File Size */}
                                                    <td className="px-4 py-2 text-[#444746] dark:text-[#C4C7C5] whitespace-nowrap text-[12.5px] font-normal w-24">
                                                        {file.size || '—'}
                                                    </td>

                                                    {/* ── GOOGLE DRIVE QUICK ACTIONS & CONTEXT MENU ── */}
                                                    <td
                                                        className="px-4 py-2 text-right whitespace-nowrap"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <div className="flex items-center justify-end gap-1">
                                                            {/* Quick action buttons appear on row hover or when selected */}
                                                            <div
                                                                className={`flex items-center gap-0.5 transition-opacity ${
                                                                    isSelected
                                                                        ? 'opacity-100'
                                                                        : 'opacity-0 group-hover:opacity-100'
                                                                }`}
                                                            >
                                                                {/* Share */}
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        if (isAdmin || isFileOwner(file)) {
                                                                            setShareTarget({
                                                                                isOpen: true,
                                                                                fileId: file.id,
                                                                                fileName: file.name,
                                                                            });
                                                                        } else {
                                                                            setShowRequestAccessModal(true);
                                                                        }
                                                                    }}
                                                                    className="p-1.5 rounded-full hover:bg-gray-200/80 dark:hover:bg-slate-700 text-gray-500 hover:text-blue-600 transition cursor-pointer"
                                                                    title="Chia sẻ"
                                                                >
                                                                    <UserPlus className="w-3.5 h-3.5" />
                                                                </button>

                                                                {/* Download */}
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleDownloadFile(file.id, file.name);
                                                                    }}
                                                                    className="p-1.5 rounded-full hover:bg-gray-200/80 dark:hover:bg-slate-700 text-gray-500 hover:text-blue-600 transition cursor-pointer"
                                                                    title="Tải xuống"
                                                                >
                                                                    <Download className="w-3.5 h-3.5" />
                                                                </button>

                                                                {/* Rename */}
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setRenamingFile(file);
                                                                    }}
                                                                    className="p-1.5 rounded-full hover:bg-gray-200/80 dark:hover:bg-slate-700 text-gray-500 hover:text-blue-600 transition cursor-pointer"
                                                                    title="Đổi tên"
                                                                >
                                                                    <Edit3 className="w-3.5 h-3.5" />
                                                                </button>

                                                                {/* Star */}
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => toggleStar(file.id, e)}
                                                                    className={`p-1.5 rounded-full hover:bg-gray-200/80 dark:hover:bg-slate-700 transition cursor-pointer ${
                                                                        isStarred
                                                                            ? 'text-amber-500 fill-amber-400'
                                                                            : 'text-gray-400 hover:text-amber-500'
                                                                    }`}
                                                                    title={
                                                                        isStarred
                                                                            ? 'Xóa khỏi có gắn dấu sao'
                                                                            : 'Gắn dấu sao'
                                                                    }
                                                                >
                                                                    <Star
                                                                        className={`w-3.5 h-3.5 ${
                                                                            isStarred ? 'fill-amber-400' : ''
                                                                        }`}
                                                                    />
                                                                </button>
                                                            </div>

                                                            {/* 3-dots Menu Button & Google Drive Context Menu */}
                                                            <div className="relative inline-block text-left">
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleContextMenu(file, e);
                                                                    }}
                                                                    className={`menu-trigger-btn p-1.5 rounded-full hover:bg-gray-200/80 dark:hover:bg-slate-700 transition cursor-pointer ${
                                                                        contextMenu?.file.id === file.id
                                                                            ? 'bg-gray-200 dark:bg-slate-700 text-blue-600'
                                                                            : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                                                                    }`}
                                                                    title="Tùy chọn khác"
                                                                >
                                                                    <MoreVertical className="w-4 h-4 pointer-events-none" />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </>
                                )}

                                {!loadingFiles && displayedSubFolders.length === 0 && filteredFiles.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-5 py-12 text-center text-gray-400 dark:text-slate-500"
                                        >
                                            <div className="flex flex-col items-center justify-center gap-2">
                                                <Folder className="w-8 h-8 text-gray-300 dark:text-slate-600" />
                                                <span className="text-xs">
                                                    Thư mục này trống
                                                </span>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    ) : (
                        /* ── GOOGLE DRIVE GRID VIEW (PREVIEW CARDS) ── */
                        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
                            {/* Subfolders section */}
                            {displayedSubFolders.length > 0 && (
                                <div className="col-span-full">
                                    <h3 className="text-xs font-semibold text-gray-500 dark:text-slate-400 uppercase tracking-wider mb-2.5">
                                        Thư mục
                                    </h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 mb-5">
                                        {displayedSubFolders.map((subFolder: any) => (
                                            <div
                                                key={`grid_folder_${subFolder.id}`}
                                                onClick={() => navigateToFolder(subFolder.id, subFolder.name)}
                                                onContextMenu={(e) => {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    handleOpenFolderContextMenu(subFolder, e);
                                                }}
                                                className="flex items-center justify-between p-3.5 rounded-2xl bg-[#f0f4f9] hover:bg-[#e6edf7] dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-transparent hover:border-gray-300 dark:hover:border-slate-700 transition cursor-pointer group shadow-2xs"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                    <Folder className="w-5 h-5 text-gray-700 dark:text-slate-200 fill-gray-500/20 shrink-0" />
                                                    <span className="text-xs font-medium text-gray-800 dark:text-slate-100 truncate" title={subFolder.name}>
                                                        {subFolder.name}
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleOpenFolderContextMenu(subFolder, e)}
                                                    className={`folder-menu-trigger p-1 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-700 transition cursor-pointer shrink-0 ${
                                                        folderActionMenu?.folder.id === subFolder.id ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-white' : 'opacity-0 group-hover:opacity-100'
                                                    }`}
                                                    title="Tùy chọn thư mục"
                                                >
                                                    <MoreVertical className="w-3.5 h-3.5 pointer-events-none" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {displayedSubFolders.length > 0 && filteredFiles.length > 0 && (
                                <h3 className="text-xs font-semibold text-gray-500 dark:text-slate-400 uppercase tracking-wider mb-1 col-span-full">
                                    Tệp
                                </h3>
                            )}

                            {!loadingFiles && displayedSubFolders.length === 0 && filteredFiles.length === 0 && (
                                <div className="col-span-full py-12 flex flex-col items-center justify-center gap-2 text-gray-400 dark:text-slate-500">
                                    <Folder className="w-8 h-8 text-gray-300 dark:text-slate-600" />
                                    <span className="text-xs">Thư mục này trống</span>
                                </div>
                            )}

                            {filteredFiles.map((file) => {
                                const isSelected = selectedFileIds.includes(file.id.toString());
                                const isStarred = starredIds.includes(file.id.toString());
                                const isOwner = Boolean(
                                    (currentUser?.email && file.uploadedByEmail && currentUser.email.toLowerCase() === file.uploadedByEmail.toLowerCase()) ||
                                    (currentUser?.name && (
                                        (file.owner && currentUser.name.toLowerCase().includes(file.owner.toLowerCase())) ||
                                        (file.uploadedByName && currentUser.name.toLowerCase().includes(file.uploadedByName.toLowerCase())) ||
                                        (file.owner && file.owner.toLowerCase().includes(currentUser.name.toLowerCase())) ||
                                        (file.uploadedByName && file.uploadedByName.toLowerCase().includes(currentUser.name.toLowerCase()))
                                    ))
                                );
                                const canMove = isAdmin || isOwner;

                                const ownerDisplayName = isOwner ? 'tôi' : (file.uploadedByName || file.owner || 'Admin');
                                const ownerAvatarLetter = isOwner
                                    ? (currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : (file.uploadedByName ? file.uploadedByName.charAt(0).toUpperCase() : 'T'))
                                    : (ownerDisplayName.charAt(0).toUpperCase());
                                const avatarClass = getAvatarColor(isOwner ? (currentUser?.name || file.uploadedByName || 'tôi') : ownerDisplayName);

                                const fileExt = file.fileType || file.name.split('.').pop() || '';
                                const typeConfig = getFileTypeConfig(fileExt);
                                const TypeIcon = typeConfig.icon;

                                return (
                                    <div
                                        key={file.id}
                                        draggable={canMove}
                                        onDragStart={(e) => {
                                            if (!canMove) {
                                                e.preventDefault();
                                                return;
                                            }
                                            handleFileDragStart(file, e);
                                        }}
                                        onContextMenu={(e) => handleContextMenu(file, e)}
                                        onClick={() => handleRowClick(file)}
                                        onDoubleClick={() => handleOpenInGoogleDocs(file)}
                                        className={`bg-[#f0f4f9] hover:bg-[#e6edf7] dark:bg-slate-800/80 dark:hover:bg-slate-800 rounded-2xl p-3 flex flex-col justify-between transition-all duration-150 border group relative shadow-2xs hover:shadow-sm cursor-pointer ${
                                            isSelected
                                                ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/60 dark:bg-blue-950/40'
                                                : 'border-transparent hover:border-gray-200/90 dark:hover:border-slate-700/80'
                                        }`}
                                    >
                                        <div>
                                            {/* Top Row: File icon + Name + 3-dots */}
                                            <div className="flex items-center justify-between gap-1.5 min-w-0">
                                                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                    <div
                                                        className={`w-5 h-5 rounded flex items-center justify-center shrink-0 ${typeConfig.bgColor} ${typeConfig.color}`}
                                                    >
                                                        <TypeIcon className="w-3.5 h-3.5" />
                                                    </div>
                                                    <span
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleRowClick(file);
                                                            handleOpenInGoogleDocs(file);
                                                        }}
                                                        onDoubleClick={(e) => {
                                                            e.stopPropagation();
                                                            handleOpenInGoogleDocs(file);
                                                        }}
                                                        className="text-xs font-medium text-gray-800 dark:text-slate-100 truncate hover:underline cursor-pointer"
                                                        title={file.name}
                                                    >
                                                        {file.name}
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-0.5">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => toggleStar(file.id, e)}
                                                        className={`p-1 rounded-full hover:bg-white/80 dark:hover:bg-slate-700 transition ${
                                                            isStarred
                                                                ? 'text-amber-500 fill-amber-400'
                                                                : 'text-gray-400 opacity-0 group-hover:opacity-100 hover:text-amber-500'
                                                        }`}
                                                        title={
                                                            isStarred
                                                                ? 'Xóa khỏi có gắn dấu sao'
                                                                : 'Gắn dấu sao'
                                                        }
                                                    >
                                                        <Star
                                                            className={`w-3.5 h-3.5 ${
                                                                isStarred ? 'fill-amber-400' : ''
                                                            }`}
                                                        />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleContextMenu(file, e);
                                                        }}
                                                        className={`menu-trigger-btn p-1 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-slate-100 hover:bg-white/80 dark:hover:bg-slate-700 transition cursor-pointer shrink-0 ${
                                                            contextMenu?.file.id === file.id
                                                                ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-white'
                                                                : 'opacity-0 group-hover:opacity-100'
                                                        }`}
                                                        title="Tùy chọn khác"
                                                    >
                                                        <MoreVertical className="w-3.5 h-3.5 pointer-events-none" />
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Miniature Document Thumbnail Preview */}
                                            <div
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleRowClick(file);
                                                    handleOpenInGoogleDocs(file);
                                                }}
                                                className="w-full h-28 my-2 rounded-lg bg-white dark:bg-slate-950 border border-gray-200/80 dark:border-slate-800 overflow-hidden cursor-pointer shadow-2xs hover:shadow-xs transition relative group/preview"
                                                title={`Mở tệp: ${file.name}`}
                                            >
                                                <FileThumbnailPreview id={file.id} name={file.name} fileType={file.fileType} />
                                            </div>
                                        </div>

                                        {/* Bottom Card Info: Avatar + Open Button */}
                                        <div className="mt-1 flex items-center justify-between pt-1">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                <UserAvatar
                                                    name={ownerDisplayName}
                                                    email={file.uploadedByEmail}
                                                    avatarUrl={(file as any).uploadedByAvatarUrl || (file as any).avatarUrl}
                                                    isCurrentUser={isOwner}
                                                    size="sm"
                                                />
                                                <span className="text-[11px] text-gray-500 dark:text-slate-400 truncate">
                                                    {ownerDisplayName}
                                                </span>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleRowClick(file);
                                                    setShowDetailsDrawer(true);
                                                }}
                                                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-100/60 dark:hover:bg-blue-950/60 px-2.5 py-0.5 rounded-full transition cursor-pointer"
                                            >
                                                Mở
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                            </div>
                        )}
                    </div>
                </div>

                {/* 3. ── GOOGLE DRIVE DETAILS & ACTIVITY SLIDE-OUT DRAWER ── */}
                {showDetailsDrawer && (
                    <div className="w-[320px] bg-white dark:bg-[#1E1F20] rounded-[24px] border border-gray-200/70 dark:border-slate-800 flex flex-col shrink-0 h-full shadow-none z-20 overflow-hidden animate-in slide-in-from-right-4 duration-200">
                        {/* Drawer Header */}
                        <div className="px-4 py-3 border-b border-[#E0E2E0]/70 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                {effectiveDetailFile ? (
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
                                <h3 className="text-[13px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] truncate" title={activeDetailFolder ? activeDetailFolder.name : (effectiveDetailFile ? effectiveDetailFile.name : selectedFolderName)}>
                                    {activeDetailFolder ? activeDetailFolder.name : (effectiveDetailFile ? effectiveDetailFile.name : selectedFolderName)}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowDetailsDrawer(false)}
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
                                                ((currentUser as any)?.id && activeDetailFolder.ownerId != null && String(activeDetailFolder.ownerId) === String((currentUser as any).id)) ||
                                                (currentUser?.email && activeDetailFolder.ownerEmail && currentUser.email.toLowerCase() === activeDetailFolder.ownerEmail.toLowerCase()) ||
                                                (currentUser?.name && activeDetailFolder.ownerName && currentUser.name.toLowerCase() === activeDetailFolder.ownerName.toLowerCase())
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
                                                    onClick={() => navigateToFolder(activeDetailFolder.id, activeDetailFolder.name)}
                                                    className="w-full h-28 rounded-xl border border-gray-200 dark:border-slate-800 bg-[#F0F4F9]/70 dark:bg-slate-800/40 flex flex-col items-center justify-center gap-1.5 text-blue-600 cursor-pointer hover:bg-[#e4ebf5] dark:hover:bg-slate-800 transition"
                                                    title="Nhấp để mở thư mục"
                                                >
                                                    <Folder className="w-9 h-9 fill-blue-500/20" />
                                                    <span className="font-normal text-[12.5px] text-gray-800 dark:text-slate-100 truncate max-w-[240px]">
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
                                                        {fSharedDepts.map((d: any) => (
                                                            <div
                                                                key={`fdept-${d.id}-${d.subjectId}`}
                                                                className="h-6 px-2 rounded-full bg-[#EDF2FA] dark:bg-blue-950/50 text-[#0B57D0] dark:text-blue-300 flex items-center gap-1 text-[11px] font-medium shrink-0 border border-blue-200/60 dark:border-blue-800/60"
                                                                title={`Phòng ban: ${d.subjectName} (${d.level === 'EDITOR' ? 'Chỉnh sửa' : 'Xem'})`}
                                                            >
                                                                <Building2 className="w-3 h-3 shrink-0" />
                                                                <span className="truncate max-w-[80px]">{d.subjectName}</span>
                                                            </div>
                                                        ))}
                                                        {fSharedUsers.map((u: any) => (
                                                            <UserAvatar
                                                                key={`fusr-${u.id}-${u.subjectId}`}
                                                                name={u.subjectName || u.subjectDetail || 'User'}
                                                                email={u.subjectDetail}
                                                                avatarUrl={u.subjectAvatarUrl}
                                                                isCurrentUser={Boolean(currentUser?.email && u.subjectDetail && currentUser.email.toLowerCase() === u.subjectDetail.toLowerCase())}
                                                                size="md"
                                                                title={`${u.subjectName || u.subjectDetail} (${u.level === 'EDITOR' ? 'Chỉnh sửa' : 'Xem'})`}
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
                                                            {selectedFolderName || 'Kho dữ liệu'}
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
                                            onClick={() => {
                                                handleRowClick(effectiveDetailFile);
                                            }}
                                            className="w-full h-36 rounded-xl border border-gray-200 dark:border-slate-800 overflow-hidden relative bg-white dark:bg-slate-950 cursor-pointer shadow-none hover:shadow-xs transition group"
                                            title="Nhấp để chọn tệp"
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
                                            <span className="font-medium text-[12.5px]">{selectedFolderName}</span>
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

                                        // Danh sách các phòng ban và user được cấp quyền từ DB
                                        const sharedDepts = detailPermissions.filter((p) => p.subjectType === 'DEPARTMENT');
                                        const sharedUsers = detailPermissions.filter((p) => p.subjectType === 'USER');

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
                                                            if (isAdmin || isEffectiveOwner) {
                                                                setShareTarget({
                                                                    isOpen: true,
                                                                    fileId: effectiveDetailFile.id,
                                                                    fileName: effectiveDetailFile.name,
                                                                });
                                                            } else {
                                                                setShowRequestAccessModal(true);
                                                            }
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
                                        const isEffectiveOwner = !!(
                                            (currentUser?.email && effectiveDetailFile?.uploadedByEmail && currentUser.email.toLowerCase() === effectiveDetailFile.uploadedByEmail.toLowerCase()) ||
                                            (currentUser?.name && (
                                                effectiveDetailFile?.owner?.toLowerCase() === currentUser.name.toLowerCase() ||
                                                effectiveDetailFile?.uploadedByName?.toLowerCase() === currentUser.name.toLowerCase()
                                            ))
                                        );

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
                                                                navigateToFolder(
                                                                    effectiveDetailFile?.folderId || 'all',
                                                                    effectiveDetailFile?.folderName || 'Kho dữ liệu'
                                                                );
                                                            }}
                                                            className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-[#747775]/40 bg-white dark:bg-slate-800 text-[11px] font-normal text-[#1F1F1F] dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-700 transition cursor-pointer"
                                                        >
                                                            <Folder className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400 shrink-0" />
                                                            <span className="truncate max-w-[220px]">
                                                                {(effectiveDetailFile?.folderId && folderPathMap.get(effectiveDetailFile.folderId.toString())) ||
                                                                    effectiveDetailFile?.folderName ||
                                                                    selectedFolderName ||
                                                                    'Kho dữ liệu'}
                                                            </span>
                                                        </button>
                                                    </div>

                                                    {/* Chủ sở hữu */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Chủ sở hữu</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            {isEffectiveOwner ? 'tôi' : (effectiveDetailFile?.uploadedByName || effectiveDetailFile?.owner || 'Người dùng')}
                                                        </p>
                                                    </div>

                                                    {/* Lần sửa đổi gần đây nhất */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Lần sửa đổi gần đây nhất</p>
                                                        <div className="flex items-center gap-1 text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            <span>
                                                                {formatGoogleDriveDetailDate(effectiveDetailFile?.updatedAt)} bởi {isEffectiveOwner ? 'tôi' : (effectiveDetailFile?.uploadedByName || 'Người dùng')}
                                                            </span>
                                                            <History className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400 shrink-0" />
                                                        </div>
                                                    </div>

                                                    {/* Ngày tạo */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Ngày tạo</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            {formatGoogleDriveDetailDate((effectiveDetailFile as any)?.createdAt || effectiveDetailFile?.updatedAt)}
                                                        </p>
                                                    </div>

                                                    {/* Người tạo */}
                                                    <div>
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium">Người tạo</p>
                                                        <p className="text-[12px] font-normal text-[#1F1F1F] dark:text-slate-200 mt-0.5">
                                                            {isEffectiveOwner ? 'tôi' : (effectiveDetailFile?.uploadedByName || effectiveDetailFile?.owner || 'Người dùng')}
                                                        </p>
                                                    </div>

                                                    {/* Mô tả */}
                                                    <div className="pt-0.5 pb-2">
                                                        <p className="text-[11px] text-[#444746] dark:text-slate-400 font-medium mb-1">Mô tả</p>
                                                        <p className="text-[12px] leading-snug text-[#444746] dark:text-slate-300">
                                                            {(effectiveDetailFile as any)?.description || 'Chưa có mô tả'}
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
                                />
                            )}
                        </div>
                    </div>
                )}
            </div>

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
                        loadData();
                        if (activeDetailFolder?.id) {
                            forderService.getFolderPermissions(activeDetailFolder.id)
                                .then((perms) => setFolderDetailPermissions(perms || []))
                                .catch(() => {});
                        }
                        if (effectiveDetailFile?.id) {
                            fileManagementService.getFilePermissions(effectiveDetailFile.id)
                                .then((perms) => setDetailPermissions(perms || []))
                                .catch(() => {});
                        }
                    }}
                />
            )}

            {/* ── MODALS ── */}
            {showCreateFolder && (
                <CreateFolderModal
                    parentFolderName={selectedFolderName}
                    onClose={() => setShowCreateFolder(false)}
                    onCreate={async (name) => {
                        const trimmedName = name.trim();
                        const duplicate = currentSubFolders.some(
                            (f: any) => f.name?.trim().toLowerCase() === trimmedName.toLowerCase()
                        );
                        if (duplicate) {
                            const msg = `Thư mục "${trimmedName}" đã tồn tại trong ${selectedFolderName}`;
                            toast.error(msg);
                            throw new Error(msg);
                        }

                        
                        try {
                            const forderRequest: ForderCreateRequest = {
                                name: trimmedName,
                                parentId: selectedFolder === 'all' ? null : selectedFolder,
                            };
                            await forderService.createForder(forderRequest);
                            toast.success('Tạo thư mục thành công!');
                            setShowCreateFolder(false);
                            window.dispatchEvent(new CustomEvent('folder_tree_updated'));
                            await loadData(true);
                        } catch (error: any) {
                            toast.error(error?.message || 'Tạo thư mục thất bại');
                            throw error;
                        } 
                    }}
                />
            )}

            {showUploadFile && (
                <UploadFileModal
                    parentFolderName={selectedFolderName}
                    onClose={() => setShowUploadFile(false)}
                    onUpload={async (itemsToUpload) => {
                        if (itemsToUpload.length === 0) return;
                                                const count = itemsToUpload.length;
                        const firstName = itemsToUpload[0].file.name;
                                                try {
                            for (const item of itemsToUpload) {
                                const fd = new FormData();
                                fd.append('file', item.file);
                                if (selectedFolder && selectedFolder !== 'all') {
                                    fd.append('folderId', selectedFolder);
                                }
                                if (item.tags && item.tags.length > 0) {
                                    item.tags.forEach((t) => fd.append('tags', t));
                                }

                                // Capture real page 1 thumbnail for PDF, Image, DOCX, XLSX, TXT
                                try {
                                    const thumbBlob = await generateFileThumbnail(item.file);
                                    if (thumbBlob) {
                                        fd.append('thumbnail', thumbBlob, 'thumb.jpg');
                                    }
                                } catch (e) {
                                    console.warn('Thumbnail generation skipped:', e);
                                }

                                await fileManagementService.uploadFile(fd);
                            }
                            toast.success(
                                count === 1
                                    ? `Tải lên tài liệu thành công\nĐã lưu "${firstName}" vào "${selectedFolderName}".`
                                    : `Tải lên tài liệu thành công\nĐã lưu ${count} tài liệu vào "${selectedFolderName}".`,

                            );
                            await loadData(true);
                        } catch (err: any) {
                            const errorMsg = err?.message || (typeof err === 'string' ? err : 'Lỗi hệ thống khi tải tệp');
                            toast.error(`Tải lên tài liệu thất bại\n${errorMsg}`);
                            throw err;
                        } 
                    }}
                />
            )}

            {showPermissionModal && selectedFolder !== 'all' && (
                <PermissionModal
                    target={{
                        type: 'folder',
                        id: selectedFolder,
                        name: selectedFolderName,
                        childFileCount: filteredFiles.length,
                        childFolderCount: 0,
                    }}
                    onClose={() => setShowPermissionModal(false)}
                />
            )}

            <RequestAccessModal
                isOpen={showRequestAccessModal}
                folderId={requestAccessTarget?.folderId ?? (selectedFolder !== 'all' && !isNaN(Number(selectedFolder)) ? Number(selectedFolder) : undefined)}
                folderName={requestAccessTarget?.folderName ?? (requestAccessTarget?.folderId ? undefined : selectedFolderName)}
                fileId={requestAccessTarget?.fileId}
                fileName={requestAccessTarget?.fileName}
                onClose={() => {
                    setShowRequestAccessModal(false);
                    setRequestAccessTarget(null);
                }}
            />

            <TagManagementModal
                isOpen={!!editingTagsFile}
                file={editingTagsFile}
                onClose={() => setEditingTagsFile(null)}
                onSuccess={(updatedFile) => {
                    setFiles((prev) => prev.map((f) => (f.id === updatedFile.id ? updatedFile : f)));
                    setActiveDetailFile((prev) => (prev?.id === updatedFile.id ? updatedFile : prev));
                    setEditingTagsFile(null);
                }}
            />

            {renamingFolder && (
                <RenameFolderModal
                    currentName={renamingFolder.name}
                    onClose={() => setRenamingFolder(null)}
                    onRename={handleRenameFolder}
                />
            )}

            {renamingFile && (
                <RenameFileModal
                    currentName={renamingFile.name}
                    onClose={() => setRenamingFile(null)}
                    onRename={handleRenameFileSubmit}
                />
            )}

            {movingFile && (
                <MoveFileModal
                    file={movingFile}
                    folderTree={folderTree}
                    onClose={() => setMovingFile(null)}
                    onMove={(targetFolderId, targetFolderName) =>
                        handleMoveFiles(movingFile.id.toString(), targetFolderId, targetFolderName)
                    }
                />
            )}

            {/* Google Drive Folder Context Menu (Right Click) */}
            {folderContextMenu.isOpen && (
                <FolderContextMenu
                    isOpen={folderContextMenu.isOpen}
                    position={folderContextMenu.position}
                    folder={folderContextMenu.folder}
                    onClose={() => setFolderContextMenu((prev) => ({ ...prev, isOpen: false }))}
                    onNewFolder={(f) => {
                        setSelectedFolder(f.id.toString());
                        setSelectedFolderName(f.name);
                        setShowCreateFolder(true);
                    }}
                    onDownload={async (f) => {
                        const toastId = `dl-folder-${f.id}`;
                        toast.loading(`Đang nén và tải xuống thư mục "${f.name}"...`, { id: toastId });
                        try {
                            await forderService.downloadFolder(f.id, f.name);
                            toast.success(`Đã tải xuống thư mục "${f.name}"`, { id: toastId });
                        } catch (err: any) {
                            toast.error(err?.message || 'Không thể tải xuống thư mục', { id: toastId });
                        }
                    }}
                    onRename={(f) => {
                        setRenamingFolder({ id: f.id, name: f.name });
                    }}
                    onAskGemini={(f) => {
                        router.push(`/ai?folderId=${f.id}&folderName=${encodeURIComponent(f.name)}`);
                    }}
                    onShare={(f) => {
                        setShareTarget({
                            isOpen: true,
                            folderId: f.id,
                            folderName: f.name,
                        });
                    }}
                    onOrganize={(f) => {
                        toast(`Thư mục: ${f.name}`, { icon: '📁' });
                    }}
                    onFolderInfo={(f) => {
                        setActiveDetailFile(null);
                        setActiveDetailFolder(f);
                        setDetailActiveTab('details');
                        setShowDetailsDrawer(true);
                    }}
                    onDelete={(f) => {
                        handleDeleteFolder(f.id, f.name);
                    }}
                />
            )}

            {/* SHARED GOOGLE DRIVE FLOATING CONTEXT MENU FOR FILES */}
            <FileContextMenu
                contextMenu={contextMenu}
                onClose={() => setContextMenu(null)}
                onOpenWithGoogleDocs={handleOpenInGoogleDocs}
                onOpenWithOnlyOffice={(f) => {
                    recordFileOpened(f.id);
                    setOnlyOfficeModalFile(f);
                }}
                onDownload={(f) => handleDownloadFile(f.id, f.name)}
                onRename={(f) => setRenamingFile(f)}
                onCopy={handleCopyFile}
                onAskGemini={(f) => router.push(`/ai?fileId=${f.id}&fileName=${encodeURIComponent(f.name)}`)}
                onExtractData={(f) => setExtractModalFile(f)}
                onShare={(f) => {
                    if (isAdmin || isFileOwner(f)) {
                        setShareTarget({ isOpen: true, fileId: f.id, fileName: f.name });
                    } else {
                        setShowRequestAccessModal(true);
                    }
                }}
                onToggleStar={(f, e) => toggleStar(f.id, e)}
                isStarred={Boolean(contextMenu && starredIds.includes(contextMenu.file.id.toString()))}
                onViewDetails={(f) => {
                    setActiveDetailFolder(null);
                    setActiveDetailFile(f);
                    setDetailActiveTab('details');
                    setShowDetailsDrawer(true);
                }}
                onViewActivity={(f) => {
                    setActiveDetailFolder(null);
                    setActiveDetailFile(f);
                    setDetailActiveTab('activity');
                    setShowDetailsDrawer(true);
                }}
                onManageVersions={(f) => setVersionModalFile(f)}
                onManageTags={(f) => setEditingTagsFile(f)}
                onDelete={(f) => handleDeleteFile(f.id)}
                selectedCount={selectedFileIds.length}
            />

            {/* SHARED GOOGLE DRIVE FLOATING CONTEXT MENU FOR FOLDERS */}
            <FolderActionMenu
                menu={folderActionMenu}
                onClose={() => setFolderActionMenu(null)}
                onDownloadFolder={async (f) => {
                    const toastId = `dl-folder-${f.id}`;
                    toast.loading(`Đang nén và tải xuống thư mục "${f.name}"...`, { id: toastId });
                    try {
                        await forderService.downloadFolder(f.id, f.name);
                        toast.success(`Đã tải xuống thư mục "${f.name}"`, { id: toastId });
                    } catch (err: any) {
                        toast.error(err?.message || 'Không thể tải xuống thư mục', { id: toastId });
                    }
                }}
                onRenameFolder={(f) => setRenamingFolder({ id: f.id, name: f.name })}
                onAskGemini={(f) => router.push(`/ai?folderId=${f.id}&folderName=${encodeURIComponent(f.name)}`)}
                onShareFolder={(f) => {
                    setShareTarget({
                        isOpen: true,
                        folderId: f.id,
                        folderName: f.name,
                    });
                }}
                onFolderInfo={(f) => {
                    setActiveDetailFile(null);
                    setActiveDetailFolder(f);
                    setDetailActiveTab('details');
                    setShowDetailsDrawer(true);
                }}
                onDeleteFolder={(f) => handleDeleteFolder(f.id, f.name)}
            />

            {/* ONLYOFFICE ONLINE EDITOR MODAL */}
            {onlyOfficeModalFile && (
                <OnlyOfficeEditorModal
                    file={onlyOfficeModalFile}
                    onClose={() => setOnlyOfficeModalFile(null)}
                    onFileSaved={() => loadData(false)}
                />
            )}

            {/* AI DATA EXTRACTION MODAL */}
            {extractModalFile && (
                <FileExtractionModal
                    file={extractModalFile}
                    onClose={() => setExtractModalFile(null)}
                />
            )}

            {/* VERSION MANAGEMENT MODAL */}
            {versionModalFile && (
                <VersionManagementModal
                    file={versionModalFile}
                    onClose={() => setVersionModalFile(null)}
                    onVersionUploaded={() => loadData(false)}
                />
            )}

            {/* GOOGLE DRIVE DARK SNACKBAR TOAST FOR MOVE FILE */}
            {moveToast && (
                <div className="fixed bottom-4 left-4 z-[9999] flex items-center gap-4 bg-[#202124] text-white px-4 py-2.5 rounded-[4px] shadow-2xl border border-white/10 animate-in fade-in slide-in-from-bottom-2 duration-150 select-none">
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
                            onClick={() => setMoveToast(null)}
                            className="p-1 text-gray-400 hover:text-white rounded-full transition cursor-pointer hover:bg-white/10"
                            title="Đóng"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* CONFIRM DELETE MODAL (Google Drive style) */}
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

            {/* In-App File Preview Modal */}
            {previewModal && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 sm:p-6"
                    onClick={() => {
                        if (previewModal.blobUrl) URL.revokeObjectURL(previewModal.blobUrl);
                        setPreviewModal(null);
                    }}
                >
                    <div
                        className="w-full max-w-4xl h-[82vh] bg-white dark:bg-[#1E1F20] rounded-2xl shadow-2xl border border-gray-200 dark:border-neutral-800 flex flex-col overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 dark:border-neutral-800 shrink-0">
                            <h3 className="text-[15px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] truncate pr-4">
                                {previewModal.name}
                            </h3>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleDownloadFile(previewModal.id, previewModal.name)}
                                    className="h-8 px-3.5 rounded-full border border-[#747775]/40 hover:bg-[#F0F4F9] dark:hover:bg-neutral-800 text-[12.5px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3] inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Tải xuống</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (previewModal.blobUrl) URL.revokeObjectURL(previewModal.blobUrl);
                                        setPreviewModal(null);
                                    }}
                                    className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-neutral-800 text-gray-500 cursor-pointer"
                                    title="Đóng"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 overflow-auto bg-[#F8FAFD] dark:bg-[#131314] p-4 flex items-center justify-center relative">
                            {/* Dynamic Security Watermark Overlay (chống chụp màn hình / truy vết rò rỉ nội bộ) */}
                            <div
                                aria-hidden="true"
                                className="pointer-events-none select-none absolute inset-0 z-20 overflow-hidden grid grid-cols-3 grid-rows-3 place-items-center opacity-[0.11] dark:opacity-[0.14]"
                            >
                                {Array.from({ length: 9 }).map((_, wi) => (
                                    <span
                                        key={wi}
                                        className="text-[12px] font-medium tracking-widest uppercase text-slate-800 dark:text-slate-200 -rotate-24 whitespace-nowrap"
                                    >
                                        {(currentUser?.email || 'enterprise-user') + ' • ' + new Date().toLocaleDateString('vi-VN') + ' • BẢO MẬT'}
                                    </span>
                                ))}
                            </div>
                            {previewModal.textContent !== undefined ? (
                                <pre className="w-full h-full overflow-auto bg-white dark:bg-[#1E1F20] border border-gray-200 dark:border-neutral-800 rounded-xl p-5 text-[13px] leading-relaxed text-[#1F1F1F] dark:text-neutral-200 whitespace-pre-wrap font-mono">
                                    {previewModal.textContent}
                                </pre>
                            ) : previewModal.ext === 'pdf' && previewModal.blobUrl ? (
                                <iframe
                                    src={previewModal.blobUrl}
                                    title={previewModal.name}
                                    className="w-full h-full rounded-xl border border-gray-200 dark:border-neutral-800 bg-white"
                                />
                            ) : previewModal.blobUrl ? (
                                <img
                                    src={previewModal.blobUrl}
                                    alt={previewModal.name}
                                    className="max-w-full max-h-full object-contain rounded-xl shadow-sm"
                                />
                            ) : null}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function FilesPage() {
    return (
        <Suspense
            fallback={
                <div className="flex-1 flex items-center justify-center p-8 bg-[#F8FAFC] dark:bg-[#0B1120]">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                </div>
            }
        >
            <FilesContent />
        </Suspense>
    );
}
