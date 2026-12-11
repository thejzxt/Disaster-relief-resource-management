import React, { useState } from 'react';
import { useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import OperatorDashboard from './pages/OperatorDashboard';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import InventoryPage from './pages/InventoryPage';
import RequestPage from './pages/RequestPage';
import AllocationPage from './pages/AllocationPage';

export default function App() {
    const { user, loading } = useAuth();
    const [activeTab, setActiveTab] = useState('dashboard');
    const [preselectedRequestId, setPreselectedRequestId] = useState(null);

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-900 flex items-center justify-center">
                <div className="flex flex-col items-center gap-3">
                    <div className="h-10 w-10 animate-spin rounded-full border-4 border-rose-500 border-t-transparent" />
                    <p className="text-xs text-slate-400 font-mono">Loading Disaster Relief Resource System...</p>
                </div>
            </div>
        );
    }

    if (!user) {
        return <LoginPage />;
    }

    // Strict Role Separation: Dedicated Frontline Operator Dashboard
    if (user.role === 'RELIEF_OPERATOR') {
        return <OperatorDashboard />;
    }

    const handleRequestSelectForAllocation = (reqId) => {
        setPreselectedRequestId(reqId);
        setActiveTab('allocations');
    };

    const getPageTitle = () => {
        switch (activeTab) {
            case 'dashboard': return { title: 'Admin Overview Dashboard', subtitle: 'Resource Inventory, Demands, and Allocation Metrics' };
            case 'inventory': return { title: 'Warehouse Inventory Management', subtitle: 'Distributed Stock across Thrissur, Palakkad, and Ernakulam Nodes' };
            case 'requests': return { title: 'Frontline Relief Requests', subtitle: 'Camp Supply Demands and Priority Tracking' };
            case 'allocations': return { title: 'Resource Allocation Engine', subtitle: 'Transactional Warehouse Stock Allocation' };
            default: return { title: 'Disaster Relief System', subtitle: '' };
        }
    };

    const { title, subtitle } = getPageTitle();

    return (
        <div className="flex min-h-screen bg-slate-100/70 font-sans">
            {/* Sidebar Navigation (Admin modules) */}
            <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

            {/* Main Application Area */}
            <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
                <Navbar title={title} subtitle={subtitle} />

                <main className="flex-1 p-6 sm:p-8 max-w-7xl mx-auto w-full">
                    {activeTab === 'dashboard' && (
                        <Dashboard 
                            setActiveTab={setActiveTab} 
                            onRequestSelectForAllocation={handleRequestSelectForAllocation} 
                        />
                    )}
                    {activeTab === 'inventory' && <InventoryPage />}
                    {activeTab === 'requests' && (
                        <RequestPage 
                            onRequestSelectForAllocation={handleRequestSelectForAllocation} 
                        />
                    )}
                    {activeTab === 'allocations' && (
                        <AllocationPage 
                            preselectedRequestId={preselectedRequestId}
                            clearPreselectedRequestId={() => setPreselectedRequestId(null)}
                        />
                    )}
                </main>
            </div>
        </div>
    );
}
