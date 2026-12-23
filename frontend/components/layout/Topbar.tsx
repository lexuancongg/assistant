'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
    Search,
    HelpCircle,
    Settings,
    X,
    Folder,
    ChevronDown,
    Check,
    FileText,
    FileSpreadsheet,
    Image as ImageIcon,
    File as FileIcon,
    Loader2,
    CornerDownLeft,
} from 'lucide-react';
import UserDropdown from './UserDropdown';
import toast from 'react-hot-toast';
import fileManagementService, { FileItemDto } from '@/services/files/fileManagementService';
import folderService from '@/services/folder/folderService';
import apiClient, { API_ROOT } from '@/utils/api/apiClientFixed';

interface HybridSearchHit {
    fileId: number | string;
    fileName: string;
    fileType?: string;
    folderName?: string;
    snippet: string;
    matchType: 'SEMANTIC' | 'CONTENT';
    score?: number;
}

interface TopbarProps {
    breadcrumb?: string[];
}

type TypeFilter = 'all' | 'folder' | 'pdf' | 'doc' | 'sheet' | 'image';
type DateFilter = 'any' | 'today' | '7d' | '30d' | 'year';

interface SearchEntry {
    kind: 'folder' | 'file';
    id: string | number;
    name: string;
    ext: string;
    ownerName: string;
    ownerEmail?: string;
    isMe: boolean;
    dateStr?: string;
    timestamp: number;
    folderId?: string | number;
}

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
    { value: 'all', label: 'Tất cả loại' },
    { value: 'folder', label: 'Thư mục' },
    { value: 'pdf', label: 'Tài liệu PDF' },
    { value: 'doc', label: 'Tài liệu (Word/Text)' },
    { value: 'sheet', label: 'Bảng tính (Excel)' },
    { value: 'image', label: 'Hình ảnh' },
];

const DATE_OPTIONS: { value: DateFilter; label: string }[] = [
    { value: 'any', label: 'Bất kỳ lúc nào' },
    { value: 'today', label: 'Hôm nay' },
    { value: '7d', label: '7 ngày qua' },
    { value: '30d', label: '30 ngày qua' },
    { value: 'year', label: 'Năm nay' },
];

function formatShortDriveDate(dateInput?: string): string {
    if (!dateInput) return '';
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return '';
    return `${d.getDate()} thg ${d.getMonth() + 1}`;
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
    const q = query.trim();
    if (!q) return <>{text}</>;
    const idx = text.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return <>{text}</>;
    return (
        <>
            {text.slice(0, idx)}
            <span className="font-semibold text-[#1f1f1f] dark:text-white">
                {text.slice(idx, idx + q.length)}
            </span>
            {text.slice(idx + q.length)}
        </>
    );
}

function SearchItemIcon({ kind, ext }: { kind: 'folder' | 'file'; ext: string }) {
    if (kind === 'folder') {
        return <Folder className="w-4 h-4 text-[#5f6368] dark:text-slate-400 fill-[#5f6368] dark:fill-slate-400 shrink-0" />;
    }
    if (ext === 'pdf') {
        return (
            <div className="w-4 h-4 rounded-[3px] bg-[#ea4335] text-white text-[7px] font-bold flex items-center justify-center shrink-0">
                PDF
            </div>
        );
    }
    if (['doc', 'docx', 'txt', 'md'].includes(ext)) {
        return <FileText className="w-4 h-4 text-[#1a73e8] shrink-0" />;
    }
    if (['xls', 'xlsx', 'csv'].includes(ext)) {
        return <FileSpreadsheet className="w-4 h-4 text-[#1e8e3e] shrink-0" />;
    }
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) {
        return <ImageIcon className="w-4 h-4 text-[#d93025] shrink-0" />;
    }
    return <FileIcon className="w-4 h-4 text-[#5f6368] dark:text-slate-400 shrink-0" />;
}

export default function Topbar({ breadcrumb = [] }: TopbarProps) {
    const router = useRouter();
    const pathname = usePathname();
    const [searchQuery, setSearchQuery] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [showAllResults, setShowAllResults] = useState(false);

    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
    const [personFilter, setPersonFilter] = useState<string>('all');
    const [dateFilter, setDateFilter] = useState<DateFilter>('any');
    const [openChip, setOpenChip] = useState<'type' | 'person' | 'date' | null>(null);

    const [entries, setEntries] = useState<SearchEntry[]>([]);
    const [loadingData, setLoadingData] = useState(false);
    const loadedOnceRef = useRef(false);
    const [hybridHits, setHybridHits] = useState<HybridSearchHit[]>([]);
    const [loadingHybrid, setLoadingHybrid] = useState(false);
    const hybridReqSeqRef = useRef(0);

    const wrapperRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const currentUser = useMemo(() => {
        if (typeof window === 'undefined') return null;
        try {
            const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    }, []);

    const fetchSearchIndex = async () => {
        if (loadedOnceRef.current || loadingData) return;
        setLoadingData(true);
        try {
            const [filesRes, foldersRes] = await Promise.allSettled([
                fileManagementService.getActiveFiles(),
                folderService.getFolderTree(),
            ]);

            const nextEntries: SearchEntry[] = [];
            const isCurrentUserMatch = (name?: string, email?: string) => {
                if (!currentUser) return false;
                if (email && currentUser.email && email.toLowerCase() === currentUser.email.toLowerCase()) return true;
                if (name && currentUser.name && name.toLowerCase() === currentUser.name.toLowerCase()) return true;
                return false;
            };

            if (foldersRes.status === 'fulfilled' && Array.isArray(foldersRes.value)) {
                const flatten = (nodes: any[]) => {
                    for (const node of nodes) {
                        const oName = node.ownerName || node.createdBy?.name || 'Tổ chức';
                        const oEmail = node.ownerEmail || node.createdBy?.email;
                        const isMe = isCurrentUserMatch(oName, oEmail);
                        const dStr = node.updatedAt || node.createdAt;
                        nextEntries.push({
                            kind: 'folder',
                            id: node.id,
                            name: node.name || 'Thư mục',
                            ext: 'folder',
                            ownerName: isMe ? 'Tôi' : oName,
                            ownerEmail: oEmail,
                            isMe,
                            dateStr: dStr,
                            timestamp: dStr ? new Date(dStr).getTime() : 0,
                        });
                        if (Array.isArray(node.children) && node.children.length > 0) {
                            flatten(node.children);
                        }
                    }
                };
                flatten(foldersRes.value);
            }

            if (filesRes.status === 'fulfilled' && Array.isArray(filesRes.value)) {
                for (const f of filesRes.value as FileItemDto[]) {
                    const oName = f.uploadedByName || f.owner || 'Tổ chức';
                    const isMe = isCurrentUserMatch(oName, f.uploadedByEmail);
                    const safeName = f.name || '';
                    const ext = ((safeName.includes('.') ? safeName.split('.').pop() : f.fileType) || '').toLowerCase();
                    const dStr = f.updatedAt || (f as any).createdAt;
                    nextEntries.push({
                        kind: 'file',
                        id: f.id,
                        name: safeName,
                        ext,
                        ownerName: isMe ? 'Tôi' : oName,
                        ownerEmail: f.uploadedByEmail,
                        isMe,
                        dateStr: dStr,
                        timestamp: dStr ? new Date(dStr).getTime() : 0,
                        folderId: f.folderId ?? undefined,
                    });
                }
            }

            nextEntries.sort((a, b) => b.timestamp - a.timestamp);
            setEntries(nextEntries);
            if (foldersRes.status === 'fulfilled' || filesRes.status === 'fulfilled') {
                loadedOnceRef.current = true;
            }
        } finally {
            setLoadingData(false);
        }
    };

    useEffect(() => {
        setIsOpen(false);
        setOpenChip(null);
    }, [pathname]);

    // Global Hybrid Search (Semantic + Content inside documents via Qdrant RBAC)
    useEffect(() => {
        const q = searchQuery.trim();
        if (!isOpen || q.length < 2) {
            setHybridHits([]);
            setLoadingHybrid(false);
            return;
        }
        const seq = ++hybridReqSeqRef.current;
        setLoadingHybrid(true);
        const timer = setTimeout(async () => {
            try {
                const res = await apiClient.get(
                    `${API_ROOT}/api/v1/files/hybrid-search?q=${encodeURIComponent(q)}`
                );
                if (seq !== hybridReqSeqRef.current) return;
                if (res.ok) {
                    const data = await res.json();
                    setHybridHits(Array.isArray(data) ? data : []);
                } else {
                    setHybridHits([]);
                }
            } catch {
                if (seq === hybridReqSeqRef.current) setHybridHits([]);
            } finally {
                if (seq === hybridReqSeqRef.current) setLoadingHybrid(false);
            }
        }, 350);
        return () => clearTimeout(timer);
    }, [searchQuery, isOpen]);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
                setIsOpen(false);
                setOpenChip(null);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setOpenChip(null);
                setIsOpen(false);
                inputRef.current?.blur();
            }
        };
        document.addEventListener('click', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('click', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    const uniqueOwners = useMemo(() => {
        const set = new Set<string>();
        entries.forEach((e) => {
            if (e.ownerName) set.add(e.ownerName);
        });
        return Array.from(set).sort((a, b) => (a === 'Tôi' ? -1 : b === 'Tôi' ? 1 : a.localeCompare(b)));
    }, [entries]);

    const filteredEntries = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();

        return entries.filter((item) => {
            if (q && !item.name.toLowerCase().includes(q) && !item.ownerName.toLowerCase().includes(q)) {
                return false;
            }
            if (typeFilter !== 'all') {
                if (typeFilter === 'folder' && item.kind !== 'folder') return false;
                if (typeFilter === 'pdf' && (item.kind !== 'file' || item.ext !== 'pdf')) return false;
                if (typeFilter === 'doc' && (item.kind !== 'file' || !['doc', 'docx', 'txt', 'md'].includes(item.ext))) return false;
                if (typeFilter === 'sheet' && (item.kind !== 'file' || !['xls', 'xlsx', 'csv'].includes(item.ext))) return false;
                if (typeFilter === 'image' && (item.kind !== 'file' || !['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(item.ext))) return false;
            }
            if (personFilter !== 'all' && item.ownerName !== personFilter) {
                return false;
            }
            if (dateFilter !== 'any') {
                if (!item.timestamp) return false;
                if (dateFilter === 'today' && item.timestamp < startOfToday) return false;
                if (dateFilter === '7d' && item.timestamp < Date.now() - 7 * 86400_000) return false;
                if (dateFilter === '30d' && item.timestamp < Date.now() - 30 * 86400_000) return false;
                if (dateFilter === 'year' && item.timestamp < startOfYear) return false;
            }
            return true;
        });
    }, [entries, searchQuery, typeFilter, personFilter, dateFilter]);

    const displayedEntries = showAllResults ? filteredEntries : filteredEntries.slice(0, 7);

    const handleSelectEntry = (item: SearchEntry) => {
        setIsOpen(false);
        setOpenChip(null);
        if (item.kind === 'folder') {
            router.push(`/files?folderId=${item.id}&folderName=${encodeURIComponent(item.name)}`);
        } else {
            const params = new URLSearchParams();
            params.set('fileId', String(item.id));
            params.set('fileName', item.name);
            if (item.folderId) params.set('folderId', String(item.folderId));
            router.push(`/files?${params.toString()}`);
        }
    };

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setIsOpen(true);
        setShowAllResults(true);
        fetchSearchIndex();
    };

    const hasActiveFilter = typeFilter !== 'all' || personFilter !== 'all' || dateFilter !== 'any';

    return (
        <header className="sticky top-0 right-0 h-[52px] bg-white dark:bg-slate-900 z-40 border-b border-gray-100 dark:border-slate-800 transition-colors duration-200 select-none">
            <div className="h-full flex items-center justify-between gap-4 px-5">
                {/* 1. Google Drive Omni-Search Bar */}
                <div ref={wrapperRef} className="flex-1 max-w-[720px] relative">
                    <div
                        className={`${
                            isOpen
                                ? 'absolute left-0 right-0 -top-[19px] bg-white dark:bg-[#282A2C] rounded-[24px] shadow-[0_4px_16px_rgba(60,64,67,0.24)] border border-gray-200/80 dark:border-neutral-700 z-50'
                                : 'relative'
                        }`}
                    >
                        <form onSubmit={handleSearchSubmit} className="w-full">
                            <div
                                className={`flex items-center h-[38px] px-3 transition-colors ${
                                    isOpen
                                        ? 'bg-transparent rounded-t-[24px]'
                                        : 'bg-[#edf2fc] hover:bg-[#e1e9f5] dark:bg-slate-800/90 dark:hover:bg-slate-800 rounded-full'
                                }`}
                            >
                                {/* Standard Search Icon */}
                                <div className="pl-0.5 pr-2.5 flex items-center justify-center text-[#444746] dark:text-slate-300 shrink-0 pointer-events-none">
                                    <Search className="w-4.5 h-4.5 stroke-[1.8]" />
                                </div>

                                {/* Search input */}
                                <input
                                    ref={inputRef}
                                    type="text"
                                    value={searchQuery}
                                    onFocus={() => {
                                        setIsOpen(true);
                                        fetchSearchIndex();
                                    }}
                                    onChange={(e) => {
                                        setSearchQuery(e.target.value);
                                        setShowAllResults(false);
                                        if (!isOpen) setIsOpen(true);
                                    }}
                                    placeholder="Tìm kiếm trong kho dữ liệu"
                                    className="w-full bg-transparent outline-none text-[13.5px] text-[#1f1f1f] dark:text-slate-100 placeholder:text-[#444746] dark:placeholder:text-slate-400 font-normal"
                                />

                                {/* Clear search text */}
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearchQuery('');
                                            setShowAllResults(false);
                                            inputRef.current?.focus();
                                        }}
                                        className="p-1 rounded-full text-gray-500 hover:bg-gray-200/60 dark:hover:bg-neutral-700 hover:text-gray-700 dark:hover:text-slate-200 transition cursor-pointer shrink-0"
                                        title="Xóa tìm kiếm"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                        </form>

                        {/* Expanded Google Drive Search Dropdown */}
                        {isOpen && (
                            <div className="border-t border-gray-100 dark:border-neutral-700/70">
                                {/* Filter Chips Row */}
                                <div className="px-4 py-2.5 flex items-center gap-2 flex-wrap relative">
                                    {/* Loại */}
                                    <div className="relative">
                                        <button
                                            type="button"
                                            onClick={() => setOpenChip(openChip === 'type' ? null : 'type')}
                                            className={`h-7 px-2.5 rounded-lg border text-[12.5px] font-normal inline-flex items-center gap-1 transition cursor-pointer ${
                                                typeFilter !== 'all'
                                                    ? 'bg-[#c2e7ff] border-transparent text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]'
                                                    : 'border-[#747775]/40 dark:border-neutral-600 text-[#444746] dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-neutral-700/60'
                                            }`}
                                        >
                                            <span>{typeFilter === 'all' ? 'Loại' : TYPE_OPTIONS.find((o) => o.value === typeFilter)?.label}</span>
                                            <ChevronDown className="w-3.5 h-3.5" />
                                        </button>
                                        {openChip === 'type' && (
                                            <div className="absolute left-0 top-full mt-1 w-52 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-xl py-1.5 z-50 text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200">
                                                {TYPE_OPTIONS.map((opt) => (
                                                    <button
                                                        key={opt.value}
                                                        type="button"
                                                        onClick={() => {
                                                            setTypeFilter(opt.value);
                                                            setOpenChip(null);
                                                        }}
                                                        className="w-full px-3.5 py-1.5 text-left text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 flex items-center justify-between transition cursor-pointer font-normal"
                                                    >
                                                        <span>{opt.label}</span>
                                                        {typeFilter === opt.value && <Check className="w-3.5 h-3.5 text-[#0b57d0]" />}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Người */}
                                    <div className="relative">
                                        <button
                                            type="button"
                                            onClick={() => setOpenChip(openChip === 'person' ? null : 'person')}
                                            className={`h-7 px-2.5 rounded-lg border text-[12.5px] font-normal inline-flex items-center gap-1 transition cursor-pointer ${
                                                personFilter !== 'all'
                                                    ? 'bg-[#c2e7ff] border-transparent text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]'
                                                    : 'border-[#747775]/40 dark:border-neutral-600 text-[#444746] dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-neutral-700/60'
                                            }`}
                                        >
                                            <span>{personFilter === 'all' ? 'Người' : personFilter}</span>
                                            <ChevronDown className="w-3.5 h-3.5" />
                                        </button>
                                        {openChip === 'person' && (
                                            <div className="absolute left-0 top-full mt-1 w-56 max-h-56 overflow-y-auto bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-xl py-1.5 z-50 text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setPersonFilter('all');
                                                        setOpenChip(null);
                                                    }}
                                                    className="w-full px-3.5 py-1.5 text-left text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 flex items-center justify-between transition cursor-pointer font-normal"
                                                >
                                                    <span>Tất cả mọi người</span>
                                                    {personFilter === 'all' && <Check className="w-3.5 h-3.5 text-[#0b57d0]" />}
                                                </button>
                                                {uniqueOwners.map((owner) => (
                                                    <button
                                                        key={owner}
                                                        type="button"
                                                        onClick={() => {
                                                            setPersonFilter(owner);
                                                            setOpenChip(null);
                                                        }}
                                                        className="w-full px-3.5 py-1.5 text-left text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 flex items-center justify-between transition cursor-pointer font-normal"
                                                    >
                                                        <span className="truncate">{owner}</span>
                                                        {personFilter === owner && <Check className="w-3.5 h-3.5 text-[#0b57d0] shrink-0" />}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Lần sửa đổi gần đây nhất */}
                                    <div className="relative">
                                        <button
                                            type="button"
                                            onClick={() => setOpenChip(openChip === 'date' ? null : 'date')}
                                            className={`h-7 px-2.5 rounded-lg border text-[12.5px] font-normal inline-flex items-center gap-1 transition cursor-pointer ${
                                                dateFilter !== 'any'
                                                    ? 'bg-[#c2e7ff] border-transparent text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]'
                                                    : 'border-[#747775]/40 dark:border-neutral-600 text-[#444746] dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-neutral-700/60'
                                            }`}
                                        >
                                            <span>
                                                {dateFilter === 'any'
                                                    ? 'Lần sửa đổi gần đây nhất'
                                                    : DATE_OPTIONS.find((o) => o.value === dateFilter)?.label}
                                            </span>
                                            <ChevronDown className="w-3.5 h-3.5" />
                                        </button>
                                        {openChip === 'date' && (
                                            <div className="absolute left-0 top-full mt-1 w-52 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-xl py-1.5 z-50 text-[12.5px] animate-in fade-in zoom-in-95 duration-100 select-none text-gray-800 dark:text-slate-200">
                                                {DATE_OPTIONS.map((opt) => (
                                                    <button
                                                        key={opt.value}
                                                        type="button"
                                                        onClick={() => {
                                                            setDateFilter(opt.value);
                                                            setOpenChip(null);
                                                        }}
                                                        className="w-full px-3.5 py-1.5 text-left text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 flex items-center justify-between transition cursor-pointer font-normal"
                                                    >
                                                        <span>{opt.label}</span>
                                                        {dateFilter === opt.value && <Check className="w-3.5 h-3.5 text-[#0b57d0]" />}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Results List */}
                                <div className="max-h-[340px] overflow-y-auto divide-y divide-gray-50 dark:divide-neutral-700/40 pb-2">
                                    {loadingData && entries.length === 0 ? (
                                        <div className="py-8 flex items-center justify-center gap-2 text-[13px] text-[#747775]">
                                            <Loader2 className="w-4 h-4 animate-spin text-[#0b57d0]" />
                                            <span>Đang tải dữ liệu...</span>
                                        </div>
                                    ) : displayedEntries.length > 0 || hybridHits.length > 0 || loadingHybrid ? (
                                        <>
                                            {displayedEntries.map((item) => (
                                                <button
                                                    key={`${item.kind}-${item.id}`}
                                                    type="button"
                                                    onClick={() => handleSelectEntry(item)}
                                                    className="w-full px-4 py-2 flex items-center justify-between gap-3 hover:bg-[#f0f4f9] dark:hover:bg-neutral-700/60 transition-colors text-left cursor-pointer"
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <SearchItemIcon kind={item.kind} ext={item.ext} />
                                                        <div className="min-w-0">
                                                            <p className="text-[13.5px] text-[#1f1f1f] dark:text-slate-100 truncate">
                                                                <HighlightMatch text={item.name} query={searchQuery} />
                                                            </p>
                                                            <p className="text-[11.5px] text-[#747775] dark:text-slate-400 truncate">
                                                                {item.ownerName}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <span className="text-[11.5px] text-[#747775] dark:text-slate-400 shrink-0 tabular-nums">
                                                        {formatShortDriveDate(item.dateStr)}
                                                    </span>
                                                </button>
                                            ))}

                                            {searchQuery.trim().length >= 2 && (loadingHybrid || hybridHits.length > 0) && (
                                                <div className="border-t border-[#e0e2e0] dark:border-neutral-700 mt-1 pt-1.5">
                                                    <div className="px-4 py-1 flex items-center justify-between text-[11px] text-[#5f6368] dark:text-slate-400">
                                                        <span>Khớp nội dung tài liệu (Hybrid Search AI)</span>
                                                        {loadingHybrid && (
                                                            <Loader2 className="w-3 h-3 animate-spin text-[#0b57d0]" />
                                                        )}
                                                    </div>
                                                    {hybridHits.map((hit) => {
                                                        const ext = (hit.fileType || hit.fileName.split('.').pop() || '').toLowerCase();
                                                        return (
                                                            <button
                                                                key={`hybrid-${hit.fileId}`}
                                                                type="button"
                                                                onClick={() => {
                                                                    setIsOpen(false);
                                                                    setOpenChip(null);
                                                                    router.push(
                                                                        `/files?fileId=${hit.fileId}&fileName=${encodeURIComponent(hit.fileName)}`
                                                                    );
                                                                }}
                                                                className="w-full px-4 py-2 flex items-start gap-3 hover:bg-[#f0f4f9] dark:hover:bg-neutral-700/60 transition-colors text-left cursor-pointer"
                                                            >
                                                                <div className="mt-0.5">
                                                                    <SearchItemIcon kind="file" ext={ext} />
                                                                </div>
                                                                <div className="min-w-0 flex-1">
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <p className="text-[13px] text-[#1f1f1f] dark:text-slate-100 truncate">
                                                                            {hit.fileName}
                                                                        </p>
                                                                        <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-[#e8f0fe] dark:bg-blue-950/60 text-[#0b57d0] dark:text-blue-300 shrink-0">
                                                                            {hit.matchType === 'SEMANTIC' ? 'Ngữ nghĩa AI' : 'Nội dung'}
                                                                        </span>
                                                                    </div>
                                                                    <p className="text-[11.5px] text-[#5f6368] dark:text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                                                                        <HighlightMatch text={hit.snippet} query={searchQuery} />
                                                                    </p>
                                                                </div>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div className="py-8 text-center text-[13px] text-[#747775]">
                                            Không tìm thấy kết quả phù hợp
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* 3. Right: Exact 5 Google Drive Action Buttons */}
                <div className="flex items-center gap-1 shrink-0">
                    {/* Help (?) */}
                    <button
                        type="button"
                        onClick={() => toast('Trung tâm hỗ trợ Kho dữ liệu', { icon: 'ℹ️' })}
                        className="p-2 rounded-full text-[#444746] dark:text-slate-300 hover:text-gray-900 dark:hover:text-slate-100 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        title="Hỗ trợ"
                    >
                        <HelpCircle className="w-4.5 h-4.5 stroke-[1.8]" />
                    </button>

                    {/* Gemini AI Multi-color Sparkle Star */}
                    <button
                        type="button"
                        onClick={() => router.push('/ai')}
                        className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer group"
                        title="Hỏi trợ lý AI Gemini"
                    >
                        <svg className="w-4.5 h-4.5 group-hover:scale-110 transition-transform" viewBox="0 0 24 24" fill="none">
                            <path
                                d="M12 2C12 7.52285 7.52285 12 2 12C7.52285 12 12 16.4771 12 22C12 16.4771 16.4771 12 22 12C16.4771 12 12 7.52285 12 2Z"
                                fill="url(#topbar-gemini-gradient)"
                            />
                            <defs>
                                <linearGradient id="topbar-gemini-gradient" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                                    <stop offset="0%" stopColor="#1a73e8" />
                                    <stop offset="35%" stopColor="#8ab4f8" />
                                    <stop offset="70%" stopColor="#c58af9" />
                                    <stop offset="100%" stopColor="#ea4335" />
                                </linearGradient>
                            </defs>
                        </svg>
                    </button>

                    {/* Google Apps 9-dots menu */}
                    <button
                        type="button"
                        onClick={() => router.push('/files')}
                        className="p-2 rounded-full text-[#444746] dark:text-slate-300 hover:text-gray-900 dark:hover:text-slate-100 hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        title="Các ứng dụng của Google"
                    >
                        <svg className="w-4.5 h-4.5 fill-current" viewBox="0 0 24 24">
                            <path d="M6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm6 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm6 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm-12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm6 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm6 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm-12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm6 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm6 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
                        </svg>
                    </button>

                    {/* User profile avatar with Google blue ring */}
                    <div className="ml-1">
                        <UserDropdown />
                    </div>
                </div>
            </div>
        </header>
    );
}
