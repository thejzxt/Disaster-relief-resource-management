import React from 'react';
import { useAuth } from '../context/AuthContext';

export default function Navbar({ title, subtitle }) {
    const { user } = useAuth();

    return (
        <header className="h-16 bg-white border-b border-slate-200/80 px-8 flex items-center justify-between sticky top-0 z-30">
            <div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">{title}</h2>
                {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
            </div>

            <div className="flex items-center gap-4">
                {/* Node Status Indicator */}
                <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs text-slate-600 font-medium">
                    <span className="flex h-2 w-2 relative">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    <span>4 Distributed Nodes Online</span>
                </div>

                {/* Role Pill */}
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 capitalize">
                    {user?.role?.replace('_', ' ').toLowerCase()}
                </span>
            </div>
        </header>
    );
}

