import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { 
    Split, 
    CheckCircle2, 
    AlertCircle, 
    RefreshCw, 
    Building2, 
    Warehouse,
    ArrowRight,
    AlertTriangle,
    ShieldCheck
} from 'lucide-react';

export default function AllocationPage({ preselectedRequestId, clearPreselectedRequestId }) {
    const [allocations, setAllocations] = useState([]);
    const [pendingRequests, setPendingRequests] = useState([]);
    const [loading, setLoading] = useState(true);

    // Selected Request for Allocation
    const [selectedReqId, setSelectedReqId] = useState('');
    const [selectedRequest, setSelectedRequest] = useState(null);

    // Warehouse Stock options for the requested resource
    const [warehouseStocks, setWarehouseStocks] = useState([]);
    const [stockLoading, setStockLoading] = useState(false);
    const [selectedWarehouseCode, setSelectedWarehouseCode] = useState('TCR');

    // Execution state and result
    const [allocating, setAllocating] = useState(false);
    const [feedback, setFeedback] = useState(null);

    useEffect(() => {
        loadData();
    }, []);

    useEffect(() => {
        if (preselectedRequestId && pendingRequests.length > 0) {
            handleSelectRequest(String(preselectedRequestId));
            if (clearPreselectedRequestId) clearPreselectedRequestId();
        }
    }, [preselectedRequestId, pendingRequests]);

    const loadData = async () => {
        setLoading(true);
        try {
            const [allocRes, reqRes] = await Promise.all([
                api.getAllocations(),
                api.getRequests('status=PENDING&status=PARTIALLY_ALLOCATED')
            ]);
            setAllocations(allocRes.allocations || []);
            const pending = reqRes.requests || [];
            setPendingRequests(pending);

            // Auto-select first pending request if none selected
            if (pending.length > 0 && !selectedReqId) {
                const first = pending[0];
                setSelectedReqId(String(first.id));
                setSelectedRequest(first);
                loadWarehouseStocks(first.resource_code);
            }
        } catch (err) {
            console.error('Failed to load allocation data:', err);
            setFeedback({
                type: 'error',
                title: 'Failed to load allocation demands',
                message: err.message || 'Unable to retrieve pending requests from central coordinator.'
            });
        } finally {
            setLoading(false);
        }
    };

    const loadWarehouseStocks = async (resourceCode) => {
        setStockLoading(true);
        try {
            const res = await api.getWarehouseStockForResource(resourceCode);
            setWarehouseStocks(res.warehouses || []);
        } catch (err) {
            console.error('Failed to load warehouse stocks:', err);
        } finally {
            setStockLoading(false);
        }
    };

    const handleSelectRequest = (reqId) => {
        setSelectedReqId(reqId);
        setFeedback(null);
        const req = pendingRequests.find(r => String(r.id) === String(reqId));
        if (req) {
            setSelectedRequest(req);
            loadWarehouseStocks(req.resource_code);
        }
    };

    const handleExecuteAllocation = async () => {
        if (!selectedReqId || !selectedWarehouseCode) return;
        setAllocating(true);
        setFeedback(null);
        try {
            const res = await api.allocateResource(selectedReqId, selectedWarehouseCode);
            setFeedback({
                type: 'success',
                title: 'Transactional Allocation Successful!',
                message: res.message,
                details: res.allocation
            });

            // Refresh data
            const [allocRes, reqRes] = await Promise.all([
                api.getAllocations(),
                api.getRequests('status=PENDING&status=PARTIALLY_ALLOCATED')
            ]);
            setAllocations(allocRes.allocations || []);
            const updatedPending = reqRes.requests || [];
            setPendingRequests(updatedPending);

            if (updatedPending.length > 0) {
                const next = updatedPending[0];
                setSelectedReqId(String(next.id));
                setSelectedRequest(next);
                loadWarehouseStocks(next.resource_code);
            } else {
                setSelectedReqId('');
                setSelectedRequest(null);
                setWarehouseStocks([]);
            }

        } catch (err) {
            setFeedback({
                type: 'error',
                title: 'Allocation Rolled Back',
                message: err.message
            });
        } finally {
            setAllocating(false);
        }
    };

    const neededQuantity = selectedRequest 
        ? (selectedRequest.requested_quantity - selectedRequest.allocated_quantity)
        : 0;

    const chosenWarehouseStock = warehouseStocks.find(w => w.warehouseCode === selectedWarehouseCode);
    const hasSufficientStock = chosenWarehouseStock 
        ? chosenWarehouseStock.availableQuantity >= neededQuantity
        : false;

    return (
        <div className="space-y-6">
            {/* Header & Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight">Resource Allocation Engine</h2>
                    <p className="text-xs text-slate-500">Atomic inventory deduction on selected warehouse database via MySQL transactions</p>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={loadData}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-sm transition-all"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* Feedback Result Banner */}
            {feedback && (
                <div className={`p-5 rounded-2xl border shadow-sm transition-all ${
                    feedback.type === 'success' 
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900' 
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}>
                    <div className="flex items-start gap-3">
                        {feedback.type === 'success' ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                        ) : (
                            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-1 flex-1 text-xs">
                            <h4 className="font-bold text-sm">{feedback.title}</h4>
                            <p>{feedback.message}</p>
                            {feedback.details && (
                                <div className="mt-2 p-3 bg-white/70 rounded-xl border border-emerald-200 font-mono text-[11px] grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    <div>Allocation ID: <strong>#{feedback.details.id}</strong></div>
                                    <div>Warehouse: <strong>{feedback.details.warehouseCode}</strong></div>
                                    <div>Quantity: <strong>{feedback.details.allocatedQuantity} {feedback.details.unit}</strong></div>
                                    <div>Status: <strong className="text-emerald-700">{feedback.details.status}</strong></div>
                                </div>
                            )}
                        </div>
                        <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600 font-bold text-sm">&times;</button>
                    </div>
                </div>
            )}

            {/* Allocation Operation Console */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-6 space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-2">
                        <span className="p-2 bg-rose-50 text-rose-600 rounded-xl">
                            <Split className="w-5 h-5" />
                        </span>
                        <div>
                            <h3 className="font-bold text-sm text-slate-900">Execute Warehouse Stock Allocation</h3>
                            <p className="text-xs text-slate-400">Select pending request $\rightarrow$ choose warehouse with sufficient stock $\rightarrow$ commit transaction</p>
                        </div>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg">
                        {pendingRequests.length} Pending Requests
                    </span>
                </div>

                {pendingRequests.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 text-xs space-y-2">
                        <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                        <p className="font-bold text-slate-700">All relief requests have been allocated!</p>
                        <p>No pending demands requiring stock deduction at this time.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        {/* Step 1: Select Pending Request */}
                        <div className="lg:col-span-5 space-y-3">
                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                                Step 1: Select Pending Demand
                            </label>

                            <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                                {pendingRequests.map(r => {
                                    const isSelected = String(r.id) === String(selectedReqId);
                                    return (
                                        <div
                                            key={r.id}
                                            onClick={() => handleSelectRequest(String(r.id))}
                                            className={`p-3.5 rounded-xl border text-xs cursor-pointer transition-all ${
                                                isSelected 
                                                    ? 'bg-rose-50/70 border-rose-400 shadow-sm' 
                                                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between mb-1">
                                                <span className="font-bold text-slate-900">Request #{r.id}</span>
                                                <StatusBadge status={r.priority} size="xs" />
                                            </div>
                                            <div className="text-slate-700 font-semibold text-[13px]">{r.centre_name}</div>
                                            <div className="flex items-center justify-between text-slate-500 text-[11px] mt-1.5 pt-1.5 border-t border-slate-200/60">
                                                <span>Resource: <strong>{r.resource_name}</strong></span>
                                                <span className="font-bold text-slate-900">Need: {r.requested_quantity - r.allocated_quantity} {r.unit}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Step 2 & 3: Warehouse Stock & Allocation Confirmation */}
                        <div className="lg:col-span-7 bg-slate-50/60 p-5 rounded-2xl border border-slate-200 space-y-5">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                                    Step 2: Choose Source Warehouse Node
                                </label>
                                <p className="text-[11px] text-slate-500 mb-3">
                                    Inspect live stock across the 3 independent warehouse schemas for <strong>{selectedRequest?.resource_name}</strong>:
                                </p>

                                {stockLoading ? (
                                    <div className="p-6 text-center text-xs text-slate-400">
                                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-1 text-slate-400" />
                                        Querying distributed warehouse databases...
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        {warehouseStocks.map(wh => {
                                            const isSelected = selectedWarehouseCode === wh.warehouseCode;
                                            const isSufficient = wh.availableQuantity >= neededQuantity;
                                            return (
                                                <div
                                                    key={wh.warehouseCode}
                                                    onClick={() => setSelectedWarehouseCode(wh.warehouseCode)}
                                                    className={`p-3.5 rounded-xl border text-xs cursor-pointer transition-all relative ${
                                                        isSelected
                                                            ? 'bg-white border-slate-900 shadow-md ring-2 ring-slate-900'
                                                            : 'bg-white border-slate-200 hover:border-slate-300'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between mb-1">
                                                        <span className="font-mono text-[10px] font-bold text-slate-500">{wh.warehouseCode}</span>
                                                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                                                    </div>
                                                    <div className="font-bold text-slate-800 text-xs mb-2">{wh.warehouseName}</div>

                                                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                                                        <span className="text-[10px] text-slate-400">Available:</span>
                                                        <span className={`font-black text-sm ${isSufficient ? 'text-emerald-600' : 'text-rose-600'}`}>
                                                            {wh.availableQuantity.toLocaleString()}
                                                        </span>
                                                    </div>

                                                    {isSufficient ? (
                                                        <div className="mt-2 text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-semibold text-center">
                                                            Sufficient Stock
                                                        </div>
                                                    ) : (
                                                        <div className="mt-2 text-[10px] text-rose-700 bg-rose-50 px-2 py-0.5 rounded font-semibold text-center">
                                                            Insufficient
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Summary & Execution Action */}
                            {selectedRequest && (
                                <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-3 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="text-slate-500">Target Request:</span>
                                        <span className="font-bold text-slate-900">#{selectedRequest.id} — {selectedRequest.centre_name}</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-slate-500">Resource & Quantity:</span>
                                        <span className="font-bold text-slate-900">{neededQuantity} {selectedRequest.unit} of {selectedRequest.resource_name}</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-slate-500">Selected Source Node:</span>
                                        <span className="font-bold text-slate-900">
                                            {chosenWarehouseStock?.warehouseName || selectedWarehouseCode} ({chosenWarehouseStock?.availableQuantity || 0} available)
                                        </span>
                                    </div>

                                    {!hasSufficientStock && (
                                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-[11px] flex items-center gap-2">
                                            <AlertTriangle className="w-4 h-4 flex-shrink-0 text-amber-600" />
                                            <span>
                                                Selected warehouse does not have enough stock. Transaction will be rejected. Choose another warehouse or replenish stock.
                                            </span>
                                        </div>
                                    )}

                                    <div className="pt-2 flex justify-end">
                                        <button
                                            onClick={handleExecuteAllocation}
                                            disabled={allocating || !hasSufficientStock}
                                            className="w-full sm:w-auto px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold shadow-md shadow-rose-600/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all"
                                        >
                                            <ShieldCheck className="w-4 h-4" />
                                            <span>{allocating ? 'Executing Transaction...' : 'Commit Warehouse Allocation'}</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Completed Allocations History Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                    <div>
                        <h3 className="font-bold text-sm text-slate-900">Completed Allocation Records</h3>
                        <p className="text-xs text-slate-400">Historical stock reservations fulfilled from distributed warehouses</p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-lg">
                        {allocations.length} Allocations Fulfilled
                    </span>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                                <th className="py-3.5 px-6">Allocation ID</th>
                                <th className="py-3.5 px-6">Request ID & Camp</th>
                                <th className="py-3.5 px-6">Source Warehouse</th>
                                <th className="py-3.5 px-6">Allocated Resource</th>
                                <th className="py-3.5 px-6">Quantity</th>
                                <th className="py-3.5 px-6">Allocation Date</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {allocations.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="py-10 text-center text-slate-400">
                                        No allocations executed yet.
                                    </td>
                                </tr>
                            ) : (
                                allocations.map(a => (
                                    <tr key={a.id} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="py-3.5 px-6 font-mono font-bold text-slate-900">#{a.id}</td>
                                        <td className="py-3.5 px-6">
                                            <span className="font-bold text-slate-900 block">Request #{a.request_id}</span>
                                            <span className="text-[11px] text-slate-400">{a.centre_name} ({a.district})</span>
                                        </td>
                                        <td className="py-3.5 px-6">
                                            <div className="flex items-center gap-1 font-bold text-slate-800">
                                                <Building2 className="w-3.5 h-3.5 text-blue-500" />
                                                <span>Warehouse {a.warehouse_code}</span>
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-6">
                                            <span className="font-semibold text-slate-800 block">{a.resource_name}</span>
                                            <span className="font-mono text-[10px] text-slate-400">{a.resource_code}</span>
                                        </td>
                                        <td className="py-3.5 px-6 font-bold text-emerald-600">
                                            +{a.allocated_quantity} {a.unit}
                                        </td>
                                        <td className="py-3.5 px-6 text-slate-500">
                                            {new Date(a.allocated_at).toLocaleString()}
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
