'use client';

import React, { useState } from 'react';
import { RefreshCw, Download, Plus, ShieldCheck, Clock } from 'lucide-react';
import toast from 'react-hot-toast';

interface RagHeroBannerProps {
    userName?: string;
    userRole?: string;
    departmentName?: string | { name?: string } | null;
    totalFiles?: number;
    indexedFiles?: number;
    accuracy?: number | null;
    latencyMs?: number | null;
    qdrantStatus?: string;
    onUploadClick?: () => void;
    onReindex?: () => void;
}

const exportWeeklyDocxReport = (options: {
    companyName: string;
    totalFiles: number;
    indexedFiles: number;
    accuracy: number | null;
    avgLatencyMs: number | null;
    qdrantStatus: string;
    generatedBy: string;
}) => {
    const today = new Date().toLocaleDateString('vi-VN');
    const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="vi">
<head><meta charset="utf-8"><title>Báo cáo tổng quan hệ thống</title></head>
<body style="font-family: Arial, sans-serif; color: #1f1f1f; line-height: 1.6;">
  <h2>Báo cáo tổng quan hệ thống — ${options.companyName}</h2>
  <p>Ngày xuất: ${today} • Người xuất: ${options.generatedBy}</p>
  <table border="1" cellpadding="8" cellspacing="0" style="border-collapse: collapse; width: 100%;">
    <tr style="background: #f0f4f9;"><th>Chỉ số</th><th>Giá trị</th></tr>
    <tr><td>Tổng số tài liệu</td><td>${options.totalFiles}</td></tr>
    <tr><td>Tài liệu đã lập chỉ mục AI</td><td>${options.indexedFiles}</td></tr>
    <tr><td>Độ chính xác RAG</td><td>${options.accuracy !== null ? `${options.accuracy}%` : 'Chưa có dữ liệu'}</td></tr>
    <tr><td>Độ trễ phản hồi trung bình</td><td>${options.avgLatencyMs !== null ? `${options.avgLatencyMs} ms` : 'Chưa có dữ liệu'}</td></tr>
    <tr><td>Trạng thái Qdrant</td><td>${options.qdrantStatus}</td></tr>
  </table>
</body></html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-tong-quan-${new Date().toISOString().slice(0, 10)}.doc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
};

export default function RagHeroBanner({
    userName = '',
    userRole = '',
    departmentName = '',
    totalFiles = 0,
    indexedFiles = 0,
    accuracy = null,
    latencyMs = null,
    qdrantStatus = 'OPERATIONAL',
    onUploadClick,
    onReindex,
}: RagHeroBannerProps) {
    const [isReindexing, setIsReindexing] = useState(false);
    const [isExporting, setIsExporting] = useState(false);

    const handleReindex = () => {
        setIsReindexing(true);
        if (onReindex) onReindex();
        setTimeout(() => setIsReindexing(false), 800);
    };

    const handleExport = () => {
        setIsExporting(true);
        try {
            exportWeeklyDocxReport({
                companyName: 'DocuEnterprise',
                totalFiles,
                indexedFiles,
                accuracy,
                avgLatencyMs: latencyMs,
                qdrantStatus,
                generatedBy: userName || 'Admin',
            });
            toast.success('Đã tải xuống báo cáo tổng quan Word (.docx)!');
        } catch (e) {
            console.error(e);
            toast.error('Không thể tạo file báo cáo Word');
        } finally {
            setIsExporting(false);
        }
    };

    const deptDisplay = (typeof departmentName === 'object' && departmentName !== null && 'name' in departmentName)
        ? (departmentName.name || '')
        : (typeof departmentName === 'string' ? departmentName : '');

    const cleanName = userName ? userName.replace(/\s*\((Admin|User|Manager)\)/gi, '').trim() : '';

    return (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E0E2E0] dark:border-slate-800 p-5 transition-colors duration-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                {/* Left: Greeting and Status Badges */}
                <div className="space-y-1.5 min-w-0">
                    {/* Main Greeting */}
                    <h1 className="text-[20px] font-normal text-[#1F1F1F] dark:text-slate-100 tracking-normal">
                        {(() => {
                            const h = new Date().getHours();
                            const greet = h < 12 ? 'Chào buổi sáng' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
                            return `${greet}${cleanName ? `, ${cleanName}` : ''}`;
                        })()}
                    </h1>

                    {/* Status Badges */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {qdrantStatus && (
                            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-normal border ${
                                qdrantStatus.toLowerCase().includes('offline') || qdrantStatus.toLowerCase().includes('lỗi') || qdrantStatus.toLowerCase().includes('timeout')
                                    ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200/70 dark:border-red-800/60'
                                    : 'bg-[#F0F4F9] dark:bg-slate-800 text-[#444746] dark:text-slate-300 border-transparent'
                            }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${
                                    qdrantStatus.toLowerCase().includes('offline') || qdrantStatus.toLowerCase().includes('lỗi') || qdrantStatus.toLowerCase().includes('timeout')
                                        ? 'bg-red-500'
                                        : 'bg-emerald-600'
                                }`}></span>
                                {qdrantStatus.toUpperCase() === 'OPERATIONAL' ? 'Hệ thống AI: Sẵn sàng' : `Trạng thái AI: ${qdrantStatus}`}
                            </div>
                        )}

                        {deptDisplay && (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-normal bg-[#F0F4F9] dark:bg-slate-800 text-[#444746] dark:text-slate-300">
                                <ShieldCheck className="w-3.5 h-3.5 text-[#444746] dark:text-slate-400" />
                                {deptDisplay}
                            </div>
                        )}

                        {latencyMs != null && (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-normal bg-[#F0F4F9] dark:bg-slate-800 text-[#444746] dark:text-slate-300">
                                <Clock className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                                Phản hồi: {latencyMs}ms
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Action buttons */}
                <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
                    <button
                        type="button"
                        onClick={handleReindex}
                        disabled={isReindexing}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-gray-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700/80 transition-all shadow-2xs hover:shadow-xs active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 text-blue-600 dark:text-blue-400 ${isReindexing ? 'animate-spin' : ''}`} />
                        <span>Đồng bộ tri thức AI</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleExport}
                        disabled={isExporting}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-gray-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700/80 transition-all shadow-2xs hover:shadow-xs active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                        <Download className="w-3.5 h-3.5 text-gray-500 dark:text-slate-400" />
                        <span>Xuất báo cáo (.docx)</span>
                    </button>

                    <button
                        type="button"
                        onClick={onUploadClick}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm hover:shadow-md transition-all active:scale-[0.98] cursor-pointer"
                    >
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                        <span>Tải lên tài liệu</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
