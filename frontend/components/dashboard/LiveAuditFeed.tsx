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
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E0E2E0] dark:border-slate-800 p-5 flex flex-col justify-between h-full">
            {/* Header */}
            <div>
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-[15px] font-normal text-[#1F1F1F] dark:text-slate-100">
                        Hoạt động gần đây
                    </h3>

                    {onRefresh && (
                        <button
                            type="button"
                            onClick={onRefresh}
                            disabled={isRefreshing}
                            className="p-1.5 rounded-full text-[#444746] hover:bg-[#F0F4F9] dark:text-slate-400 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            title="Làm mới"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#0B57D0]' : ''}`} />
                        </button>
                    )}
                </div>

                {/* Activities List */}
                <div className="space-y-2">
                    {list.length === 0 ? (
                        <div className="text-center py-8 rounded-xl border border-dashed border-[#E0E2E0] dark:border-slate-800">
                            <Clock className="w-5 h-5 text-[#747775] mx-auto mb-1.5 opacity-60" />
                            <p className="text-[12px] text-[#747775] font-normal">Chưa có hoạt động nào</p>
                        </div>
                    ) : (
                        list.map((item) => (
                            <div
                                key={item.id}
                                className={`p-3 rounded-xl border transition-colors text-[12px] flex items-start gap-3 ${
                                    item.isWarning
                                        ? 'bg-red-50/50 dark:bg-red-950/20 border-red-200/70 dark:border-red-900/40'
                                        : 'bg-[#F8FAFD] dark:bg-slate-800/40 border-transparent hover:border-[#E0E2E0] dark:hover:border-slate-700'
                                }`}
                            >
                                {/* Category Icon */}
                                <div className="shrink-0 mt-0.5">
                                    <div className={`w-7 h-7 rounded-full flex items-center justify-center ${
                                        item.isWarning
                                            ? 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400'
                                            : 'bg-[#F0F4F9] dark:bg-slate-800 text-[#444746] dark:text-slate-300'
                                    }`}>
                                        {item.iconType === 'file' && <FileText className="w-3.5 h-3.5" />}
                                        {item.iconType === 'ai' && <Sparkles className="w-3.5 h-3.5" />}
                                        {item.iconType === 'access' && <Lock className="w-3.5 h-3.5" />}
                                        {item.iconType === 'alert' && <ShieldAlert className="w-3.5 h-3.5" />}
                                    </div>
                                </div>

                                {/* Body content */}
                                <div className="flex-1 min-w-0">
                                    <div className="text-[#1F1F1F] dark:text-slate-200 leading-snug font-normal">
                                        <span className="font-medium">
                                            {item.actorName}
                                        </span>{' '}
                                        <span className={item.isWarning ? 'text-red-700 dark:text-red-300' : 'text-[#444746] dark:text-slate-300'}>
                                            {item.action}
                                        </span>{' '}
                                        {item.targetName && (
                                            <span className="text-[#0B57D0] dark:text-blue-400 break-all">
                                                {item.targetName}
                                            </span>
                                        )}
                                    </div>

                                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#747775] dark:text-slate-400">
                                        <Clock className="w-3 h-3 opacity-70 shrink-0" />
                                        <span>{item.meta}</span>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Footer: Link to full activity page */}
            <div className="mt-4 pt-3 border-t border-gray-100 dark:border-slate-800">
                <Link
                    href="/activity"
                    className="flex items-center justify-between text-[12px] font-normal text-[#0B57D0] dark:text-blue-400 hover:underline transition-colors"
                >
                    <span>Xem tất cả hoạt động</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                </Link>
            </div>
        </div>
    );
}
