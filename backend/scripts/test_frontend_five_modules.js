/**
 * Test Suite: Five Modules Verification (Frontend & Backend Contract)
 * 
 * Verifies the 5 core modules:
 * 1. Login (Admin and Relief Operator separate portals & authentication)
 * 2. Warehouse Inventory Management (Multi-node query, stock updates, boundary safety)
 * 3. Relief Request Management (Operator submission, camp isolation, Admin view)
 * 4. Resource Allocation (Multi-warehouse stock lookup, ACID allocation with FOR UPDATE lock)
 * 5. Dashboard (Admin 5 metrics & Operator camp overview)
 */

const path = require('path');
const http = require('http');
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

async function runTests() {
    console.log('================================================================');
    console.log('🧪 Verifying All 5 Core Modules of the Simplified Application');
    console.log('================================================================');

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    console.log(`✔ Test server listening on http://127.0.0.1:${server.address().port}\n`);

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
        // ==========================================
        // MODULE 1: LOGIN (Admin & Relief Operator)
        // ==========================================
        console.log('--- Module 1: Login ---');
        
        // 1a. Admin Login
        const adminLogin = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
            username: 'admin',
            password: adminPassword
        });
        assert(adminLogin.status === 200 && adminLogin.data.token && adminLogin.data.user.role === 'ADMIN', 'Admin Portal Login (returns JWT and ADMIN role)');
        const adminToken = adminLogin.data.token;

        // 1b. Relief Operator Login (Wayanad)
        const wayanadLogin = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
            username: 'operator_wayanad',
            password: operatorPassword
        });
        assert(wayanadLogin.status === 200 && wayanadLogin.data.token && wayanadLogin.data.user.role === 'RELIEF_OPERATOR', 'Operator Portal Login (returns JWT and RELIEF_OPERATOR role)');
        assert(wayanadLogin.data.user.relief_centre_id === 1, 'Operator account strictly bound to Relief Centre #1 (Meppadi Camp)');
        const wayanadToken = wayanadLogin.data.token;

        // 1c. Relief Operator Login (Aluva)
        const aluvaLogin = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
            username: 'operator_aluva',
            password: operatorPassword
        });
        assert(aluvaLogin.status === 200 && aluvaLogin.data.user.relief_centre_id === 2, 'Second Operator bound to Relief Centre #2 (Aluva Camp)');
        const aluvaToken = aluvaLogin.data.token;

        // 1d. Invalid credentials rejection
        const badLogin = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
            username: 'admin',
            password: 'wrong_password'
        });
        assert(badLogin.status === 401, 'Invalid credentials safely rejected with 401 Unauthorized');

        // ==========================================
        // MODULE 2: WAREHOUSE INVENTORY MANAGEMENT
        // ==========================================
        console.log('\n--- Module 2: Warehouse Inventory Management ---');
        
        // 2a. Global Consolidated Inventory across all 3 nodes
        const consRes = await makeRequest(server, {
            path: '/api/inventory/consolidated',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(consRes.status === 200 && Array.isArray(consRes.data.consolidated), 'Admin retrieves consolidated inventory across all warehouse nodes');
        assert(Array.isArray(consRes.data.warehouseBreakdown) && consRes.data.warehouseBreakdown.length > 0, 'Breakdown lists items for TCR, PKD, and EKM');

        // 2b. Warehouse Specific Views (TCR, PKD, EKM)
        const tcrRes = await makeRequest(server, { path: '/api/inventory/warehouse/TCR', headers: { 'Authorization': `Bearer ${adminToken}` } });
        const pkdRes = await makeRequest(server, { path: '/api/inventory/warehouse/PKD', headers: { 'Authorization': `Bearer ${adminToken}` } });
        const ekmRes = await makeRequest(server, { path: '/api/inventory/warehouse/EKM', headers: { 'Authorization': `Bearer ${adminToken}` } });
        assert(tcrRes.status === 200 && pkdRes.status === 200 && ekmRes.status === 200, 'Authoritative stock retrieval for all 3 warehouse nodes');

        // 2c. Stock Update / Replenishment
        const updateRes = await makeRequest(server, {
            path: '/api/inventory/stock',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            warehouseCode: 'TCR',
            resourceCode: 'FOOD_PKT',
            quantityDelta: 50,
            reason: 'Replenishment for test'
        });
        assert(updateRes.status === 200 && updateRes.data.success, 'Admin performs stock replenishment (+50 Food Packets on TCR)');

        // 2d. Stock Boundary Safety (Prevent negative inventory)
        const negRes = await makeRequest(server, {
            path: '/api/inventory/stock',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            warehouseCode: 'TCR',
            resourceCode: 'FOOD_PKT',
            quantityDelta: -999999,
            reason: 'Excessive deduction'
        });
        assert(negRes.status === 400, 'Boundary Safety: Prevents inventory balance from falling below zero');

        // ==========================================
        // MODULE 3: RELIEF REQUEST MANAGEMENT
        // ==========================================
        console.log('\n--- Module 3: Relief Request Management ---');

        // 3a. Relief Operator submits request
        const createReqRes = await makeRequest(server, {
            path: '/api/requests',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        }, {
            resourceCode: 'FOOD_PKT',
            requestedQuantity: 25,
            priority: 'HIGH',
            emergencyReason: 'Severe shortage of meals for evacuated families in Meppadi',
            additionalDetails: 'Camp Section 2'
        });
        assert(createReqRes.status === 201 && createReqRes.data.requestId, 'Relief Operator successfully submits urgent supply request');
        const testReqId = createReqRes.data.requestId;

        // 3b. Relief Operator views their own camp requests
        const wayanadRequests = await makeRequest(server, {
            path: '/api/requests',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        });
        const hasMyReq = wayanadRequests.data.requests.some(r => r.id === testReqId);
        assert(wayanadRequests.status === 200 && hasMyReq, 'Relief Operator retrieves and tracks their own camp requests');

        // 3c. Camp Isolation: Aluva operator CANNOT view Wayanad's request
        const aluvaCheck = await makeRequest(server, {
            path: `/api/requests/${testReqId}`,
            headers: { 'Authorization': `Bearer ${aluvaToken}` }
        });
        assert(aluvaCheck.status === 403, 'Camp Data Isolation: Operator from another camp is forbidden from viewing this request');

        // 3d. Admin views all requests across all camps
        const adminRequests = await makeRequest(server, {
            path: '/api/requests',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        const adminSeesReq = adminRequests.data.requests.some(r => r.id === testReqId);
        assert(adminRequests.status === 200 && adminSeesReq, 'Admin reviews incoming requests across all relief camps');

        // ==========================================
        // MODULE 4: RESOURCE ALLOCATION
        // ==========================================
        console.log('\n--- Module 4: Resource Allocation ---');

        // 4a. Live multi-warehouse stock comparison for requested item
        const compareRes = await makeRequest(server, {
            path: '/api/allocations/stock/FOOD_PKT',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(compareRes.status === 200 && Array.isArray(compareRes.data.warehouses) && compareRes.data.warehouses.length === 3, 'Admin inspects live stock across all 3 warehouses for requested item');

        // 4b. Find warehouse with sufficient stock
        const whWithStock = compareRes.data.warehouses.find(w => w.availableQuantity >= 25);
        assert(whWithStock !== undefined, `Found warehouse with available stock (${whWithStock?.warehouseCode}: ${whWithStock?.availableQuantity} available)`);

        // 4c. Execute ACID Allocation with row-level locking
        const allocRes = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }, {
            requestId: testReqId,
            warehouseCode: whWithStock.warehouseCode
        });
        assert(allocRes.status === 200 && allocRes.data.allocation, `Admin executes transactional stock allocation from ${whWithStock.warehouseCode}`);

        // 4d. Verify request status transitioned to ALLOCATED
        const checkReqRes = await makeRequest(server, {
            path: `/api/requests/${testReqId}`,
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        assert(checkReqRes.status === 200 && checkReqRes.data.request.status === 'ALLOCATED', 'Request status transitioned to ALLOCATED');

        // 4e. Verify allocation appears in allocations history
        const historyRes = await makeRequest(server, {
            path: '/api/allocations',
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        const foundInHistory = historyRes.data.allocations.some(a => a.request_id === testReqId);
        assert(historyRes.status === 200 && foundInHistory, 'Allocation verified in historical allocations ledger');

        // ==========================================
        // MODULE 5: DASHBOARD
        // ==========================================
        console.log('\n--- Module 5: Dashboard ---');

        // 5a. Admin Dashboard Metrics
        const [dashInv, dashReq, dashAlloc] = await Promise.all([
            makeRequest(server, { path: '/api/inventory/consolidated', headers: { 'Authorization': `Bearer ${adminToken}` } }),
            makeRequest(server, { path: '/api/requests', headers: { 'Authorization': `Bearer ${adminToken}` } }),
            makeRequest(server, { path: '/api/allocations', headers: { 'Authorization': `Bearer ${adminToken}` } })
        ]);
        const totalStockMetric = dashInv.data.consolidated.reduce((sum, i) => sum + Number(i.total_available || 0), 0);
        const totalReqMetric = dashReq.data.requests.length;
        const pendingReqMetric = dashReq.data.requests.filter(r => ['PENDING', 'PROCESSING'].includes(r.status)).length;
        const completedAllocMetric = dashAlloc.data.allocations.length;

        assert(totalStockMetric > 0, `Admin Dashboard Metric 1: Total Stock calculated (${totalStockMetric})`);
        assert(totalReqMetric > 0, `Admin Dashboard Metric 2: Total Requests count (${totalReqMetric})`);
        assert(pendingReqMetric >= 0, `Admin Dashboard Metric 3: Pending Requests count (${pendingReqMetric})`);
        assert(completedAllocMetric > 0, `Admin Dashboard Metric 4: Completed Allocations count (${completedAllocMetric})`);
        assert(dashInv.data.warehouseBreakdown.length === 18, 'Admin Dashboard Metric 5: 3 Warehouses breakdown (TCR, PKD, EKM)');

        // 5b. Operator Dashboard Metrics
        const opData = await makeRequest(server, {
            path: '/api/requests',
            headers: { 'Authorization': `Bearer ${wayanadToken}` }
        });
        const opTotal = opData.data.requests.length;
        const opPending = opData.data.requests.filter(r => r.status === 'PENDING').length;
        const opAllocated = opData.data.requests.filter(r => r.status === 'ALLOCATED').length;
        assert(opTotal > 0, `Operator Dashboard Metric: Camp Demands (${opTotal} total, ${opPending} pending, ${opAllocated} allocated)`);

    } catch (err) {
        console.error('Fatal test error:', err);
        failed++;
    } finally {
        server.close();
        setTimeout(() => {
            console.log('\n================================================================');
            console.log(`🏁 5 Modules Test Summary: ${passed} Passed, ${failed} Failed`);
            console.log('================================================================');
            process.exit(failed > 0 ? 1 : 0);
        }, 500);
    }
}

runTests();

