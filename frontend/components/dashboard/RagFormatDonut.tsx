'use client';
import React, { useEffect, useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { PieChart as PieIcon } from 'lucide-react';
import { FormatStatDto } from '@/services/dashboard/dashboardService';

const DEFAULT_FORMAT_DATA: FormatStatDto[] = [
    { format: 'pdf', label: 'PDF Docs', count: 18, percentage: 64.3, color: '#1D4ED8' },
    { format: 'docx', label: 'MS Word', count: 5, percentage: 17.9, color: '#4F46E5' },
    { format: 'xlsx', label: 'Bảng Excel', count: 5, percentage: 17.9, color: '#7C3AED' },
];

interface RagFormatDonutProps {
    totalFiles?: number;
    formatStats?: FormatStatDto[];
}

export default function RagFormatDonut({ totalFiles = 28, formatStats }: RagFormatDonutProps) {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    const data = (formatStats && formatStats.length > 0) ? formatStats : DEFAULT_FORMAT_DATA;


    return (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E0E2E0] dark:border-slate-800 p-5 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-[15px] font-normal text-[#1F1F1F] dark:text-slate-100">
                    Cơ cấu định dạng
                </h3>
                <PieIcon className="w-4 h-4 text-[#747775] dark:text-slate-500" />
            </div>

            <div className="flex items-center gap-4 my-auto">
                {/* Donut Chart with Center Label */}
                <div className="relative w-36 h-36 shrink-0">
                    {mounted ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={data}
                                    dataKey="percentage"
                                    nameKey="label"
                                    innerRadius={42}
                                    outerRadius={62}
                                    paddingAngle={3}
                                    stroke="none"
                                >
                                    {data.map((entry) => (
                                        <Cell key={entry.label} fill={entry.color} />
                                    ))}
                                </Pie>
                            </PieChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="w-full h-full flex items-center justify-center bg-[#F0F4F9] dark:bg-slate-800 rounded-full text-xs text-[#747775]">
                            ...
                        </div>
                    )}
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                        <span className="text-[18px] font-normal text-[#1F1F1F] dark:text-slate-100 leading-tight">
                            {totalFiles.toLocaleString()}
                        </span>
                        <span className="text-[10.5px] font-normal text-[#747775] dark:text-slate-400">
                            tệp
                        </span>
                    </div>
                </div>

                {/* Legend breakdown */}
                <div className="flex-1 flex flex-col gap-2 text-[12px]">
                    {data.map((entry) => (
                        <div key={entry.label} className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                                <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: entry.color }}
                                />
                                <span className="text-[#444746] dark:text-slate-300 font-normal truncate">
                                    {entry.label}
                                </span>
                            </div>
                            <span className="font-normal text-[#1F1F1F] dark:text-slate-100 tabular-nums shrink-0">
                                {entry.percentage}%
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
