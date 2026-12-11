const express = require('express');
const router = express.Router();
const allocationController = require('../controllers/allocationController');
const authenticateToken = require('../middleware/auth');
const { requireRole } = require('../middleware/roleCheck');

// 1. Get live stock across the 3 warehouses for a specific resource (Admin only)
router.get('/stock/:resourceCode', authenticateToken, requireRole(['ADMIN']), allocationController.getWarehouseStockForResource);

// 2. Execute transactional resource allocation from selected warehouse (Admin only)
router.post('/allocate', authenticateToken, requireRole(['ADMIN']), allocationController.allocateResource);

// Backward compatibility alias for execute
router.post('/execute', authenticateToken, requireRole(['ADMIN']), allocationController.allocateResource);

// 3. List completed allocations (Admin only)
router.get('/', authenticateToken, requireRole(['ADMIN']), allocationController.getAllocations);

module.exports = router;
