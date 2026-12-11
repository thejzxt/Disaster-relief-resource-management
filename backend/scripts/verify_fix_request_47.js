const path = require('path');
const http = require('http');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
process.env.NODE_ENV = 'test';

const app = require('../server');
const centralPool = require('../config/centralDb');
const { getWarehousePool } = require('../config/warehouseDb');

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

async function verifyFix() {
    console.log('================================================================');
    console.log('🔍 VERIFICATION: Allocation Query Bug Fix & Request #47 Status');
    console.log('================================================================\n');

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
    if (!adminPassword) {
        console.error('Set TEST_ADMIN_PASSWORD environment variable before running verification tests.');
        process.exit(1);
    }

    try {
        // 1. Admin Login
        console.log('\n--- 1. Authenticate Admin ---');
        const loginRes = await makeRequest(server, {
            path: '/api/auth/login',
            method: 'POST'
        }, { username: 'admin', password: adminPassword });

        assert(loginRes.status === 200 && loginRes.data.token, 'Admin login succeeded with JWT');
        const adminToken = loginRes.data.token;
        const authHeader = { 'Authorization': `Bearer ${adminToken}` };

        // 2. Test Pending Requests Query used by AllocationPage: status=PENDING&status=PARTIALLY_ALLOCATED
        console.log('\n--- 2. Test AllocationPage Query: ?status=PENDING&status=PARTIALLY_ALLOCATED ---');
        const allocQueryRes = await makeRequest(server, {
            path: '/api/requests?status=PENDING&status=PARTIALLY_ALLOCATED',
            method: 'GET',
            headers: authHeader
        });

        assert(allocQueryRes.status === 200, 'Allocation query returns HTTP 200 (fixed from HTTP 500 SQL syntax error)');
        assert(Array.isArray(allocQueryRes.data.requests), 'Response contains requests array');
        console.log(`     Total pending requests returned: ${allocQueryRes.data.requests ? allocQueryRes.data.requests.length : 0}`);

        // Check if Request #47 is in the returned list
        const req47InList = allocQueryRes.data.requests.find(r => r.id === 47);
        assert(Boolean(req47InList), 'Request #47 is PRESENT in the pending requests list for AllocationPage');
        if (req47InList) {
            console.log('     Request #47 Details:', {
                id: req47InList.id,
                centre: req47InList.centre_name,
                resource: req47InList.resource_name,
                requested_quantity: req47InList.requested_quantity,
                unit: req47InList.unit,
                status: req47InList.status,
                priority: req47InList.priority
            });
            assert(req47InList.status === 'PENDING', 'Request #47 status is PENDING');
            assert(req47InList.requested_quantity === 100, 'Request #47 requested_quantity is 100');
            assert(req47InList.resource_code === 'MED_KIT', 'Request #47 resource_code is MED_KIT');
        }

        // 3. Test other query variations for status
        console.log('\n--- 3. Test Query Variations for Status Filter ---');
        const singleQueryRes = await makeRequest(server, {
            path: '/api/requests?status=PENDING',
            method: 'GET',
            headers: authHeader
        });
        assert(singleQueryRes.status === 200, 'Single status query (?status=PENDING) returns HTTP 200');

        const commaQueryRes = await makeRequest(server, {
            path: '/api/requests?status=PENDING,PARTIALLY_ALLOCATED',
            method: 'GET',
            headers: authHeader
        });
        assert(commaQueryRes.status === 200, 'Comma-separated query (?status=PENDING,PARTIALLY_ALLOCATED) returns HTTP 200');

        // 4. Test Stock Availability for MED_KIT across all 3 warehouses
        console.log('\n--- 4. Verify Stock Availability for MED_KIT ---');
        const stockRes = await makeRequest(server, {
            path: '/api/allocations/stock/MED_KIT',
            method: 'GET',
            headers: authHeader
        });
        assert(stockRes.status === 200, 'Live stock query for MED_KIT returns HTTP 200');
        assert(Array.isArray(stockRes.data.warehouses) && stockRes.data.warehouses.length === 3, 'Stock returned for exactly 3 warehouses (TCR, PKD, EKM)');
        console.log('     Warehouse Stock Breakdown for MED_KIT:');
        for (const w of stockRes.data.warehouses) {
            console.log(`       - ${w.warehouseCode} (${w.warehouseName}): ${w.availableQuantity} Kits Available`);
        }
        const pkdStock = stockRes.data.warehouses.find(w => w.warehouseCode === 'PKD');
        const ekmStock = stockRes.data.warehouses.find(w => w.warehouseCode === 'EKM');
        const tcrStock = stockRes.data.warehouses.find(w => w.warehouseCode === 'TCR');
        assert(pkdStock && pkdStock.availableQuantity >= 100, 'Palakkad (PKD) has sufficient stock for Request #47 (>= 100 kits)');
        assert(ekmStock && ekmStock.availableQuantity >= 100, 'Ernakulam (EKM) has sufficient stock for Request #47 (>= 100 kits)');
        assert(tcrStock && tcrStock.availableQuantity < 100, 'Thrissur (TCR) has insufficient stock (< 100 kits, requires PKD/EKM)');

        // 5. Test Insufficient Stock Handling with Temporary Test Request (NOT #47)
        console.log('\n--- 5. Verify Insufficient Stock Protection with Dedicated Test Request ---');
        const [dummyReq] = await centralPool.query(
            `INSERT INTO resource_requests (relief_centre_id, requested_by_user_id, resource_code, requested_quantity, priority, remarks, status)
             VALUES (1, 1, 'MED_KIT', 999999, 'NORMAL', 'Temporary Test Request - Insufficient Stock Validation', 'PENDING')`
        );
        const dummyId = dummyReq.insertId;

        const failAllocRes = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: authHeader
        }, { requestId: dummyId, warehouseCode: 'TCR' });

        assert(failAllocRes.status === 400, 'Allocation of impossible quantity rejected with HTTP 400 Insufficient Stock');
        assert(failAllocRes.data.message && failAllocRes.data.message.includes('Insufficient stock'), 'Error message confirms insufficient stock rollback');

        // Cleanup dummy request
        await centralPool.query('DELETE FROM resource_requests WHERE id = ?', [dummyId]);
        console.log('     Cleaned up temporary test request.');

        // 6. Final Integrity Check for Request #47
        console.log('\n--- 6. Confirm Database Protection Rules for Request #47 ---');
        const [finalReq47] = await centralPool.query('SELECT * FROM resource_requests WHERE id = 47');
        const [finalAlloc47] = await centralPool.query('SELECT * FROM allocations WHERE request_id = 47');
        assert(finalReq47.length === 1 && finalReq47[0].status === 'PENDING', 'Request #47 remains UNTOUCHED in PENDING state');
        assert(finalReq47[0].allocated_quantity === 0, 'Request #47 allocated_quantity remains 0');
        assert(finalAlloc47.length === 0, 'No allocation records created for Request #47 (Preserved for Admin user action)');

    } catch (err) {
        console.error('Fatal verification error:', err);
        failed++;
    } finally {
        server.close();
        console.log('\n================================================================');
        console.log(`📊 Fix Verification Results: ${passed} Passed, ${failed} Failed`);
        console.log('================================================================');
        process.exit(failed > 0 ? 1 : 0);
    }
}

verifyFix();
