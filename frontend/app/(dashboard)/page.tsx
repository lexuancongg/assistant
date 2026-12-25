'use client';

import React, { useEffect, useState } from 'react';
import { usePageBreadcrumb } from '@/lib/breadcrumb-context';
import RagKpiGrid from '@/components/dashboard/RagKpiGrid';
import RagQueryLatencyChart from '@/components/dashboard/RagQueryLatencyChart';
import RagFormatDonut from '@/components/dashboard/RagFormatDonut';
import LiveAuditFeed from '@/components/dashboard/LiveAuditFeed';
import TopQueriedDocsTable from '@/components/dashboard/TopQueriedDocsTable';
import dashboardService, { DashboardStatsDto } from '@/services/dashboard/dashboardService';

export default function DashboardPage() {
    usePageBreadcrumb(['Tổng quan']);
    const [stats, setStats] = useState<DashboardStatsDto | null>(null);

    const loadData = async () => {
        try {
            const statsData = await dashboardService.getStats();
            if (statsData) {
                setStats(statsData);
            }
        } catch (err) {
            console.warn('Dashboard data fetch error:', err);
        }
    };

    useEffect(() => {
        loadData();

        // Tự động đồng bộ mỗi 30 giây, chỉ gọi khi tab đang hiển thị để tiết kiệm tài nguyên
        const intervalId = setInterval(() => {
            if (typeof document === 'undefined' || !document.hidden) {
                loadData();
            }
        }, 30000);

        return () => clearInterval(intervalId);
    }, []);

    return (
        <div className="flex-1 h-full w-full overflow-y-auto bg-white dark:bg-slate-950 scrollbar-thin">
            <div className="px-6 pt-5 pb-16 space-y-4 max-w-[1600px] mx-auto w-full">
                {/* 1. KPI Metrics Grid */}
                <RagKpiGrid
                    totalFiles={stats?.totalFiles ?? 0}
                    vectorIndexed={stats?.aiIndexedFiles ?? 0}
                    aiQueriesToday={stats?.aiQueriesToday ?? 0}
                    queriesGrowthPercent={stats?.queriesGrowthPercent ?? null}
                    ragAccuracy={stats?.ragAccuracy ?? null}
                    usedStorageGb={stats?.usedStorageGb ?? 0}
                    totalStorageGb={stats?.storageQuotaGb ?? 100}
                    totalFolders={stats?.totalFolders ?? 0}
                    totalStorageText={stats?.totalStorage ?? '0 B'}
                    totalUsers={stats?.totalUsers ?? 0}
                    totalDepartments={stats?.totalDepartments ?? 0}
                    totalAiQueries={stats?.totalAiQueries ?? 0}
                    totalChunksIndexed={stats?.totalChunksIndexed ?? 0}
                />

                {/* 2. Performance Latency Chart & Format Distribution Donut */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="lg:col-span-2">
                        <RagQueryLatencyChart dailyStats={stats?.dailyStats ?? []} />
                    </div>
                    <div className="lg:col-span-1">
                        <RagFormatDonut
                            totalFiles={stats?.totalFiles ?? 0}
                            formatStats={stats?.formatStats ?? []}
                        />
                    </div>
                </div>

                {/* 3. Bottom Grid: Top Queried Docs & Real-Time Audit Feed */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="lg:col-span-2">
                        <TopQueriedDocsTable
                            totalFiles={stats?.totalFiles ?? 0}
                            documents={stats?.topDocuments ?? []}
                        />
                    </div>
                    <div className="lg:col-span-1">
                        <LiveAuditFeed
                            activities={stats?.recentActivities ?? []}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
