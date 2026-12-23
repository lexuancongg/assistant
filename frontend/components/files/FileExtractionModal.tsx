'use client';

import React, { useState, useEffect } from 'react';
import {
    X,
    RefreshCw,
    Copy,
    Check,
    Download,
    Edit3,
    Save,
    AlertCircle,
    FileSpreadsheet,
} from 'lucide-react';
import fileManagementService from '@/services/files/fileManagementService';
import toast from 'react-hot-toast';

interface FileExtractionModalProps {
    file: {
        id: number | string;
        name: string;
        fileType?: string;
        storagePath?: string;
    };
    onClose: () => void;
}

const DOC_TYPE_LABELS: Record<string, string> = {
    CONTRACT: 'Hợp đồng',
    INVOICE: 'Hóa đơn',
    EMAIL: 'Email / Thư từ',
    HR: 'Nhân sự',
    POLICY: 'Chính sách / Quy định',
    REPORT: 'Báo cáo',
    TECHNICAL: 'Tài liệu kỹ thuật',
    OTHER: 'Tài liệu chung',
};

const SENSITIVITY_LABELS: Record<string, string> = {
    HIGH: 'Cao',
    MEDIUM: 'Trung bình',
    LOW: 'Thấp',
    CRITICAL: 'Rất cao',
    PUBLIC: 'Công khai',
    INTERNAL: 'Nội bộ',
    CONFIDENTIAL: 'Bảo mật',
};

const FIELD_LABELS: Record<string, string> = {
    // Common
    sensitivity: 'Mức độ bảo mật',
    tags: 'Nhãn phân loại',
    category: 'Phân loại',
    language: 'Ngôn ngữ',
    primaryLanguage: 'Ngôn ngữ chính',
    title: 'Tiêu đề',
    author: 'Tác giả',
    department: 'Phòng ban',
    createdDate: 'Ngày tạo',
    effectiveDate: 'Ngày hiệu lực',

    // Contract
    partyA: 'Bên A',
    partyB: 'Bên B',
    partyARepresentative: 'Đại diện bên A',
    partyBRepresentative: 'Đại diện bên B',
    contractNumber: 'Số hợp đồng',
    contractType: 'Loại hợp đồng',
    signedDate: 'Ngày ký',
    startDate: 'Ngày hiệu lực',
    endDate: 'Ngày hết hạn',
    durationMonths: 'Thời hạn (tháng)',
    totalContractValue: 'Tổng giá trị hợp đồng',
    recurringAmount: 'Số tiền định kỳ',
    recurringPeriod: 'Chu kỳ thanh toán',
    deposit: 'Tiền đặt cọc',
    currency: 'Loại tiền tệ',
    paymentTerms: 'Điều khoản thanh toán',
    autoRenew: 'Tự động gia hạn',
    noticeDays: 'Thời hạn báo trước (ngày)',

    // Invoice
    invoiceNumber: 'Số hóa đơn',
    supplier: 'Nhà cung cấp',
    taxCode: 'Mã số thuế',
    invoiceDate: 'Ngày hóa đơn',
    dueDate: 'Hạn thanh toán',
    amount: 'Tiền trước thuế',
    vat: 'Thuế VAT',
    totalAmount: 'Tổng tiền thanh toán',

    // Email
    sender: 'Người gửi',
    receiver: 'Người nhận',
    subject: 'Tiêu đề',
    priority: 'Độ ưu tiên',
    sentAt: 'Thời gian gửi',

    // HR / CV
    candidateName: 'Ứng viên',
    skills: 'Kỹ năng',
    education: 'Học vấn',
    experience: 'Kinh nghiệm',
    email: 'Email',
    phone: 'Số điện thoại',
};

function parseArrayValue(val: unknown): string[] | null {
    if (Array.isArray(val)) {
        return val.map((item) => String(item ?? '').trim()).filter(Boolean);
    }
    if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
            try {
                const parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed)) {
                    return parsed.map((item) => String(item ?? '').trim()).filter(Boolean);
                }
            } catch {
                // fall through
            }
        }
    }
    return null;
}

function formatDisplayValue(key: string, val: unknown): string {
    if (val === null || val === undefined || val === '') return '—';
    if (key.toLowerCase() === 'sensitivity' && typeof val === 'string') {
        return SENSITIVITY_LABELS[val.toUpperCase()] || val;
    }
    if (typeof val === 'boolean') return val ? 'Có' : 'Không';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
}

export default function FileExtractionModal({ file, onClose }: FileExtractionModalProps) {
    const [loading, setLoading] = useState(true);
    const [extracting, setExtracting] = useState(false);
    const [data, setData] = useState<any>(null);
    const [copiedField, setCopiedField] = useState<string | null>(null);

    // Edit state
    const [isEditing, setIsEditing] = useState(false);
    const [editDocType, setEditDocType] = useState('OTHER');
    const [editSummary, setEditSummary] = useState('');
    const [editMetadata, setEditMetadata] = useState<Record<string, any>>({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        loadData(true);
    }, [file.id]);

    const loadData = async (force: boolean) => {
        try {
            if (data) {
                setExtracting(true);
            } else {
                setLoading(true);
            }

            let res: any = null;
            try {
                // Luôn đọc và bóc tách trực tiếp từ nội dung tệp thật (không dùng cache cũ)
                res = await fileManagementService.extractFileData(file.id, force);
                if (data) {
                    toast.success('Đã bóc tách lại dữ liệu');
                }
            } catch (extractErr: any) {
                // Nếu user chỉ có quyền VIEWER (403), fallback sang đọc bản đã lưu
                if (extractErr?.status === 403 || String(extractErr?.message || '').includes('quyền')) {
                    res = await fileManagementService.getFileExtraction(file.id);
                } else {
                    throw extractErr;
                }
            }

            setData(res);
            if (res) {
                setEditDocType(res.documentType || 'OTHER');
                setEditSummary(res.summary || '');
                setEditMetadata(res.metadata || {});
            }
        } catch (err: any) {
            console.error('Failed to extract file data:', err);
            toast.error(err?.message || 'Không thể bóc tách dữ liệu');
        } finally {
            setLoading(false);
            setExtracting(false);
        }
    };

    const handleCopy = (text: string, fieldKey: string) => {
        navigator.clipboard.writeText(text);
        setCopiedField(fieldKey);
        setTimeout(() => setCopiedField(null), 1800);
        toast.success('Đã sao chép');
    };

    const handleSaveEdit = async () => {
        try {
            setSaving(true);
            const res = await fileManagementService.updateFileExtraction(file.id, {
                documentType: editDocType,
                summary: editSummary,
                metadata: editMetadata,
            });
            setData(res);
            setIsEditing(false);
            toast.success('Đã lưu thay đổi');
        } catch (err: any) {
            toast.error(err?.message || 'Không thể lưu chỉnh sửa');
        } finally {
            setSaving(false);
        }
    };

    const handleExportJson = () => {
        if (!data) return;
        const jsonStr = JSON.stringify(data, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `extraction_${file.name.replace(/\.[^/.]+$/, '')}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleExportCsv = () => {
        if (!data || !data.metadata) return;
        const rows: string[] = ['Thuộc tính,Giá trị'];
        rows.push(`"Loại tài liệu","${data.documentType || ''}"`);
        rows.push(`"Tóm tắt","${(data.summary || '').replace(/"/g, '""')}"`);
        Object.entries(data.metadata).forEach(([k, v]) => {
            const label = FIELD_LABELS[k] || k;
            const arr = parseArrayValue(v);
            const valStr = arr ? arr.join(', ') : formatDisplayValue(k, v);
            rows.push(`"${label.replace(/"/g, '""')}","${valStr.replace(/"/g, '""')}"`);
        });
        const csvContent = '\uFEFF' + rows.join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `extraction_${file.name.replace(/\.[^/.]+$/, '')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const docTypeLabel = DOC_TYPE_LABELS[data?.documentType || 'OTHER'] || data?.documentType || 'Tài liệu chung';
    const metadataEntries = Object.entries(data?.metadata || {});

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 animate-in fade-in duration-150"
            onClick={onClose}
        >
            <div
                className="bg-white dark:bg-[#1e1f20] rounded-[24px] border border-[#e0e3eb] dark:border-slate-700 shadow-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header — Google Drive Dialog style */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#e8eaed] dark:border-slate-800">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#f0f4f9] dark:bg-slate-800 text-[#444746] dark:text-slate-300 flex items-center justify-center shrink-0">
                            <FileSpreadsheet className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-[16px] font-medium text-[#1f1f1f] dark:text-slate-100 truncate">
                                Bóc tách dữ liệu
                            </h3>
                            <p className="text-[12.5px] text-[#5f6368] dark:text-slate-400 truncate max-w-md" title={file.name}>
                                {file.name}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => loadData(true)}
                            disabled={extracting || loading}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-medium rounded-full border border-[#dadce0] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#1f1f1f] dark:text-slate-200 hover:bg-[#f1f3f4] dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-50"
                            title="Phân tích và bóc tách lại từ đầu"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 text-[#5f6368] ${extracting ? 'animate-spin text-[#0b57d0]' : ''}`} />
                            <span>{extracting ? 'Đang xử lý...' : 'Bóc tách lại'}</span>
                        </button>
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

                {/* Body */}
                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                    {loading ? (
                        <div className="py-16 flex flex-col items-center justify-center text-center gap-3">
                            <div className="w-8 h-8 rounded-full border-[3px] border-[#e8eaed] dark:border-slate-700 border-t-[#0b57d0] animate-spin" />
                            <p className="text-[14px] text-[#444746] dark:text-slate-300">
                                Đang phân tích và bóc tách dữ liệu...
                            </p>
                        </div>
                    ) : !data ? (
                        <div className="py-14 text-center space-y-3">
                            <AlertCircle className="w-9 h-9 text-[#5f6368] mx-auto" />
                            <p className="text-[14px] text-[#444746] dark:text-slate-300">
                                Chưa có dữ liệu bóc tách cho tệp này.
                            </p>
                            <button
                                type="button"
                                onClick={() => loadData(true)}
                                className="px-5 py-2 rounded-full bg-[#0b57d0] hover:bg-[#0842a0] text-white text-[13px] font-medium transition cursor-pointer"
                            >
                                Bóc tách ngay
                            </button>
                        </div>
                    ) : (
                        <>
                            {/* Compact Metadata Bar */}
                            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#f8fafd] dark:bg-slate-800/60 border border-[#e8eaed] dark:border-slate-700/80 text-[13px]">
                                <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5">
                                    <div>
                                        <span className="text-[#5f6368] dark:text-slate-400">Phân loại: </span>
                                        <span className="font-medium text-[#1f1f1f] dark:text-slate-100">{docTypeLabel}</span>
                                    </div>
                                    <div>
                                        <span className="text-[#5f6368] dark:text-slate-400">Độ tin cậy: </span>
                                        <span className="font-medium text-[#1f1f1f] dark:text-slate-100">
                                            {Math.round((data.confidence ?? 0.95) * 100)}%
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-[#5f6368] dark:text-slate-400">Cập nhật: </span>
                                        <span className="text-[#1f1f1f] dark:text-slate-200">
                                            {data.updatedAt ? new Date(data.updatedAt).toLocaleDateString('vi-VN') : 'Hôm nay'}
                                        </span>
                                    </div>
                                </div>

                                {!isEditing && (
                                    <button
                                        type="button"
                                        onClick={() => setIsEditing(true)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12.5px] font-medium text-[#0b57d0] dark:text-blue-400 hover:bg-[#e8f0fe] dark:hover:bg-blue-950/50 transition cursor-pointer"
                                    >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        <span>Chỉnh sửa</span>
                                    </button>
                                )}
                            </div>

                            {/* Summary */}
                            <div className="space-y-1.5">
                                <h4 className="text-[13px] font-medium text-[#5f6368] dark:text-slate-400">
                                    Tóm tắt nội dung
                                </h4>
                                {isEditing ? (
                                    <textarea
                                        value={editSummary}
                                        onChange={(e) => setEditSummary(e.target.value)}
                                        rows={3}
                                        className="w-full text-[13.5px] p-3 rounded-xl border border-[#dadce0] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1f1f1f] dark:text-slate-200 focus:outline-none focus:border-[#0b57d0]"
                                    />
                                ) : (
                                    <p className="text-[13.5px] text-[#1f1f1f] dark:text-slate-200 leading-relaxed">
                                        {data.summary || 'Chưa có bản tóm tắt nội dung.'}
                                    </p>
                                )}
                            </div>

                            {/* Extracted Fields */}
                            <div className="space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-[13px] font-medium text-[#5f6368] dark:text-slate-400">
                                        Thông tin bóc tách ({metadataEntries.length} trường)
                                    </h4>
                                    {isEditing && (
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setIsEditing(false)}
                                                className="px-3 py-1 text-[12.5px] font-medium text-[#444746] dark:text-slate-300 hover:bg-[#f1f3f4] dark:hover:bg-slate-800 rounded-full cursor-pointer"
                                            >
                                                Hủy
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleSaveEdit}
                                                disabled={saving}
                                                className="inline-flex items-center gap-1.5 px-4 py-1 bg-[#0b57d0] hover:bg-[#0842a0] text-white text-[12.5px] font-medium rounded-full cursor-pointer disabled:opacity-50"
                                            >
                                                <Save className="w-3.5 h-3.5" />
                                                <span>{saving ? 'Đang lưu...' : 'Lưu'}</span>
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <div className="border border-[#e0e3eb] dark:border-slate-800 rounded-2xl overflow-hidden divide-y divide-[#e8eaed] dark:divide-slate-800 bg-white dark:bg-slate-900/40">
                                    {metadataEntries.length === 0 ? (
                                        <div className="p-6 text-center text-[13px] text-[#5f6368] dark:text-slate-400">
                                            Không có thuộc tính chi tiết nào được trích xuất.
                                        </div>
                                    ) : (
                                        metadataEntries.map(([key, val]) => {
                                            const label = FIELD_LABELS[key] || key;
                                            const arrVal = parseArrayValue(val);
                                            const displayVal = arrVal ? arrVal.join(', ') : formatDisplayValue(key, val);

                                            return (
                                                <div
                                                    key={key}
                                                    className="flex items-center justify-between px-4 py-3 hover:bg-[#f8fafd] dark:hover:bg-slate-800/40 transition gap-4 text-[13px]"
                                                >
                                                    <div className="w-[34%] min-w-[130px] text-[#5f6368] dark:text-slate-400">
                                                        {label}
                                                    </div>

                                                    <div className="flex-1 min-w-0">
                                                        {isEditing ? (
                                                            <input
                                                                type="text"
                                                                value={
                                                                    typeof editMetadata[key] === 'object'
                                                                        ? JSON.stringify(editMetadata[key])
                                                                        : (editMetadata[key] ?? '')
                                                                }
                                                                onChange={(e) =>
                                                                    setEditMetadata({
                                                                        ...editMetadata,
                                                                        [key]: e.target.value,
                                                                    })
                                                                }
                                                                className="w-full px-2.5 py-1 text-[13px] rounded-lg border border-[#dadce0] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#1f1f1f] dark:text-slate-200 focus:outline-none focus:border-[#0b57d0]"
                                                            />
                                                        ) : arrVal && arrVal.length > 0 ? (
                                                            <div className="flex flex-wrap gap-1.5">
                                                                {arrVal.map((item, idx) => (
                                                                    <span
                                                                        key={idx}
                                                                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] bg-[#f1f3f4] dark:bg-slate-800 text-[#3c4043] dark:text-slate-200"
                                                                    >
                                                                        {item}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            <span
                                                                className={
                                                                    displayVal === '—'
                                                                        ? 'text-[#9aa0a6]'
                                                                        : 'text-[#1f1f1f] dark:text-slate-100'
                                                                }
                                                            >
                                                                {displayVal}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {!isEditing && displayVal !== '—' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCopy(displayVal, key)}
                                                            className="p-1.5 text-[#5f6368] hover:text-[#0b57d0] dark:hover:text-blue-400 hover:bg-[#f1f3f4] dark:hover:bg-slate-800 rounded-full transition cursor-pointer shrink-0"
                                                            title="Sao chép"
                                                        >
                                                            {copiedField === key ? (
                                                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                                            ) : (
                                                                <Copy className="w-3.5 h-3.5" />
                                                            )}
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between px-6 py-3.5 border-t border-[#e8eaed] dark:border-slate-800 bg-white dark:bg-[#1e1f20]">
                    <div className="flex items-center gap-2">
                        {data && (
                            <>
                                <button
                                    type="button"
                                    onClick={handleExportCsv}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#dadce0] dark:border-slate-700 bg-white dark:bg-slate-800 text-[13px] font-medium text-[#1f1f1f] dark:text-slate-200 hover:bg-[#f1f3f4] dark:hover:bg-slate-700 transition cursor-pointer"
                                >
                                    <Download className="w-3.5 h-3.5 text-[#5f6368]" />
                                    <span>Xuất CSV</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleExportJson}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#dadce0] dark:border-slate-700 bg-white dark:bg-slate-800 text-[13px] font-medium text-[#1f1f1f] dark:text-slate-200 hover:bg-[#f1f3f4] dark:hover:bg-slate-700 transition cursor-pointer"
                                >
                                    <Download className="w-3.5 h-3.5 text-[#5f6368]" />
                                    <span>Xuất JSON</span>
                                </button>
                            </>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-1.5 rounded-full bg-[#0b57d0] hover:bg-[#0842a0] text-white text-[13px] font-medium transition cursor-pointer"
                    >
                        Đóng
                    </button>
                </div>
            </div>
        </div>
    );
}
