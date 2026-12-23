'use client';
import React, { useEffect, useState } from 'react';
import { PieChart, Pie, Cell, Tooltip } from 'recharts';
import { FormatStatDto } from '@/services/dashboard/dashboardService';

// Bảng màu Google Workspace Blue / Slate hài hòa, đồng bộ với biểu đồ tần suất bên cạnh
const DRIVE_TONAL_COLORS = ['#0B57D0', '#4285F4', '#7CACF8', '#CBD5E1', '#94A3B8', '#A8C7FA'];

const DEFAULT_FORMAT_DATA: FormatStatDto[] = [
    { format: 'pdf', label: 'PDF', count: 18, percentage: 64.3, color: '#0B57D0' },
    { format: 'docx', label: 'Word', count: 5, percentage: 17.9, color: '#4285F4' },
    { format: 'xlsx', label: 'Excel', count: 5, percentage: 17.9, color: '#7CACF8' },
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

    const raw = formatStats && formatStats.length > 0 ? formatStats : DEFAULT_FORMAT_DATA;
    const data = raw.map((item, idx) => ({
        ...item,
        color: DRIVE_TONAL_COLORS[idx % DRIVE_TONAL_COLORS.length],
    }));

    // Chỉ vẽ các lát > 0% để tránh khe hở/răng cưa méo vòng tròn
    const chartData = data.filter((d) => Number(d.percentage) > 0);

    return (
        <div className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-[#E0E2E0] dark:border-neutral-800 p-5 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
                <h3 className="text-[15px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
                    Cơ cấu định dạng
                </h3>
                <span className="text-[12px] font-normal text-[#747775] dark:text-[#9AA0A6]">
                    {totalFiles.toLocaleString()} tệp
                </span>
            </div>

            <div className="flex items-center gap-6 my-auto">
                {/* Donut Chart kích thước vuông cố định 152x152 để luôn tròn đều 100% */}
                <div className="relative w-[152px] h-[152px] shrink-0 flex items-center justify-center">
                    {mounted ? (
                        <PieChart width={152} height={152}>
                            <Pie
                                data={chartData.length > 0 ? chartData : [{ label: 'Trống', percentage: 100, color: '#E8EAED' }]}
                                dataKey="percentage"
                                nameKey="label"
                                cx="50%"
                                cy="50%"
                                startAngle={90}
                                endAngle={-270}
                                innerRadius={50}
                                outerRadius={68}
                                paddingAngle={chartData.length > 1 ? 2 : 0}
                                cornerRadius={4}
                                stroke="none"
                                isAnimationActive={false}
                            >
                                {(chartData.length > 0 ? chartData : [{ label: 'Trống', color: '#E8EAED' }]).map((entry) => (
                                    <Cell key={entry.label} fill={entry.color} />
                                ))}
                            </Pie>
                            <Tooltip
                                formatter={(value: any, name: any) => [`${value}%`, name]}
                                contentStyle={{
                                    backgroundColor: '#FFFFFF',
                                    borderRadius: '10px',
                                    border: '1px solid #E0E2E0',
                                    fontSize: '12px',
                                    boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                                }}
                            />
                        </PieChart>
                    ) : (
                        <div className="w-[136px] h-[136px] flex items-center justify-center bg-[#F0F4F9] dark:bg-neutral-800 rounded-full text-xs text-[#747775]">
                            ...
                        </div>
                    )}
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                        <span className="text-[20px] font-medium text-[#1F1F1F] dark:text-[#E3E3E3] leading-tight tabular-nums">
                            {totalFiles.toLocaleString()}
                        </span>
                        <span className="text-[11px] font-normal text-[#747775] dark:text-[#9AA0A6]">
                            tệp
                        </span>
                    </div>
                </div>

                {/* Legend breakdown */}
                <div className="flex-1 min-w-0 flex flex-col gap-2.5 text-[12.5px]">
                    {data.map((entry) => (
                        <div key={entry.label} className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                                <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: entry.color }}
                                />
                                <span className="text-[#444746] dark:text-[#C4C7C5] font-normal truncate">
                                    {entry.label}
                                </span>
                            </div>
                            <span className="font-normal text-[#1F1F1F] dark:text-[#E3E3E3] tabular-nums shrink-0">
                                {entry.percentage}%
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
