'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, Upload, Download, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import fileManagementService, { FileVersionDto } from '@/services/files/fileManagementService';
import apiClient from '@/utils/api/apiClientFixed';

interface VersionManagementModalProps {
    file: {
        id: string | number;
        name: string;
        [key: string]: any;
    };
    onClose: () => void;
    onVersionUploaded?: () => void;
}

export function VersionManagementModal({
    file,
    onClose,
    onVersionUploaded,
}: VersionManagementModalProps) {
    const [versions, setVersions] = useState<FileVersionDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const loadVersions = async () => {
        setLoading(true);
        try {
            const data = await fileManagementService.getFileVersions(file.id);
            setVersions(data);
        } catch (err: any) {
            console.error('Failed to load file versions:', err);
            toast.error('Không thể tải danh sách phiên bản');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadVersions();
    }, [file.id]);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const pickedFile = e.target.files?.[0];
        if (!pickedFile) return;

        setUploading(true);
        const toastId = toast.loading('Đang tải lên phiên bản mới...');
        try {
            await fileManagementService.uploadNewVersion(file.id, pickedFile);
            toast.success('Đã tải lên phiên bản mới thành công!', { id: toastId });
            await loadVersions();
            if (onVersionUploaded) onVersionUploaded();
        } catch (err: any) {
            console.error('Failed to upload version:', err);
            toast.error('Tải lên phiên bản mới thất bại: ' + (err?.message || ''), { id: toastId });
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleDownloadVersion = async (version: FileVersionDto) => {
        const toastId = `dl-v-${version.id}`;
        try {
            toast.loading(`Đang tải xuống phiên bản ${version.versionNo}...`, { id: toastId });
            const streamUrl = fileManagementService.getVersionStreamUrl(file.id, version.id);
            const response = await apiClient.get(streamUrl);
            if (!response.ok) {
                throw new Error('Không thể tải phiên bản');
            }
            const blob = await response.blob();
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = `v${version.versionNo}_${file.name}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(blobUrl);
            toast.success(`Đã tải xuống phiên bản ${version.versionNo}`, { id: toastId });
        } catch (err: any) {
            toast.error(err?.message || 'Lỗi khi tải phiên bản', { id: toastId });
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 animate-in fade-in duration-150">
            <div className="bg-white dark:bg-[#1E1F20] rounded-[24px] shadow-[0_4px_24px_rgba(0,0,0,0.16)] border border-[#E0E2E0] dark:border-neutral-800 w-full max-w-[460px] overflow-hidden flex flex-col max-h-[82vh]">
                {/* Header */}
                <div className="px-6 pt-5 pb-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="text-[18px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">Quản lý phiên bản</h2>
                        <p className="text-[13px] font-normal text-[#747775] dark:text-[#9AA0A6] truncate mt-0.5">{file.name}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-full text-[#444746] dark:text-[#C4C7C5] hover:bg-[#F0F4F9] dark:hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="px-6 py-3 overflow-y-auto flex-1 space-y-3">
                    <div>
                        <input
                            type="file"
                            ref={fileInputRef}
                            className="hidden"
                            onChange={handleFileChange}
                            disabled={uploading}
                        />
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploading}
                            className="px-4 py-2 rounded-full border border-[#DADCE0] dark:border-neutral-700 hover:bg-[#F0F4F9] dark:hover:bg-neutral-800 text-[#0B57D0] dark:text-[#A8C7FA] text-[13px] font-normal inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                            {uploading ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Upload className="w-4 h-4" />
                            )}
                            <span>{uploading ? 'Đang tải lên...' : 'Tải lên phiên bản mới'}</span>
                        </button>
                    </div>

                    {loading ? (
                        <div className="py-10 text-center text-[13px] font-normal text-[#747775] dark:text-[#9AA0A6]">
                            Đang tải danh sách phiên bản...
                        </div>
                    ) : versions.length === 0 ? (
                        <div className="py-10 text-center text-[13px] font-normal text-[#747775] dark:text-[#9AA0A6]">
                            Chưa có thông tin phiên bản
                        </div>
                    ) : (
                        <div className="space-y-1">
                            {versions.map((v) => (
                                <div
                                    key={v.id}
                                    className="px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 hover:bg-[#F8FAFD] dark:hover:bg-neutral-800/60 transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span className="px-2 py-0.5 rounded-md bg-[#F0F4F9] dark:bg-neutral-800 text-[#444746] dark:text-[#C4C7C5] text-[12px] font-normal shrink-0">
                                            v{v.versionNo}
                                        </span>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[13px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
                                                    Phiên bản {v.versionNo}
                                                </span>
                                                {v.isCurrent && (
                                                    <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-[#EDF2FA] dark:bg-slate-800 text-[#0B57D0] dark:text-[#A8C7FA]">
                                                        Hiện tại
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[12px] font-normal text-[#747775] dark:text-[#9AA0A6] truncate mt-0.5">
                                                {(() => {
                                                    const raw = v.createdAt as any;
                                                    let dateStr = '';
                                                    if (Array.isArray(raw) && raw.length >= 3) {
                                                        const d = new Date(raw[0], (raw[1] || 1) - 1, raw[2], raw[3] || 0, raw[4] || 0, raw[5] || 0);
                                                        if (!isNaN(d.getTime())) dateStr = d.toLocaleString('vi-VN');
                                                    } else if (raw) {
                                                        const d = new Date(raw);
                                                        if (!isNaN(d.getTime())) dateStr = d.toLocaleString('vi-VN');
                                                    }
                                                    return `${v.uploadedByName || v.uploadedByEmail || 'Người dùng'} • ${v.sizeFormatted || `${v.sizeBytes} B`}${dateStr ? ` • ${dateStr}` : ''}`;
                                                })()}
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleDownloadVersion(v)}
                                        className="p-2 rounded-full text-[#444746] dark:text-[#C4C7C5] hover:bg-[#E9EEF6] dark:hover:bg-neutral-700 transition-colors cursor-pointer shrink-0"
                                        title="Tải xuống phiên bản này"
                                    >
                                        <Download className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 flex justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[13px] font-normal transition-colors cursor-pointer"
                    >
                        Đóng
                    </button>
                </div>
            </div>
        </div>
    );
}
export default VersionManagementModal;
