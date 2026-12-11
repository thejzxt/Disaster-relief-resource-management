/**
 * Simplified Resource Allocation Controller (ADBMS Micro-Project)
 * 
 * Demonstrates:
 * 1. Distributed data retrieval across independent warehouse databases
 * 2. ACID Transaction management on warehouse database node (BEGIN, FOR UPDATE, COMMIT, ROLLBACK)
 * 3. Central allocation tracking and request status management in disaster_relief_central
 */

const { v4: uuidv4 } = require('uuid');
const centralPool = require('../config/centralDb');
const { getWarehousePool } = require('../config/warehouseDb');

const WAREHOUSE_NAMES = {
    TCR: 'Thrissur Central Depot',
    PKD: 'Palakkad Regional Depot',
    EKM: 'Ernakulam Coastal Hub'
};

/**
 * Get Live Stock Across All Three Warehouses for a Given Resource
 * Queries the 3 independent warehouse databases directly (distributed read)
 */
async function getWarehouseStockForResource(req, res) {
    try {
        const { resourceCode } = req.params;

        if (!resourceCode) {
            return res.status(400).json({ success: false, message: 'resourceCode is required.' });
        }

        const warehouses = ['TCR', 'PKD', 'EKM'];
        const stockList = [];

        for (const code of warehouses) {
            try {
                const pool = getWarehousePool(code);
                const [rows] = await pool.query(
                    'SELECT available_quantity FROM inventory WHERE warehouse_code = ? AND resource_code = ?',
                    [code, resourceCode]
                );

                const available = rows.length > 0 ? Number(rows[0].available_quantity) : 0;
                stockList.push({
                    warehouseCode: code,
                    warehouseName: WAREHOUSE_NAMES[code] || `Warehouse ${code}`,
                    availableQuantity: available
                });
            } catch (whErr) {
                console.error(`Failed to query stock on warehouse ${code}:`, whErr.message);
                stockList.push({
                    warehouseCode: code,
                    warehouseName: WAREHOUSE_NAMES[code] || `Warehouse ${code}`,
                    availableQuantity: 0,
                    error: whErr.message
                });
            }
        }

        return res.json({
            success: true,
            resourceCode,
            warehouses: stockList
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

/**
 * Allocate Resource from Selected Warehouse
 * Demonstrates:
 * 1. Central request validation and concurrency row-locking (SELECT ... FOR UPDATE)
 * 2. Idempotency guards (prevents duplicate allocation or double deduction on retry)
 * 3. Warehouse ACID Transaction (SELECT ... FOR UPDATE, stock validation, non-negative constraint)
 * 4. Central ACID Transaction (recording allocation, transaction log, status update)
 * 5. Automated Compensation (restores warehouse stock if central transaction fails after warehouse commit)
 */
async function allocateResource(req, res) {
    let whConn = null;
    let centralConn = null;
    let warehouseCommitted = false;
    let allocatedAmount = 0;
    let allocatedResourceCode = null;
    let targetWarehouseCode = null;
    let currentRequestId = null;
    let generatedTxId = null;

    try {
        const { requestId, warehouseCode } = req.body;
        currentRequestId = requestId;
        targetWarehouseCode = warehouseCode;

        if (!requestId || !warehouseCode) {
            return res.status(400).json({ 
                success: false, 
                message: 'Both requestId and warehouseCode are required.' 
            });
        }

        // 1. Acquire Central Coordinator Connection & begin transaction
        centralConn = await centralPool.getConnection();
        await centralConn.beginTransaction();

        // 2. Fetch and lock the request row in Central Coordinator DB (SELECT ... FOR UPDATE)
        const [requests] = await centralConn.query(
            `SELECT r.*, rc.centre_name, rc.district, c.resource_name, c.unit 
             FROM resource_requests r
             JOIN relief_centres rc ON r.relief_centre_id = rc.id
             JOIN resource_catalog c ON r.resource_code = c.resource_code
             WHERE r.id = ? FOR UPDATE`,
            [requestId]
        );

        if (requests.length === 0) {
            await centralConn.rollback();
            return res.status(404).json({ success: false, message: `Request #${requestId} not found.` });
        }

        const request = requests[0];
        allocatedResourceCode = request.resource_code;

        // Idempotency check 1: verify not already fully allocated
        if (request.status === 'ALLOCATED') {
            await centralConn.rollback();
            return res.status(400).json({ 
                success: false, 
                message: `Request #${requestId} is already fully allocated.` 
            });
        }

        // Idempotency check 2: verify no existing allocation record in allocations table
        const [existingAllocs] = await centralConn.query(
            'SELECT id FROM allocations WHERE request_id = ?',
            [requestId]
        );
        if (existingAllocs.length > 0) {
            await centralConn.rollback();
            return res.status(400).json({
                success: false,
                message: `Request #${requestId} already has an existing allocation record (#${existingAllocs[0].id}).`
            });
        }

        const neededQuantity = request.requested_quantity - request.allocated_quantity;
        if (neededQuantity <= 0) {
            await centralConn.rollback();
            return res.status(400).json({ success: false, message: 'No remaining quantity to allocate.' });
        }
        allocatedAmount = neededQuantity;

        // 3. Connect to selected Warehouse Database Node
        const warehousePool = getWarehousePool(warehouseCode);
        whConn = await warehousePool.getConnection();

        // 4. Begin Transaction on Warehouse Database Node & lock stock row (SELECT ... FOR UPDATE)
        await whConn.beginTransaction();

        const [stockRows] = await whConn.query(
            'SELECT available_quantity FROM inventory WHERE warehouse_code = ? AND resource_code = ? FOR UPDATE',
            [warehouseCode, request.resource_code]
        );

        if (stockRows.length === 0) {
            await whConn.rollback();
            await centralConn.rollback();
            return res.status(404).json({
                success: false,
                message: `Resource '${request.resource_name}' (${request.resource_code}) not found in Warehouse ${warehouseCode}.`
            });
        }

        const available = Number(stockRows[0].available_quantity);

        // 5. Stock Validation: Check sufficient stock; if insufficient, safely ROLLBACK
        if (available < neededQuantity) {
            await whConn.rollback();
            await centralConn.rollback();
            return res.status(400).json({
                success: false,
                message: `Insufficient stock in ${WAREHOUSE_NAMES[warehouseCode] || warehouseCode}. Available: ${available} ${request.unit}, Required: ${neededQuantity} ${request.unit}. Transaction safely rolled back.`,
                available,
                needed: neededQuantity
            });
        }

        // 6. Deduct allocated stock on warehouse node and COMMIT warehouse transaction
        await whConn.query(
            'UPDATE inventory SET available_quantity = available_quantity - ? WHERE warehouse_code = ? AND resource_code = ?',
            [neededQuantity, warehouseCode, request.resource_code]
        );

        await whConn.commit();
        warehouseCommitted = true;
        whConn.release();
        whConn = null;

        // 7. Central Transaction: Record allocation and mark request as ALLOCATED
        generatedTxId = uuidv4();

        // Fault injection hook strictly active only during automated test runs
        if (process.env.NODE_ENV === 'test' && req.headers && req.headers['x-simulate-central-failure'] === 'true') {
            throw new Error('SIMULATED_CENTRAL_FAILURE_FOR_TESTING');
        }

        await centralConn.query(
            `INSERT INTO distributed_tx_log (tx_id, request_id, resource_code, total_requested, total_allocated, phase, start_time, end_time) 
             VALUES (?, ?, ?, ?, ?, 'COMMITTED', NOW(), NOW())`,
            [generatedTxId, requestId, request.resource_code, request.requested_quantity, neededQuantity]
        );

        const [allocResult] = await centralConn.query(
            `INSERT INTO allocations (tx_id, request_id, warehouse_code, resource_code, allocated_quantity, allocated_at) 
             VALUES (?, ?, ?, ?, ?, NOW())`,
            [generatedTxId, requestId, warehouseCode, request.resource_code, neededQuantity]
        );

        await centralConn.query(
            `UPDATE resource_requests 
             SET allocated_quantity = allocated_quantity + ?, status = 'ALLOCATED', updated_at = NOW() 
             WHERE id = ?`,
            [neededQuantity, requestId]
        );

        // 8. Commit Central Coordinator Transaction
        await centralConn.commit();
        centralConn.release();
        centralConn = null;

        return res.json({
            success: true,
            message: `Successfully allocated ${neededQuantity} ${request.unit} of ${request.resource_name} from ${WAREHOUSE_NAMES[warehouseCode] || warehouseCode} to ${request.centre_name}.`,
            allocation: {
                id: allocResult.insertId,
                txId: generatedTxId,
                requestId,
                warehouseCode,
                warehouseName: WAREHOUSE_NAMES[warehouseCode],
                resourceCode: request.resource_code,
                resourceName: request.resource_name,
                allocatedQuantity: neededQuantity,
                unit: request.unit,
                destinationCamp: request.centre_name,
                status: 'ALLOCATED',
                allocatedAt: new Date()
            }
        });

    } catch (err) {
        console.error('Allocation error encountered:', err);

        // Safe cleanup of uncommitted transactions
        if (whConn) {
            try { await whConn.rollback(); } catch (rErr) {}
        }
        if (centralConn) {
            try { await centralConn.rollback(); } catch (rErr) {}
        }

        // Partial-Failure Compensation:
        // If warehouse stock deduction was committed but central transaction failed,
        // execute an automated compensating transaction on the warehouse to restore stock!
        if (warehouseCommitted && targetWarehouseCode && allocatedResourceCode && allocatedAmount > 0) {
            console.warn(`[COMPENSATION TRIGGERED] Restoring ${allocatedAmount} units of ${allocatedResourceCode} to Warehouse ${targetWarehouseCode}...`);
            let restored = false;
            try {
                const compPool = getWarehousePool(targetWarehouseCode);
                const compConn = await compPool.getConnection();
                try {
                    await compConn.beginTransaction();
                    await compConn.query(
                        'UPDATE inventory SET available_quantity = available_quantity + ? WHERE warehouse_code = ? AND resource_code = ?',
                        [allocatedAmount, targetWarehouseCode, allocatedResourceCode]
                    );
                    await compConn.commit();
                    restored = true;
                    console.log(`[COMPENSATION SUCCESS] Successfully restored ${allocatedAmount} units of ${allocatedResourceCode} to Warehouse ${targetWarehouseCode}.`);
                } catch (cErr) {
                    await compConn.rollback();
                    console.error('[COMPENSATION FAILED] Warehouse stock restoration failed:', cErr);
                } finally {
                    compConn.release();
                }
            } catch (poolErr) {
                console.error('[COMPENSATION POOL ERROR]', poolErr);
            }

            // Log the failure in central tx log for auditability
            try {
                await centralPool.query(
                    `INSERT INTO distributed_tx_log (tx_id, request_id, resource_code, total_requested, total_allocated, phase, failure_reason, start_time, end_time)
                     VALUES (?, ?, ?, ?, 0, 'FAILED', ?, NOW(), NOW())`,
                    [generatedTxId || uuidv4(), currentRequestId || 0, allocatedResourceCode, allocatedAmount, `Central transaction failed: ${err.message}. Automated compensation: ${restored ? 'RESTORED' : 'PENDING_MANUAL_RECONCILIATION'}`]
                );
            } catch (logErr) {}

            return res.status(500).json({
                success: false,
                message: `Allocation failed during central record update: ${err.message}. ${restored ? 'Warehouse inventory has been safely restored via automatic compensation.' : 'Stock restoration pending manual reconciliation.'}`,
                compensated: restored
            });
        }

        return res.status(500).json({ success: false, message: 'Database error during allocation: ' + err.message });
    } finally {
        if (whConn) {
            try { whConn.release(); } catch (e) {}
        }
        if (centralConn) {
            try { centralConn.release(); } catch (e) {}
        }
    }
}

/**
 * Get Completed Allocations
 */
async function getAllocations(req, res) {
    try {
        const [rows] = await centralPool.query(
            `SELECT a.*, r.priority, rc.centre_name, rc.district, c.resource_name, c.unit 
             FROM allocations a
             JOIN resource_requests r ON a.request_id = r.id
             JOIN relief_centres rc ON r.relief_centre_id = rc.id
             JOIN resource_catalog c ON a.resource_code = c.resource_code
             ORDER BY a.allocated_at DESC 
             LIMIT 100`
        );

        return res.json({ success: true, allocations: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

module.exports = {
    getWarehouseStockForResource,
    allocateResource,
    getAllocations,
    // Aliases for compatibility
    triggerAllocation: allocateResource
};
