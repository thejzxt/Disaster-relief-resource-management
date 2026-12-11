import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import Modal from '../components/Modal';
import { ShieldAlert, LogIn, AlertCircle, HelpCircle, CheckCircle2, UserPlus, Lock } from 'lucide-react';

export default function LoginPage() {
    const { login } = useAuth();
    const [loginRole, setLoginRole] = useState('ADMIN'); // 'ADMIN' or 'RELIEF_OPERATOR'
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    // Forgot password modal
    const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);

    // Initial setup state (only visible if no admin exists)
    const [setupRequired, setSetupRequired] = useState(false);
    const [isSetupModalOpen, setIsSetupModalOpen] = useState(false);
    const [setupForm, setSetupForm] = useState({ username: '', password: '', fullName: '' });
    const [setupLoading, setSetupLoading] = useState(false);
    const [setupSuccess, setSetupSuccess] = useState('');

    useEffect(() => {
        api.getSetupStatus()
            .then(res => setSetupRequired(res.setupRequired))
            .catch(() => setSetupRequired(false));
    }, []);

    const handleRoleSwitch = (role) => {
        setLoginRole(role);
        setError('');
        setUsername('');
        setPassword('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await login(username, password);
        } catch (err) {
            setError(err.message || 'Login failed. Please verify credentials.');
        } finally {
            setLoading(false);
        }
    };

    const handleInitialSetupSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSetupLoading(true);
        try {
            const res = await api.setupInitialAdmin(setupForm);
            setSetupSuccess(res.message);
            setSetupRequired(false);
            setUsername(setupForm.username);
            setTimeout(() => {
                setIsSetupModalOpen(false);
                setSetupSuccess('');
            }, 2500);
        } catch (err) {
            setError(err.message || 'Administrator setup failed.');
        } finally {
            setSetupLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8 selection:bg-rose-500 selection:text-white">
            <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
                <div className="inline-flex p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 mb-4 shadow-lg shadow-rose-500/10">
                    <ShieldAlert className="w-10 h-10" />
                </div>
                <h2 className="text-2xl font-extrabold text-white tracking-tight">
                    Disaster Relief Management System
                </h2>
                <p className="mt-1 text-xs text-slate-400 font-mono tracking-wider uppercase">
                    Authorized Personnel Secure Sign-In
                </p>
            </div>

            <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
                <div className="bg-slate-800/80 backdrop-blur-xl py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-700/60">
                    {/* Setup Required Notice (Only on first fresh installation) */}
                    {setupRequired && (
                        <div className="mb-5 p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-200 text-xs flex items-center justify-between">
                            <div>
                                <strong className="font-semibold block text-white">First-Time Setup Required</strong>
                                <span className="text-[11px] text-purple-300">No active administrator configured yet.</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsSetupModalOpen(true)}
                                className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-lg font-semibold text-[11px] shadow-sm transition-all"
                            >
                                Setup Admin
                            </button>
                        </div>
                    )}

                    {/* Role Portal Selector */}
                    <div className="flex rounded-xl bg-slate-900/90 p-1 mb-5 border border-slate-700/80">
                        <button
                            type="button"
                            onClick={() => handleRoleSwitch('ADMIN')}
                            className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                                loginRole === 'ADMIN'
                                    ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Admin Portal</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleRoleSwitch('RELIEF_OPERATOR')}
                            className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                                loginRole === 'RELIEF_OPERATOR'
                                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Relief Operator Portal</span>
                        </button>
                    </div>

                    {loginRole === 'RELIEF_OPERATOR' ? (
                        <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs">
                            <span className="font-semibold block text-emerald-200">Frontline Relief Camp Sign-In</span>
                            <span className="text-[11px] text-emerald-400/90">
                                Sign in with your assigned relief operator credentials to submit and track camp resource requests.
                            </span>
                        </div>
                    ) : (
                        <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs">
                            <span className="font-semibold block text-rose-200">Central Disaster Command Sign-In</span>
                            <span className="text-[11px] text-rose-400/90">
                                Sign in with your administrator credentials for warehouse inventory, request review, and allocations.
                            </span>
                        </div>
                    )}

                    {error && (
                        <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center gap-2 text-rose-400 text-xs">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    <form className="space-y-4" onSubmit={handleSubmit}>
                        <div>
                            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                                {loginRole === 'ADMIN' ? 'Administrator Username' : 'Operator Username'}
                            </label>
                            <input
                                type="text"
                                required
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="w-full px-3.5 py-2.5 bg-slate-900/80 border border-slate-700 rounded-xl text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent transition-all"
                                placeholder={loginRole === 'ADMIN' ? 'Enter admin username' : 'Enter operator username'}
                                autoComplete="username"
                            />
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                                    Password
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setIsForgotModalOpen(true)}
                                    className="text-[11px] text-slate-400 hover:text-rose-400 transition-colors"
                                >
                                    Forgot Password?
                                </button>
                            </div>
                            <input
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full px-3.5 py-2.5 bg-slate-900/80 border border-slate-700 rounded-xl text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent transition-all"
                                placeholder="Enter password"
                                autoComplete="current-password"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className={`w-full mt-2 flex justify-center items-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-offset-2 shadow-lg transition-all disabled:opacity-50 ${
                                loginRole === 'ADMIN'
                                    ? 'bg-rose-600 hover:bg-rose-500 focus:ring-rose-500 shadow-rose-600/30'
                                    : 'bg-emerald-600 hover:bg-emerald-500 focus:ring-emerald-500 shadow-emerald-600/30'
                            }`}
                        >
                            <LogIn className="w-4 h-4" />
                            <span>
                                {loading 
                                    ? 'Authenticating...' 
                                    : (loginRole === 'ADMIN' ? 'Sign In to Admin Command' : 'Sign In as Relief Operator')}
                            </span>
                        </button>
                    </form>

                    <div className="mt-6 pt-5 border-t border-slate-700/60 text-center">
                        <p className="text-[11px] text-slate-500">
                            Access restricted to registered emergency coordinators. Public registration is strictly disabled.
                        </p>
                    </div>
                </div>
            </div>

            {/* Forgot Password Modal */}
            <Modal
                isOpen={isForgotModalOpen}
                onClose={() => setIsForgotModalOpen(false)}
                title="Account Recovery & Password Reset"
                subtitle="Centralized Security Protocol"
                maxWidth="max-w-md"
            >
                <div className="space-y-4 text-xs text-slate-600">
                    <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 flex items-start gap-2.5">
                        <HelpCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                        <div>
                            <strong className="block font-semibold">Contact System Administrator</strong>
                            <p className="text-[11px] mt-0.5 leading-relaxed">
                                Self-service public password reset is disabled for security compliance. All credential resets are managed directly by central administrators through the administrative audit panel.
                            </p>
                        </div>
                    </div>
                    <p className="text-slate-500 text-[11px] leading-relaxed">
                        To request a password reset, please contact the Central Disaster Logistics Command administrator or your regional coordinator with your registered username.
                    </p>
                    <div className="flex justify-end pt-2">
                        <button
                            type="button"
                            onClick={() => setIsForgotModalOpen(false)}
                            className="px-4 py-2 bg-slate-900 text-white rounded-xl font-semibold hover:bg-slate-800 text-xs"
                        >
                            Understood
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Initial Admin Setup Modal (One-time) */}
            <Modal
                isOpen={isSetupModalOpen}
                onClose={() => setIsSetupModalOpen(false)}
                title="Initial System Administrator Setup"
                subtitle="One-time secure provisioning (No administrator active)"
                maxWidth="max-w-md"
            >
                {setupSuccess ? (
                    <div className="p-4 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        <span>{setupSuccess}</span>
                    </div>
                ) : (
                    <form onSubmit={handleInitialSetupSubmit} className="space-y-4 text-xs">
                        <div>
                            <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Administrator Username</label>
                            <input
                                type="text"
                                required
                                value={setupForm.username}
                                onChange={(e) => setSetupForm({ ...setupForm, username: e.target.value })}
                                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                placeholder="e.g. admin"
                            />
                        </div>

                        <div>
                            <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Full Name</label>
                            <input
                                type="text"
                                required
                                value={setupForm.fullName}
                                onChange={(e) => setSetupForm({ ...setupForm, fullName: e.target.value })}
                                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                placeholder="e.g. Central Logistics Director"
                            />
                        </div>

                        <div>
                            <label className="block font-semibold uppercase tracking-wider text-slate-600 mb-1">Master Password (min 8 chars)</label>
                            <input
                                type="password"
                                required
                                minLength={8}
                                value={setupForm.password}
                                onChange={(e) => setSetupForm({ ...setupForm, password: e.target.value })}
                                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                placeholder="Enter strong password"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setIsSetupModalOpen(false)}
                                className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={setupLoading}
                                className="px-4 py-2 bg-purple-600 text-white rounded-xl font-semibold hover:bg-purple-500 shadow-md shadow-purple-600/20 disabled:opacity-50"
                            >
                                {setupLoading ? 'Provisioning...' : 'Provision Administrator'}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>
        </div>
    );
}
