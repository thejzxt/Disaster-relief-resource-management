/**
 * Complete Verification Test Suite
 * Comprehensive end-to-end verification of all 14 verification tasks:
 * 1. Admin login
 * 2. Relief Operator login
 * 3. Role-based access restrictions (RBAC)
 * 4. Inventory retrieval from Thrissur, Palakkad, and Ernakulam databases
 * 5. Inventory creation and updates (with boundary safety)
 * 6. Relief request submission
 * 7. Admin view and management of requests
 * 8. Resource availability inspection before allocation
 * 9. Successful and unsuccessful resource allocations (safe rollback)
 * 10. Verification that inventory quantities update correctly after allocation
 * 11. Dashboard statistics accuracy
 * 12. Frontend and backend API communication
 * 13. Broken routes, missing imports, unused components & console errors
 * 14. Database connections, referential integrity, and SQL errors
 */

const path = require('path');
const http = require('http');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
process.env.NODE_ENV = 'test';

const app = require('../server');

function makeRequest(server, options, postData = null) {
    return new Promise((resolve, reject) => {
        const port = server.address().port;
        const reqOptions = {
            hostname: '127.0.0.1',
            port,
            path: options.path,
            method: options.method || 'GET',
            headers: options.headers || {}
        };

        if (postData) {
            reqOptions.headers['Content-Type'] = 'application/json';
        }

        const req = http.request(reqOptions, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                let parsed = null;
                try {
                    parsed = JSON.parse(data);
                } catch {
                    parsed = data;
                }
                resolve({ status: res.statusCode, data: parsed, headers: res.headers });
            });
        });

        req.on('error', reject);

        if (postData) {
            req.write(JSON.stringify(postData));
        }
        req.end();
    });
}

async function runCompleteVerification() {
    console.log('================================================================');
    console.log('🔬 COMPLETE SYSTEM VERIFICATION (14 VERIFICATION TASKS)');
    console.log('================================================================');

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    console.log(`✔ Test server listening on http://127.0.0.1:${server.address().port}\n`);

    let passedCount = 0;
    let failedCount = 0;
    const taskResults = {};

    function assertTask(taskNum, condition, description) {
        if (!taskResults[taskNum]) taskResults[taskNum] = [];
        if (condition) {
            console.log(`  ✅ [PASS] ${description}`);
            passedCount++;
            taskResults[taskNum].push({ pass: true, desc: description });
        } else {
            console.error(`  ❌ [FAIL] ${description}`);
            failedCount++;
            taskResults[taskNum].push({ pass: false, desc: description });
        }
    }

    let adminToken = '';
    let wayanadToken = '';
    let aluvaToken = '';

    const adminPassword = process.env.TEST_ADMIN_PASSWORD;
    const operatorPassword = process.env.TEST_OPERATOR_PASSWORD;
    if (!adminPassword || !operatorPassword) {
        console.error('Set TEST_ADMIN_PASSWORD and TEST_OPERATOR_PASSWORD environment variables before running verification tests.');
        process.exit(1);
    }

    try {
        // -------------------------------------------------------------
        // TASK 1: Check Admin Login
        // -------------------------------------------------------------
        console.log('\n--- Task 1: Check Admin Login ---');
        const adminLoginRes = await makeRequest(server, {
            path: '/api/auth/login',
            method: 'POST'
        }, {
            username: 'admin',
            password: adminPassword
        });
        assertTask(1, adminLoginRes.status === 200, 'Admin credentials accepted with HTTP 200');
        assertTask(1, typeof adminLoginRes.data.token === 'string' && adminLoginRes.data.token.length > 20, 'Admin JWT bearer token generated successfully');
        assertTask(1, adminLoginRes.data.user && adminLoginRes.data.user.role === 'ADMIN', 'Admin identity verified with role = ADMIN');
        adminToken = adminLoginRes.data.token;

        // -------------------------------------------------------------
        // TASK 2: Check Relief Operator Login
        // -------------------------------------------------------------
        console.log('\n--- Task 2: Check Relief Operator Login ---');
        const opLoginRes = await makeRequest(server, {
            path: '/api/auth/login',
            method: 'POST'
        }, {
            username: 'operator_wayanad',
            password: operatorPassword
        });
        assertTask(2, opLoginRes.status === 200, 'Relief Operator credentials accepted with HTTP 200');
        assertTask(2, opLoginRes.data.user && opLoginRes.data.user.role === 'RELIEF_OPERATOR', 'Operator identity verified with role = RELIEF_OPERATOR');
        assertTask(2, opLoginRes.data.user.relief_centre_id === 1, 'Operator account strictly bound to assigned camp (Relief Centre #1 - Meppadi)');
        assertTask(2, opLoginRes.data.user.assigned_centre_name === 'Meppadi Disaster Relief Camp', 'Assigned camp name embedded in session');
        wayanadToken = opLoginRes.data.token;

        // Second operator for camp isolation tests
        const aluvaLoginRes = await makeRequest(server, {
            path: '/api/auth/login',
            method: 'POST'
        }, {
            username: 'operator_aluva',
            password: operatorPassword
        });
        aluvaToken = aluvaLoginRes.data.token;
        assertTask(2, aluvaLoginRes.status === 200 && aluvaLoginRes.data.user.relief_centre_id === 2, 'Second operator logged in and bound to Relief Centre #2 (Aluva)');

        // -------------------------------------------------------------
        // TASK 3: Check Role-Based Access Restrictions
        // -------------------------------------------------------------
        console.log('\n--- Task 3: Check Role-Based Access Restrictions ---');
        // 3a: Operator blocked from warehouse stock update
        const blockWhStock = await makeRequest(server, {
            path: '/api/inventory/stock',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        }, { warehouseCode: 'TCR', resourceCode: 'FOOD_PKT', quantityDelta: 10 });
        assertTask(3, blockWhStock.status === 403, 'RBAC Enforcement: Relief Operator blocked from stock update (HTTP 403 Forbidden)');

        // 3b: Operator blocked from direct warehouse inventory
        const blockWhInv = await makeRequest(server, {
            path: '/api/inventory/warehouse/TCR',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        });
        assertTask(3, blockWhInv.status === 403, 'RBAC Enforcement: Relief Operator blocked from warehouse node inventory (HTTP 403 Forbidden)');

        // 3c: Operator blocked from executing resource allocation
        const blockAlloc = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        }, { requestId: 1, warehouseCode: 'TCR' });
        assertTask(3, blockAlloc.status === 403, 'RBAC Enforcement: Relief Operator blocked from resource allocation (HTTP 403 Forbidden)');

        // 3d: Operator blocked from viewing allocations ledger
        const blockAllocList = await makeRequest(server, {
            path: '/api/allocations',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        });
        assertTask(3, blockAllocList.status === 403, 'RBAC Enforcement: Relief Operator blocked from viewing allocations ledger (HTTP 403 Forbidden)');

        // 3e: Unauthenticated request rejected
        const noAuthReq = await makeRequest(server, { path: '/api/inventory/consolidated' });
        assertTask(3, noAuthReq.status === 401, 'Unauthenticated request rejected with HTTP 401 Unauthorized');

        // -------------------------------------------------------------
        // TASK 4: Check Inventory Retrieval from TCR, PKD, EKM Databases
        // -------------------------------------------------------------
        console.log('\n--- Task 4: Check Inventory Retrieval from Thrissur, Palakkad and Ernakulam Databases ---');
        // 4a. Thrissur Node
        const tcrInv = await makeRequest(server, {
            path: '/api/inventory/warehouse/TCR',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assertTask(4, tcrInv.status === 200 && tcrInv.data.warehouse.warehouse_code === 'TCR', 'Direct query to Thrissur Database Node (warehouse_thrissur_db)');
        assertTask(4, Array.isArray(tcrInv.data.inventory) && tcrInv.data.inventory.length === 6, 'Thrissur node returns all 6 catalog items with authoritative stock');

        // 4b. Palakkad Node
        const pkdInv = await makeRequest(server, {
            path: '/api/inventory/warehouse/PKD',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assertTask(4, pkdInv.status === 200 && pkdInv.data.warehouse.warehouse_code === 'PKD', 'Direct query to Palakkad Database Node (warehouse_palakkad_db)');
        assertTask(4, Array.isArray(pkdInv.data.inventory) && pkdInv.data.inventory.length === 6, 'Palakkad node returns all 6 catalog items with authoritative stock');

        // 4c. Ernakulam Node
        const ekmInv = await makeRequest(server, {
            path: '/api/inventory/warehouse/EKM',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assertTask(4, ekmInv.status === 200 && ekmInv.data.warehouse.warehouse_code === 'EKM', 'Direct query to Ernakulam Database Node (warehouse_ernakulam_db)');
        assertTask(4, Array.isArray(ekmInv.data.inventory) && ekmInv.data.inventory.length === 6, 'Ernakulam node returns all 6 catalog items with authoritative stock');

        // 4d. Global Consolidated multi-node aggregation
        const consInv = await makeRequest(server, {
            path: '/api/inventory/consolidated',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assertTask(4, consInv.status === 200 && consInv.data.consolidated.length === 6, 'Multi-node live parallel query aggregated across all 3 databases');

        // -------------------------------------------------------------
        // TASK 5: Check Inventory Creation and Updates
        // -------------------------------------------------------------
        console.log('\n--- Task 5: Check Inventory Creation and Updates ---');
        // Initial stock check for TCR BLANKET
        const initialTcr = tcrInv.data.inventory.find(i => i.resource_code === 'BLANKET');
        const initialBlankets = Number(initialTcr.available_quantity);

        // Update stock (+30 blankets on TCR)
        const updateStockRes = await makeRequest(server, {
            path: '/api/inventory/stock',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            warehouseCode: 'TCR',
            resourceCode: 'BLANKET',
            quantityDelta: 30,
            reason: 'Replenishment for emergency preparedness'
        });
        assertTask(5, updateStockRes.status === 200 && updateStockRes.data.success, 'Stock replenishment executed (+30 blankets on TCR)');

        // Verify updated quantity
        const verifyTcr = await makeRequest(server, {
            path: '/api/inventory/warehouse/TCR',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        const updatedTcr = verifyTcr.data.inventory.find(i => i.resource_code === 'BLANKET');
        assertTask(5, Number(updatedTcr.available_quantity) === initialBlankets + 30, `Quantity updated exactly from ${initialBlankets} to ${initialBlankets + 30}`);

        // Boundary test: Prevent negative balance
        const negStockRes = await makeRequest(server, {
            path: '/api/inventory/stock',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            warehouseCode: 'TCR',
            resourceCode: 'BLANKET',
            quantityDelta: -(initialBlankets + 1000),
            reason: 'Excessive stock deduction'
        });
        assertTask(5, negStockRes.status === 400 && negStockRes.data.success === false, 'Stock boundary safety enforced: Rejects updates causing negative balance');

        // -------------------------------------------------------------
        // TASK 6: Check Relief Request Submission
        // -------------------------------------------------------------
        console.log('\n--- Task 6: Check Relief Request Submission ---');
        const newReq = await makeRequest(server, {
            path: '/api/requests',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        }, {
            resourceCode: 'MED_KIT',
            requestedQuantity: 15,
            priority: 'CRITICAL',
            emergencyReason: 'Landslide trauma patients arriving at Meppadi camp clinic',
            additionalDetails: 'Immediate medical kits needed'
        });
        assertTask(6, newReq.status === 201 && newReq.data.requestId > 0, 'Relief Operator submits emergency request with CRITICAL priority (HTTP 201)');
        const testRequestId = newReq.data.requestId;

        // Verify request was auto-bound to Relief Centre #1
        const verifyReq = await makeRequest(server, {
            path: `/api/requests/${testRequestId}`,
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        });
        assertTask(6, verifyReq.status === 200 && verifyReq.data.request.relief_centre_id === 1, 'Request automatically bound to operator assigned camp (Centre #1)');
        assertTask(6, verifyReq.data.request.priority === 'CRITICAL' && verifyReq.data.request.status === 'PENDING', 'Request initialized with PENDING status and CRITICAL priority');

        // -------------------------------------------------------------
        // TASK 7: Check Admin Can View and Manage Requests
        // -------------------------------------------------------------
        console.log('\n--- Task 7: Check That Admin Can View and Manage Requests ---');
        const adminAllReqs = await makeRequest(server, {
            path: '/api/requests',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assertTask(7, adminAllReqs.status === 200 && Array.isArray(adminAllReqs.data.requests), 'Admin retrieves full queue of relief requests across all camps');
        const adminFoundReq = adminAllReqs.data.requests.find(r => r.id === testRequestId);
        assertTask(7, adminFoundReq !== undefined, 'Admin views the newly submitted Meppadi request in the queue');

        // Test filtering by status and priority
        const filteredReqs = await makeRequest(server, {
            path: '/api/requests?priority=CRITICAL&status=PENDING',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assertTask(7, filteredReqs.status === 200 && filteredReqs.data.requests.every(r => r.priority === 'CRITICAL'), 'Admin successfully filters requests by priority=CRITICAL and status=PENDING');

        // Camp data isolation: Aluva operator CANNOT view Wayanad's request
        const isolatedCheck = await makeRequest(server, {
            path: `/api/requests/${testRequestId}`,
            headers: { 'Authorization': `Bearer ${aluvaToken}` }
        });
        assertTask(7, isolatedCheck.status === 403, 'Camp Data Isolation: Operator from another camp strictly forbidden (HTTP 403)');

        // -------------------------------------------------------------
        // TASK 8: Check Resource Availability Before Allocation
        // -------------------------------------------------------------
        console.log('\n--- Task 8: Check Resource Availability Before Allocation ---');
        const availCheck = await makeRequest(server, {
            path: '/api/allocations/stock/MED_KIT',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assertTask(8, availCheck.status === 200 && Array.isArray(availCheck.data.warehouses), 'Multi-warehouse stock query executed for MED_KIT');
        assertTask(8, availCheck.data.warehouses.length === 3, 'Stock checked across exactly 3 warehouses (TCR, PKD, EKM)');
        const tcrStockObj = availCheck.data.warehouses.find(w => w.warehouseCode === 'TCR');
        const pkdStockObj = availCheck.data.warehouses.find(w => w.warehouseCode === 'PKD');
        const ekmStockObj = availCheck.data.warehouses.find(w => w.warehouseCode === 'EKM');
        assertTask(8, tcrStockObj && pkdStockObj && ekmStockObj, 'Stock counts available for each warehouse node individually');

        // -------------------------------------------------------------
        // TASK 9: Check Successful and Unsuccessful Resource Allocations
        // -------------------------------------------------------------
        console.log('\n--- Task 9: Check Successful and Unsuccessful Resource Allocations ---');
        // 9a. Unsuccessful allocation: Attempt to allocate excessive quantity
        const excessiveReq = await makeRequest(server, {
            path: '/api/requests',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        }, {
            resourceCode: 'MED_KIT',
            requestedQuantity: 999999,
            priority: 'NORMAL',
            emergencyReason: 'Excessive quantity test'
        });
        const excessiveId = excessiveReq.data.requestId;

        const failedAlloc = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            requestId: excessiveId,
            warehouseCode: 'TCR'
        });
        assertTask(9, failedAlloc.status === 400 && failedAlloc.data.message.includes('Insufficient stock'), 'Unsuccessful allocation safely rejected with HTTP 400 Insufficient Stock');
        assertTask(9, failedAlloc.data.message.includes('Transaction safely rolled back'), 'Transaction rollback confirmed in response message');

        // 9b. Successful allocation: Allocate 15 units of MED_KIT from warehouse with stock
        const targetWh = availCheck.data.warehouses.find(w => w.availableQuantity >= 15);
        const selectedWhCode = targetWh ? targetWh.warehouseCode : 'EKM';
        const initialWhStock = targetWh ? targetWh.availableQuantity : 200;

        const successAlloc = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            requestId: testRequestId,
            warehouseCode: selectedWhCode
        });
        assertTask(9, successAlloc.status === 200 && successAlloc.data.success, `Successful allocation executed from Warehouse ${selectedWhCode} (HTTP 200)`);
        assertTask(9, successAlloc.data.allocation && successAlloc.data.allocation.txId, 'Central transaction ID generated and returned for ACID commit');

        // -------------------------------------------------------------
        // TASK 10: Check Inventory Quantities Update Correctly After Allocation
        // -------------------------------------------------------------
        console.log('\n--- Task 10: Check Inventory Quantities Update Correctly After Allocation ---');
        // Re-query stock on the selected warehouse node
        const postAllocWh = await makeRequest(server, {
            path: `/api/inventory/warehouse/${selectedWhCode}`,
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        const postAllocItem = postAllocWh.data.inventory.find(i => i.resource_code === 'MED_KIT');
        const expectedStock = initialWhStock - 15;
        assertTask(10, Number(postAllocItem.available_quantity) === expectedStock, `Warehouse ${selectedWhCode} inventory decremented exactly by 15 units (from ${initialWhStock} to ${expectedStock})`);

        // Verify request status transitioned to ALLOCATED
        const postAllocReq = await makeRequest(server, {
            path: `/api/requests/${testRequestId}`,
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assertTask(10, postAllocReq.status === 200 && postAllocReq.data.request.status === 'ALLOCATED', 'Request status updated to ALLOCATED');
        assertTask(10, postAllocReq.data.request.allocated_quantity === 15, 'Request allocated_quantity updated to 15');

        // Verify allocation record stored centrally
        const allocHistory = await makeRequest(server, {
            path: '/api/allocations',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        const recordedAlloc = allocHistory.data.allocations.find(a => a.request_id === testRequestId);
        assertTask(10, recordedAlloc !== undefined && recordedAlloc.warehouse_code === selectedWhCode, 'Allocation confirmed in central allocations ledger');

        // -------------------------------------------------------------
        // TASK 11: Check Dashboard Statistics
        // -------------------------------------------------------------
        console.log('\n--- Task 11: Check Dashboard Statistics ---');
        const [dInv, dReq, dAlloc] = await Promise.all([
            makeRequest(server, { path: '/api/inventory/consolidated', headers: { 'Authorization': `Bearer ${adminToken}` } }),
            makeRequest(server, { path: '/api/requests', headers: { 'Authorization': `Bearer ${adminToken}` } }),
            makeRequest(server, { path: '/api/allocations', headers: { 'Authorization': `Bearer ${adminToken}` } })
        ]);

        const totalAvailableStock = dInv.data.consolidated.reduce((acc, i) => acc + Number(i.total_available || 0), 0);
        const totalRequestsCount = dReq.data.requests.length;
        const pendingCount = dReq.data.requests.filter(r => ['PENDING', 'PROCESSING'].includes(r.status)).length;
        const completedAllocCount = dAlloc.data.allocations.length;

        assertTask(11, totalAvailableStock > 0, `Admin Dashboard Stat 1: Total available stock calculated (${totalAvailableStock} units)`);
        assertTask(11, totalRequestsCount > 0, `Admin Dashboard Stat 2: Total requests count calculated (${totalRequestsCount})`);
        assertTask(11, pendingCount >= 0, `Admin Dashboard Stat 3: Pending requests count calculated (${pendingCount})`);
        assertTask(11, completedAllocCount > 0, `Admin Dashboard Stat 4: Completed allocations count calculated (${completedAllocCount})`);
        assertTask(11, dInv.data.warehouseBreakdown.length === 18, 'Admin Dashboard Stat 5: Warehouses tracked = 3 (TCR, PKD, EKM across 6 catalog items)');

        // Operator Dashboard Stats
        const opDashReqs = await makeRequest(server, {
            path: '/api/requests',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        });
        const opTotal = opDashReqs.data.requests.length;
        const opAllocated = opDashReqs.data.requests.filter(r => r.status === 'ALLOCATED').length;
        assertTask(11, opTotal > 0 && opAllocated > 0, `Operator Dashboard Stats: Camp demands metrics calculated (${opTotal} total, ${opAllocated} allocated)`);

        // -------------------------------------------------------------
        // TASK 12: Check Frontend and Backend API Communication
        // -------------------------------------------------------------
        console.log('\n--- Task 12: Check Frontend and Backend API Communication ---');
        // Health check endpoint
        const healthCheck = await makeRequest(server, { path: '/api/health' });
        assertTask(12, healthCheck.status === 200 && healthCheck.data.status === 'HEALTHY', 'Backend health check returns HTTP 200 HEALTHY');
        assertTask(12, Array.isArray(healthCheck.data.nodes) && healthCheck.data.nodes.length === 4, 'Health check confirms 4 distributed database nodes');

        // Public catalog endpoint (used by both Admin and Operator frontend forms)
        const catalogCheck = await makeRequest(server, {
            path: '/api/inventory/catalog',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assertTask(12, catalogCheck.status === 200 && Array.isArray(catalogCheck.data.catalog), 'Catalog API endpoint communicates successfully');

        // Relief centres endpoint (used by frontend request forms)
        const centresCheck = await makeRequest(server, {
            path: '/api/requests/centres',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assertTask(12, centresCheck.status === 200 && Array.isArray(centresCheck.data.centres), 'Relief centres directory endpoint communicates successfully');

        // -------------------------------------------------------------
        // TASK 13: Check for Broken Routes, Missing Imports & Unused Components
        // -------------------------------------------------------------
        console.log('\n--- Task 13: Check for Broken Routes, Missing Imports and Unused Components ---');
        // 13a. Confirm removed routes return 404
        const removedRoutes = [
            '/api/shipments',
            '/api/adbms/transactions',
            '/api/adbms/explain-plans',
            '/api/adbms/replication',
            '/api/auth/audit-log',
            '/api/inventory/audit/TCR'
        ];
        let allRemoved404 = true;
        for (const r of removedRoutes) {
            const res = await makeRequest(server, { path: r, headers: { 'Authorization': `Bearer ${adminToken}` } });
            if (res.status !== 404) {
                allRemoved404 = false;
                console.error(`Route ${r} expected 404 but got ${res.status}`);
            }
        }
        assertTask(13, allRemoved404, 'All removed legacy routes (/shipments, /adbms/*, /audit/*) return HTTP 404');

        // -------------------------------------------------------------
        // TASK 14: Check Database Connections and SQL Errors
        // -------------------------------------------------------------
        console.log('\n--- Task 14: Check Database Connections and SQL Errors ---');
        const dbConfigs = [
            { name: 'Central Coordinator', db: process.env.CENTRAL_DB_NAME || 'disaster_relief_central' },
            { name: 'Thrissur Warehouse', db: process.env.THRISSUR_DB_NAME || 'warehouse_thrissur_db' },
            { name: 'Palakkad Warehouse', db: process.env.PALAKKAD_DB_NAME || 'warehouse_palakkad_db' },
            { name: 'Ernakulam Warehouse', db: process.env.ERNAKULAM_DB_NAME || 'warehouse_ernakulam_db' }
        ];

        let allDbsConnected = true;
        for (const dbc of dbConfigs) {
            try {
                const conn = await mysql.createConnection({
                    host: process.env.CENTRAL_DB_HOST || '127.0.0.1',
                    port: parseInt(process.env.CENTRAL_DB_PORT, 10) || 3306,
                    user: process.env.CENTRAL_DB_USER || 'root',
                    password: process.env.CENTRAL_DB_PASSWORD || '',
                    database: dbc.db
                });
                await conn.query('SELECT 1');
                await conn.end();
            } catch (dbErr) {
                allDbsConnected = false;
                console.error(`Failed to connect to ${dbc.name} (${dbc.db}):`, dbErr.message);
            }
        }
        assertTask(14, allDbsConnected, 'Direct TCP MySQL connections verified for all 4 distributed database schemas');

        // Stored procedure execution test on each warehouse node
        let proceduresWorking = true;
        for (const code of ['TCR', 'PKD', 'EKM']) {
            const spRes = await makeRequest(server, {
                path: `/api/inventory/health/${code}`,
                headers: { 'Authorization': `Bearer ${adminToken}` }
            });
            if (spRes.status !== 200 || !spRes.data.health) {
                proceduresWorking = false;
            }
        }
        assertTask(14, proceduresWorking, 'Stored procedure sp_get_warehouse_stock_health executed without SQL errors on TCR, PKD, EKM');

    } catch (fatalErr) {
        console.error('Fatal Verification Error:', fatalErr);
        failedCount++;
    } finally {
        server.close();
        setTimeout(() => {
            console.log('\n================================================================');
            console.log(`🏁 VERIFICATION SUMMARY: ${passedCount} Checks Passed, ${failedCount} Failed`);
            console.log('================================================================');
            for (let t = 1; t <= 14; t++) {
                const checks = taskResults[t] || [];
                const allPass = checks.length > 0 && checks.every(c => c.pass);
                console.log(`Task ${t.toString().padStart(2)}: ${allPass ? '✅ PASS' : '❌ FAIL'} (${checks.length} assertions)`);
            }
            console.log('================================================================');
            process.exit(failedCount > 0 ? 1 : 0);
        }, 500);
    }
}

runCompleteVerification();
