/**
 * Distributed Disaster Relief Resource Management System
 * Backend Coordinator Server
 * M.Tech CSE ADBMS Project
 */

const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const authRoutes = require('./routes/authRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const requestRoutes = require('./routes/requestRoutes');
const allocationRoutes = require('./routes/allocationRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS for local Vite development servers
app.use(cors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logger for ADBMS transaction auditing
app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${duration}ms)`);
    });
    next();
});

// API Routes (4 Approved Modules)
app.use('/api/auth', authRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/allocations', allocationRoutes);

// Health Check & Node Status
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        status: 'HEALTHY',
        service: 'Distributed Disaster Relief Coordinator',
        timestamp: new Date().toISOString(),
        nodes: ['Central Coordinator', 'Thrissur Node', 'Palakkad Node', 'Ernakulam Node']
    });
});

// 404 Route Handler
app.use((req, res) => {
    res.status(404).json({ success: false, message: `Route ${req.method} ${req.url} not found` });
});

// Global Error Handler
app.use((err, req, res, next) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({
        success: false,
        message: 'Internal server error: ' + err.message
    });
});

// Start Server
if (process.env.NODE_ENV !== 'test') {
    app.listen(PORT, () => {
        console.log('================================================================');
        console.log(`🚀 Disaster Relief Coordinator Backend running on http://127.0.0.1:${PORT}`);
        console.log(`📡 Connected to 4 Independent MySQL Nodes`);
        console.log(`🔒 RBAC & ACID Transaction Allocation Active`);
        console.log('================================================================');
    });
}

module.exports = app;

