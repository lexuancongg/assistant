'use client';

import React from 'react';
import Link from 'next/link';
import { 
    FileText, 
    Sparkles, 
    Lock, 
    ShieldAlert, 
    RefreshCw, 
    ArrowRight, 
    Clock, 
    ArrowUpRight,
    UserCheck,
    CheckCircle2
} from 'lucide-react';
import { ActivityFeedDto } from '@/services/dashboard/dashboardService';

interface LiveAuditFeedProps {
    activities?: ActivityFeedDto[];
    onRefresh?: () => void;
    isRefreshing?: boolean;
}

export default function LiveAuditFeed({ activities, onRefresh, isRefreshing }: LiveAuditFeedProps) {
    const list = activities && activities.length > 0 ? activities : [];

    return (
        <div className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-[#E0E2E0] dark:border-neutral-800 p-5 flex flex-col justify-between h-full">
            {/* Header */}
            <div>
                <div className="flex items-center justify-between mb-2">
                    <h3 className="text-[15px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
                        Hoạt động gần đây
                    </h3>

                    {onRefresh && (
                        <button
                            type="button"
                            onClick={onRefresh}
                            disabled={isRefreshing}
                            className="p-1.5 rounded-full text-[#444746] hover:bg-[#F0F4F9] dark:text-[#C4C7C5] dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                            title="Làm mới"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#0B57D0]' : ''}`} />
                        </button>
                    )}
                </div>

                {/* Activities List */}
                {list.length === 0 ? (
                    <div className="text-center py-10 text-[#747775]">
                        <Clock className="w-5 h-5 mx-auto mb-1.5 opacity-60" />
                        <p className="text-[12.5px] font-normal">Chưa có hoạt động nào</p>
                    </div>
                ) : (
                    <div className="divide-y divide-[#F0F0F0] dark:divide-neutral-800/80">
                        {list.map((item) => (
                            <div
                                key={item.id}
                                className="py-2.5 flex items-start gap-3 text-[12.5px]"
                            >
                                {/* Category Icon */}
                                <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                                    item.isWarning
                                        ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                                        : 'bg-[#F0F4F9] dark:bg-neutral-800 text-[#444746] dark:text-[#C4C7C5]'
                                }`}>
                                    {item.iconType === 'file' && <FileText className="w-3.5 h-3.5" />}
                                    {item.iconType === 'ai' && <Sparkles className="w-3.5 h-3.5" />}
                                    {item.iconType === 'access' && <Lock className="w-3.5 h-3.5" />}
                                    {item.iconType === 'alert' && <ShieldAlert className="w-3.5 h-3.5" />}
                                </div>

                                {/* Body content */}
                                <div className="flex-1 min-w-0">
                                    <p className="text-[#1F1F1F] dark:text-[#E3E3E3] leading-snug font-normal">
                                        <span>{item.actorName}</span>{' '}
                                        <span className={item.isWarning ? 'text-rose-700 dark:text-rose-300' : 'text-[#444746] dark:text-[#C4C7C5]'}>
                                            {item.action}
                                        </span>{' '}
                                        {item.targetName && (
                                            <span className="text-[#0B57D0] dark:text-[#A8C7FA] break-all">
                                                {item.targetName}
                                            </span>
                                        )}
                                    </p>
                                    <p className="mt-0.5 text-[11.5px] text-[#747775] dark:text-[#9AA0A6] font-normal">
                                        {item.meta}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Footer: Link to full activity page */}
            <div className="mt-3 pt-3 border-t border-[#F0F0F0] dark:border-neutral-800">
                <Link
                    href="/activity"
                    className="flex items-center justify-between text-[12.5px] font-normal text-[#0B57D0] dark:text-[#A8C7FA] hover:underline transition-colors"
                >
                    <span>Xem tất cả hoạt động</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                </Link>
            </div>
        </div>
    );
}
