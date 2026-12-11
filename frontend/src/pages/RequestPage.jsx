import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import { 
    FileText, 
    Plus, 
    Filter, 
    CheckCircle2, 
    Clock, 
    Split, 
    AlertCircle,
    Eye,
    RefreshCw
} from 'lucide-react';

export default function RequestPage({ onRequestSelectForAllocation }) {
    const [requests, setRequests] = useState([]);
    const [centres, setCentres] = useState([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState('');
    const [priorityFilter, setPriorityFilter] = useState('');

    // Modal state for submitting new request
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [createForm, setCreateForm] = useState({
        reliefCentreId: '1',
        resourceCode: 'FOOD_PKT',
        requestedQuantity: 200,
        priority: 'HIGH',
        reason: 'Emergency landslide camp replenishment',
        additionalDetails: ''
    });
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState(null);

    // Details Modal
    const [selectedRequestDetails, setSelectedRequestDetails] = useState(null);

    useEffect(() => {
        loadRequests();
        loadCentres();
    }, [statusFilter, priorityFilter]);

    const loadRequests = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (statusFilter) params.append('status', statusFilter);
            if (priorityFilter) params.append('priority', priorityFilter);

            const res = await api.getRequests(params.toString());
            setRequests(res.requests || []);
        } catch (err) {
            console.error('Failed to load requests:', err);
        } finally {
            setLoading(false);
        }
    };

    const loadCentres = async () => {
        try {
            const res = await api.getReliefCentres();
            setCentres(res.centres || []);
        } catch (err) {
            console.error('Failed to load relief centres:', err);
        }
    };

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setFeedback(null);
        try {
            const res = await api.createRequest({
                reliefCentreId: createForm.reliefCentreId,
                resourceCode: createForm.resourceCode,
                requestedQuantity: parseInt(createForm.requestedQuantity, 10),
                priority: createForm.priority,
                reason: createForm.reason,
                additionalDetails: createForm.additionalDetails,
                remarks: createForm.reason
            });

            setFeedback({ type: 'success', text: 'New relief resource request registered successfully.' });
            setIsCreateModalOpen(false);
            loadRequests();
        } catch (err) {
            setFeedback({ type: 'error', text: err.message });
        } finally {
            setSubmitting(false);
        }
    };

    const handleViewDetails = async (id) => {
        try {
            const res = await api.getRequestById(id);
            setSelectedRequestDetails(res);
        } catch (err) {
            alert('Failed to load request details: ' + err.message);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header & Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight">Frontline Relief Resource Requests</h2>
                    <p className="text-xs text-slate-500">Emergency demand registration and allocation tracking for disaster shelters</p>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={loadRequests}
                        className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 shadow-sm transition-all"
                        title="Refresh Requests"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    </button>

                    <button
                        onClick={() => setIsCreateModalOpen(true)}
                        className="flex items-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-rose-600/20 transition-all"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Create Relief Request</span>
                    </button>
                </div>
            </div>

            {/* Feedback Alert */}
            {feedback && (
                <div className={`p-4 rounded-xl text-xs flex items-center justify-between border ${
                    feedback.type === 'success' 
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                        : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}>
                    <div className="flex items-center gap-2">
                        {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                        <span>{feedback.text}</span>
                    </div>
                    <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600 font-bold">&times;</button>
                </div>
            )}

            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm text-xs">
                <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-slate-400" />
                    <span className="font-semibold text-slate-700">Filter Requests:</span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-rose-500"
                    >
                        <option value="">All Statuses</option>
                        <option value="PENDING">Pending (Unallocated)</option>
                        <option value="ALLOCATED">Allocated (Completed)</option>
                    </select>

                    <select
                        value={priorityFilter}
                        onChange={(e) => setPriorityFilter(e.target.value)}
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-rose-500"
                    >
                        <option value="">All Priorities</option>
                        <option value="CRITICAL">Critical Priority</option>
                        <option value="HIGH">High Priority</option>
                        <option value="NORMAL">Normal Priority</option>
                    </select>

                    {(statusFilter || priorityFilter) && (
                        <button
                            onClick={() => { setStatusFilter(''); setPriorityFilter(''); }}
                            className="text-slate-500 hover:text-rose-600 underline font-medium"
                        >
                            Reset Filters
                        </button>
                    )}
                </div>
            </div>

            {/* Requests Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                                <th className="py-3.5 px-6">ID & Destination Camp</th>
                                <th className="py-3.5 px-6">Requested Resource</th>
                                <th className="py-3.5 px-6">Quantity</th>
                                <th className="py-3.5 px-6">Priority</th>
                                <th className="py-3.5 px-6">Emergency Reason</th>
                                <th className="py-3.5 px-6">Status</th>
                                <th className="py-3.5 px-6">Requested Date</th>
                                <th className="py-3.5 px-6 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {requests.length === 0 ? (
                                <tr>
                                    <td colSpan="8" className="py-12 text-center text-slate-400">
                                        No relief requests found matching the selected filter criteria.
                                    </td>
                                </tr>
                            ) : (
                                requests.map(r => {
                                    const isPending = ['PENDING', 'PROCESSING', 'PARTIALLY_ALLOCATED'].includes(r.status);
                                    return (
                                        <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                                            <td className="py-4 px-6">
                                                <span className="font-bold text-slate-900 block">#{r.id} - {r.centre_name}</span>
                                                <span className="text-[11px] text-slate-400">{r.district}</span>
                                            </td>
                                            <td className="py-4 px-6">
                                                <span className="font-semibold text-slate-800 block">{r.resource_name}</span>
                                                <span className="font-mono text-[10px] text-slate-400">{r.resource_code}</span>
                                            </td>
                                            <td className="py-4 px-6 font-bold text-slate-900">
                                                {r.allocated_quantity} / {r.requested_quantity} {r.unit}
                                            </td>
                                            <td className="py-4 px-6">
                                                <StatusBadge status={r.priority} size="xs" />
                                            </td>
                                            <td className="py-4 px-6">
                                                <span className="truncate max-w-[180px] block text-slate-600" title={r.reason || r.remarks}>
                                                    {r.reason || r.remarks || 'Standard requisition'}
                                                </span>
                                            </td>
                                            <td className="py-4 px-6">
                                                <StatusBadge status={r.status} size="xs" />
                                            </td>
                                            <td className="py-4 px-6 text-slate-500">
                                                {new Date(r.created_at).toLocaleDateString()}
                                            </td>
                                            <td className="py-4 px-6 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        onClick={() => handleViewDetails(r.id)}
                                                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                                                        title="View Request Details"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>

                                                    {isPending && (
                                                        <button
                                                            onClick={() => onRequestSelectForAllocation && onRequestSelectForAllocation(r.id)}
                                                            className="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-semibold text-[11px] shadow-sm flex items-center gap-1.5 transition-all"
                                                            title="Allocate Stock from Warehouse"
                                                        >
                                                            <Split className="w-3.5 h-3.5" />
                                                            <span>Allocate</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Create Request Modal */}
            <Modal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                title="Create Frontline Relief Request"
                subtitle="Submit an emergency supply demand for a disaster shelter"
            >
                <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
                    <div>
                        <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Destination Relief Camp</label>
                        <select
                            value={createForm.reliefCentreId}
                            onChange={(e) => setCreateForm({ ...createForm, reliefCentreId: e.target.value })}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 font-medium"
                        >
                            {centres.map(c => (
                                <option key={c.id} value={c.id}>
                                    {c.centre_name} ({c.district}) - Priority: {c.severity_level}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Required Resource</label>
                            <select
                                value={createForm.resourceCode}
                                onChange={(e) => setCreateForm({ ...createForm, resourceCode: e.target.value })}
                                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 font-medium"
                            >
                                <option value="FOOD_PKT">Food Packets (FOOD_PKT)</option>
                                <option value="WATER_LITRE">Drinking Water (WATER_LITRE)</option>
                                <option value="MED_KIT">Medicine Kits (MED_KIT)</option>
                                <option value="BLANKET">Blankets (BLANKET)</option>
                                <option value="CLOTH_SET">Clothing Sets (CLOTH_SET)</option>
                                <option value="FIRST_AID">First-Aid Supplies (FIRST_AID)</option>
                            </select>
                        </div>

                        <div>
                            <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Quantity Needed</label>
                            <input
                                type="number"
                                min="1"
                                max="10000"
                                required
                                value={createForm.requestedQuantity}
                                onChange={(e) => setCreateForm({ ...createForm, requestedQuantity: e.target.value })}
                                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 font-bold"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Priority Urgency</label>
                        <select
                            value={createForm.priority}
                            onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 font-semibold"
                        >
                            <option value="CRITICAL">CRITICAL (Immediate Life-Saving Emergency)</option>
                            <option value="HIGH">HIGH (Urgent Camp Fulfillment)</option>
                            <option value="NORMAL">NORMAL (Regular Replenishment)</option>
                        </select>
                    </div>

                    <div>
                        <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">
                            Reason / Emergency Condition <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="text"
                            required
                            value={createForm.reason}
                            onChange={(e) => setCreateForm({ ...createForm, reason: e.target.value })}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500"
                            placeholder="e.g. Influx of 80 flood evacuees; drinking water supplies depleted."
                        />
                    </div>

                    <div>
                        <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Additional Details (Optional)</label>
                        <textarea
                            rows={2}
                            value={createForm.additionalDetails}
                            onChange={(e) => setCreateForm({ ...createForm, additionalDetails: e.target.value })}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500"
                            placeholder="Special packaging, delivery timeline, or vulnerable group notes..."
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setIsCreateModalOpen(false)}
                            className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="px-4 py-2 bg-rose-600 text-white rounded-xl font-semibold hover:bg-rose-500 shadow-md shadow-rose-600/20 disabled:opacity-50"
                        >
                            {submitting ? 'Registering...' : 'Register Relief Request'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Details Modal */}
            <Modal
                isOpen={!!selectedRequestDetails}
                onClose={() => setSelectedRequestDetails(null)}
                title={`Request #${selectedRequestDetails?.request?.id} Details`}
                subtitle="Complete allocation record and status"
            >
                {selectedRequestDetails && (
                    <div className="space-y-4 text-xs">
                        <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                            <div>
                                <p className="text-[10px] text-slate-400 uppercase font-semibold">Relief Centre</p>
                                <p className="font-bold text-slate-900 text-sm">{selectedRequestDetails.request.centre_name}</p>
                                <p className="text-slate-500">{selectedRequestDetails.request.district}</p>
                            </div>
                            <div>
                                <p className="text-[10px] text-slate-400 uppercase font-semibold">Demand / Status</p>
                                <p className="font-bold text-slate-900 text-sm">
                                    {selectedRequestDetails.request.allocated_quantity} / {selectedRequestDetails.request.requested_quantity} {selectedRequestDetails.request.unit}
                                </p>
                                <div className="mt-1">
                                    <StatusBadge status={selectedRequestDetails.request.status} size="xs" />
                                </div>
                            </div>
                        </div>

                        <div>
                            <h4 className="font-bold text-slate-900 mb-2">Warehouse Allocation Records</h4>
                            {selectedRequestDetails.allocations?.length === 0 ? (
                                <p className="text-slate-400 italic">No allocations executed yet for this request.</p>
                            ) : (
                                <div className="space-y-2">
                                    {selectedRequestDetails.allocations.map(a => (
                                        <div key={a.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                                            <div>
                                                <span className="font-semibold text-slate-800">Warehouse Node {a.warehouse_code}</span>
                                                <p className="text-[11px] text-slate-400">{new Date(a.allocated_at).toLocaleString()}</p>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-bold text-emerald-600">{a.allocated_quantity} units allocated</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}
