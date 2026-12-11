const express = require('express');
const router = express.Router();
const inventoryController = require('../controllers/inventoryController');
const authenticateToken = require('../middleware/auth');
const { requireRole } = require('../middleware/roleCheck');

// Public catalog for authenticated users (both Admin and Relief Operator)
router.get('/catalog', authenticateToken, inventoryController.getCatalog);

// Global consolidated inventory (Admin only)
router.get('/consolidated', authenticateToken, requireRole(['ADMIN']), inventoryController.getConsolidatedInventory);

// Warehouse specific authoritative inventory (Admin only)
router.get('/warehouse/:warehouseCode', authenticateToken, requireRole(['ADMIN']), inventoryController.getWarehouseInventory);

// Update stock / Stock-in (Admin only)
router.post('/stock', authenticateToken, requireRole(['ADMIN']), inventoryController.updateStock);

// Stored procedure health check (Admin only)
router.get('/health/:warehouseCode', authenticateToken, requireRole(['ADMIN']), inventoryController.getWarehouseHealth);

module.exports = router;

