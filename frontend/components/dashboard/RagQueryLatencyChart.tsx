'use client';
import React, { useEffect, useState } from 'react';
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    Tooltip,
    ResponsiveContainer,
    CartesianGrid,
} from 'recharts';
import { DailyQueryStatDto } from '@/services/dashboard/dashboardService';

interface RagQueryLatencyChartProps {
    dailyStats?: DailyQueryStatDto[];
}

export default function RagQueryLatencyChart({ dailyStats }: RagQueryLatencyChartProps) {
    const [mounted, setMounted] = useState(false);
    const [range, setRange] = useState<'7' | '14' | '30'>('14');

    useEffect(() => {
        setMounted(true);
    }, []);

    const sourceData = dailyStats && dailyStats.length > 0 ? dailyStats : [];
    const data = range === '7' ? sourceData.slice(-7) : range === '14' ? sourceData.slice(-14) : sourceData.slice(-30);
    const peak = data.length > 0
        ? data.reduce((max, cur) => (cur.queries > max.queries ? cur : max), data[0])
        : null;


    return (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E0E2E0] dark:border-slate-800 p-5 flex flex-col justify-between">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
                <div>
                    <h3 className="text-[15px] font-normal text-[#1F1F1F] dark:text-slate-100">
                        Tần suất hỏi đáp &amp; Phản hồi
                    </h3>
                </div>

                {/* Range switcher */}
                <div className="flex items-center bg-[#F0F4F9] dark:bg-slate-800/80 p-0.5 rounded-full text-[12px] font-normal self-start sm:self-auto">
                    {(['7', '14', '30'] as const).map((r) => (
                        <button
                            key={r}
                            type="button"
                            onClick={() => setRange(r)}
                            className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                                range === r
                                    ? 'bg-white dark:bg-slate-700 text-[#0B57D0] dark:text-blue-400 shadow-2xs'
                                    : 'text-[#444746] dark:text-slate-400 hover:text-[#1F1F1F] dark:hover:text-slate-200'
                            }`}
                        >
                            {r} ngày
                        </button>
                    ))}
                </div>
            </div>

            {/* Legend & Peak highlight */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-[12px] pt-1 pb-4">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#0B57D0]"></span>
                        <span className="text-[#444746] dark:text-slate-300 font-normal">
                            Lượt hỏi đáp
                        </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#747775]"></span>
                        <span className="text-[#444746] dark:text-slate-300 font-normal">
                            Phản hồi (ms)
                        </span>
                    </div>
                </div>

                <div className="text-[11.5px] text-[#747775] dark:text-slate-400">
                    {peak ? (
                        <>Cao nhất: <span className="text-[#1F1F1F] dark:text-slate-200 font-medium">{peak.queries.toLocaleString()} lượt</span> ({peak.date})</>
                    ) : (
                        <span>Chưa có dữ liệu</span>
                    )}
                </div>
            </div>

            {/* Chart */}
            <div className="w-full h-[260px] min-w-0">
                {mounted && data.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center gap-1.5 bg-[#F8FAFD] dark:bg-slate-800/30 rounded-xl border border-dashed border-[#E0E2E0] dark:border-slate-700">
                        <p className="text-[12.5px] text-[#444746] dark:text-slate-400 font-normal">Chưa có dữ liệu truy vấn trong {range} ngày qua</p>
                    </div>
                ) : mounted ? (
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="colorQueries" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.25} />
                                    <stop offset="95%" stopColor="#0B57D0" stopOpacity={0.0} />
                                </linearGradient>
                                <linearGradient id="colorLatency" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#747775" stopOpacity={0.14} />
                                    <stop offset="95%" stopColor="#747775" stopOpacity={0.0} />
                                </linearGradient>
                            </defs>

                            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" className="dark:stroke-slate-800/80" vertical={false} />

                            <XAxis
                                dataKey="date"
                                tick={{ fontSize: 11, fill: '#747775' }}
                                axisLine={false}
                                tickLine={false}
                            />
                            <YAxis
                                yAxisId="left"
                                domain={[0, 'auto']}
                                allowDataOverflow={false}
                                tick={{ fontSize: 11, fill: '#0B57D0' }}
                                axisLine={false}
                                tickLine={false}
                                width={34}
                            />
                            <YAxis
                                yAxisId="right"
                                orientation="right"
                                domain={[0, 'auto']}
                                allowDataOverflow={false}
                                tick={{ fontSize: 11, fill: '#747775' }}
                                axisLine={false}
                                tickLine={false}
                                width={46}
                                tickFormatter={(v) => `${v}ms`}
                            />

                            <Tooltip
                                content={({ active, payload, label }) => {
                                    if (active && payload && payload.length) {
                                        return (
                                            <div className="bg-white dark:bg-slate-800 p-2.5 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-xl text-xs space-y-1">
                                                <p className="font-medium text-[#1F1F1F] dark:text-slate-100">{label}</p>
                                                <div className="flex items-center gap-2 text-[#0B57D0] dark:text-blue-400">
                                                    <span className="w-2 h-2 rounded-full bg-[#0B57D0]"></span>
                                                    <span>Truy vấn: <span className="font-medium">{payload[0]?.value?.toLocaleString()}</span> lượt</span>
                                                </div>
                                                <div className="flex items-center gap-2 text-[#444746] dark:text-slate-300">
                                                    <span className="w-2 h-2 rounded-full bg-[#747775]"></span>
                                                    <span>Phản hồi: <span className="font-medium">{payload[1]?.value}</span> ms</span>
                                                </div>
                                            </div>
                                        );
                                    }
                                    return null;
                                }}
                            />

                            <Area
                                yAxisId="left"
                                type="monotone"
                                dataKey="queries"
                                stroke="#0B57D0"
                                strokeWidth={2}
                                fillOpacity={1}
                                fill="url(#colorQueries)"
                            />
                            <Area
                                yAxisId="right"
                                type="monotone"
                                dataKey="latency"
                                stroke="#747775"
                                strokeWidth={1.75}
                                strokeDasharray="4 4"
                                fillOpacity={1}
                                fill="url(#colorLatency)"
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="h-full flex items-center justify-center bg-gray-50/50 dark:bg-slate-800/50 rounded-xl text-xs text-gray-400">
                        Đang tải biểu đồ...
                    </div>
                )}
            </div>
        </div>
    );
}
