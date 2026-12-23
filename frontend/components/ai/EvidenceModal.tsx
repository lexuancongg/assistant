'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
    X,
    FileText,
    Image as ImageIcon,
    ExternalLink,
} from 'lucide-react';
import type { SourceCitationDto } from '@/services/chat/chatService';
import fileManagementService from '@/services/files/fileManagementService';
import { API_ROOT } from '@/utils/api/apiClientFixed';

interface EvidenceModalProps {
    sources: SourceCitationDto[];
    question?: string;
    answer?: string;
    onClose: () => void;
    onOpenFile?: (fileId: number | string) => void;
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg']);
const SPREADSHEET_EXTS = new Set(['xlsx', 'xls', 'xlsm']);
const OFFICE_EXTS = new Set(['docx', 'doc', 'xlsx', 'xls', 'xlsm', 'pptx', 'ppt']);
const TEXT_EXTS = new Set(['txt', 'md', 'markdown', 'json', 'csv', 'log', 'sql', 'py', 'java', 'ts', 'tsx', 'html', 'css']);

function OnlyOfficeEvidenceViewer({ fileId }: { fileId: number | string }) {
    const containerRef = useRef<HTMLDivElement>(null);
    const editorRef = useRef<any>(null);
    const [loading, setLoading] = useState(true);
    const [errMsg, setErrMsg] = useState<string | null>(null);

    useEffect(() => {
        let mounted = true;
        const init = async () => {
            setLoading(true);
            setErrMsg(null);
            try {
                const configData = await fileManagementService.getOnlyOfficeConfig(fileId);
                if (!mounted) return;
                const hostServer = configData.serverUrl || 'http://localhost:8083';
                const scriptId = 'onlyoffice-api-script';
                const scriptSrc = `${hostServer}/web-apps/apps/api/documents/api.js`;

                await new Promise<void>((resolve, reject) => {
                    if ((window as any).DocsAPI) {
                        resolve();
                        return;
                    }
                    const existing = document.getElementById(scriptId);
                    if (existing) existing.remove();
                    const script = document.createElement('script');
                    script.id = scriptId;
                    script.src = scriptSrc;
                    script.async = true;
                    script.onload = () => resolve();
                    script.onerror = () => reject(new Error('Không kết nối được ONLYOFFICE Document Server'));
                    document.body.appendChild(script);
                });

                if (!mounted || !containerRef.current) return;
                const frameId = `onlyoffice-evidence-${fileId}`;
                containerRef.current.innerHTML = `<div id="${frameId}" style="width:100%;height:100%;"></div>`;
                editorRef.current = new (window as any).DocsAPI.DocEditor(frameId, configData);
                setLoading(false);
            } catch (e: any) {
                if (mounted) {
                    setErrMsg(e?.message || 'Không thể tải bảng tính trên ONLYOFFICE');
                    setLoading(false);
                }
            }
        };
        init();
        return () => {
            mounted = false;
            if (editorRef.current && typeof editorRef.current.destroyEditor === 'function') {
                try {
                    editorRef.current.destroyEditor();
                } catch {}
                editorRef.current = null;
            }
        };
    }, [fileId]);

    if (errMsg) {
        return (
            <div className="flex-1 flex items-center justify-center p-6 text-[13px] text-[#5f6368]">
                {errMsg}
            </div>
        );
    }

    return (
        <div className="relative w-full h-full flex-1 bg-white">
            {loading && (
                <div className="absolute inset-0 z-10 flex items-center justify-center gap-2.5 bg-white/90 text-[13px] text-[#5f6368]">
                    <div className="w-5 h-5 rounded-full border-2 border-[#dadce0] border-t-[#0b57d0] animate-spin" />
                    <span>Đang mở bảng tính bằng ONLYOFFICE...</span>
                </div>
            )}
            <div ref={containerRef} className="w-full h-full" />
        </div>
    );
}

const STOP_WORDS = new Set([
    'của', 'và', 'là', 'có', 'trong', 'cho', 'với', 'được', 'không', 'các', 'này',
    'đó', 'những', 'một', 'để', 'từ', 'về', 'theo', 'khi', 'như', 'bao', 'nhiêu',
    'gì', 'nào', 'tôi', 'bạn', 'hỏi', 'trả', 'lời', 'tài', 'liệu', 'file', 'tệp',
    'học', 'trình', 'đào', 'tạo', 'ngành', 'thông', 'tin', 'công', 'nghệ', 'tổng',
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
]);

function getFileExt(fileName?: string, fileType?: string): string {
    if (fileType && fileType.trim()) return fileType.trim().toLowerCase().replace(/^\./, '');
    if (fileName && fileName.includes('.')) return fileName.split('.').pop()!.toLowerCase();
    return '';
}

function getAuthToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('accessToken') || sessionStorage.getItem('accessToken');
}

/**
 * Xác định chính xác số trang PDF chứa từ khóa khớp câu trả lời trong 1 đoạn trích:
 * - Tìm marker "TRANG N" / "Page N" gần nhất đứng TRƯỚC vị trí xuất hiện của từ khóa khớp.
 * - Nếu đoạn là chunk đầu tiên (Đoạn 1 / chunkIndex = 0) và từ khóa nằm ở đầu đoạn trước mọi marker trang -> Trang 1.
 */
function detectPageNumberForMatch(
    content?: string,
    pageLabel?: string,
    chunkIndex?: number,
    terms: string[] = []
): number | null {
    // Ưu tiên 1: Nếu backend/Qdrant đã xác định chính xác "Trang N" -> dùng trực tiếp!
    const directLabelMatch = (pageLabel || '').match(/(?:trang|page)\s*[:#-]?\s*(\d{1,3})/i);
    if (directLabelMatch) {
        const num = parseInt(directLabelMatch[1], 10);
        if (num >= 1 && num <= 500) return num;
    }

    const raw = content || '';

    // Tìm vị trí đầu tiên của từ khóa/số liệu khớp trong chunk
    let matchPos = -1;
    if (terms.length > 0 && raw) {
        const lower = raw.toLowerCase();
        for (const t of terms) {
            const idx = lower.indexOf(t.toLowerCase());
            if (idx !== -1 && (matchPos === -1 || idx < matchPos)) {
                matchPos = idx;
            }
        }
    }

    // Tìm tất cả marker trang trong chunk (vd: "--- [... - TRANG 5] ---", "trang 2")
    const markerRegex = /(?:trang|page)\s*[:#-]?\s*(\d{1,3})/gi;
    let lastPageBeforeMatch: number | null = null;
    let firstPageInChunk: number | null = null;
    let m: RegExpExecArray | null;
    while ((m = markerRegex.exec(raw)) !== null) {
        const num = parseInt(m[1], 10);
        if (num < 1 || num > 500) continue;
        if (firstPageInChunk === null) firstPageInChunk = num;
        if (matchPos !== -1 && m.index <= matchPos) {
            lastPageBeforeMatch = num;
        }
    }

    if (lastPageBeforeMatch !== null) return lastPageBeforeMatch;

    // Nếu từ khóa khớp nằm TRƯỚC marker trang đầu tiên trong đoạn đầu tiên -> chắc chắn là Trang 1
    const isFirstChunk = chunkIndex === 0 || /^\s*đoạn\s*1\b/i.test(pageLabel || '');
    if (isFirstChunk) return 1;

    // Kiểm tra pageLabel nếu có dạng "Trang N"
    const labelMatch = (pageLabel || '').match(/(?:trang|page)\s*[:#-]?\s*(\d{1,3})/i);
    if (labelMatch) {
        const num = parseInt(labelMatch[1], 10);
        if (num >= 1 && num <= 500) return num;
    }

    // Nếu từ khóa nằm ở đầu chunk (trước marker "TRANG N" của phần tiếp theo), lùi 1 trang
    if (firstPageInChunk !== null && matchPos !== -1 && matchPos < 250 && firstPageInChunk > 1) {
        return firstPageInChunk - 1;
    }

    return firstPageInChunk;
}

function cleanExcerpt(raw?: string): string {
    if (!raw) return '';
    return raw
        .replace(/---\s*\[(?:DIỄN GIẢI|NỘI DUNG)[^\]]*\]\s*---/gi, '\n')
        .replace(/Dưới đây là phân tích chi tiết nội dung tài liệu trong bức ảnh[^:\n]*:/gi, '')
        .replace(/\*?\s*Lưu ý:\s*Trang tài liệu này kết thúc[^\n]*/gi, '')
        .replace(/^-{4,}$/gm, '')
        .replace(/#{1,6}\s*/g, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/(^|\s)\*\s+/g, '$1')
        .replace(/\*/g, '')
        .replace(/[•·]\s*[•·]+/g, '·')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\n{2,}/g, '\n')
        .trim();
}

/** Đếm số từ khóa khớp nhiều nhất trên CÙNG MỘT DÒNG (giúp phân biệt bảng tiên quyết chứa cả 2 môn trên 1 hàng với bảng liệt kê rời rạc) */
function computeBestSameLineMatches(text: string, terms: string[]): number {
    if (!text || terms.length === 0) return 0;
    const lowerTerms = terms.map((t) => t.toLowerCase());
    let best = 0;
    for (const line of text.split(/\n+/)) {
        const l = line.toLowerCase();
        let count = 0;
        for (const t of lowerTerms) {
            if (l.includes(t)) count += 1;
        }
        if (count > best) best = count;
    }
    return best;
}

/** Rút gọn đúng đoạn ngắn gọn (~130 ký tự) xoay quanh dòng khớp nhiều từ khóa nhất */
function extractFocusedSnippet(cleaned: string, terms: string[]): string {
    if (!cleaned) return '';
    if (terms.length > 0) {
        const lowerTerms = terms.map((t) => t.toLowerCase());
        let bestLine = '';
        let bestCount = 0;
        for (const line of cleaned.split(/\n+/)) {
            const trimmed = line.trim();
            if (trimmed.length < 4) continue;
            const l = trimmed.toLowerCase();
            let count = 0;
            for (const t of lowerTerms) {
                if (l.includes(t)) count += 1;
            }
            if (count > bestCount) {
                bestCount = count;
                bestLine = trimmed;
            }
        }
        if (bestLine && bestCount > 0) {
            return bestLine.length > 160 ? bestLine.slice(0, 160).replace(/\s+\S*$/, '') + '…' : bestLine;
        }
    }

    const flat = cleaned.replace(/\s*\n+\s*/g, ' · ').replace(/(?:\s*·\s*){2,}/g, ' · ').trim();
    return flat.length > 140 ? flat.slice(0, 140).replace(/\s+\S*$/, '') + '…' : flat;
}

function extractHighlightTerms(question?: string, answer?: string): string[] {
    const terms = new Set<string>();
    // 1. Khớp trọn cụm số điện thoại / mã học phần / tiền tệ / ngày tháng trong câu trả lời
    const answerNums = (answer || '').match(/\+?\d[\d\s.,/-]{1,20}\d|\b\d{2,}\b/g) || [];
    for (const raw of answerNums) {
        const m = raw.trim();
        if (m.length >= 2) terms.add(m);
    }

    // 2. Lấy thêm các cụm in đậm quan trọng trong câu trả lời (vd: **Thị giác máy tính**, **Trí tuệ nhân tạo**)
    const boldRegex = /\*\*([^*]{3,45})\*\*/g;
    let bm: RegExpExecArray | null;
    while ((bm = boldRegex.exec(answer || '')) !== null) {
        const phrase = bm[1].trim();
        if (phrase && !phrase.includes('/files?')) {
            terms.add(phrase);
        }
    }

    if (terms.size === 0) {
        const qWords = (question || '')
            .replace(/[^\p{L}\p{N}\s]/gu, ' ')
            .split(/\s+/)
            .map((w) => w.trim())
            .filter((w) => w.length >= 4 && !STOP_WORDS.has(w.toLowerCase()));
        for (const w of qWords.slice(0, 5)) {
            terms.add(w);
        }
    }

    return Array.from(terms).sort((a, b) => b.length - a.length).slice(0, 8);
}

function renderHighlightedText(text: string, terms: string[]): React.ReactNode {
    if (!text) return null;
    if (!terms.length) return text;

    const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(regex);

    return parts.map((part, idx) => {
        const isMatch = terms.some((t) => t.toLowerCase() === part.toLowerCase());
        if (isMatch) {
            return (
                <mark
                    key={idx}
                    className="bg-[#fef3c7] dark:bg-amber-500/30 text-[#1f1f1f] dark:text-amber-100 px-1.5 py-0.5 rounded-md font-medium"
                >
                    {part}
                </mark>
            );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
}

interface GroupedFileEvidence {
    docId: string;
    fileName: string;
    ext: string;
    detectedPage: number | null;
    focusedSnippet: string;
    fullExcerpt: string;
}

export default function EvidenceModal({
    sources,
    question,
    answer,
    onClose,
    onOpenFile,
}: EvidenceModalProps) {
    const highlightTerms = useMemo(() => extractHighlightTerms(question, answer), [question, answer]);

    const groupedFiles: GroupedFileEvidence[] = useMemo(() => {
        const tempMap = new Map<
            string,
            {
                docId: string;
                fileName: string;
                ext: string;
                detectedPage: number | null;
                candidates: Array<{ text: string; origIdx: number; sameLineCount: number; matchCount: number; page: number | null }>;
            }
        >();

        sources.forEach((src, idx) => {
            const docId = String(src.documentId ?? `src-${idx}`);
            const fileName = src.fileName || `Tài liệu #${docId}`;
            const ext = getFileExt(src.fileName, src.fileType);
            const cleanedText = cleanExcerpt(src.content);
            const page = detectPageNumberForMatch(src.content, src.pageLabel, src.chunkIndex, highlightTerms);
            const cleanedLower = cleanedText.toLowerCase();
            const matchCount = highlightTerms.reduce(
                (acc, t) => acc + (cleanedLower.includes(t.toLowerCase()) ? 1 : 0),
                0
            );
            const sameLineCount = computeBestSameLineMatches(cleanedText, highlightTerms);

            let entry = tempMap.get(docId);
            if (!entry) {
                entry = { docId, fileName, ext, detectedPage: null, candidates: [] };
                tempMap.set(docId, entry);
            }
            if (cleanedText) {
                entry.candidates.push({ text: cleanedText, origIdx: idx, sameLineCount, matchCount, page });
            }
        });

        const allGroups = Array.from(tempMap.values()).map((entry) => {
            // Ưu tiên tuyệt đối: (1) số từ khóa khớp trên CÙNG 1 HÀNG, (2) giữ nguyên thứ tự ưu tiên từ FactCheckerAgent (origIdx)
            entry.candidates.sort((a, b) => {
                if (a.sameLineCount !== b.sameLineCount) return b.sameLineCount - a.sameLineCount;
                return a.origIdx - b.origIdx;
            });
            const topCandidate = entry.candidates[0];
            const best = topCandidate?.text || '';
            return {
                docId: entry.docId,
                fileName: entry.fileName,
                ext: entry.ext,
                detectedPage: topCandidate?.page ?? 1,
                focusedSnippet: extractFocusedSnippet(best, highlightTerms),
                fullExcerpt: best,
            };
        });

        // Lọc đúng các tệp thực sự được AI nhắc/trích dẫn trong câu trả lời (tránh hiện các tệp nhiễu từ Top-K Qdrant)
        if (answer && allGroups.length > 1) {
            const citedIds = new Set<string>();
            const idRegex = /\/files\?fileId=(\d+)/g;
            let m: RegExpExecArray | null;
            while ((m = idRegex.exec(answer)) !== null) {
                citedIds.add(m[1]);
            }
            const answerLower = answer.toLowerCase();
            const citedGroups = allGroups.filter((g) => {
                if (citedIds.has(g.docId)) return true;
                if (g.fileName && g.fileName.length >= 4 && answerLower.includes(g.fileName.toLowerCase())) {
                    return true;
                }
                return false;
            });
            if (citedGroups.length > 0) {
                return citedGroups;
            }
        }

        return allGroups;
    }, [sources, highlightTerms, answer]);

    const [activeDocId, setActiveDocId] = useState<string>(groupedFiles[0]?.docId || '');
    const [showFullPdf, setShowFullPdf] = useState<boolean>(false);
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const [filePreviewMap, setFilePreviewMap] = useState<
        Record<
            string,
            {
                loading: boolean;
                blobUrl?: string;
                officeViewerUrl?: string;
                textContent?: string;
                highlightImage?: string;
                highlightPage?: number;
                totalPages?: number;
                yRatio?: number;
                error?: string;
            }
        >
    >({});

    useEffect(() => {
        if (groupedFiles.length > 0 && !groupedFiles.some((g) => g.docId === activeDocId)) {
            setActiveDocId(groupedFiles[0].docId);
        }
    }, [groupedFiles, activeDocId]);

    const activeFile = groupedFiles.find((g) => g.docId === activeDocId) || groupedFiles[0];

    // Tự động tải tệp gốc (PDF có tô sáng + căn giữa bằng chứng / Ảnh / Office / Text)
    useEffect(() => {
        if (!activeFile) return;
        const { docId, ext } = activeFile;
        if (!/^\d+$/.test(docId)) return;
        if (!IMAGE_EXTS.has(ext) && ext !== 'pdf' && !OFFICE_EXTS.has(ext) && !TEXT_EXTS.has(ext)) return;

        const existing = filePreviewMap[docId];
        // Nếu user bấm chuyển sang "Xem toàn bộ PDF" mà chưa tải blob PDF -> tải thêm blob PDF
        if (ext === 'pdf' && showFullPdf && existing && !existing.blobUrl && !existing.loading) {
            let cancelled = false;
            setFilePreviewMap((prev) => ({ ...prev, [docId]: { ...prev[docId], loading: true } }));
            (async () => {
                try {
                    const token = getAuthToken();
                    const res = await fetch(`${API_ROOT}/api/v1/files/${docId}/stream`, {
                        headers: token ? { Authorization: `Bearer ${token}` } : {},
                    });
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    const rawBlob = await res.blob();
                    if (cancelled) return;
                    const blobUrl = URL.createObjectURL(new Blob([rawBlob], { type: 'application/pdf' }));
                    setFilePreviewMap((prev) => ({
                        ...prev,
                        [docId]: { ...prev[docId], loading: false, blobUrl },
                    }));
                } catch {
                    if (!cancelled) {
                        setFilePreviewMap((prev) => ({
                            ...prev,
                            [docId]: { ...prev[docId], loading: false },
                        }));
                    }
                }
            })();
            return () => {
                cancelled = true;
            };
        }

        if (existing) return;

        let cancelled = false;
        setFilePreviewMap((prev) => ({ ...prev, [docId]: { loading: true } }));

        (async () => {
            try {
                const token = getAuthToken();

                if (ext === 'pdf') {
                    // Ưu tiên gọi API định vị + tô sáng đúng dòng bằng chứng & căn giữa trang
                    try {
                        const hlRes = await fetch(`${API_ROOT}/api/v1/files/${docId}/evidence-highlight`, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                            },
                            body: JSON.stringify({
                                pageHint: activeFile.detectedPage || 1,
                                terms: highlightTerms,
                                snippet: activeFile.focusedSnippet || activeFile.fullExcerpt.slice(0, 240),
                            }),
                        });
                        if (hlRes.ok) {
                            const hl = await hlRes.json();
                            if (!cancelled && hl?.imageBase64) {
                                setFilePreviewMap((prev) => ({
                                    ...prev,
                                    [docId]: {
                                        loading: false,
                                        highlightImage: hl.imageBase64,
                                        highlightPage: typeof hl.page === 'number' ? hl.page : activeFile.detectedPage || 1,
                                        totalPages: typeof hl.totalPages === 'number' ? hl.totalPages : undefined,
                                        yRatio: typeof hl.yRatio === 'number' ? hl.yRatio : 0.5,
                                    },
                                }));
                                return;
                            }
                        }
                    } catch {
                        // Fallback sang tải PDF stream trực tiếp nếu API highlight gặp sự cố
                    }
                }

                if (SPREADSHEET_EXTS.has(ext)) {
                    setFilePreviewMap((prev) => ({ ...prev, [docId]: { loading: false } }));
                    return;
                }

                if (OFFICE_EXTS.has(ext)) {
                    const previewInfo = await fileManagementService.getPreviewUrl(docId);
                    const url = previewInfo?.url || '';
                    const isLocal = !url || url.includes('localhost') || url.includes('127.0.0.1') || url.startsWith('/');
                    if (cancelled) return;
                    if (!isLocal) {
                        const officeViewerUrl = `https://docs.google.com/gview?url=${encodeURIComponent(url)}&embedded=true`;
                        setFilePreviewMap((prev) => ({ ...prev, [docId]: { loading: false, officeViewerUrl } }));
                    } else {
                        setFilePreviewMap((prev) => ({
                            ...prev,
                            [docId]: { loading: false, error: 'LOCAL_OFFICE' },
                        }));
                    }
                    return;
                }

                const res = await fetch(`${API_ROOT}/api/v1/files/${docId}/stream`, {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const rawBlob = await res.blob();
                if (cancelled) return;

                if (TEXT_EXTS.has(ext)) {
                    const textContent = await rawBlob.text();
                    setFilePreviewMap((prev) => ({ ...prev, [docId]: { loading: false, textContent } }));
                } else {
                    const mime = ext === 'pdf' ? 'application/pdf' : rawBlob.type;
                    const typedBlob = mime ? new Blob([rawBlob], { type: mime }) : rawBlob;
                    const blobUrl = URL.createObjectURL(typedBlob);
                    setFilePreviewMap((prev) => ({ ...prev, [docId]: { loading: false, blobUrl } }));
                }
            } catch {
                if (!cancelled) {
                    setFilePreviewMap((prev) => ({
                        ...prev,
                        [docId]: { loading: false, error: 'Không thể tải bản xem trước tệp gốc.' },
                    }));
                }
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [activeFile?.docId, showFullPdf]);

    useEffect(() => {
        return () => {
            Object.values(filePreviewMap).forEach((entry) => {
                if (entry.blobUrl) URL.revokeObjectURL(entry.blobUrl);
            });
        };
    }, []);

    if (!activeFile) return null;

    const preview = filePreviewMap[activeFile.docId];
    const isImage = IMAGE_EXTS.has(activeFile.ext);
    const isPdf = activeFile.ext === 'pdf';
    const isOffice = OFFICE_EXTS.has(activeFile.ext);
    const isText = TEXT_EXTS.has(activeFile.ext);
    const hasVisualFile = isPdf || isImage || isOffice || isText;
    const displayPage = preview?.highlightPage ?? activeFile.detectedPage ?? 1;

    const pdfSrc = preview?.blobUrl
        ? `${preview.blobUrl}#page=${displayPage}&navpanes=0&view=FitH`
        : undefined;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 sm:p-6 animate-in fade-in duration-150"
            onClick={onClose}
        >
            <div
                className="bg-white dark:bg-[#1e1f20] rounded-[20px] shadow-2xl max-w-4xl w-full h-[88vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Google Drive Style Top Bar */}
                <div className="flex items-center justify-between px-5 h-14 border-b border-[#e8eaed] dark:border-slate-800 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        {isImage ? (
                            <ImageIcon className="w-5 h-5 text-[#5f6368] dark:text-slate-300 shrink-0" />
                        ) : (
                            <FileText className="w-5 h-5 text-[#d93025] shrink-0" />
                        )}
                        <span className="text-[15px] font-medium text-[#1f1f1f] dark:text-slate-100 truncate">
                            {activeFile.fileName}
                        </span>
                        {isPdf && displayPage && (
                            <span className="text-[12px] text-[#5f6368] dark:text-slate-400 bg-[#f1f3f4] dark:bg-slate-800 px-2.5 py-0.5 rounded-full shrink-0">
                                Trang {displayPage}{preview?.totalPages ? ` / ${preview.totalPages}` : ''}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {isPdf && preview?.highlightImage && (
                            <button
                                type="button"
                                onClick={() => setShowFullPdf((v) => !v)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium text-[#444746] dark:text-slate-200 hover:bg-[#f1f3f4] dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                                <span>{showFullPdf ? 'Trang bằng chứng' : 'Xem toàn bộ PDF'}</span>
                            </button>
                        )}
                        {onOpenFile && /^\d+$/.test(activeFile.docId) && (
                            <button
                                type="button"
                                onClick={() => onOpenFile(activeFile.docId)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-medium text-[#1f1f1f] dark:text-slate-200 hover:bg-[#f1f3f4] dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                                <ExternalLink className="w-4 h-4 text-[#5f6368]" />
                                <span>Mở tệp</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-9 h-9 flex items-center justify-center text-[#5f6368] hover:text-[#1f1f1f] dark:hover:text-white rounded-full hover:bg-[#f1f3f4] dark:hover:bg-slate-800 transition cursor-pointer"
                            aria-label="Đóng"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Multi-file switcher (chỉ hiện khi có >= 2 tệp) */}
                {groupedFiles.length > 1 && (
                    <div className="px-5 py-2 border-b border-[#e8eaed] dark:border-slate-800 bg-[#f8fafd] dark:bg-slate-900/50 flex items-center gap-2 overflow-x-auto shrink-0">
                        {groupedFiles.map((f) => (
                            <button
                                key={f.docId}
                                type="button"
                                onClick={() => {
                                    setActiveDocId(f.docId);
                                    setShowFullPdf(false);
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12.5px] font-medium transition cursor-pointer shrink-0 max-w-[240px] ${
                                    activeFile.docId === f.docId
                                        ? 'bg-[#c2e7ff] text-[#001d35] dark:bg-blue-900/70 dark:text-blue-100'
                                        : 'text-[#444746] dark:text-slate-300 hover:bg-[#e8eaed] dark:hover:bg-slate-800'
                                }`}
                                title={f.fileName}
                            >
                                {IMAGE_EXTS.has(f.ext) ? (
                                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                    <FileText className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span className="truncate">{f.fileName}</span>
                            </button>
                        ))}
                    </div>
                )}

                {/* Clean single-callout focused quote bar */}
                {activeFile.focusedSnippet && (
                    <div className="px-5 py-2.5 bg-white dark:bg-[#1e1f20] border-b border-[#e8eaed] dark:border-slate-800 shrink-0">
                        <div className="flex items-baseline gap-2 px-3.5 py-2 rounded-xl bg-[#f8fafd] dark:bg-slate-900/70 border border-[#e8eaed] dark:border-slate-800 text-[12.5px] text-[#3c4043] dark:text-slate-200 leading-relaxed">
                            <span className="text-[11.5px] font-medium text-[#5f6368] dark:text-slate-400 shrink-0">
                                Đoạn khớp
                            </span>
                            <span className="truncate">
                                {renderHighlightedText(activeFile.focusedSnippet, highlightTerms)}
                            </span>
                        </div>
                    </div>
                )}

                {/* Main Full-Bleed Document Viewer */}
                <div
                    ref={scrollContainerRef}
                    className="flex-1 min-h-0 bg-[#f0f4f9] dark:bg-[#131314] overflow-auto flex flex-col"
                >
                    {hasVisualFile ? (
                        preview?.loading ? (
                            <div className="flex-1 flex items-center justify-center gap-2.5 text-[13.5px] text-[#5f6368]">
                                <div className="w-5 h-5 rounded-full border-2 border-[#dadce0] border-t-[#0b57d0] animate-spin" />
                                <span>Đang định vị và tô sáng bằng chứng...</span>
                            </div>
                        ) : preview?.error ? (
                            <div className="p-6 text-[13.5px] text-[#444746] dark:text-slate-300 whitespace-pre-wrap">
                                {renderHighlightedText(activeFile.fullExcerpt || preview.error, highlightTerms)}
                            </div>
                        ) : isPdf && preview?.highlightImage && !showFullPdf ? (
                            <div className="w-full py-5 px-4 flex justify-center">
                                <img
                                    src={preview.highlightImage}
                                    alt={`${activeFile.fileName} - Trang ${displayPage}`}
                                    onLoad={(e) => {
                                        const img = e.currentTarget;
                                        const container = scrollContainerRef.current;
                                        if (container && typeof preview.yRatio === 'number') {
                                            const targetY =
                                                img.offsetTop + img.clientHeight * preview.yRatio - container.clientHeight / 2;
                                            container.scrollTo({
                                                top: Math.max(0, targetY),
                                                behavior: 'smooth',
                                            });
                                        }
                                    }}
                                    className="w-full max-w-[780px] rounded-xl shadow-md bg-white border border-[#e0e3eb] dark:border-slate-700"
                                />
                            </div>
                        ) : isImage && preview?.blobUrl ? (
                            <div className="flex-1 p-6 flex items-center justify-center">
                                <img
                                    src={preview.blobUrl}
                                    alt={activeFile.fileName}
                                    className="max-h-full max-w-full rounded-xl shadow-sm bg-white object-contain"
                                />
                            </div>
                        ) : isPdf && pdfSrc ? (
                            <iframe
                                key={pdfSrc}
                                src={pdfSrc}
                                title={activeFile.fileName}
                                className="w-full h-full border-0 bg-[#525659]"
                            />
                        ) : SPREADSHEET_EXTS.has(activeFile.ext) && activeFile.docId ? (
                            <OnlyOfficeEvidenceViewer fileId={activeFile.docId} />
                        ) : isOffice && preview?.officeViewerUrl ? (
                            <iframe
                                key={preview.officeViewerUrl}
                                src={preview.officeViewerUrl}
                                title={activeFile.fileName}
                                className="w-full h-full border-0 bg-white"
                            />
                        ) : isText && preview?.textContent !== undefined ? (
                            <div className="max-w-3xl w-full mx-auto my-5 p-6 rounded-2xl bg-white dark:bg-[#1e1f20] shadow-xs text-[13.5px] leading-relaxed text-[#1f1f1f] dark:text-slate-200">
                                {activeFile.ext === 'md' || activeFile.ext === 'markdown' ? (
                                    <div className="prose prose-sm dark:prose-invert max-w-none prose-headings:font-medium prose-table:border-collapse prose-th:border prose-th:border-[#dadce0] prose-th:px-3 prose-th:py-1.5 prose-th:bg-[#f8fafd] prose-td:border prose-td:border-[#dadce0] prose-td:px-3 prose-td:py-1.5">
                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                            {preview.textContent}
                                        </ReactMarkdown>
                                    </div>
                                ) : (
                                    <div className="whitespace-pre-wrap">
                                        {renderHighlightedText(preview.textContent, highlightTerms)}
                                    </div>
                                )}
                            </div>
                        ) : null
                    ) : (
                        <div className="max-w-3xl w-full mx-auto my-5 p-6 rounded-2xl bg-white dark:bg-[#1e1f20] shadow-xs text-[13.5px] leading-relaxed whitespace-pre-wrap text-[#1f1f1f] dark:text-slate-200">
                            {renderHighlightedText(activeFile.fullExcerpt || 'Không có nội dung xem trước.', highlightTerms)}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
