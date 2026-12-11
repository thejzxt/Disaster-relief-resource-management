import React from 'react';
import {
    LayoutDashboard,
    Boxes,
    FileText,
    Split,
    LogOut,
    ShieldAlert
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Sidebar({ activeTab, setActiveTab }) {
    const { user, logout } = useAuth();

    // 4 Core Admin Modules of Simplified Disaster Relief System
    const navigation = [
        { id: 'dashboard', name: 'Dashboard', icon: LayoutDashboard },
        { id: 'inventory', name: 'Warehouse Inventory', icon: Boxes },
        { id: 'requests', name: 'Relief Requests', icon: FileText },
        { id: 'allocations', name: 'Resource Allocation', icon: Split }
    ];

    return (
        <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col flex-shrink-0 min-h-screen border-r border-slate-800">
            {/* Header Brand */}
            <div className="h-16 flex items-center gap-3 px-6 border-b border-slate-800/80 bg-slate-950/40">
                <div className="p-2 bg-rose-500/20 text-rose-400 rounded-xl border border-rose-500/30">
                    <ShieldAlert className="w-5 h-5 text-rose-500" />
                </div>
                <div>
                    <h1 className="font-bold text-sm tracking-wide text-white">DISASTER RELIEF</h1>
                    <p className="text-[10px] text-slate-400 font-mono tracking-wider uppercase">ADBMS Micro-Project</p>
                </div>
            </div>

            {/* Navigation Links */}
            <div className="flex-1 py-5 px-3 space-y-1">
                <p className="px-3 pb-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Main Modules</p>
                {navigation.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                        <button
                            key={item.id}
                            onClick={() => setActiveTab(item.id)}
                            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${isActive
                                    ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30 font-semibold'
                                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                                }`}
                        >
                            <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                            <span>{item.name}</span>
                        </button>
                    );
                })}
            </div>

            {/* Admin User Profile & Sign Out */}
            <div className="p-3 border-t border-slate-800/80 bg-slate-950/30">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/40">
                    <div className="min-w-0 pr-2">
                        <p className="text-xs font-semibold text-white truncate">{user?.full_name || user?.username || 'Administrator'}</p>
                        <p className="text-[10px] text-emerald-400 font-mono truncate uppercase">System Admin</p>
                    </div>
                    <button
                        onClick={logout}
                        title="Sign Out"
                        className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                    >
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </aside>
    );
}
