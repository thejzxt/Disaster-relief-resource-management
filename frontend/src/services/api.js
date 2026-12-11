/**
 * Frontend API Service Layer
 * Centralized HTTP Client with Bearer Token Authorization
 */

const BASE_URL = '/api';

function getAuthHeader() {
    const token = localStorage.getItem('adbms_token');
    return token ? { 'Authorization': `Bearer ${token}` } : {};
}

async function request(endpoint, options = {}) {
    const headers = {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
        ...options.headers
    };

    const response = await fetch(`${BASE_URL}${endpoint}`, {
        ...options,
        headers
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        if (response.status === 401 && !endpoint.includes('/login')) {
            localStorage.removeItem('adbms_token');
            localStorage.removeItem('adbms_user');
            window.location.href = '/login';
        }
        throw new Error(data.message || `Request failed with status ${response.status}`);
    }

    return data;
}

export const api = {
    // Auth
    getSetupStatus: () => request('/auth/setup-status'),
    setupInitialAdmin: (payload) => request('/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify(payload)
    }),
    login: (username, password) => request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
    }),
    getMe: () => request('/auth/me'),

    // Inventory
    getCatalog: () => request('/inventory/catalog'),
    getConsolidatedInventory: () => request('/inventory/consolidated'),
    getWarehouseInventory: (code) => request(`/inventory/warehouse/${code}`),
    updateStock: (payload) => request('/inventory/stock', {
        method: 'POST',
        body: JSON.stringify(payload)
    }),
    getWarehouseHealth: (code) => request(`/inventory/health/${code}`),

    // Requests
    getReliefCentres: () => request('/requests/centres'),
    getRequests: (params = '') => request(`/requests${params ? '?' + params : ''}`),
    getRequestById: (id) => request(`/requests/${id}`),
    createRequest: (payload) => request('/requests', {
        method: 'POST',
        body: JSON.stringify(payload)
    }),
    cancelRequest: (id) => request(`/requests/${id}/cancel`, {
        method: 'PATCH'
    }),

    // Allocations (Admin only)
    getWarehouseStockForResource: (resourceCode) => request(`/allocations/stock/${resourceCode}`),
    allocateResource: (requestId, warehouseCode) => request('/allocations/allocate', {
        method: 'POST',
        body: JSON.stringify({ requestId, warehouseCode })
    }),
    getAllocations: () => request('/allocations')
};

