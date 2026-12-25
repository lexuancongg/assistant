'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
    Check,
    List,
    LayoutGrid,
    Info,
    Share2,
    Users,
    FileSpreadsheet,
    FileText,
    FileCode,
    FileBox,
    Presentation,
    Video,
    Archive,
    Image as ImageIcon,
    Headphones,
    Folder,
    ExternalLink,
    MoreVertical,
    Download,
    Clock,
    X,
    Search,
    ChevronDown,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { usePageBreadcrumb } from '@/lib/breadcrumb-context';
import activityService, { ActivityLogDto } from '@/services/activity/activityService';
import accessRequestService, { AccessRequestDto } from '@/services/access/accessRequestService';
import fileManagementService from '@/services/files/fileManagementService';
import { normalizeUrl } from '@/utils/api/apiClientFixed';
import { WsNotification } from '@/hooks/useWebSocketNotification';
import FileThumbnailPreview from '@/components/files/FileThumbnailPreview';
import UserAvatar from '@/components/common/UserAvatar';

// Unified Activity Item interface
type ActivityActionType = 'UPLOAD' | 'DOWNLOAD' | 'UPDATE' | 'SHARE' | 'DELETE' | 'AI' | 'REQUEST' | 'VIEW' | 'OTHER';

interface UnifiedActivityItem {
    id: string;
    rawId: string | number;
    kind: 'LOG' | 'REQUEST' | 'REALTIME';
    actionType: ActivityActionType;
    name: string;
    fileId?: string | number | null;
    fileType?: string | null;
    actionText: string;
    actorName: string;
    ownerName: string;
    location: string;
    timestamp: string;
    fullTimestamp: string;
    rawTime: number;
    accessRequest?: AccessRequestDto;
}

// Visual configuration helper matching Home page & Google Drive
function getFileTypeConfig(extOrType: string) {
    const ext = extOrType.toLowerCase();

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
        color: 'text-gray-600 dark:text-slate-400',
        bgColor: 'bg-gray-100 dark:bg-slate-800',
        category: 'Files',
    };
}

function getAvatarColor(name?: string) {
    const colors = [
        'bg-[#0b57d0]',
        'bg-[#7c3aed]',
        'bg-[#0891b2]',
        'bg-[#059669]',
        'bg-[#d97706]',
        'bg-[#e11d48]',
        'bg-[#4f46e5]',
    ];
    if (!name) return colors[0];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
}

function parseActivityDate(dateStr?: string | null): Date | null {
    if (!dateStr) return null;
    const ddmmyyyy = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
    if (ddmmyyyy) {
        const day = Number(ddmmyyyy[1]);
        const month = Number(ddmmyyyy[2]) - 1;
        const year = Number(ddmmyyyy[3]);
        const hour = ddmmyyyy[4] ? Number(ddmmyyyy[4]) : 0;
        const min = ddmmyyyy[5] ? Number(ddmmyyyy[5]) : 0;
        const parsed = new Date(year, month, day, hour, min);
        return isNaN(parsed.getTime()) ? null : parsed;
    }
    const date = new Date(dateStr);
    return isNaN(date.getTime()) ? null : date;
}

// Format date matching Home format: e.g. "19 thg 9"
function formatDriveDate(dateStr?: string | null): string {
    if (!dateStr) return '';
    const date = parseActivityDate(dateStr);
    if (!date) return dateStr;
    const day = date.getDate();
    const month = date.getMonth() + 1;
    return `${day} thg ${month}`;
}

// Full audit timestamp: dd/MM/yyyy HH:mm:ss
function formatFullAuditDate(dateStr?: string | null): string {
    if (!dateStr) return '';
    const date = parseActivityDate(dateStr);
    if (!date) return dateStr;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function resolveLogActionType(rawType?: string | null, actionLabel?: string | null): ActivityActionType {
    const t = (rawType || '').trim().toLowerCase();
    if (t === 'upload' || t === 'create') return 'UPLOAD';
    if (t === 'download') return 'DOWNLOAD';
    if (t === 'update' || t === 'edit' || t === 'rename' || t === 'move') return 'UPDATE';
    if (t === 'share' || t === 'permission' || t.startsWith('access_')) return 'SHARE';
    if (t === 'delete' || t === 'trash' || t === 'remove') return 'DELETE';
    if (t === 'view' || t === 'open') return 'VIEW';
    if (t === 'ai' || t === 'rag' || t === 'extract' || t === 'chat') return 'AI';

    const txt = (actionLabel || '').toLowerCase();
    if (txt.includes('tải lên')) return 'UPLOAD';
    if (txt.includes('tải xuống')) return 'DOWNLOAD';
    if (txt.includes('sửa') || txt.includes('cập nhật') || txt.includes('đổi tên') || txt.includes('di chuyển')) return 'UPDATE';
    if (txt.includes('chia sẻ') || txt.includes('quyền')) return 'SHARE';
    if (txt.includes('xóa')) return 'DELETE';
    if (txt.includes('đã xem') || txt.includes('đã mở')) return 'VIEW';
    if (/\bai\b/.test(txt) || txt.includes('gemini') || txt.includes('bóc tách') || txt.includes('hỏi ai')) return 'AI';
    return 'OTHER';
}

export default function ActivityPage() {
    usePageBreadcrumb(['Hoạt động']);
    const router = useRouter();

    const [logs, setLogs] = useState<ActivityLogDto[]>([]);
    const [requests, setRequests] = useState<AccessRequestDto[]>([]);
    const [liveNotifs, setLiveNotifs] = useState<WsNotification[]>([]);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState<string | null>(null);
    const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
    const [showInfoPanel, setShowInfoPanel] = useState(false);
    const [visibleCount, setVisibleCount] = useState(20);
    const [activeActionMenuId, setActiveActionMenuId] = useState<string | null>(null);

    // Current user state (no hardcoded fallback identity)
    const [currentUser, setCurrentUser] = useState<{ name: string; email: string }>({ name: '', email: '' });
    const [authUsername, setAuthUsername] = useState<string>('');

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const stored = window.localStorage.getItem('user');
            if (stored) {
                try {
                    const parsed = JSON.parse(stored);
                    setCurrentUser({
                        name: parsed.name || '',
                        email: parsed.email || '',
                    });
                } catch {}
            }
            const storedAuth = window.localStorage.getItem('authUsername') || '';
            if (storedAuth) {
                setAuthUsername(storedAuth);
                setCurrentUser((prev) => ({ ...prev, email: prev.email || storedAuth }));
            }
        }
    }, []);

    const isMe = (nameOrEmail?: string | null, extraEmail?: string | null) => {
        const curEmail = (currentUser?.email || '').trim().toLowerCase();
        const curName = (currentUser?.name || '').trim().toLowerCase();
        const authUser = authUsername.trim().toLowerCase();

        if (extraEmail) {
            const e = extraEmail.trim().toLowerCase();
            if ((curEmail && e === curEmail) || (authUser && e === authUser)) return true;
        }
        if (!nameOrEmail) return false;
        const raw = nameOrEmail.trim().toLowerCase();
        if (raw === 'tôi' || raw === 'me' || raw === 'bạn' || raw === 'you') return true;
        if (curEmail && raw === curEmail) return true;
        if (authUser && raw === authUser) return true;
        if (curName && raw === curName) return true;
        return false;
    };

    // Mặc định hiển thị danh sách (list), đồng bộ với localStorage nếu có
    useEffect(() => {
        try {
            const saved = localStorage.getItem('activity_view_mode') as 'list' | 'grid' | null;
            if (saved === 'list' || saved === 'grid') {
                setViewMode(saved);
            } else {
                setViewMode('list');
            }
        } catch {
            setViewMode('list');
        }
    }, []);

    const handleChangeViewMode = (mode: 'list' | 'grid') => {
        setViewMode(mode);
        try {
            localStorage.setItem('activity_view_mode', mode);
        } catch {}
    };

    // Load logs and pending requests
    const fetchData = async () => {
        setLoading(true);
        setFetchError(null);
        try {
            const [logsRes, reqsRes] = await Promise.allSettled([
                activityService.getActivityLogs(),
                accessRequestService.getPendingRequests(),
            ]);
            if (logsRes.status === 'fulfilled') {
                setLogs(logsRes.value || []);
                setLiveNotifs([]);
            } else {
                setLogs([]);
                setFetchError('Không thể tải nhật ký hoạt động');
                toast.error('Không thể tải nhật ký hoạt động');
            }
            if (reqsRes.status === 'fulfilled') {
                setRequests(reqsRes.value || []);
            } else {
                setRequests([]);
            }
        } catch (err) {
            console.error('Failed to load activity data:', err);
            setFetchError('Lỗi kết nối máy chủ');
            toast.error('Lỗi kết nối máy chủ');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    // WebSocket real-time updates
    useEffect(() => {
        const handleWs = (e: any) => {
            const notif: WsNotification = e.detail;
            setLiveNotifs((prev) => {
                if (prev.some((p) => p.id === notif.id)) return prev;
                return [notif, ...prev.slice(0, 29)];
            });
        };
        window.addEventListener('new_ws_notification', handleWs);
        return () => window.removeEventListener('new_ws_notification', handleWs);
    }, []);

    // Close action menu & filter dropdown on click outside
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (!(e.target as HTMLElement).closest('.action-menu-container')) {
                setActiveActionMenuId(null);
            }
            if (!(e.target as HTMLElement).closest('.activity-filter-dropdown')) {
                setOpenFilterDropdown(null);
            }
        };
        document.addEventListener('click', handleClickOutside);
        return () => document.removeEventListener('click', handleClickOutside);
    }, []);

    // Merge and unify items into Google Drive format
    const unifiedItems: UnifiedActivityItem[] = useMemo(() => {
        const result: UnifiedActivityItem[] = [];

        // 1. Pending Access Requests (Notifications)
        requests.forEach((req) => {
            const date = new Date(req.createdAt || Date.now());
            const reqLocation = req.folderName || (req.fileName ? 'Kho tài liệu' : 'Kho của tôi');
            const isReqMe = isMe(req.requesterName);
            const reqName = isReqMe ? 'Bạn' : (req.requesterName?.includes('@') ? req.requesterName.split('@')[0] : (req.requesterName || 'Người dùng'));
            const owner = isReqMe ? 'tôi' : reqName;

            result.push({
                id: `req-${req.id}`,
                rawId: req.id,
                kind: 'REQUEST',
                actionType: 'REQUEST',
                name: req.fileName || req.folderName || 'Tài liệu cần duyệt',
                fileId: req.fileId,
                fileType: req.folderId ? 'folder' : 'file',
                actionText: `${reqName} yêu cầu quyền ${req.requestedLevel === 'EDITOR' ? 'Chỉnh sửa' : 'Xem'}`,
                actorName: reqName,
                ownerName: owner,
                location: reqLocation,
                timestamp: formatDriveDate(req.createdAt),
                fullTimestamp: formatFullAuditDate(req.createdAt),
                rawTime: date.getTime(),
                accessRequest: req,
            });
        });

        // 2. Real-time notifications (map đúng theo notif.type & khử trùng lặp cơ bản)
        liveNotifs.forEach((notif) => {
            const date = parseActivityDate(notif.timestamp) || new Date();
            const isUploaderMe = isMe(notif.uploaderName);
            const actor = isUploaderMe ? 'Bạn' : (notif.uploaderName?.includes('@') ? notif.uploaderName.split('@')[0] : (notif.uploaderName || 'Người dùng'));
            const owner = isUploaderMe ? 'tôi' : actor;

            const nType = (notif.type || '').toUpperCase();
            let wsAction = `${actor} đã chia sẻ`;
            let wsLocation = notif.folderName || 'Được chia sẻ với tôi';
            let wsActionType: ActivityActionType = 'SHARE';
            if (nType === 'UPLOAD') {
                wsAction = `${actor} đã tải lên`;
                wsLocation = notif.folderName || 'Kho dữ liệu';
                wsActionType = 'UPLOAD';
            } else if (nType === 'ACCESS_REQUEST') {
                wsAction = `${actor} yêu cầu quyền truy cập`;
                wsLocation = notif.folderName || 'Yêu cầu quyền';
                wsActionType = 'REQUEST';
            } else if (nType === 'ACCESS_APPROVED') {
                wsAction = `${actor} đã duyệt quyền truy cập`;
                wsActionType = 'SHARE';
            } else if (nType === 'ACCESS_REJECTED') {
                wsAction = `${actor} đã từ chối yêu cầu quyền`;
                wsActionType = 'SHARE';
            } else if (nType === 'DELETE') {
                wsAction = `${actor} đã xóa tệp`;
                wsActionType = 'DELETE';
            } else if (nType === 'UPDATE') {
                wsAction = `${actor} đã cập nhật`;
                wsActionType = 'UPDATE';
            }

            result.push({
                id: `ws-${notif.id}`,
                rawId: notif.id,
                kind: 'REALTIME',
                actionType: wsActionType,
                name: notif.fileName || 'Tài liệu mới',
                fileId: notif.fileId,
                fileType: 'file',
                actionText: wsAction,
                actorName: actor,
                ownerName: owner,
                location: wsLocation,
                timestamp: formatDriveDate(date.toISOString()),
                fullTimestamp: formatFullAuditDate(date.toISOString()),
                rawTime: date.getTime(),
            });
        });

        // 3. Activity Logs from backend (ưu tiên createdAtIso để parse & sort chính xác)
        logs.forEach((log) => {
            let actionLabel = (log.action || '').trim();
            if (!actionLabel) {
                const logType = (log.type || '').toLowerCase();
                if (logType === 'upload') actionLabel = 'đã tải lên';
                else if (logType === 'share') actionLabel = 'đã chia sẻ';
                else if (logType === 'delete') actionLabel = 'đã xóa tệp';
                else if (logType === 'download') actionLabel = 'đã tải xuống';
                else if (logType === 'update') actionLabel = 'đã sửa đổi';
                else actionLabel = 'đã thao tác';
            }

            const dateSource = log.createdAtIso || log.timestamp;
            const parsedDate = parseActivityDate(dateSource);
            const rawTime = parsedDate ? parsedDate.getTime() : 0;
            const isActorMe = isMe(log.actorName, log.actorEmail);
            const actor = isActorMe ? 'Bạn' : (log.actorName?.includes('@') ? log.actorName.split('@')[0] : (log.actorName || 'Người dùng'));

            const isOwnerMe = isMe(log.ownerName || log.actorName, log.ownerName ? null : log.actorEmail);
            const owner = isOwnerMe ? 'tôi' : (log.ownerName?.includes('@') ? log.ownerName.split('@')[0] : (log.ownerName || actor));

            result.push({
                id: `log-${log.id}`,
                rawId: log.id,
                kind: 'LOG',
                actionType: resolveLogActionType(log.type, actionLabel),
                name: log.targetName || 'Tài liệu không tên',
                fileId: log.fileId,
                fileType: log.fileType,
                actionText: `${actor} ${actionLabel}`,
                actorName: actor,
                ownerName: owner,
                location: log.location || (log.type === 'share' ? 'Được chia sẻ với tôi' : 'Kho dữ liệu'),
                timestamp: formatDriveDate(dateSource),
                fullTimestamp: formatFullAuditDate(dateSource),
                rawTime,
            });
        });

        // Sort descending by time
        return result.sort((a, b) => b.rawTime - a.rawTime);
    }, [requests, liveNotifs, logs, currentUser, authUsername]);

    const [auditActorFilter, setAuditActorFilter] = useState<string>('ALL');
    const [auditActionFilter, setAuditActionFilter] = useState<string>('ALL');
    const [auditDateFilter, setAuditDateFilter] = useState<string>('ALL');
    const [auditSearchQuery, setAuditSearchQuery] = useState<string>('');
    const [openFilterDropdown, setOpenFilterDropdown] = useState<'actor' | 'action' | 'date' | null>(null);

    useEffect(() => {
        setVisibleCount(20);
    }, [auditActorFilter, auditActionFilter, auditDateFilter, auditSearchQuery]);

    const actorOptions = useMemo(() => {
        const set = new Set<string>();
        unifiedItems.forEach((it) => {
            if (it.actorName) set.add(it.actorName);
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [unifiedItems]);

    const filteredItems = useMemo(() => {
        const now = Date.now();
        const startToday = new Date();
        startToday.setHours(0, 0, 0, 0);
        const todayMs = startToday.getTime();
        const q = auditSearchQuery.trim().toLowerCase();

        return unifiedItems.filter((item) => {
            if (auditActorFilter !== 'ALL' && item.actorName !== auditActorFilter) {
                return false;
            }
            if (auditActionFilter !== 'ALL') {
                if (auditActionFilter === 'SHARE') {
                    if (item.actionType !== 'SHARE' && item.actionType !== 'REQUEST') return false;
                } else if (item.actionType !== auditActionFilter) {
                    return false;
                }
            }
            if (auditDateFilter !== 'ALL') {
                if (auditDateFilter === 'TODAY' && item.rawTime < todayMs) return false;
                if (auditDateFilter === '7D' && now - item.rawTime > 7 * 86400 * 1000) return false;
                if (auditDateFilter === '30D' && now - item.rawTime > 30 * 86400 * 1000) return false;
            }
            if (q) {
                const haystack = `${item.name} ${item.actionText} ${item.actorName} ${item.location}`.toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });
    }, [unifiedItems, auditActorFilter, auditActionFilter, auditDateFilter, auditSearchQuery]);

    const handleOpenFile = (item: UnifiedActivityItem) => {
        if (item.kind === 'REQUEST') {
            router.push('/access-requests');
        } else if (item.actionType === 'DELETE') {
            toast('Tệp đã bị xóa — đang chuyển tới Thùng rác', { icon: '🗑️' });
            router.push('/trash');
        } else if (item.fileId) {
            router.push(`/files?fileId=${item.fileId}`);
        } else {
            router.push('/files');
        }
    };

    const handleDownloadFile = async (fileId: string | number, fileName: string) => {
        try {
            toast.loading('Đang tạo liên kết tải xuống...', { id: `act-dl-${fileId}` });
            const res = await fileManagementService.createDownloadToken(fileId);
            const targetUrl = res.directUrl || (res.downloadUrl ? normalizeUrl(res.downloadUrl) : '');
            if (!targetUrl) throw new Error('Không tìm thấy liên kết tải xuống');
            const a = document.createElement('a');
            a.href = targetUrl;
            a.download = res.fileName || fileName || 'file';
            a.target = '_blank';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            toast.success(`Đang tải xuống "${res.fileName || fileName}"`, { id: `act-dl-${fileId}` });
        } catch (err: any) {
            toast.error('Lỗi tải xuống: ' + (err?.message || 'Không thể tải tệp'), { id: `act-dl-${fileId}` });
        }
    };

    return (
        <div className="flex-1 h-full bg-white dark:bg-[#0B1120] text-gray-900 dark:text-slate-100 flex flex-col overflow-hidden">
            {/* 1. Header: Title and Info Button matching Home */}
            <div className="px-6 pt-3 pb-0">
                <div className="flex items-center justify-between">
                    <h1 className="text-[20px] font-normal text-[#1f1f1f] dark:text-slate-100 tracking-normal select-none">
                        Hoạt động
                    </h1>
                    <button
                        type="button"
                        onClick={() => setShowInfoPanel(!showInfoPanel)}
                        className={`p-1.5 rounded-full transition cursor-pointer ${
                            showInfoPanel
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600'
                                : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800'
                        }`}
                        title="Chi tiết & Hoạt động"
                    >
                        <Info className="w-4 h-4" />
                    </button>
                </div>

                {/* Filter bar — Google Drive custom dropdown chips matching /files */}
                <div className="flex flex-wrap items-center gap-2 mt-3 pb-2">
                    <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#5f6368] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={auditSearchQuery}
                            onChange={(e) => setAuditSearchQuery(e.target.value)}
                            placeholder="Tìm tên tệp, vị trí..."
                            className="h-[34px] pl-8 pr-7 w-52 rounded-lg border border-[#747775]/40 dark:border-slate-700 bg-white dark:bg-[#1E1F20] hover:bg-[#F2F6FC] dark:hover:bg-slate-800 text-[13px] font-normal text-[#1f1f1f] dark:text-slate-200 placeholder:text-[#5f6368] focus:outline-none focus:border-[#0b57d0] focus:bg-white transition-colors"
                            aria-label="Tìm kiếm nhật ký hoạt động"
                        />
                        {auditSearchQuery && (
                            <button
                                type="button"
                                onClick={() => setAuditSearchQuery('')}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                                title="Xóa từ khóa"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* 1. Actor Dropdown */}
                    <div className="relative activity-filter-dropdown">
                        <button
                            type="button"
                            onClick={() => setOpenFilterDropdown(openFilterDropdown === 'actor' ? null : 'actor')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition-all cursor-pointer select-none ${
                                auditActorFilter !== 'ALL'
                                    ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30 shadow-2xs'
                                    : 'bg-white dark:bg-[#1E1F20] text-[#444746] dark:text-[#C4C7C5] border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800'
                            }`}
                        >
                            <span>{auditActorFilter === 'ALL' ? 'Người thực hiện' : auditActorFilter}</span>
                            {auditActorFilter !== 'ALL' ? (
                                <span
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setAuditActorFilter('ALL');
                                    }}
                                    className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/60 rounded-full transition-colors ml-0.5"
                                    title="Xóa lọc người thực hiện"
                                >
                                    <X className="w-3 h-3 text-[#001D35] dark:text-[#C2E7FF]" />
                                </span>
                            ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5]" />
                            )}
                        </button>

                        {openFilterDropdown === 'actor' && (
                            <div className="absolute top-full left-0 mt-1 w-60 max-h-72 overflow-y-auto bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 py-1.5 text-[12.5px] select-none text-gray-800 dark:text-slate-200">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setAuditActorFilter('ALL');
                                        setOpenFilterDropdown(null);
                                    }}
                                    className={`w-full flex items-center gap-2.5 px-3.5 py-1.5 text-left font-normal transition cursor-pointer ${
                                        auditActorFilter === 'ALL'
                                            ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100'
                                            : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    <Users className="w-4 h-4 text-gray-400 shrink-0" />
                                    <span className="flex-1 truncate">Tất cả người thực hiện</span>
                                    {auditActorFilter === 'ALL' && <Check className="w-3.5 h-3.5 text-[#0b57d0] shrink-0" />}
                                </button>
                                {actorOptions.map((actor) => (
                                    <button
                                        key={actor}
                                        type="button"
                                        onClick={() => {
                                            setAuditActorFilter(actor);
                                            setOpenFilterDropdown(null);
                                        }}
                                        className={`w-full flex items-center gap-2.5 px-3.5 py-1.5 text-left font-normal transition cursor-pointer ${
                                            auditActorFilter === actor
                                                ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100'
                                                : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                                        }`}
                                    >
                                        <span className={`w-4 h-4 rounded-full text-[9px] text-white flex items-center justify-center shrink-0 ${getAvatarColor(actor)}`}>
                                            {actor.charAt(0).toUpperCase()}
                                        </span>
                                        <span className="flex-1 truncate">{actor}</span>
                                        {auditActorFilter === actor && <Check className="w-3.5 h-3.5 text-[#0b57d0] shrink-0" />}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* 2. Action Dropdown */}
                    <div className="relative activity-filter-dropdown">
                        <button
                            type="button"
                            onClick={() => setOpenFilterDropdown(openFilterDropdown === 'action' ? null : 'action')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition-all cursor-pointer select-none ${
                                auditActionFilter !== 'ALL'
                                    ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30 shadow-2xs'
                                    : 'bg-white dark:bg-[#1E1F20] text-[#444746] dark:text-[#C4C7C5] border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800'
                            }`}
                        >
                            <span>
                                {auditActionFilter === 'ALL' && 'Hành động'}
                                {auditActionFilter === 'UPLOAD' && 'Tải lên'}
                                {auditActionFilter === 'UPDATE' && 'Chỉnh sửa / Cập nhật'}
                                {auditActionFilter === 'VIEW' && 'Xem / Mở'}
                                {auditActionFilter === 'DOWNLOAD' && 'Tải xuống'}
                                {auditActionFilter === 'SHARE' && 'Chia sẻ / Quyền'}
                                {auditActionFilter === 'DELETE' && 'Xóa'}
                                {auditActionFilter === 'AI' && 'Hỏi AI / Khai thác'}
                            </span>
                            {auditActionFilter !== 'ALL' ? (
                                <span
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setAuditActionFilter('ALL');
                                    }}
                                    className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/60 rounded-full transition-colors ml-0.5"
                                    title="Xóa lọc hành động"
                                >
                                    <X className="w-3 h-3 text-[#001D35] dark:text-[#C2E7FF]" />
                                </span>
                            ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5]" />
                            )}
                        </button>

                        {openFilterDropdown === 'action' && (
                            <div className="absolute top-full left-0 mt-1 w-56 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 py-1.5 text-[12.5px] select-none text-gray-800 dark:text-slate-200">
                                {[
                                    { key: 'ALL', label: 'Tất cả hành động' },
                                    { key: 'UPLOAD', label: 'Tải lên' },
                                    { key: 'UPDATE', label: 'Chỉnh sửa / Cập nhật' },
                                    { key: 'VIEW', label: 'Xem / Mở' },
                                    { key: 'DOWNLOAD', label: 'Tải xuống' },
                                    { key: 'SHARE', label: 'Chia sẻ / Quyền' },
                                    { key: 'DELETE', label: 'Xóa' },
                                    { key: 'AI', label: 'Hỏi AI / Khai thác' },
                                ].map((opt) => (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => {
                                            setAuditActionFilter(opt.key);
                                            setOpenFilterDropdown(null);
                                        }}
                                        className={`w-full flex items-center gap-2.5 px-3.5 py-1.5 text-left font-normal transition cursor-pointer ${
                                            auditActionFilter === opt.key
                                                ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100'
                                                : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                                        }`}
                                    >
                                        <span className="flex-1 truncate">{opt.label}</span>
                                        {auditActionFilter === opt.key && <Check className="w-3.5 h-3.5 text-[#0b57d0] shrink-0" />}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* 3. Date Dropdown */}
                    <div className="relative activity-filter-dropdown">
                        <button
                            type="button"
                            onClick={() => setOpenFilterDropdown(openFilterDropdown === 'date' ? null : 'date')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-normal transition-all cursor-pointer select-none ${
                                auditDateFilter !== 'ALL'
                                    ? 'bg-[#C2E7FF] dark:bg-[#004A77] text-[#001D35] dark:text-[#C2E7FF] border-[#001D35]/30 shadow-2xs'
                                    : 'bg-white dark:bg-[#1E1F20] text-[#444746] dark:text-[#C4C7C5] border-[#747775]/40 hover:bg-[#F2F6FC] dark:hover:bg-slate-800'
                            }`}
                        >
                            <span>
                                {auditDateFilter === 'ALL' && 'Thời gian'}
                                {auditDateFilter === 'TODAY' && 'Hôm nay'}
                                {auditDateFilter === '7D' && '7 ngày qua'}
                                {auditDateFilter === '30D' && '30 ngày qua'}
                            </span>
                            {auditDateFilter !== 'ALL' ? (
                                <span
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setAuditDateFilter('ALL');
                                    }}
                                    className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/60 rounded-full transition-colors ml-0.5"
                                    title="Xóa lọc thời gian"
                                >
                                    <X className="w-3 h-3 text-[#001D35] dark:text-[#C2E7FF]" />
                                </span>
                            ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-[#444746] dark:text-[#C4C7C5]" />
                            )}
                        </button>

                        {openFilterDropdown === 'date' && (
                            <div className="absolute top-full left-0 mt-1 w-52 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 py-1.5 text-[12.5px] select-none text-gray-800 dark:text-slate-200">
                                {[
                                    { key: 'ALL', label: 'Mọi lúc' },
                                    { key: 'TODAY', label: 'Hôm nay' },
                                    { key: '7D', label: '7 ngày qua' },
                                    { key: '30D', label: '30 ngày qua' },
                                ].map((opt) => (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => {
                                            setAuditDateFilter(opt.key);
                                            setOpenFilterDropdown(null);
                                        }}
                                        className={`w-full flex items-center gap-2.5 px-3.5 py-1.5 text-left font-normal transition cursor-pointer ${
                                            auditDateFilter === opt.key
                                                ? 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100'
                                                : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                                        }`}
                                    >
                                        <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                        <span className="flex-1 truncate">{opt.label}</span>
                                        {auditDateFilter === opt.key && <Check className="w-3.5 h-3.5 text-[#0b57d0] shrink-0" />}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {(auditActorFilter !== 'ALL' || auditActionFilter !== 'ALL' || auditDateFilter !== 'ALL' || auditSearchQuery.trim() !== '') && (
                        <button
                            type="button"
                            onClick={() => {
                                setAuditActorFilter('ALL');
                                setAuditActionFilter('ALL');
                                setAuditDateFilter('ALL');
                                setAuditSearchQuery('');
                                setOpenFilterDropdown(null);
                            }}
                            className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-[#0b57d0] hover:bg-[#e8f0fe] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                            Xóa bộ lọc
                        </button>
                    )}
                </div>
            </div>

            {/* 2. Main Content Area matching Home style */}
            <div className="flex-1 flex overflow-hidden">
                <div className="flex-1 overflow-y-auto px-6 pt-2 pb-8">
                    <div>
                        {/* Section Header: Title & List/Grid switcher identical to Home's Tệp đề xuất */}
                        <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#1f1f1f] dark:text-slate-200 select-none">
                                <span>Hoạt động</span>
                            </div>

                            {/* View Switcher: List vs Grid - Pill shape matching Home */}
                            <div className="flex items-center border border-gray-300 dark:border-slate-700 rounded-full p-0.5 bg-white dark:bg-slate-900 shadow-2xs h-6">
                                <button
                                    type="button"
                                    onClick={() => handleChangeViewMode('list')}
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
                                    onClick={() => handleChangeViewMode('grid')}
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

                        {loading ? (
                            /* Loading Skeletons matching Home */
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
                        ) : fetchError && filteredItems.length === 0 ? (
                            <div className="py-10 text-center text-red-500 text-xs">
                                {fetchError}
                            </div>
                        ) : filteredItems.length === 0 ? (
                            <div className="py-10 text-center text-gray-500 text-xs">
                                Không tìm thấy hoạt động nào.
                            </div>
                        ) : viewMode === 'list' ? (
                            /* TABLE LIST VIEW (Exact match to Home's table in media_1791092126303.png) */
                            <div className="w-full">
                                <table className="w-full table-fixed text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-gray-200/80 dark:border-slate-800 text-[11.5px] font-medium text-[#444746] dark:text-slate-400 select-none h-9">
                                            <th className="py-2 px-3 w-[34%] min-w-0">Tên</th>
                                            <th className="py-2 px-3 w-[28%] min-w-0">Hành động</th>
                                            <th className="py-2 px-3 w-[15%] min-w-0">Chủ sở hữu</th>
                                            <th className="py-2 px-3 w-[15%] min-w-0">Vị trí</th>
                                            <th className="py-2 pr-3 w-[8%] text-right"></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100/80 dark:divide-slate-800/60 text-[12.5px]">
                                        {filteredItems.slice(0, visibleCount).map((item) => {
                                            const ext = (item.fileType || item.name.split('.').pop() || '').toLowerCase();
                                            const config = getFileTypeConfig(ext);
                                            const Icon = config.icon;
                                            const isOwnerMe = item.ownerName === 'tôi' || isMe(item.ownerName);
                                            const ownerDisplay = isOwnerMe ? 'tôi' : (item.ownerName ? (item.ownerName.includes('@') ? item.ownerName.split('@')[0] : item.ownerName) : 'Người dùng');

                                            return (
                                                <tr
                                                    key={item.id}
                                                    onClick={() => handleOpenFile(item)}
                                                    className="group transition-colors select-none cursor-pointer h-11 hover:bg-[#f0f4f9] dark:hover:bg-slate-800/50 text-[#1f1f1f] dark:text-slate-200"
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
                                                                title={item.name}
                                                            >
                                                                {item.name}
                                                            </span>
                                                        </div>
                                                    </td>

                                                    {/* 2. Hành động Column */}
                                                    <td className="py-2 px-3 text-[#444746] dark:text-slate-400 font-normal">
                                                        <span
                                                            className="truncate block text-[11.5px]"
                                                            title={`${item.actionText}${item.fullTimestamp ? ` • ${item.fullTimestamp}` : (item.timestamp ? ` • ${item.timestamp}` : '')}`}
                                                        >
                                                            {item.actionText}
                                                            {item.timestamp && ` • ${item.timestamp}`}
                                                        </span>
                                                    </td>

                                                    {/* 3. Chủ sở hữu Column */}
                                                    <td className="py-2 px-3 text-[#444746] dark:text-slate-400 font-normal">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <UserAvatar
                                                                name={ownerDisplay}
                                                                email={(item as any).actorEmail}
                                                                avatarUrl={(item as any).actorAvatarUrl}
                                                                isCurrentUser={isOwnerMe}
                                                                size="xs"
                                                            />
                                                            <span className="truncate text-[11.5px]">
                                                                {ownerDisplay}
                                                            </span>
                                                        </div>
                                                    </td>

                                                    {/* 4. Vị trí Column */}
                                                    <td className="py-2 px-3 text-[#444746] dark:text-slate-400 font-normal">
                                                        <div
                                                            className="flex items-center gap-1.5 truncate text-[11.5px]"
                                                            title={item.location}
                                                        >
                                                            <Folder className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400 fill-[#444746]/20 shrink-0" />
                                                            <span className="truncate">{item.location}</span>
                                                        </div>
                                                    </td>

                                                    {/* 5. Menu Action Column */}
                                                    <td className="py-2 pr-3 text-right">
                                                        <div className="flex items-center justify-end gap-0.5">
                                                            {/* Quick hover action buttons */}
                                                            <div
                                                                className="items-center gap-0.5 transition-opacity hidden group-hover:flex"
                                                                onClick={(e) => e.stopPropagation()}
                                                            >
                                                                {item.fileId && item.actionType !== 'DELETE' && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDownloadFile(item.fileId!, item.name)}
                                                                        className="p-1 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-slate-100 hover:bg-gray-200/70 dark:hover:bg-slate-700 transition cursor-pointer"
                                                                        title="Tải xuống"
                                                                    >
                                                                        <Download className="w-3.5 h-3.5" />
                                                                    </button>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        navigator.clipboard.writeText(
                                                                            window.location.origin +
                                                                                (item.fileId ? `/files?fileId=${item.fileId}` : '/files')
                                                                        );
                                                                        toast.success('Đã sao chép liên kết tệp!');
                                                                    }}
                                                                    className="p-1 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-slate-100 hover:bg-gray-200/70 dark:hover:bg-slate-700 transition cursor-pointer"
                                                                    title="Sao chép đường dẫn"
                                                                >
                                                                    <Share2 className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>

                                                            {/* 3 dots icon */}
                                                            <div className="relative action-menu-container" onClick={(e) => e.stopPropagation()}>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setActiveActionMenuId(
                                                                            activeActionMenuId === item.id ? null : item.id
                                                                        )
                                                                    }
                                                                    className="menu-trigger-btn p-1 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-slate-100 hover:bg-gray-200/70 dark:hover:bg-slate-700 transition cursor-pointer shrink-0"
                                                                    title="Tùy chọn khác"
                                                                >
                                                                    <MoreVertical className="w-3.5 h-3.5 pointer-events-none" />
                                                                </button>

                                                                {activeActionMenuId === item.id && (
                                                                    <div className="absolute right-0 mt-1 w-44 bg-white dark:bg-slate-900 rounded-xl shadow-lg border border-gray-200 dark:border-slate-800 py-1.5 z-30 text-left text-xs">
                                                                        <button
                                                                            onClick={() => {
                                                                                setActiveActionMenuId(null);
                                                                                handleOpenFile(item);
                                                                            }}
                                                                            className="w-full px-3 py-2 flex items-center gap-2 hover:bg-gray-50 dark:hover:bg-slate-800 text-gray-700 dark:text-slate-200 cursor-pointer"
                                                                        >
                                                                            <ExternalLink className="w-3.5 h-3.5" />
                                                                            Mở tệp
                                                                        </button>
                                                                        <button
                                                                            onClick={() => {
                                                                                setActiveActionMenuId(null);
                                                                                navigator.clipboard.writeText(
                                                                                    window.location.origin +
                                                                                        (item.fileId ? `/files?fileId=${item.fileId}` : '/files')
                                                                                );
                                                                                toast.success('Đã sao chép liên kết tệp!');
                                                                            }}
                                                                            className="w-full px-3 py-2 flex items-center gap-2 hover:bg-gray-50 dark:hover:bg-slate-800 text-gray-700 dark:text-slate-200 cursor-pointer"
                                                                        >
                                                                            <Share2 className="w-3.5 h-3.5" />
                                                                            Sao chép đường dẫn
                                                                        </button>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>

                                {/* Xem thêm button matching Home */}
                                {filteredItems.length > visibleCount && (
                                    <div className="pt-2">
                                        <button
                                            type="button"
                                            onClick={() => setVisibleCount((prev) => prev + 15)}
                                            className="text-[12px] font-medium text-[#0b57d0] dark:text-blue-400 hover:underline cursor-pointer py-1"
                                        >
                                            Xem thêm
                                        </button>
                                    </div>
                                )}
                            </div>
                        ) : (
                            /* GRID VIEW matching Home's grid cards */
                            <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3.5">
                                {filteredItems.slice(0, visibleCount).map((item) => {
                                    const ext = (item.fileType || item.name.split('.').pop() || '').toLowerCase();
                                    const config = getFileTypeConfig(ext);
                                    const Icon = config.icon;
                                    const isOwnerMe = item.ownerName === 'tôi' || isMe(item.ownerName);
                                    const ownerDisplay = isOwnerMe ? 'tôi' : (item.ownerName ? (item.ownerName.includes('@') ? item.ownerName.split('@')[0] : item.ownerName) : 'Người dùng');

                                    return (
                                        <div
                                            key={item.id}
                                            onClick={() => handleOpenFile(item)}
                                            className="rounded-2xl p-3 flex flex-col justify-between transition-all duration-150 group relative shadow-2xs cursor-pointer select-none bg-[#f0f4f9] hover:bg-[#e6edf7] dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-transparent hover:border-gray-200/90 dark:hover:border-slate-700/80"
                                        >
                                            <div>
                                                {/* Top: Icon + Title + Menu */}
                                                <div className="flex items-center justify-between gap-1.5 min-w-0">
                                                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                        <div
                                                            className={`w-5 h-5 rounded flex items-center justify-center shrink-0 ${config.bgColor} ${config.color}`}
                                                        >
                                                            <Icon className="w-3.5 h-3.5" />
                                                        </div>
                                                        <span
                                                            className="text-xs font-medium text-gray-800 dark:text-slate-100 truncate cursor-pointer hover:underline"
                                                            title={item.name}
                                                        >
                                                            {item.name}
                                                        </span>
                                                    </div>
                                                    <div className="relative action-menu-container shrink-0" onClick={(e) => e.stopPropagation()}>
                                                        <button
                                                            type="button"
                                                            onClick={() => setActiveActionMenuId(activeActionMenuId === item.id ? null : item.id)}
                                                            className="p-1 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-slate-200 hover:bg-gray-200/60 dark:hover:bg-slate-700 transition cursor-pointer shrink-0"
                                                            title="Tùy chọn khác"
                                                        >
                                                            <MoreVertical className="w-3.5 h-3.5 pointer-events-none" />
                                                        </button>
                                                        {activeActionMenuId === item.id && (
                                                            <div className="absolute right-0 top-full mt-1 w-48 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-xl py-1.5 z-50 text-left text-xs animate-in fade-in zoom-in-95 duration-100">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        handleOpenFile(item);
                                                                        setActiveActionMenuId(null);
                                                                    }}
                                                                    className="w-full px-3.5 py-2 flex items-center gap-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-700 dark:text-slate-200 transition cursor-pointer"
                                                                >
                                                                    <ExternalLink className="w-3.5 h-3.5 text-gray-500" />
                                                                    <span>{item.kind === 'REQUEST' ? 'Đi tới duyệt quyền' : 'Mở tệp'}</span>
                                                                </button>
                                                                {item.fileId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            handleDownloadFile(item.fileId!, item.name);
                                                                            setActiveActionMenuId(null);
                                                                        }}
                                                                        className="w-full px-3.5 py-2 flex items-center gap-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-700 dark:text-slate-200 transition cursor-pointer"
                                                                    >
                                                                        <Download className="w-3.5 h-3.5 text-gray-500" />
                                                                        <span>Tải xuống</span>
                                                                    </button>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        navigator.clipboard.writeText(
                                                                            window.location.origin +
                                                                                (item.fileId ? `/files?fileId=${item.fileId}` : '/files')
                                                                        );
                                                                        toast.success('Đã sao chép liên kết!');
                                                                        setActiveActionMenuId(null);
                                                                    }}
                                                                    className="w-full px-3.5 py-2 flex items-center gap-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-700 dark:text-slate-200 transition cursor-pointer"
                                                                >
                                                                    <Share2 className="w-3.5 h-3.5 text-gray-500" />
                                                                    <span>Sao chép đường dẫn</span>
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Preview box */}
                                                <div
                                                    className="w-full h-32 my-2 rounded-lg bg-white dark:bg-slate-950 border border-gray-200/80 dark:border-slate-800 overflow-hidden cursor-pointer shadow-2xs hover:shadow-xs transition relative"
                                                    title={`Xem trước: ${item.name}`}
                                                >
                                                    <FileThumbnailPreview
                                                        id={item.fileId || undefined}
                                                        name={item.name}
                                                        fileType={item.fileType}
                                                    />
                                                </div>
                                            </div>

                                            {/* Bottom Information: Google Drive single-line style */}
                                            <div className="mt-1 flex items-center gap-2 min-w-0">
                                                <UserAvatar
                                                    name={ownerDisplay}
                                                    email={(item as any).actorEmail}
                                                    avatarUrl={(item as any).actorAvatarUrl}
                                                    isCurrentUser={isOwnerMe}
                                                    size="sm"
                                                />
                                                <span
                                                    className="text-[11px] text-gray-600 dark:text-slate-300 truncate"
                                                    title={`${item.actionText}${item.timestamp ? ` • ${item.timestamp}` : ''}`}
                                                >
                                                    {item.actionText}{item.timestamp ? ` • ${item.timestamp}` : ''}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            {filteredItems.length > visibleCount && (
                                <div className="pt-3">
                                    <button
                                        type="button"
                                        onClick={() => setVisibleCount((prev) => prev + 15)}
                                        className="text-[12px] font-medium text-[#0b57d0] dark:text-blue-400 hover:underline cursor-pointer py-1"
                                    >
                                        Xem thêm
                                    </button>
                                </div>
                            )}
                            </>
                        )}
                    </div>
                </div>

                {/* Right Details / Info Panel (Collapsible) matching Home */}
                {showInfoPanel && (
                    <div className="w-[320px] bg-white dark:bg-[#1E1F20] border-l border-[#E0E2E0]/70 dark:border-slate-800 flex flex-col shrink-0 h-full shadow-none z-20 overflow-hidden animate-in slide-in-from-right-4 duration-200">
                        <div className="px-4 py-3 border-b border-[#E0E2E0]/70 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0">
                            <h3 className="text-[13px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3] truncate">
                                Chi tiết hoạt động
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowInfoPanel(false)}
                                className="p-1 rounded-full text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
                                title="Đóng bảng chi tiết"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 text-xs scrollbar-thin">
                            <div className="space-y-2 text-xs">
                                <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-slate-800">
                                    <span className="text-gray-500">Tổng số hoạt động:</span>
                                    <span className="font-semibold text-gray-800 dark:text-slate-200">
                                        {unifiedItems.length}
                                    </span>
                                </div>
                                <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-slate-800">
                                    <span className="text-gray-500">Yêu cầu quyền chờ duyệt:</span>
                                    <span className="font-semibold text-amber-600">{requests.length}</span>
                                </div>
                                <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-slate-800">
                                    <span className="text-gray-500">Tổng nhật ký hoạt động:</span>
                                    <span className="font-semibold text-gray-800 dark:text-slate-200">
                                        {logs.length}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
