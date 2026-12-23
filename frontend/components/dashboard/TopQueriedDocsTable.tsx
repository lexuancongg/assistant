'use client';
import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, ArrowRight, Lock, Shield, Globe, FileText, CheckCircle2 } from 'lucide-react';
import { TopDocDto } from '@/services/dashboard/dashboardService';

interface TopQueriedDocsTableProps {
    totalFiles?: number;
    documents?: TopDocDto[];
}

export default function TopQueriedDocsTable({ totalFiles = 28, documents }: TopQueriedDocsTableProps) {
    const router = useRouter();
    const docs = documents && documents.length > 0 ? documents : [];

    return (
        <div className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-[#E0E2E0] dark:border-neutral-800 p-5 h-full flex flex-col">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 shrink-0">
                <h3 className="text-[15px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
                    Tài liệu tra cứu nhiều nhất tuần này
                </h3>
                <Link
                    href="/files"
                    className="inline-flex items-center gap-1 text-[12.5px] font-normal text-[#0B57D0] dark:text-[#A8C7FA] hover:underline transition-colors"
                >
                    <span>Xem tất cả {totalFiles.toLocaleString()} tệp</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                </Link>
            </div>

            {/* Table */}
            <div className="overflow-x-auto flex-1">
                <table className="w-full text-[12.5px] border-collapse">
                    <thead>
                        <tr className="border-b border-[#E0E2E0] dark:border-neutral-800 text-[12px] font-normal text-[#444746] dark:text-[#C4C7C5] h-9">
                            <th className="py-2 px-2.5 text-left font-normal">Tên tài liệu</th>
                            <th className="py-2 px-2 text-left font-normal whitespace-nowrap">Phòng ban</th>
                            <th className="py-2 px-2 text-left font-normal whitespace-nowrap">Quyền truy cập</th>
                            <th className="py-2 px-2 text-right font-normal whitespace-nowrap">Lượt trích dẫn</th>
                            <th className="py-2 px-2 text-right font-normal whitespace-nowrap">Độ hữu ích</th>
                            <th className="py-2 px-2.5 text-right font-normal whitespace-nowrap"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F0F0] dark:divide-neutral-800/80">
                        {docs.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="py-10 text-center text-[#747775] text-[13px] font-normal">
                                    Chưa có tài liệu nào trong hệ thống
                                </td>
                            </tr>
                        ) : (
                            docs.map((doc) => (
                                <tr
                                    key={doc.id}
                                    onClick={() => router.push(`/files?fileId=${doc.id}&fileName=${encodeURIComponent(doc.name)}`)}
                                    className="hover:bg-[#F0F4F9]/70 dark:hover:bg-neutral-800/50 transition-colors cursor-pointer group"
                                >
                                    {/* Name & Format */}
                                    <td className="py-2.5 px-2.5">
                                        <div className="flex items-center gap-2.5">
                                            <span className="px-1.5 py-0.5 rounded text-[10.5px] font-normal uppercase shrink-0 bg-[#F0F4F9] text-[#444746] dark:bg-neutral-800 dark:text-[#C4C7C5]">
                                                {doc.format}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <p className="font-normal text-[#1F1F1F] dark:text-[#E3E3E3] group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA] truncate max-w-[165px] xl:max-w-[240px]">
                                                    {doc.name}
                                                </p>
                                                <p className="text-[11px] text-[#747775] dark:text-[#9AA0A6] mt-0.5">
                                                    {doc.version} • {doc.size}
                                                </p>
                                            </div>
                                        </div>
                                    </td>

                                    {/* Department */}
                                    <td className="py-2.5 px-2 text-[#444746] dark:text-[#C4C7C5] font-normal whitespace-nowrap">
                                        {doc.department || 'Chung'}
                                    </td>

                                    {/* RBAC Badge */}
                                    <td className="py-2.5 px-2 whitespace-nowrap">
                                        <span className="inline-flex items-center gap-1.5 text-[12px] font-normal text-[#444746] dark:text-[#C4C7C5]">
                                            {doc.rbac.type === 'confidential' && <Lock className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />}
                                            {(doc.rbac.type === 'restricted' || doc.rbac.type === 'internal') && <Shield className="w-3.5 h-3.5 text-[#747775]" />}
                                            {doc.rbac.type === 'public' && <Globe className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#A8C7FA]" />}
                                            <span>{doc.rbac.label}</span>
                                        </span>
                                    </td>

                                    {/* RAG queries */}
                                    <td className="py-2.5 px-2 text-right tabular-nums font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
                                        {doc.ragQueries.toLocaleString()}
                                    </td>

                                    {/* Helpfulness */}
                                    <td className="py-2.5 px-2 text-right whitespace-nowrap tabular-nums font-normal">
                                        {doc.helpfulness === 'N/A' ? (
                                            <span className="text-[#747775] text-[12px]">—</span>
                                        ) : (
                                            <span className="text-[#0B57D0] dark:text-[#A8C7FA] text-[12.5px]">
                                                {doc.helpfulness}
                                            </span>
                                        )}
                                    </td>

                                    {/* Action */}
                                    <td className="py-2.5 px-2.5 text-right">
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                router.push(`/files?fileId=${doc.id}&fileName=${encodeURIComponent(doc.name)}`);
                                            }}
                                            className="p-1.5 rounded-full text-[#747775] hover:text-[#1F1F1F] hover:bg-[#E9EEF6] dark:hover:bg-neutral-700 dark:hover:text-[#E3E3E3] transition-colors cursor-pointer"
                                            title="Mở tài liệu"
                                        >
                                            <Eye className="w-4 h-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
