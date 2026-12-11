import React from 'react';

const STATUS_CONFIGS = {
    // Request Statuses
    PENDING: { bg: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500', label: 'Pending' },
    PROCESSING: { bg: 'bg-blue-50 text-blue-700 border-blue-200', dot: 'bg-blue-500 animate-pulse', label: 'Processing' },
    APPROVED: { bg: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500', label: 'Approved' },
    ALLOCATED: { bg: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500', label: 'Allocated' },
    PARTIALLY_ALLOCATED: { bg: 'bg-indigo-50 text-indigo-700 border-indigo-200', dot: 'bg-indigo-500', label: 'Partially Allocated' },
    REJECTED: { bg: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500', label: 'Rejected' },
    CANCELLED: { bg: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400', label: 'Cancelled' },

    // Priority
    CRITICAL: { bg: 'bg-rose-100 text-rose-800 border-rose-300 font-bold', dot: 'bg-rose-600 animate-ping', label: 'Critical' },
    URGENT: { bg: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-600 animate-ping', label: 'Urgent' },
    HIGH: { bg: 'bg-orange-50 text-orange-700 border-orange-200', dot: 'bg-orange-500', label: 'High' },
    NORMAL: { bg: 'bg-slate-50 text-slate-700 border-slate-200', dot: 'bg-slate-400', label: 'Normal' },
};

export default function StatusBadge({ status, size = 'sm' }) {
    const config = STATUS_CONFIGS[status] || {
        bg: 'bg-slate-100 text-slate-700 border-slate-200',
        dot: 'bg-slate-400',
        label: status || 'Unknown'
    };

    const sizeClass = size === 'xs' 
        ? 'px-2 py-0.5 text-xs' 
        : size === 'md' 
            ? 'px-3 py-1 text-sm' 
            : 'px-2.5 py-0.5 text-xs font-medium';

    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full border ${config.bg} ${sizeClass}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${config.dot}`} />
            <span>{config.label}</span>
        </span>
    );
}

