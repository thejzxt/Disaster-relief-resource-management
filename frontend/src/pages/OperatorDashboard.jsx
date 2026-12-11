import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import Modal from '../components/Modal';
import { 
    Tent, 
    Send, 
    Clock, 
    CheckCircle2, 
    AlertTriangle, 
    LogOut, 
    RefreshCw, 
    Package, 
    ShieldCheck, 
    MapPin, 
    FileText,
    Layers,
    AlertCircle
} from 'lucide-react';

export default function OperatorDashboard() {
    const { user, logout } = useAuth();

    // Data States
    const [catalog, setCatalog] = useState([]);
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [filterStatus, setFilterStatus] = useState('ALL');

    // Notification banners
    const [successMessage, setSuccessMessage] = useState('');
    const [errorMessage, setErrorMessage] = useState('');

    // Request Form State
    const [formData, setFormData] = useState({
        resourceCode: '',
        requestedQuantity: '',
        priority: 'NORMAL',
        reason: '',
        additionalDetails: ''
    });

    // Details Modal
    const [selectedRequest, setSelectedRequest] = useState(null);
    const [detailsModalOpen, setDetailsModalOpen] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        setErrorMessage('');
        try {
            const [catalogRes, requestsRes] = await Promise.all([
                api.getCatalog(),
                api.getRequests()
            ]);

            setCatalog(catalogRes.catalog || []);
            setRequests(requestsRes.requests || []);
            if (catalogRes.catalog && catalogRes.catalog.length > 0 && !formData.resourceCode) {
                setFormData(prev => ({ ...prev, resourceCode: catalogRes.catalog[0].resource_code }));
            }
        } catch (err) {
            setErrorMessage(err.message || 'Failed to load operator portal data.');
        } finally {
            setLoading(false);
        }
    };

    const handleFormSubmit = async (e) => {
        e.preventDefault();
        setSuccessMessage('');
        setErrorMessage('');

        if (!formData.resourceCode) {
            setErrorMessage('Please select a resource to request.');
            return;
        }

        const qty = parseInt(formData.requestedQuantity, 10);
        if (isNaN(qty) || qty <= 0) {
            setErrorMessage('Requested quantity must be a positive integer.');
            return;
        }

        if (!formData.reason.trim()) {
            setErrorMessage('Please specify the emergency reason or condition.');
            return;
        }

        setSubmitting(true);
        try {
            await api.createRequest({
                reliefCentreId: user.relief_centre_id,
                resourceCode: formData.resourceCode,
                requestedQuantity: qty,
                priority: formData.priority,
                reason: formData.reason.trim(),
                additionalDetails: formData.additionalDetails.trim(),
                remarks: formData.reason.trim()
            });

            setSuccessMessage(`Emergency request for ${qty} units submitted successfully! Central coordinator notified.`);
            
            // Reset form fields
            setFormData(prev => ({
                ...prev,
                requestedQuantity: '',
                priority: 'NORMAL',
                reason: '',
                additionalDetails: ''
            }));

            // Reload requests list
            const reqRes = await api.getRequests();
            setRequests(reqRes.requests || []);

            setTimeout(() => setSuccessMessage(''), 5000);
        } catch (err) {
            setErrorMessage(err.message || 'Failed to submit resource request.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleViewDetails = (req) => {
        setSelectedRequest(req);
        setDetailsModalOpen(true);
    };

    // Filtered requests
    const filteredRequests = requests.filter(r => {
        if (filterStatus === 'ALL') return true;
        return r.status === filterStatus;
    });

    // Metrics for Operator's Assigned Camp
    const totalRequests = requests.length;
    const pendingRequests = requests.filter(r => r.status === 'PENDING').length;
    const allocatedRequests = requests.filter(r => r.status === 'ALLOCATED').length;

    const selectedResourceObj = catalog.find(c => c.resource_code === formData.resourceCode);

    return (
        <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
            {/* Top Navigation Bar */}
            <header className="bg-slate-800/90 border-b border-slate-700/80 sticky top-0 z-30 backdrop-blur-md">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shadow-sm">
                            <Tent className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="font-bold text-white text-base tracking-tight">Frontline Relief Camp Portal</span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                    RELIEF OPERATOR
                                </span>
                            </div>
                            <p className="text-xs text-slate-400 font-mono">
                                Distributed Disaster Resource Management
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        {/* Operator Assigned Camp Pill */}
                        <div className="hidden sm:flex items-center gap-2 bg-slate-900/80 border border-slate-700 px-3.5 py-1.5 rounded-xl">
                            <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                            <div className="text-left text-xs">
                                <span className="text-white font-semibold block">{user?.assigned_centre_name || 'Assigned Camp'}</span>
                                <span className="text-slate-400 text-[11px] font-mono">{user?.district ? `District: ${user.district}` : 'Camp Operator'}</span>
                            </div>
                        </div>

                        {/* Sign Out Button */}
                        <button
                            onClick={logout}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold transition-all shadow-sm"
                            title="Sign out from operator portal"
                        >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Sign Out</span>
                        </button>
                    </div>
                </div>
            </header>

            {/* Main Content Area */}
            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
                {/* Alert Messages */}
                {successMessage && (
                    <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between shadow-lg shadow-emerald-500/5 animate-fade-in">
                        <div className="flex items-center gap-2.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                            <span>{successMessage}</span>
                        </div>
                        <button onClick={() => setSuccessMessage('')} className="text-emerald-400 hover:text-white font-bold ml-2">×</button>
                    </div>
                )}

                {errorMessage && (
                    <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between shadow-lg shadow-rose-500/5">
                        <div className="flex items-center gap-2.5">
                            <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
                            <span>{errorMessage}</span>
                        </div>
                        <button onClick={() => setErrorMessage('')} className="text-rose-400 hover:text-white font-bold ml-2">×</button>
                    </div>
                )}

                {/* Camp Overview & Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Card 1: Assigned Camp Info */}
                    <div className="bg-slate-800/80 border border-slate-700/80 p-4 rounded-2xl shadow-sm flex flex-col justify-between">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Assigned Camp</span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                {user?.severity_level || 'ACTIVE'}
                            </span>
                        </div>
                        <div className="text-base font-bold text-white truncate" title={user?.assigned_centre_name}>
                            {user?.assigned_centre_name || 'Frontline Relief Camp'}
                        </div>
                        <div className="text-xs text-slate-400 mt-1 flex items-center gap-1 font-mono">
                            <MapPin className="w-3 h-3 text-emerald-400" />
                            <span>{user?.district || 'Kerala Disaster Zone'}</span>
                        </div>
                    </div>

                    {/* Card 2: Total Submitted Demands */}
                    <div className="bg-slate-800/80 border border-slate-700/80 p-4 rounded-2xl shadow-sm flex items-center justify-between">
                        <div>
                            <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider block">Total Demands</span>
                            <span className="text-2xl font-black text-white mt-1 block">{totalRequests}</span>
                            <span className="text-[11px] text-slate-500">Submitted by this camp</span>
                        </div>
                        <div className="p-3 bg-blue-500/10 text-blue-400 rounded-xl border border-blue-500/20">
                            <FileText className="w-5 h-5" />
                        </div>
                    </div>

                    {/* Card 3: Pending Allocation */}
                    <div className="bg-slate-800/80 border border-slate-700/80 p-4 rounded-2xl shadow-sm flex items-center justify-between">
                        <div>
                            <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider block">Pending Requests</span>
                            <span className="text-2xl font-black text-amber-400 mt-1 block">{pendingRequests}</span>
                            <span className="text-[11px] text-amber-400/70">Awaiting central allocation</span>
                        </div>
                        <div className="p-3 bg-amber-500/10 text-amber-400 rounded-xl border border-amber-500/20">
                            <Clock className="w-5 h-5" />
                        </div>
                    </div>

                    {/* Card 4: Allocated Demands */}
                    <div className="bg-slate-800/80 border border-slate-700/80 p-4 rounded-2xl shadow-sm flex items-center justify-between">
                        <div>
                            <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider block">Allocated Demands</span>
                            <span className="text-2xl font-black text-emerald-400 mt-1 block">{allocatedRequests}</span>
                            <span className="text-[11px] text-emerald-400/70">Stock allocated from depots</span>
                        </div>
                        <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20">
                            <CheckCircle2 className="w-5 h-5" />
                        </div>
                    </div>
                </div>

                {/* Two-Column Grid: Form + Demands Table */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left: Request Submission Form (5 Cols) */}
                    <div className="lg:col-span-5 bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 shadow-sm space-y-4">
                        <div className="flex items-center gap-2 pb-3 border-b border-slate-700">
                            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                                <Send className="w-4 h-4" />
                            </div>
                            <div>
                                <h2 className="text-sm font-bold text-white">Submit New Resource Request</h2>
                                <p className="text-[11px] text-slate-400">Request emergency supplies for your camp</p>
                            </div>
                        </div>

                        <form onSubmit={handleFormSubmit} className="space-y-3.5 text-xs">
                            {/* 1. Assigned Relief Camp (Locked) */}
                            <div>
                                <label className="block font-semibold uppercase tracking-wider text-slate-400 mb-1">
                                    Assigned Relief Camp
                                </label>
                                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 flex items-center justify-between">
                                    <div className="flex items-center gap-2 truncate">
                                        <MapPin className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                                        <span className="font-semibold truncate">{user?.assigned_centre_name || 'Camp #'+user?.relief_centre_id}</span>
                                    </div>
                                    <span className="text-[10px] font-mono text-emerald-400/90 uppercase px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
                                        Locked
                                    </span>
                                </div>
                            </div>

                            {/* 2. Resource Dropdown */}
                            <div>
                                <label className="block font-semibold uppercase tracking-wider text-slate-400 mb-1">
                                    Required Resource <span className="text-rose-400">*</span>
                                </label>
                                <select
                                    value={formData.resourceCode}
                                    onChange={(e) => setFormData({ ...formData, resourceCode: e.target.value })}
                                    className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    required
                                >
                                    {catalog.map(res => (
                                        <option key={res.resource_code} value={res.resource_code}>
                                            {res.resource_name} ({res.category}) — Unit: {res.unit}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* 3. Quantity & Priority Row */}
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-semibold uppercase tracking-wider text-slate-400 mb-1">
                                        Quantity <span className="text-rose-400">*</span>
                                    </label>
                                    <div className="relative">
                                        <input
                                            type="number"
                                            min="1"
                                            required
                                            value={formData.requestedQuantity}
                                            onChange={(e) => setFormData({ ...formData, requestedQuantity: e.target.value })}
                                            placeholder="e.g. 50"
                                            className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-slate-500"
                                        />
                                        {selectedResourceObj && (
                                            <span className="absolute right-2.5 top-2.5 text-[10px] text-slate-400 font-mono">
                                                {selectedResourceObj.unit}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <label className="block font-semibold uppercase tracking-wider text-slate-400 mb-1">
                                        Priority <span className="text-rose-400">*</span>
                                    </label>
                                    <select
                                        value={formData.priority}
                                        onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                                        className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    >
                                        <option value="CRITICAL">Critical (Emergency)</option>
                                        <option value="HIGH">High (Urgent)</option>
                                        <option value="NORMAL">Normal (Standard)</option>
                                    </select>
                                </div>
                            </div>

                            {/* 4. Reason / Emergency Condition */}
                            <div>
                                <label className="block font-semibold uppercase tracking-wider text-slate-400 mb-1">
                                    Reason / Emergency Condition <span className="text-rose-400">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.reason}
                                    onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                                    placeholder="e.g. Influx of 80 displaced families; existing kits depleted"
                                    className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-slate-500"
                                />
                            </div>

                            {/* 5. Additional Details (Optional) */}
                            <div>
                                <label className="block font-semibold uppercase tracking-wider text-slate-400 mb-1">
                                    Additional Details <span className="text-slate-500 font-normal">(Optional)</span>
                                </label>
                                <textarea
                                    rows="2"
                                    value={formData.additionalDetails}
                                    onChange={(e) => setFormData({ ...formData, additionalDetails: e.target.value })}
                                    placeholder="Special packaging, vulnerable evacuee notes, or delivery timing..."
                                    className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-slate-500"
                                />
                            </div>

                            {/* Submit Button */}
                            <button
                                type="submit"
                                disabled={submitting}
                                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 transition-all disabled:opacity-50 mt-2"
                            >
                                <Send className="w-4 h-4" />
                                <span>{submitting ? 'Transmitting Request...' : 'Submit Emergency Request'}</span>
                            </button>
                        </form>
                    </div>

                    {/* Right: Submitted Requests Ledger & Live Status Tracking (7 Cols) */}
                    <div className="lg:col-span-7 bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 shadow-sm space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-700">
                            <div>
                                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                                    <span>Camp Demands & Tracking</span>
                                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-700 text-slate-300 font-mono">
                                        {filteredRequests.length}
                                    </span>
                                </h2>
                                <p className="text-[11px] text-slate-400">Live allocation status for {user?.assigned_centre_name}</p>
                            </div>

                            <div className="flex items-center gap-2">
                                {/* Status Filter Tabs */}
                                <div className="flex bg-slate-900 p-0.5 rounded-xl border border-slate-700 text-[11px]">
                                    {['ALL', 'PENDING', 'ALLOCATED'].map(status => (
                                        <button
                                            key={status}
                                            onClick={() => setFilterStatus(status)}
                                            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                                                filterStatus === status 
                                                    ? 'bg-emerald-600 text-white' 
                                                    : 'text-slate-400 hover:text-white'
                                            }`}
                                        >
                                            {status}
                                        </button>
                                    ))}
                                </div>

                                <button
                                    onClick={loadData}
                                    disabled={loading}
                                    className="p-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors"
                                    title="Refresh requests status"
                                >
                                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                                </button>
                            </div>
                        </div>

                        {/* Requests Table */}
                        <div className="overflow-x-auto rounded-xl border border-slate-700/80">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-900/90 text-slate-400 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-700">
                                    <tr>
                                        <th className="p-3">ID</th>
                                        <th className="p-3">Resource</th>
                                        <th className="p-3">Qty</th>
                                        <th className="p-3">Priority</th>
                                        <th className="p-3">Emergency Reason</th>
                                        <th className="p-3">Status</th>
                                        <th className="p-3 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-700/60 bg-slate-800/40">
                                    {loading ? (
                                        <tr>
                                            <td colSpan="7" className="p-6 text-center text-slate-400 font-mono">
                                                Loading camp requests...
                                            </td>
                                        </tr>
                                    ) : filteredRequests.length === 0 ? (
                                        <tr>
                                            <td colSpan="7" className="p-8 text-center text-slate-400">
                                                <Layers className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                                                <p className="font-semibold text-slate-300">No requests found</p>
                                                <p className="text-[11px] text-slate-500 mt-0.5">
                                                    {filterStatus === 'ALL' ? 'Submit your first resource request using the form.' : `No requests with status ${filterStatus}.`}
                                                </p>
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredRequests.map(req => {
                                            const isAllocated = req.status === 'ALLOCATED';
                                            return (
                                                <tr key={req.id} className="hover:bg-slate-700/40 transition-colors">
                                                    <td className="p-3 font-mono font-bold text-slate-300">
                                                        #{req.id}
                                                    </td>
                                                    <td className="p-3">
                                                        <div className="font-semibold text-white truncate max-w-[140px]" title={req.resource_name}>
                                                            {req.resource_name}
                                                        </div>
                                                        <div className="text-[10px] font-mono text-slate-400">
                                                            {req.resource_code}
                                                        </div>
                                                    </td>
                                                    <td className="p-3 font-mono">
                                                        <span className="font-bold text-white">{req.requested_quantity}</span>
                                                        <span className="text-[10px] text-slate-400 ml-1">{req.unit}</span>
                                                        {isAllocated && (
                                                            <div className="text-[10px] text-emerald-400 font-semibold">
                                                                Allocated: {req.allocated_quantity}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="p-3">
                                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                                            req.priority === 'CRITICAL' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                                                            req.priority === 'HIGH' || req.priority === 'URGENT' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                                                            'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                                        }`}>
                                                            {req.priority}
                                                        </span>
                                                    </td>
                                                    <td className="p-3">
                                                        <p className="truncate max-w-[160px] text-slate-300" title={req.reason || req.remarks}>
                                                            {req.reason || req.remarks || 'Standard requisition'}
                                                        </p>
                                                    </td>
                                                    <td className="p-3">
                                                        {isAllocated ? (
                                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                                                <span>Allocated</span>
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                                                                <span>Pending</span>
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-3 text-right">
                                                        <button
                                                            onClick={() => handleViewDetails(req)}
                                                            className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg text-[11px] font-medium transition-colors"
                                                        >
                                                            Details
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </main>

            {/* Request Details Modal */}
            <Modal
                isOpen={detailsModalOpen}
                onClose={() => setDetailsModalOpen(false)}
                title={`Request #${selectedRequest?.id} Details`}
                subtitle={selectedRequest?.centre_name}
                maxWidth="max-w-lg"
            >
                {selectedRequest && (
                    <div className="space-y-4 text-xs">
                        <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                            <div>
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">Resource</span>
                                <span className="font-bold text-slate-800 text-sm">{selectedRequest.resource_name}</span>
                                <span className="text-slate-500 font-mono block text-[11px]">({selectedRequest.resource_code})</span>
                            </div>
                            <div>
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">Status</span>
                                <span className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-bold mt-1 ${
                                    selectedRequest.status === 'ALLOCATED' 
                                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                                }`}>
                                    {selectedRequest.status}
                                </span>
                            </div>
                            <div>
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">Requested Quantity</span>
                                <span className="font-mono font-bold text-slate-800">{selectedRequest.requested_quantity} {selectedRequest.unit}</span>
                            </div>
                            <div>
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">Allocated Quantity</span>
                                <span className="font-mono font-bold text-emerald-700">{selectedRequest.allocated_quantity || 0} {selectedRequest.unit}</span>
                            </div>
                        </div>

                        <div>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block mb-1">
                                Emergency Reason / Condition
                            </span>
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-800">
                                {selectedRequest.reason || selectedRequest.remarks || 'No detailed reason specified.'}
                            </div>
                        </div>

                        {selectedRequest.additional_details && (
                            <div>
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block mb-1">
                                    Additional Instructions
                                </span>
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-700 leading-relaxed">
                                    {selectedRequest.additional_details}
                                </div>
                            </div>
                        )}

                        <div className="flex justify-between items-center pt-2 text-[11px] text-slate-500 border-t border-slate-200">
                            <span>Logged: {new Date(selectedRequest.created_at).toLocaleString()}</span>
                            <button
                                onClick={() => setDetailsModalOpen(false)}
                                className="px-4 py-1.5 bg-slate-900 text-white rounded-xl font-semibold hover:bg-slate-800 text-xs"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}

