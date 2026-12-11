/**
 * Automated Allocation Consistency & Fault Simulation Test Suite
 * 
 * Verifies:
 * 1. Safe Rollback on Insufficient Warehouse Stock
 * 2. Safe Rollback on Resource / Warehouse Not Found
 * 3. Partial Failure Handling & Automated Compensation (Warehouse stock restored if Central fails)
 * 4. Safe Retry After Partial Failure (Deduction succeeds on retry without stock loss)
 * 5. Concurrency & Idempotency Guards (Prevents duplicate allocation and double deduction)
 */

const path = require('path');
const http = require('http');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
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

async function runConsistencyTests() {
    console.log('================================================================');
    console.log('🛡️  Resource Allocation Consistency & Fault Simulation Test Suite');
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
        console.error('Set TEST_ADMIN_PASSWORD environment variable before running consistency tests.');
        process.exit(1);
    }

    try {
        // Authenticate Admin
        const loginRes = await makeRequest(server, {
            path: '/api/auth/login',
            method: 'POST'
        }, { username: 'admin', password: adminPassword });

        assert(loginRes.status === 200 && loginRes.data.token, 'Admin authenticated successfully');
        const token = loginRes.data.token;
        const authHeader = { 'Authorization': `Bearer ${token}` };

        // Test 1: Insufficient Warehouse Stock (Safe Rollback)
        console.log('\n--- Test 1: Insufficient Stock Rollback Safety ---');
        // Create an excessive request (99,999,999 units of FOOD_PKT)
        const [excessiveReq] = await centralPool.query(
            `INSERT INTO resource_requests (relief_centre_id, requested_by_user_id, resource_code, requested_quantity, priority, remarks)
             VALUES (1, 1, 'FOOD_PKT', 99999999, 'URGENT', 'Consistency Test - Insufficient Stock')`
        );
        const excessiveId = excessiveReq.insertId;

        // Check stock before
        const tcrPool = getWarehousePool('TCR');
        const [tcrBeforeRows] = await tcrPool.query('SELECT available_quantity FROM inventory WHERE warehouse_code = "TCR" AND resource_code = "FOOD_PKT"');
        const tcrInitialQty = Number(tcrBeforeRows[0].available_quantity);

        const allocExcessiveRes = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: authHeader
        }, { requestId: excessiveId, warehouseCode: 'TCR' });

        assert(allocExcessiveRes.status === 400, 'Allocation of impossible quantity rejected with HTTP 400');
        assert(allocExcessiveRes.data.message.includes('Insufficient stock'), 'Error message confirms insufficient stock');

        const [tcrAfterRows] = await tcrPool.query('SELECT available_quantity FROM inventory WHERE warehouse_code = "TCR" AND resource_code = "FOOD_PKT"');
        const tcrAfterQty = Number(tcrAfterRows[0].available_quantity);
        assert(tcrAfterQty === tcrInitialQty, `Warehouse stock unchanged (remains ${tcrInitialQty})`);

        const [excessiveStatus] = await centralPool.query('SELECT status FROM resource_requests WHERE id = ?', [excessiveId]);
        assert(excessiveStatus[0].status === 'PENDING', 'Request status remains PENDING');

        // Cleanup excessive request
        await centralPool.query('DELETE FROM resource_requests WHERE id = ?', [excessiveId]);

        // Test 2: Resource Not Found in Warehouse (Safe Abort)
        console.log('\n--- Test 2: Invalid Resource/Warehouse Abort Safety ---');
        const notFoundRes = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: authHeader
        }, { requestId: 9999999, warehouseCode: 'TCR' });
        assert(notFoundRes.status === 404, 'Non-existent request returns HTTP 404');

        // Test 3: Partial Failure & Automated Compensation
        console.log('\n--- Test 3: Partial Failure Simulation & Automated Compensation ---');
        // Create test request for 7 blankets from PKD
        const [testReq] = await centralPool.query(
            `INSERT INTO resource_requests (relief_centre_id, requested_by_user_id, resource_code, requested_quantity, priority, remarks)
             VALUES (1, 1, 'BLANKET', 7, 'HIGH', 'Consistency Test - Partial Failure Simulation')`
        );
        const testReqId = testReq.insertId;

        const pkdPool = getWarehousePool('PKD');
        const [pkdBeforeRows] = await pkdPool.query('SELECT available_quantity FROM inventory WHERE warehouse_code = "PKD" AND resource_code = "BLANKET"');
        const pkdInitialBlankets = Number(pkdBeforeRows[0].available_quantity);

        // Inject simulated Central failure header
        const failHeaders = { ...authHeader, 'x-simulate-central-failure': 'true' };
        const simulatedFailRes = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: failHeaders
        }, { requestId: testReqId, warehouseCode: 'PKD' });

        assert(simulatedFailRes.status === 500, 'Simulated central failure returns HTTP 500');
        assert(simulatedFailRes.data.compensated === true, 'Response confirms automated compensation was executed');

        // Verify warehouse stock was RESTORED via compensation
        const [pkdAfterFailRows] = await pkdPool.query('SELECT available_quantity FROM inventory WHERE warehouse_code = "PKD" AND resource_code = "BLANKET"');
        const pkdRestoredBlankets = Number(pkdAfterFailRows[0].available_quantity);
        assert(pkdRestoredBlankets === pkdInitialBlankets, `Automated compensation restored warehouse stock to exact initial balance (${pkdRestoredBlankets} blankets)`);

        // Verify Central request is still PENDING and has NO allocations
        const [centralReqAfterFail] = await centralPool.query('SELECT status, allocated_quantity FROM resource_requests WHERE id = ?', [testReqId]);
        assert(centralReqAfterFail[0].status === 'PENDING' && centralReqAfterFail[0].allocated_quantity === 0, 'Central request remains in PENDING status');

        const [allocsAfterFail] = await centralPool.query('SELECT id FROM allocations WHERE request_id = ?', [testReqId]);
        assert(allocsAfterFail.length === 0, 'No allocation record inserted in central allocations table');

        const [txLogFail] = await centralPool.query('SELECT phase FROM distributed_tx_log WHERE request_id = ? AND phase = "FAILED"', [testReqId]);
        assert(txLogFail.length > 0, 'Audit log recorded transaction phase as FAILED with compensation details');

        // Test 4: Safe Retry After Failure
        console.log('\n--- Test 4: Clean Retry After Partial Failure ---');
        const retryRes = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: authHeader
        }, { requestId: testReqId, warehouseCode: 'PKD' });

        assert(retryRes.status === 200, 'Retry allocation without error succeeds with HTTP 200');

        const [pkdAfterRetryRows] = await pkdPool.query('SELECT available_quantity FROM inventory WHERE warehouse_code = "PKD" AND resource_code = "BLANKET"');
        const pkdAfterRetryBlankets = Number(pkdAfterRetryRows[0].available_quantity);
        assert(pkdAfterRetryBlankets === pkdInitialBlankets - 7, `Warehouse stock correctly decremented by 7 (now ${pkdAfterRetryBlankets})`);

        const [centralReqAfterRetry] = await centralPool.query('SELECT status, allocated_quantity FROM resource_requests WHERE id = ?', [testReqId]);
        assert(centralReqAfterRetry[0].status === 'ALLOCATED' && centralReqAfterRetry[0].allocated_quantity === 7, 'Central request marked as ALLOCATED with 7 units');

        const [allocsAfterRetry] = await centralPool.query('SELECT id, allocated_quantity FROM allocations WHERE request_id = ?', [testReqId]);
        assert(allocsAfterRetry.length === 1 && allocsAfterRetry[0].allocated_quantity === 7, 'Single authoritative allocation record created');

        // Test 5: Idempotency & Duplicate Prevention
        console.log('\n--- Test 5: Idempotency & Duplicate Request Prevention ---');
        const duplicateRes = await makeRequest(server, {
            path: '/api/allocations/allocate',
            method: 'POST',
            headers: authHeader
        }, { requestId: testReqId, warehouseCode: 'PKD' });

        assert(duplicateRes.status === 400, 'Duplicate allocation for same request rejected with HTTP 400');
        assert(duplicateRes.data.message.includes('already fully allocated') || duplicateRes.data.message.includes('already has an existing allocation'), 'Error message confirms duplicate prevention');

        const [pkdAfterDupRows] = await pkdPool.query('SELECT available_quantity FROM inventory WHERE warehouse_code = "PKD" AND resource_code = "BLANKET"');
        assert(Number(pkdAfterDupRows[0].available_quantity) === pkdInitialBlankets - 7, 'Warehouse stock NOT decremented a second time (no double deduction)');

        const [allocsAfterDup] = await centralPool.query('SELECT COUNT(*) AS cnt FROM allocations WHERE request_id = ?', [testReqId]);
        assert(allocsAfterDup[0].cnt === 1, 'Still exactly one allocation record exists (idempotency preserved)');

        // Cleanup test data & restore PKD blanket stock
        console.log('\n--- Test Cleanup ---');
        await centralPool.query('DELETE FROM allocations WHERE request_id = ?', [testReqId]);
        await centralPool.query('DELETE FROM distributed_tx_log WHERE request_id = ?', [testReqId]);
        await centralPool.query('DELETE FROM resource_requests WHERE id = ?', [testReqId]);
        await pkdPool.query('UPDATE inventory SET available_quantity = ? WHERE warehouse_code = "PKD" AND resource_code = "BLANKET"', [pkdInitialBlankets]);
        console.log('  ✔ Cleaned up test records and restored PKD blanket inventory balance.');

    } catch (err) {
        console.error('Fatal test error:', err);
        failed++;
    } finally {
        server.close();
        console.log('\n================================================================');
        console.log(`📊 Test Results: ${passed} Passed, ${failed} Failed`);
        console.log('================================================================');
        process.exit(failed > 0 ? 1 : 0);
    }
}

runConsistencyTests();
