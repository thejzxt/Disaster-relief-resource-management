import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { 
    Warehouse, 
    Boxes, 
    FileText, 
    Clock, 
    CheckCircle2, 
    ArrowRight,
    RefreshCw,
    Building2
} from 'lucide-react';

export default function Dashboard({ setActiveTab, onRequestSelectForAllocation }) {
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState({
        totalWarehouses: 3,
        totalStock: 0,
        totalRequests: 0,
        pendingRequests: 0,
        completedAllocations: 0
    });
    const [warehouseSummaries, setWarehouseSummaries] = useState([]);
    const [recentRequests, setRecentRequests] = useState([]);

    useEffect(() => {
        loadDashboardData();
    }, []);

    const loadDashboardData = async () => {
        setLoading(true);
        try {
            const [invRes, reqRes, allocRes] = await Promise.all([
                api.getConsolidatedInventory(),
                api.getRequests(),
                api.getAllocations()
            ]);

            const consolidated = invRes.consolidated || [];
            const breakdown = invRes.warehouseBreakdown || [];
            const requests = reqRes.requests || [];
            const allocations = allocRes.allocations || [];

            // Calculate core 5 metrics
            const totalStock = consolidated.reduce((sum, item) => sum + Number(item.total_available || 0), 0);
            const totalRequests = requests.length;
            const pendingRequests = requests.filter(r => ['PENDING', 'PROCESSING'].includes(r.status)).length;
            const completedAllocations = allocations.length;

            setStats({
                totalWarehouses: 3,
                totalStock,
                totalRequests,
                pendingRequests,
                completedAllocations
            });

            // Warehouse summaries (TCR, PKD, EKM)
            const whDetails = [
                { code: 'TCR', name: 'Thrissur Central Depot', district: 'Thrissur' },
                { code: 'PKD', name: 'Palakkad Regional Depot', district: 'Palakkad' },
                { code: 'EKM', name: 'Ernakulam Coastal Hub', district: 'Ernakulam' }
            ];

            const summaries = whDetails.map(wh => {
                const items = breakdown.filter(b => b.warehouse_code === wh.code);
                const totalUnits = items.reduce((sum, i) => sum + Number(i.available_quantity || 0), 0);
                return {
                    ...wh,
                    itemCount: items.length,
                    totalUnits
                };
            });
            setWarehouseSummaries(summaries);

            // 5 most recent requests
            setRecentRequests(requests.slice(0, 5));

        } catch (err) {
            console.error('Failed to load dashboard data:', err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Top Bar with Refresh */}
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight">System Operational Overview</h2>
                    <p className="text-xs text-slate-500">Summary of distributed warehouses, relief demand, and resource allocation</p>
                </div>
                <button
                    onClick={loadDashboardData}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-sm transition-all"
                >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                </button>
            </div>

            {/* 5 Core Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {/* 1. Total Warehouses */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Warehouses</span>
                        <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
                            <Warehouse className="w-5 h-5" />
                        </span>
                    </div>
                    <div className="text-2xl font-black text-slate-900">{stats.totalWarehouses}</div>
                    <p className="text-[11px] text-slate-400">Thrissur, Palakkad, Ernakulam</p>
                </div>

                {/* 2. Total Available Inventory */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Stock</span>
                        <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                            <Boxes className="w-5 h-5" />
                        </span>
                    </div>
                    <div className="text-2xl font-black text-slate-900">{stats.totalStock.toLocaleString()}</div>
                    <p className="text-[11px] text-slate-400">Available across all nodes</p>
                </div>

                {/* 3. Total Relief Requests */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Requests</span>
                        <span className="p-2 rounded-xl bg-purple-50 text-purple-600">
                            <FileText className="w-5 h-5" />
                        </span>
                    </div>
                    <div className="text-2xl font-black text-slate-900">{stats.totalRequests}</div>
                    <p className="text-[11px] text-slate-400">Submitted by relief camps</p>
                </div>

                {/* 4. Pending Requests */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pending</span>
                        <span className="p-2 rounded-xl bg-amber-50 text-amber-600">
                            <Clock className="w-5 h-5" />
                        </span>
                    </div>
                    <div className="text-2xl font-black text-amber-600">{stats.pendingRequests}</div>
                    <p className="text-[11px] text-slate-400">Awaiting stock allocation</p>
                </div>

                {/* 5. Completed Allocations */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Allocations</span>
                        <span className="p-2 rounded-xl bg-rose-50 text-rose-600">
                            <CheckCircle2 className="w-5 h-5" />
                        </span>
                    </div>
                    <div className="text-2xl font-black text-slate-900">{stats.completedAllocations}</div>
                    <p className="text-[11px] text-slate-400">Fulfilled stock allocations</p>
                </div>
            </div>

            {/* Distributed Warehouses Breakdown */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">Distributed Warehouse Nodes</h3>
                        <p className="text-xs text-slate-400">Authoritative database nodes storing emergency supplies</p>
                    </div>
                    <button
                        onClick={() => setActiveTab('inventory')}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1"
                    >
                        <span>View All Inventory</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                </div>

                <div className="divide-y divide-slate-100">
                    {warehouseSummaries.map((wh) => (
                        <div key={wh.code} className="p-4 sm:px-6 flex items-center justify-between hover:bg-slate-50/60 transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-slate-100 text-slate-700">
                                    <Building2 className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h4 className="font-bold text-slate-900 text-sm">{wh.name}</h4>
                                        <span className="text-[10px] font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-semibold">{wh.code}</span>
                                    </div>
                                    <p className="text-xs text-slate-400">Database: warehouse_{wh.name.split(' ')[0].toLowerCase()}_db</p>
                                </div>
                            </div>
                            <div className="text-right">
                                <span className="text-base font-extrabold text-slate-900">{wh.totalUnits.toLocaleString()}</span>
                                <span className="text-xs text-slate-400 block">{wh.itemCount} Resource Types</span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Recent Relief Requests Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">Recent Relief Requests</h3>
                        <p className="text-xs text-slate-400">Latest resource demands submitted by frontline camps</p>
                    </div>
                    <button
                        onClick={() => setActiveTab('requests')}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1"
                    >
                        <span>View All Requests</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-semibold uppercase">
                                <th className="py-3 px-5">ID & Camp</th>
                                <th className="py-3 px-5">Resource Needed</th>
                                <th className="py-3 px-5">Quantity</th>
                                <th className="py-3 px-5">Priority</th>
                                <th className="py-3 px-5">Status</th>
                                <th className="py-3 px-5 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {recentRequests.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="py-6 text-center text-slate-400">No requests recorded yet.</td>
                                </tr>
                            ) : (
                                recentRequests.map(r => (
                                    <tr key={r.id} className="hover:bg-slate-50/50">
                                        <td className="py-3.5 px-5">
                                            <span className="font-bold text-slate-900 block">#{r.id} - {r.centre_name}</span>
                                            <span className="text-[11px] text-slate-400">{r.district}</span>
                                        </td>
                                        <td className="py-3.5 px-5 font-medium text-slate-800">{r.resource_name}</td>
                                        <td className="py-3.5 px-5 font-bold text-slate-900">{r.requested_quantity} {r.unit}</td>
                                        <td className="py-3.5 px-5"><StatusBadge status={r.priority} size="xs" /></td>
                                        <td className="py-3.5 px-5"><StatusBadge status={r.status} size="xs" /></td>
                                        <td className="py-3.5 px-5 text-right">
                                            {['PENDING', 'PARTIALLY_ALLOCATED'].includes(r.status) ? (
                                                <button
                                                    onClick={() => onRequestSelectForAllocation ? onRequestSelectForAllocation(r.id) : setActiveTab('allocations')}
                                                    className="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-semibold text-[11px] shadow-sm transition-all"
                                                >
                                                    Allocate Stock
                                                </button>
                                            ) : (
                                                <span className="text-xs text-emerald-600 font-semibold">Completed</span>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
