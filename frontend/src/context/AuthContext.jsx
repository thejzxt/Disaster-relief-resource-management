import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => {
        try {
            const saved = localStorage.getItem('adbms_user');
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const token = localStorage.getItem('adbms_token');
        if (token) {
            api.getMe()
                .then(res => {
                    setUser(res.user);
                    localStorage.setItem('adbms_user', JSON.stringify(res.user));
                })
                .catch(() => {
                    logout();
                })
                .finally(() => setLoading(false));
        } else {
            setLoading(false);
        }
    }, []);

    const login = async (username, password) => {
        const res = await api.login(username, password);
        localStorage.setItem('adbms_token', res.token);
        localStorage.setItem('adbms_user', JSON.stringify(res.user));
        setUser(res.user);
        return res.user;
    };

    const logout = () => {
        localStorage.removeItem('adbms_token');
        localStorage.removeItem('adbms_user');
        setUser(null);
    };

    const isAdmin = user?.role === 'ADMIN';
    const isOperator = user?.role === 'RELIEF_OPERATOR';
    const assignedReliefCentre = user?.relief_centre_id;
    const assignedCentreName = user?.assigned_centre_name;

    return (
        <AuthContext.Provider value={{
            user,
            loading,
            login,
            logout,
            isAdmin,
            isOperator,
            assignedReliefCentre,
            assignedCentreName
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
    return ctx;
}

