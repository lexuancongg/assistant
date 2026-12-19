'use client';

import React from 'react';
import { Folder, Zap, MessageSquare, ShieldCheck, HardDrive, TrendingUp, TrendingDown, Sparkles, ThumbsUp, Users, Coins } from 'lucide-react';

interface RagKpiGridProps {
    totalFiles?: number;
    vectorIndexed?: number;
    aiQueriesToday?: number;
    queriesGrowthPercent?: number | null;
    ragAccuracy?: number | null;
    usedStorageGb?: number;
    totalStorageGb?: number;
    totalFolders?: number;
    totalStorageText?: string;
    totalUsers?: number;
    totalDepartments?: number;
    totalAiQueries?: number;
    activePersonasCount?: number;
    totalChunksIndexed?: number;
}

export default function RagKpiGrid({
    totalFiles = 0,
    vectorIndexed = 0,
    aiQueriesToday = 0,
    queriesGrowthPercent = null,
    ragAccuracy = null,
    usedStorageGb = 0,
    totalStorageGb = 100,
    totalFolders = 0,
    totalStorageText = '0 B',
    totalUsers = 0,
    totalDepartments = 0,
    totalAiQueries = 0,
    activePersonasCount = 0,
}: RagKpiGridProps) {
    const vectorPercentage = totalFiles > 0 ? ((vectorIndexed / totalFiles) * 100).toFixed(1) : '0.0';
    const storagePercentage = totalStorageGb > 0 ? ((usedStorageGb / totalStorageGb) * 100).toFixed(2) : '0.00';

    return (
        <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                {/* Card 1: Tổng tài liệu */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E0E2E0] dark:border-slate-800 p-4 flex flex-col justify-between transition-colors">
                    <div>
                        <div className="flex items-center justify-between">
                            <span className="text-[12px] font-medium text-[#444746] dark:text-slate-400">
                                Tổng tài liệu
                            </span>
                            <div className="w-8 h-8 rounded-full bg-[#F0F4F9] dark:bg-slate-800 flex items-center justify-center text-[#444746] dark:text-slate-300">
                                <Folder className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-[22px] font-normal text-[#1F1F1F] dark:text-slate-100 mt-2">
                            {totalFiles.toLocaleString()}
                        </div>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-slate-800/80 text-[11.5px]">
                        <span className="text-[#747775] dark:text-slate-400 block">{totalFolders} thư mục lưu trữ</span>
                    </div>
                </div>

                {/* Card 2: Tài liệu sẵn sàng AI */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E0E2E0] dark:border-slate-800 p-4 flex flex-col justify-between transition-colors">
                    <div>
                        <div className="flex items-center justify-between">
                            <span className="text-[12px] font-medium text-[#444746] dark:text-slate-400">
                                Sẵn sàng AI
                            </span>
                            <div className="w-8 h-8 rounded-full bg-[#F0F4F9] dark:bg-slate-800 flex items-center justify-center text-[#444746] dark:text-slate-300">
                                <Zap className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-[22px] font-normal text-[#1F1F1F] dark:text-slate-100 mt-2">
                            {vectorIndexed.toLocaleString()}
                        </div>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-slate-800/80">
                        <div className="flex items-center justify-between text-[11.5px]">
                            <span className="text-[#444746] dark:text-slate-400 font-normal">
                                {vectorPercentage}% đã xử lý
                            </span>
                        </div>
                        <div className="w-full bg-[#E9EEF6] dark:bg-slate-800 rounded-full h-1.5 mt-1.5 overflow-hidden">
                            <div
                                className="bg-[#0B57D0] h-full rounded-full transition-all duration-500"
                                style={{ width: `${vectorPercentage}%` }}
                            />
                        </div>
                    </div>
                </div>

                {/* Card 3: Lượt hỏi đáp hôm nay */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E0E2E0] dark:border-slate-800 p-4 flex flex-col justify-between transition-colors">
                    <div>
                        <div className="flex items-center justify-between">
                            <span className="text-[12px] font-medium text-[#444746] dark:text-slate-400">
                                Hỏi đáp hôm nay
                            </span>
                            <div className="w-8 h-8 rounded-full bg-[#F0F4F9] dark:bg-slate-800 flex items-center justify-center text-[#444746] dark:text-slate-300">
                                <MessageSquare className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-[22px] font-normal text-[#1F1F1F] dark:text-slate-100 mt-2">
                            {aiQueriesToday.toLocaleString()}
                        </div>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-slate-800/80 text-[11.5px]">
                        {queriesGrowthPercent !== null ? (
                            <div className={`flex items-center gap-1 font-normal ${queriesGrowthPercent >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                                {queriesGrowthPercent >= 0
                                    ? <TrendingUp className="w-3 h-3" />
                                    : <TrendingDown className="w-3 h-3" />}
                                <span>{queriesGrowthPercent >= 0 ? '+' : ''}{queriesGrowthPercent}% so hôm qua</span>
                            </div>
                        ) : (
                            <span className="text-[#747775] dark:text-slate-400">Chưa có dữ liệu hôm qua</span>
                        )}
                    </div>
                </div>

                {/* Card 4: Độ chính xác trích dẫn */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E0E2E0] dark:border-slate-800 p-4 flex flex-col justify-between transition-colors">
                    <div>
                        <div className="flex items-center justify-between">
                            <span className="text-[12px] font-medium text-[#444746] dark:text-slate-400">
                                Độ chính xác trích dẫn
                            </span>
                            <div className="w-8 h-8 rounded-full bg-[#F0F4F9] dark:bg-slate-800 flex items-center justify-center text-[#444746] dark:text-slate-300">
                                <ShieldCheck className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-[22px] font-normal text-[#1F1F1F] dark:text-slate-100 mt-2">
                            {ragAccuracy !== null && ragAccuracy !== undefined ? `${ragAccuracy}%` : (
                                <span className="text-[14px] font-normal text-[#747775] dark:text-slate-400">Chưa có dữ liệu</span>
                            )}
                        </div>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-slate-800/80 text-[11.5px]">
                        <span className="text-[#747775] dark:text-slate-400 block">
                            {ragAccuracy !== null && ragAccuracy !== undefined ? 'Trích xuất từ tài liệu' : 'Cần câu hỏi để đánh giá'}
                        </span>
                    </div>
                </div>

                {/* Card 5: Dung lượng lưu trữ */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E0E2E0] dark:border-slate-800 p-4 flex flex-col justify-between transition-colors">
                    <div>
                        <div className="flex items-center justify-between">
                            <span className="text-[12px] font-medium text-[#444746] dark:text-slate-400">
                                Dung lượng lưu trữ
                            </span>
                            <div className="w-8 h-8 rounded-full bg-[#F0F4F9] dark:bg-slate-800 flex items-center justify-center text-[#444746] dark:text-slate-300">
                                <HardDrive className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-[22px] font-normal text-[#1F1F1F] dark:text-slate-100 mt-2">
                            {totalStorageText} <span className="text-[12px] font-normal text-[#747775]">/ {totalStorageGb} GB</span>
                        </div>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-slate-800/80">
                        <div className="flex items-center justify-between text-[11.5px]">
                            <span className="text-[#444746] dark:text-slate-400 font-normal">
                                {storagePercentage}% đã dùng
                            </span>
                        </div>
                        <div className="w-full bg-[#E9EEF6] dark:bg-slate-800 rounded-full h-1.5 mt-1.5 overflow-hidden">
                            <div
                                className="bg-[#0B57D0] h-full rounded-full transition-all duration-500"
                                style={{ width: `${storagePercentage}%` }}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Enterprise Business & System Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex items-center gap-3 bg-white dark:bg-slate-900 px-4 py-3 rounded-2xl border border-[#E0E2E0] dark:border-slate-800">
                    <div className="w-8 h-8 rounded-full bg-[#F0F4F9] dark:bg-slate-800 flex items-center justify-center text-[#444746] dark:text-slate-300 shrink-0">
                        <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <div className="text-[12px] font-normal text-[#747775] dark:text-slate-400 truncate">
                            Quy mô doanh nghiệp
                        </div>
                        <div className="text-[15px] font-medium text-[#1F1F1F] dark:text-slate-100">
                            {totalUsers} nhân sự • {totalDepartments} phòng ban
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-3 bg-white dark:bg-slate-900 px-4 py-3 rounded-2xl border border-[#E0E2E0] dark:border-slate-800">
                    <div className="w-8 h-8 rounded-full bg-[#F0F4F9] dark:bg-slate-800 flex items-center justify-center text-[#444746] dark:text-slate-300 shrink-0">
                        <Sparkles className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <div className="text-[12px] font-normal text-[#747775] dark:text-slate-400 truncate">
                            Tổng lượt hỏi đáp AI
                        </div>
                        <div className="text-[15px] font-medium text-[#1F1F1F] dark:text-slate-100">
                            {totalAiQueries.toLocaleString()} lượt hỏi đáp
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
