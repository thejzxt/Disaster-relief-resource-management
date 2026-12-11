import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import Modal from '../components/Modal';
import { 
    Boxes, 
    Plus, 
    Search, 
    Building2, 
    RefreshCw, 
    CheckCircle2, 
    AlertCircle,
    Filter
} from 'lucide-react';

export default function InventoryPage() {
    const [selectedWarehouse, setSelectedWarehouse] = useState('ALL'); // 'ALL' | 'TCR' | 'PKD' | 'EKM'
    const [inventoryList, setInventoryList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('ALL');

    // Add / Update Stock Modal
    const [isStockModalOpen, setIsStockModalOpen] = useState(false);
    const [stockForm, setStockForm] = useState({
        warehouseCode: 'TCR',
        resourceCode: 'FOOD_PKT',
        quantityDelta: 100,
        reason: 'Emergency Relief Stock Replenishment'
    });
    const [updating, setUpdating] = useState(false);
    const [feedback, setFeedback] = useState(null);

    useEffect(() => {
        loadInventory();
    }, [selectedWarehouse]);

    const loadInventory = async () => {
        setLoading(true);
        try {
            if (selectedWarehouse === 'ALL') {
                const res = await api.getConsolidatedInventory();
                // Warehouse breakdown lists each item per warehouse
                setInventoryList(res.warehouseBreakdown || []);
            } else {
                const res = await api.getWarehouseInventory(selectedWarehouse);
                setInventoryList(res.inventory || []);
            }
        } catch (err) {
            console.error('Failed to load inventory:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleStockSubmit = async (e) => {
        e.preventDefault();
        setUpdating(true);
        setFeedback(null);
        try {
            const res = await api.updateStock({
                warehouseCode: stockForm.warehouseCode,
                resourceCode: stockForm.resourceCode,
                quantityDelta: parseInt(stockForm.quantityDelta, 10),
                reason: stockForm.reason
            });

            setFeedback({ type: 'success', message: res.message });
            setIsStockModalOpen(false);
            loadInventory();
        } catch (err) {
            setFeedback({ type: 'error', message: err.message });
        } finally {
            setUpdating(false);
        }
    };

    const openStockModalFor = (whCode, resCode) => {
        setStockForm({
            warehouseCode: whCode || (selectedWarehouse === 'ALL' ? 'TCR' : selectedWarehouse),
            resourceCode: resCode || 'FOOD_PKT',
            quantityDelta: 50,
            reason: 'Stock Replenishment'
        });
        setIsStockModalOpen(true);
    };

    // Filter by search query and category
    const filteredInventory = inventoryList.filter(item => {
        const matchesSearch = 
            (item.resource_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
            (item.resource_code || '').toLowerCase().includes(searchQuery.toLowerCase());
        const matchesCategory = categoryFilter === 'ALL' || item.category === categoryFilter;
        return matchesSearch && matchesCategory;
    });

    const warehouseTabs = [
        { id: 'ALL', name: 'All Warehouses (Global)' },
        { id: 'TCR', name: 'Thrissur Depot (TCR)' },
        { id: 'PKD', name: 'Palakkad Depot (PKD)' },
        { id: 'EKM', name: 'Ernakulam Hub (EKM)' }
    ];

    const categories = ['ALL', 'Food & Ration', 'Water & Sanitation', 'Medical', 'Shelter & Bedding', 'Clothing'];

    return (
        <div className="space-y-6">
            {/* Header & Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight">Warehouse Resource Inventory</h2>
                    <p className="text-xs text-slate-500">Live stock levels stored across independent Thrissur, Palakkad, and Ernakulam database schemas</p>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={loadInventory}
                        className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 shadow-sm transition-all"
                        title="Refresh Inventory"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    </button>

                    <button
                        onClick={() => openStockModalFor()}
                        className="flex items-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-rose-600/20 transition-all"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Add / Update Stock</span>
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
                        <span>{feedback.message}</span>
                    </div>
                    <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600 font-bold">&times;</button>
                </div>
            )}

            {/* Warehouse Selection Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
                {warehouseTabs.map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setSelectedWarehouse(tab.id)}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                            selectedWarehouse === tab.id
                                ? 'bg-slate-900 text-white shadow-sm'
                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                        }`}
                    >
                        {tab.name}
                    </button>
                ))}
            </div>

            {/* Search and Category Filter Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm text-xs">
                {/* Search */}
                <div className="sm:col-span-2 relative">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search resource by name or code (e.g. Food, MED_KIT)..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                </div>

                {/* Category Filter */}
                <div className="relative">
                    <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-rose-500"
                    >
                        {categories.map(cat => (
                            <option key={cat} value={cat}>
                                {cat === 'ALL' ? 'All Categories' : cat}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Inventory Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                                <th className="py-3.5 px-6">Resource Code & Name</th>
                                <th className="py-3.5 px-6">Category</th>
                                <th className="py-3.5 px-6">Warehouse Node</th>
                                <th className="py-3.5 px-6">Available Stock</th>
                                <th className="py-3.5 px-6">Unit</th>
                                <th className="py-3.5 px-6 text-right">Quick Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredInventory.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="py-10 text-center text-slate-400">
                                        No inventory matching the selected filters.
                                    </td>
                                </tr>
                            ) : (
                                filteredInventory.map((item, idx) => {
                                    const qty = Number(item.available_quantity || 0);
                                    const wh = item.warehouse_code || selectedWarehouse;
                                    return (
                                        <tr key={`${wh}-${item.resource_code}-${idx}`} className="hover:bg-slate-50/60 transition-colors">
                                            <td className="py-4 px-6">
                                                <span className="font-bold text-slate-900 block">{item.resource_name}</span>
                                                <span className="font-mono text-[11px] text-slate-400">{item.resource_code}</span>
                                            </td>
                                            <td className="py-4 px-6 text-slate-600 font-medium">
                                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px]">
                                                    {item.category || 'General'}
                                                </span>
                                            </td>
                                            <td className="py-4 px-6">
                                                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                                                    <Building2 className="w-3.5 h-3.5 text-blue-500" />
                                                    <span>Warehouse {wh}</span>
                                                </div>
                                                <span className="text-[10px] text-slate-400 font-mono">
                                                    warehouse_{wh === 'TCR' ? 'thrissur' : wh === 'PKD' ? 'palakkad' : 'ernakulam'}_db
                                                </span>
                                            </td>
                                            <td className="py-4 px-6">
                                                <span className={`text-sm font-black ${qty > 50 ? 'text-emerald-600' : qty > 0 ? 'text-amber-600' : 'text-rose-600'}`}>
                                                    {qty.toLocaleString()}
                                                </span>
                                            </td>
                                            <td className="py-4 px-6 text-slate-500 font-medium">
                                                {item.unit || item.unit_of_measure || 'Units'}
                                            </td>
                                            <td className="py-4 px-6 text-right">
                                                <button
                                                    onClick={() => openStockModalFor(wh, item.resource_code)}
                                                    className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-[11px] transition-colors"
                                                >
                                                    + Add Stock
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

            {/* Add / Update Stock Modal */}
            <Modal
                isOpen={isStockModalOpen}
                onClose={() => setIsStockModalOpen(false)}
                title="Add / Update Warehouse Stock"
                subtitle="Deduct or replenish inventory directly on the authoritative warehouse database node"
            >
                <form onSubmit={handleStockSubmit} className="space-y-4 text-xs">
                    <div>
                        <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Target Warehouse</label>
                        <select
                            value={stockForm.warehouseCode}
                            onChange={(e) => setStockForm({ ...stockForm, warehouseCode: e.target.value })}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 font-semibold"
                        >
                            <option value="TCR">Thrissur Central Depot (warehouse_thrissur_db)</option>
                            <option value="PKD">Palakkad Regional Depot (warehouse_palakkad_db)</option>
                            <option value="EKM">Ernakulam Coastal Hub (warehouse_ernakulam_db)</option>
                        </select>
                    </div>

                    <div>
                        <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Resource Supply</label>
                        <select
                            value={stockForm.resourceCode}
                            onChange={(e) => setStockForm({ ...stockForm, resourceCode: e.target.value })}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 font-semibold"
                        >
                            <option value="FOOD_PKT">Emergency Ready-to-Eat Food Packets (FOOD_PKT)</option>
                            <option value="WATER_LITRE">Purified Bottled Drinking Water (WATER_LITRE)</option>
                            <option value="MED_KIT">Essential Emergency Medicine Kits (MED_KIT)</option>
                            <option value="BLANKET">Thermal Winter Relief Blankets (BLANKET)</option>
                            <option value="CLOTH_SET">Emergency Replacement Clothing Sets (CLOTH_SET)</option>
                            <option value="FIRST_AID">Trauma First-Aid Supplies Kit (FIRST_AID)</option>
                        </select>
                    </div>

                    <div>
                        <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Quantity Delta (Units to Add)</label>
                        <input
                            type="number"
                            required
                            min="1"
                            max="50000"
                            value={stockForm.quantityDelta}
                            onChange={(e) => setStockForm({ ...stockForm, quantityDelta: e.target.value })}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 font-bold"
                            placeholder="e.g. 100"
                        />
                    </div>

                    <div>
                        <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Reason / Batch Details</label>
                        <input
                            type="text"
                            value={stockForm.reason}
                            onChange={(e) => setStockForm({ ...stockForm, reason: e.target.value })}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500"
                            placeholder="e.g. State Relief Supplier Delivery"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setIsStockModalOpen(false)}
                            className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-medium"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={updating}
                            className="px-4 py-2 bg-rose-600 text-white rounded-xl font-semibold hover:bg-rose-500 shadow-md shadow-rose-600/20 disabled:opacity-50"
                        >
                            {updating ? 'Updating Database...' : 'Commit Stock Update'}
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
