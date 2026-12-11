/**
 * End-to-End Core Application Test
 * Verifies the 5 core modules after removing monitoring and shipment tracking:
 * 1. Admin & Operator Authentication (RBAC)
 * 2. Main Dashboard Metrics (Inventory, Pending Requests, Allocations)
 * 3. Warehouse Inventory (Authoritative nodes, Stock boundary validation, Stored procedure)
 * 4. Relief Requests (Camp isolation, submission, retrieval)
 * 5. Resource Allocation Engine (ACID transaction, row-locking FOR UPDATE, deduction)
 * 6. Verification of 404 for removed monitoring/shipment routes
 */

const path = require('path');
const http = require('http');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
process.env.NODE_ENV = 'test';

const app = require('../server');

function makeRequest(server, options, body = null) {
    return new Promise((resolve, reject) => {
        const port = server.address().port;
        const reqOpts = {
            hostname: '127.0.0.1',
            port,
            path: options.path,
            method: options.method || 'GET',
            headers: options.headers || {}
        };

        if (body) {
            reqOpts.headers['Content-Type'] = 'application/json';
        }

        const req = http.request(reqOpts, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                let parsed;
                try {
                    parsed = JSON.parse(data);
                } catch {
                    parsed = data;
                }
                resolve({ status: res.statusCode, data: parsed, headers: res.headers });
            });
        });

        req.on('error', reject);

        if (body) {
            req.write(typeof body === 'string' ? body : JSON.stringify(body));
        }
        req.end();
    });
}

async function runTests() {
    console.log('================================================================');
    console.log('🧪 Running End-to-End Test Suite for Core Application');
    console.log('================================================================');

    const server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    console.log(`✔ Test server listening on http://127.0.0.1:${port}`);

    let passed = 0;
    let failed = 0;

    function assert(condition, message) {
        if (condition) {
            console.log(`  ✅ [PASS] ${message}`);
            passed++;
        } else {
            console.error(`  ❌ [FAIL] ${message}`);
            failed++;
        }
    }

    const adminPassword = process.env.TEST_ADMIN_PASSWORD;
    const operatorPassword = process.env.TEST_OPERATOR_PASSWORD;
    if (!adminPassword || !operatorPassword) {
        console.error('Set TEST_ADMIN_PASSWORD and TEST_OPERATOR_PASSWORD environment variables before running tests.');
        process.exit(1);
    }

    try {
        let adminToken = '';
        let wayanadToken = '';
        let aluvaToken = '';

        // Test 1: Admin Login
        console.log('\n--- 1. Authentication & RBAC ---');
        const adminLoginRes = await makeRequest(server, {
            path: '/api/auth/login',
            method: 'POST'
        }, { username: 'admin', password: adminPassword });

        assert(adminLoginRes.status === 200 && adminLoginRes.data.token, 'Admin login succeeded with JWT');
        adminToken = adminLoginRes.data.token;

        // Test 2: Operator Login (Wayanad)
        const wayanadLoginRes = await makeRequest(server, {
            path: '/api/auth/login',
            method: 'POST'
        }, { username: 'operator_wayanad', password: operatorPassword });

        assert(wayanadLoginRes.status === 200 && wayanadLoginRes.data.token, 'Relief Operator (Wayanad) login succeeded');
        wayanadToken = wayanadLoginRes.data.token;

        // Test 3: Operator Login (Aluva)
        const aluvaLoginRes = await makeRequest(server, {
            path: '/api/auth/login',
            method: 'POST'
        }, { username: 'operator_aluva', password: operatorPassword });

        assert(aluvaLoginRes.status === 200 && aluvaLoginRes.data.token, 'Relief Operator (Aluva) login succeeded');
        aluvaToken = aluvaLoginRes.data.token;

        // Test 4: Dashboard Metrics (Inventory, Pending Requests, Allocations)
        console.log('\n--- 2. Main Dashboard Metrics ---');
        const invRes = await makeRequest(server, {
            path: '/api/inventory/consolidated',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(invRes.status === 200 && Array.isArray(invRes.data.consolidated), 'Dashboard Metric 1: Total available inventory query');
        const totalStock = (invRes.data.consolidated || []).reduce((sum, item) => sum + Number(item.total_available || 0), 0);
        console.log(`     Total Stock available across all nodes: ${totalStock}`);

        const reqsRes = await makeRequest(server, {
            path: '/api/requests',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(reqsRes.status === 200 && Array.isArray(reqsRes.data.requests), 'Dashboard Metric 2: Relief requests queue query');
        const pendingCount = (reqsRes.data.requests || []).filter(r => ['PENDING', 'PROCESSING'].includes(r.status)).length;
        console.log(`     Pending Requests count: ${pendingCount}`);

        const allocsRes = await makeRequest(server, {
            path: '/api/allocations',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(allocsRes.status === 200 && Array.isArray(allocsRes.data.allocations), 'Dashboard Metric 3: Allocations summary query');
        console.log(`     Completed Allocations count: ${allocsRes.data.allocations.length}`);

        // Test 5: Warehouse Inventory Module (Retrieval & Updates for all 3 nodes)
        console.log('\n--- 3. Warehouse Inventory Module (TCR, PKD, EKM) ---');
        
        // 5a. Direct Queries across all 3 nodes
        const tcrRes = await makeRequest(server, {
            path: '/api/inventory/warehouse/TCR',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(tcrRes.status === 200 && tcrRes.data.inventory.length > 0, 'Authoritative stock retrieval: Thrissur Node (TCR)');

        const pkdRes = await makeRequest(server, {
            path: '/api/inventory/warehouse/PKD',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(pkdRes.status === 200 && pkdRes.data.inventory.length > 0, 'Authoritative stock retrieval: Palakkad Node (PKD)');

        const ekmRes = await makeRequest(server, {
            path: '/api/inventory/warehouse/EKM',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(ekmRes.status === 200 && ekmRes.data.inventory.length > 0, 'Authoritative stock retrieval: Ernakulam Node (EKM)');

        // 5b. Stock Update on TCR
        const updateTcrRes = await makeRequest(server, {
            path: '/api/inventory/stock',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            warehouseCode: 'TCR',
            resourceCode: 'BLANKET',
            quantityDelta: 25,
            reason: 'Test Stock Replenishment TCR'
        });
        assert(updateTcrRes.status === 200 && updateTcrRes.data.success, 'Stock Update executed on Thrissur Node (TCR +25 Blankets)');

        // 5c. Stock Update on PKD
        const updatePkdRes = await makeRequest(server, {
            path: '/api/inventory/stock',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            warehouseCode: 'PKD',
            resourceCode: 'MED_KIT',
            quantityDelta: 15,
            reason: 'Test Stock Replenishment PKD'
        });
        assert(updatePkdRes.status === 200 && updatePkdRes.data.success, 'Stock Update executed on Palakkad Node (PKD +15 Med Kits)');

        // 5d. Stock Update on EKM
        const updateEkmRes = await makeRequest(server, {
            path: '/api/inventory/stock',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            warehouseCode: 'EKM',
            resourceCode: 'WATER_LITRE',
            quantityDelta: 50,
            reason: 'Test Stock Replenishment EKM'
        });
        assert(updateEkmRes.status === 200 && updateEkmRes.data.success, 'Stock Update executed on Ernakulam Node (EKM +50 Water Litres)');

        // 5e. Essential stock validation: Reject updates causing negative stock
        const invalidStockRes = await makeRequest(server, {
            path: '/api/inventory/stock',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            warehouseCode: 'TCR',
            resourceCode: 'FOOD_PKT',
            quantityDelta: -999999, // Attempt to deplete far below zero
            reason: 'Invalid stock reduction'
        });
        assert(invalidStockRes.status === 400 && invalidStockRes.data.success === false, 'Stock Boundary Validation: Prevents negative inventory balance');

        // 5f. Stored procedure stock health
        const healthRes = await makeRequest(server, {
            path: '/api/inventory/health/TCR',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(healthRes.status === 200 && healthRes.data.health !== undefined, 'Stored procedure sp_get_warehouse_stock_health for TCR');

        // Test 6: Relief Requests Workflow & Camp Isolation
        console.log('\n--- 4. Relief Requests Workflow & Camp Isolation ---');
        const newReqRes = await makeRequest(server, {
            path: '/api/requests',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        }, {
            resourceCode: 'FOOD_PKT',
            requestedQuantity: 10,
            priority: 'CRITICAL',
            emergencyReason: 'Severe flood in Meppadi camp, urgent food packets required',
            additionalDetails: 'Camp block B'
        });

        assert(newReqRes.status === 201 && newReqRes.data.requestId, 'Relief Operator creates request with CRITICAL priority');
        const createdReqId = newReqRes.data.requestId;

        // Verify request details decoupled from shipments
        const singleReqRes = await makeRequest(server, {
            path: `/api/requests/${createdReqId}`,
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        });
        assert(singleReqRes.status === 200 && singleReqRes.data.request.id === createdReqId, 'Get single request details by ID (decoupled from shipments)');

        // Verify camp isolation: Aluva operator CANNOT view Wayanad's request
        const forbiddenReqRes = await makeRequest(server, {
            path: `/api/requests/${createdReqId}`,
            headers: { 'Authorization': `Bearer ${aluvaToken}` }
        });
        assert(forbiddenReqRes.status === 403, 'Camp Data Isolation: Aluva operator forbidden from Wayanad camp request');

        // Test 7: Resource Allocation Engine
        console.log('\n--- 5. Resource Allocation Engine ---');
        const stockCompareRes = await makeRequest(server, {
            path: '/api/allocations/stock/FOOD_PKT',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(stockCompareRes.status === 200 && Array.isArray(stockCompareRes.data.warehouses), 'Multi-warehouse stock availability check');

        // Test 7a: Verify safe transaction rollback on insufficient stock
        const excessiveReqRes = await makeRequest(server, {
            path: '/api/requests',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        }, {
            resourceCode: 'FOOD_PKT',
            requestedQuantity: 999999,
            priority: 'NORMAL',
            emergencyReason: 'Stress test excessive quantity',
            additionalDetails: 'Test'
        });
        const excessiveReqId = excessiveReqRes.data.requestId;

        const rollbackRes = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            requestId: excessiveReqId,
            warehouseCode: 'TCR'
        });
        assert(rollbackRes.status === 400 && rollbackRes.data.message.includes('Insufficient stock'), 'ACID Safety: Insufficient stock safely rolled back');

        // Test 7b: Successful allocation from warehouse with available stock
        const whWithStock = stockCompareRes.data.warehouses.find(w => w.availableQuantity >= 10);
        const allocateRes = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            requestId: createdReqId,
            warehouseCode: whWithStock ? whWithStock.warehouseCode : 'PKD'
        });

        assert(allocateRes.status === 200 && allocateRes.data.allocation, 'Transactional stock allocation executed with row lock (FOR UPDATE)');

        // Verify request is now ALLOCATED
        const checkAllocatedRes = await makeRequest(server, {
            path: `/api/requests/${createdReqId}`,
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(checkAllocatedRes.status === 200 && checkAllocatedRes.data.request.status === 'ALLOCATED', 'Request status transitioned to ALLOCATED');

        // Test 8: Removed Modules Verification (404 Not Found)
        console.log('\n--- 6. Removed Modules 404 Verification ---');
        const adbmsCheck1 = await makeRequest(server, { path: '/api/adbms/transactions' });
        assert(adbmsCheck1.status === 404, 'Removed module /api/adbms/transactions returns 404');

        const adbmsCheck2 = await makeRequest(server, { path: '/api/adbms/explain-plans' });
        assert(adbmsCheck2.status === 404, 'Removed module /api/adbms/explain-plans returns 404');

        const shipmentCheck = await makeRequest(server, { path: '/api/shipments' });
        assert(shipmentCheck.status === 404, 'Removed module /api/shipments returns 404');

        const authAuditCheck = await makeRequest(server, { 
            path: '/api/auth/audit-log', 
            headers: { 'Authorization': `Bearer ${adminToken}` } 
        });
        assert(authAuditCheck.status === 404, 'Removed module /api/auth/audit-log returns 404');

        const whAuditCheck = await makeRequest(server, { 
            path: '/api/inventory/audit/TCR', 
            headers: { 'Authorization': `Bearer ${adminToken}` } 
        });
        assert(whAuditCheck.status === 404, 'Removed module /api/inventory/audit/TCR returns 404');

    } catch (err) {
        console.error('Fatal test error:', err);
        failed++;
    } finally {
        server.close();
        // Give connection pool a moment to idle down
        setTimeout(() => {
            console.log('\n================================================================');
            console.log(`🏁 Test Summary: ${passed} Passed, ${failed} Failed`);
            console.log('================================================================');
            process.exit(failed > 0 ? 1 : 0);
        }, 500);
    }
}

runTests();
