/**
 * Inventory Controller
 * Demonstrates:
 * - Direct communication with authoritative warehouse database nodes
 * - Stored procedure execution (sp_get_warehouse_stock_health)
 * - Real-time distributed stock updates with boundary validation
 */

const centralPool = require('../config/centralDb');
const { getWarehousePool, getAllWarehousePools } = require('../config/warehouseDb');

/**
 * Get Resource Catalog
 */
async function getCatalog(req, res) {
    try {
        const [rows] = await centralPool.query('SELECT * FROM resource_catalog ORDER BY category, resource_name');
        return res.json({ success: true, catalog: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

/**
 * Get Global Consolidated Inventory across all three warehouse databases
 * Directly queries the 3 independent warehouse database nodes in real-time
 */
async function getConsolidatedInventory(req, res) {
    try {
        const warehouses = ['TCR', 'PKD', 'EKM'];
        const breakdown = [];
        const consolidatedMap = new Map();

        for (const code of warehouses) {
            try {
                const pool = getWarehousePool(code);
                const [rows] = await pool.query(
                    `SELECT i.warehouse_code, i.resource_code, i.available_quantity, i.last_updated,
                            r.resource_name, r.category, r.unit_of_measure AS unit
                     FROM inventory i
                     JOIN resources r ON i.resource_code = r.resource_code
                     WHERE i.warehouse_code = ?
                     ORDER BY r.category, r.resource_name`,
                    [code]
                );

                for (const row of rows) {
                    breakdown.push(row);

                    const key = row.resource_code;
                    const prev = consolidatedMap.get(key) || {
                        resource_code: row.resource_code,
                        resource_name: row.resource_name,
                        category: row.category,
                        unit: row.unit,
                        total_available: 0,
                        total_stock: 0,
                        reporting_warehouses: 0
                    };
                    prev.total_available += Number(row.available_quantity || 0);
                    prev.total_stock = prev.total_available;
                    prev.reporting_warehouses += 1;
                    consolidatedMap.set(key, prev);
                }
            } catch (err) {
                console.error(`Failed to read inventory from warehouse node ${code}:`, err.message);
            }
        }

        const consolidated = Array.from(consolidatedMap.values());

        return res.json({ 
            success: true, 
            consolidated,
            warehouseBreakdown: breakdown
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

/**
 * Get Specific Warehouse Authoritative Inventory
 * Queries ONLY that warehouse's independent database node
 */
async function getWarehouseInventory(req, res) {
    try {
        const warehouseCode = req.params.warehouseCode;

        if (!warehouseCode) {
            return res.status(400).json({ success: false, message: 'Warehouse code required.' });
        }

        const pool = getWarehousePool(warehouseCode);
        const [infoRows] = await pool.query('SELECT * FROM warehouse_info WHERE warehouse_code = ?', [warehouseCode]);
        const [inventoryRows] = await pool.query(
            `SELECT i.*, r.resource_name, r.category, r.unit_of_measure 
             FROM inventory i
             JOIN resources r ON i.resource_code = r.resource_code
             WHERE i.warehouse_code = ?
             ORDER BY r.category, r.resource_name`,
            [warehouseCode]
        );

        return res.json({
            success: true,
            warehouse: infoRows[0] || null,
            inventory: inventoryRows
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

/**
 * Update Stock / Stock-In on Warehouse Node
 * Enforces non-negative inventory balance at the SQL level.
 */
async function updateStock(req, res) {
    try {
        const { warehouseCode, resourceCode, quantityDelta, reason } = req.body;

        if (!warehouseCode || !resourceCode || quantityDelta === undefined || quantityDelta === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'warehouseCode, resourceCode, and non-zero quantityDelta are required.' 
            });
        }

        const pool = getWarehousePool(warehouseCode);
        const delta = parseInt(quantityDelta, 10);

        // Update inventory in the warehouse database node
        const [result] = await pool.query(
            `UPDATE inventory 
             SET available_quantity = available_quantity + ? 
             WHERE warehouse_code = ? AND resource_code = ? AND (available_quantity + ?) >= 0`,
            [delta, warehouseCode, resourceCode, delta]
        );

        if (result.affectedRows === 0) {
            return res.status(400).json({
                success: false,
                message: 'Update failed: Resource item not found or resulting available quantity would become negative.'
            });
        }

        return res.json({
            success: true,
            message: `Stock successfully updated by ${delta > 0 ? '+' : ''}${delta} for ${resourceCode} in Warehouse ${warehouseCode}.`
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

/**
 * Execute Stored Procedure: sp_get_warehouse_stock_health
 */
async function getWarehouseHealth(req, res) {
    try {
        const warehouseCode = req.params.warehouseCode;

        const pool = getWarehousePool(warehouseCode);
        // Call stored procedure on that warehouse database node
        const [results] = await pool.query('CALL sp_get_warehouse_stock_health(?)', [warehouseCode]);

        return res.json({
            success: true,
            health: results[0] && results[0][0] ? results[0][0] : null
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

module.exports = {
    getCatalog,
    getConsolidatedInventory,
    getWarehouseInventory,
    updateStock,
    getWarehouseHealth
};

