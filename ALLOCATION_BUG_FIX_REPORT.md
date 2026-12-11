# ALLOCATION BUG FIX REPORT – REQUEST #47
**Distributed Disaster Relief Resource Management System (ADBMS Micro-Project)**  
*Date of Investigation & Fix: November 25, 2026*  
*Environment: Node.js v24.14.0 | Express | React 19 + Vite 6 | MySQL 8 (Port 3306)*

---

## 1. Root Cause of the Problem

### Detailed Technical Explanation:
1. **Frontend Query Generation (`AllocationPage.jsx`)**:
   On the **Execute Warehouse Stock Allocation** page (`frontend/src/pages/AllocationPage.jsx`, line 50), the page fetches pending requests using:
   ```javascript
   api.getRequests('status=PENDING&status=PARTIALLY_ALLOCATED')
   ```
   This constructs the following HTTP request:
   ```http
   GET /api/requests?status=PENDING&status=PARTIALLY_ALLOCATED
   ```

2. **Express Query Parser Behavior**:
   When a query parameter key is repeated in a URL, the Express/Node.js query parser parses `status` as an **Array**:
   ```javascript
   req.query.status = ['PENDING', 'PARTIALLY_ALLOCATED']
   ```

3. **Backend SQL Syntax Error (`requestController.js`)**:
   In `backend/controllers/requestController.js` (lines 131–134):
   ```javascript
   if (status) {
       query += ' AND r.status = ?';
       params.push(status);
   }
   ```
   Passing an Array `['PENDING', 'PARTIALLY_ALLOCATED']` to `mysql2` with the equality operator `= ?` resulted in an invalid SQL string:
   ```sql
   AND r.status = 'PENDING', 'PARTIALLY_ALLOCATED'
   ```
   MySQL immediately aborted execution with a fatal syntax error:
   ```
   ER_PARSE_ERROR: You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near ', 'PARTIALLY_ALLOCATED'' at line 1
   ```

4. **Silent Empty-State Fallback**:
   The controller returned `HTTP 500`. In `AllocationPage.jsx`:
   - The rejected promise was caught in a `try/catch` block.
   - `pendingRequests` remained initialized to `[]` (empty array).
   - Because `pendingRequests.length === 0`, the UI rendered its fallback empty state:
     - *"0 Pending Requests"*
     - *"All relief requests have been allocated!"*
     - *"No pending demands requiring stock deduction at this time."*

5. **Dashboard vs Allocation Page Discrepancy**:
   - The **Admin Dashboard** (`Dashboard.jsx`) calls `api.getRequests()` without query parameters (`WHERE 1=1 ORDER BY r.created_at DESC`), which succeeded with `HTTP 200` and accurately displayed Request #47 as **Pending**.
   - The **Allocation Page** (`AllocationPage.jsx`) called the broken array query, failed with `HTTP 500`, and fell back to displaying 0 pending requests.
   - Additionally, the "Allocate Stock" button on the dashboard only switched tabs (`setActiveTab('allocations')`) without passing the specific request ID (`r.id = 47`) to pre-select it.

---

## 2. Database Findings for Request #47

Executed using read-only SQL queries on `disaster_relief_central`:

```sql
SELECT * FROM resource_requests WHERE id = 47;
```

### Record Details:
- **Request ID**: `47`
- **Relief Centre**: `2` (`Aluva Priyadarshini Municipal Relief Camp`, Ernakulam District)
- **Requested By User ID**: `6` (`operator_aluva`)
- **Resource Code**: `MED_KIT` (Essential Emergency Medicine Kits)
- **Requested Quantity**: `100` Kits
- **Allocated Quantity**: `0` Kits
- **Status**: `PENDING`
- **Priority**: `CRITICAL`
- **Reason / Remarks**: `flood`
- **Created At**: `2026-11-25 17:54:14`
- **Updated At**: `2026-11-25 17:54:14`

**Finding**: Request #47 is **GENUINELY PENDING** with 0 allocated units.

---

## 3. Whether an Allocation Record Already Exists

Executed using read-only SQL queries on `disaster_relief_central`:

```sql
SELECT * FROM allocations WHERE request_id = 47;
SELECT * FROM distributed_tx_log WHERE request_id = 47;
```

### Result:
- `allocations`: `0 rows returned (Empty set)`
- `distributed_tx_log`: `0 rows returned (Empty set)`

**Finding**: **NO allocation record exists** for Request #47. The request has never undergone stock deduction or central commitment.

---

## 4. Inventory Availability Findings

Direct live queries executed across all three independent warehouse database nodes for `MED_KIT` (`resource_code = 'MED_KIT'`):

| Warehouse Node | Database Name | Location | Available Stock | Safety Threshold | Sufficient for 100 Kits? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TCR** (Thrissur Central Depot) | `warehouse_thrissur_db` | Thrissur | **25 Kits** | 25 | **NO** (Insufficient: 25 < 100) |
| **PKD** (Palakkad Regional Depot) | `warehouse_palakkad_db` | Palakkad | **225 Kits** | 20 | **YES** (Sufficient: 225 >= 100) |
| **EKM** (Ernakulam Coastal Hub) | `warehouse_ernakulam_db` | Ernakulam | **200 Kits** | 35 | **YES** (Sufficient: 200 >= 100) |

### Key Observations:
1. **100 Kits are Available**: Both Palakkad (225 Kits) and Ernakulam (200 Kits) have more than enough stock to fulfill Request #47.
2. **Local Depot Match**: Ernakulam Coastal Hub (EKM) is located in the exact same district as the requesting camp (Aluva, Ernakulam District) with 200 available units.
3. **Inventory Deducted**: **NO inventory has been deducted** anywhere for Request #47.
4. **Data Consistency**: The database records are **100% consistent**. Request #47 is pending, unallocated, and eligible for stock allocation from either PKD or EKM.

---

## 5. Files Inspected

1. `frontend/src/pages/AllocationPage.jsx` – Inspected pending request loading, API calls, and preselection logic.
2. `frontend/src/pages/Dashboard.jsx` – Inspected dashboard metrics calculation and Allocate Stock action buttons.
3. `frontend/src/App.jsx` – Inspected application routing, tab state management, and request preselection handler.
4. `frontend/src/pages/RequestPage.jsx` – Inspected request table and allocation delegation handlers.
5. `frontend/src/services/api.js` – Inspected query string serialization in `getRequests`.
6. `backend/controllers/requestController.js` – Inspected `getRequests` SQL query building and query parameter handling.
7. `backend/controllers/allocationController.js` – Inspected allocation transaction logic, concurrency locks, stock validation, and compensation.
8. `backend/routes/requestRoutes.js` & `backend/routes/allocationRoutes.js` – Inspected route definitions and middleware.
9. `database/central/01_central_schema.sql` – Inspected `resource_requests` schema and `v_pending_requests_queue`.

---

## 6. Files Modified

1. `backend/controllers/requestController.js` – Enhanced `getRequests` to support array and comma-separated `status` and `priority` query parameters using SQL `IN (?)` syntax.
2. `frontend/src/App.jsx` – Passed `onRequestSelectForAllocation` prop to `Dashboard`.
3. `frontend/src/pages/Dashboard.jsx` – Connected the "Allocate Stock" button in the Recent Requests table to invoke `onRequestSelectForAllocation(r.id)`.
4. `frontend/src/pages/AllocationPage.jsx` – Added explicit user feedback banners when request fetching encounters network/server errors.

---

## 7. Exact Code Corrections Implemented

### 7.1 Backend: `backend/controllers/requestController.js`
Replaced scalar equality (`AND r.status = ?`) with array-aware SQL generation:

```javascript
// BEFORE (Buggy):
if (status) {
    query += ' AND r.status = ?';
    params.push(status);
}
if (priority) {
    query += ' AND r.priority = ?';
    params.push(priority);
}

// AFTER (Fixed):
if (status) {
    if (Array.isArray(status)) {
        query += ` AND r.status IN (${status.map(() => '?').join(', ')})`;
        params.push(...status);
    } else if (typeof status === 'string' && status.includes(',')) {
        const statusList = status.split(',').map(s => s.trim()).filter(Boolean);
        query += ` AND r.status IN (${statusList.map(() => '?').join(', ')})`;
        params.push(...statusList);
    } else {
        query += ' AND r.status = ?';
        params.push(status);
    }
}
if (priority) {
    if (Array.isArray(priority)) {
        query += ` AND r.priority IN (${priority.map(() => '?').join(', ')})`;
        params.push(...priority);
    } else if (typeof priority === 'string' && priority.includes(',')) {
        const priorityList = priority.split(',').map(p => p.trim()).filter(Boolean);
        query += ` AND r.priority IN (${priorityList.map(() => '?').join(', ')})`;
        params.push(...priorityList);
    } else {
        query += ' AND r.priority = ?';
        params.push(priority);
    }
}
```

### 7.2 Frontend: `frontend/src/App.jsx`
Supplied `onRequestSelectForAllocation` to `Dashboard`:
```jsx
// BEFORE:
{activeTab === 'dashboard' && <Dashboard setActiveTab={setActiveTab} />}

// AFTER:
{activeTab === 'dashboard' && (
    <Dashboard 
        setActiveTab={setActiveTab} 
        onRequestSelectForAllocation={handleRequestSelectForAllocation} 
    />
)}
```

### 7.3 Frontend: `frontend/src/pages/Dashboard.jsx`
Updated component signature and "Allocate Stock" button to pre-select the specific request:
```jsx
// BEFORE:
export default function Dashboard({ setActiveTab }) {
...
<button onClick={() => setActiveTab('allocations')} ...>Allocate Stock</button>

// AFTER:
export default function Dashboard({ setActiveTab, onRequestSelectForAllocation }) {
...
<button 
    onClick={() => onRequestSelectForAllocation ? onRequestSelectForAllocation(r.id) : setActiveTab('allocations')}
    ...
>
    Allocate Stock
</button>
```

### 7.4 Frontend: `frontend/src/pages/AllocationPage.jsx`
Enhanced error visibility:
```javascript
} catch (err) {
    console.error('Failed to load allocation data:', err);
    setFeedback({
        type: 'error',
        title: 'Failed to load allocation demands',
        message: err.message || 'Unable to retrieve pending requests from central coordinator.'
    });
} finally {
```

---

## 8. API and Build Test Results

### 8.1 Dedicated Fix Verification Test Suite (`verify_fix_request_47.js`)
Executed against live MySQL server:
- **Admin Authentication**: `PASS` (JWT bearer generated)
- **Allocation Page Query (`?status=PENDING&status=PARTIALLY_ALLOCATED`)**: `PASS` (HTTP 200, 12 pending requests returned)
- **Request #47 in Pending List**: `PASS` (Found in response: ID 47, Camp: Aluva, Resource: MED_KIT, Qty: 100, Status: PENDING)
- **Single Status Query (`?status=PENDING`)**: `PASS` (HTTP 200)
- **Comma-Separated Query (`?status=PENDING,PARTIALLY_ALLOCATED`)**: `PASS` (HTTP 200)
- **Live Stock Lookup for MED_KIT across 3 Warehouses**: `PASS` (TCR: 25, PKD: 225, EKM: 200)
- **Stock Validation: Palakkad (PKD) >= 100**: `PASS` (225 >= 100)
- **Stock Validation: Ernakulam (EKM) >= 100**: `PASS` (200 >= 100)
- **Stock Validation: Thrissur (TCR) < 100**: `PASS` (25 < 100)
- **Insufficient Stock Rejection (using isolated dummy test request)**: `PASS` (HTTP 400 Insufficient Stock, safely rolled back)
- **Database Protection Check**: `PASS` (Request #47 preserved in `PENDING` with 0 allocations, untouched)

**Suite Result**: **19 Passed, 0 Failed.**

### 8.2 Frontend Production Build
```
vite v6.4.6 building for production...
transforming...
✓ 1589 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.90 kB │ gzip:  0.51 kB
dist/assets/index-D1jAXSQo.css   33.04 kB │ gzip:  6.06 kB
dist/assets/index-B4nUr_Wk.js   242.64 kB │ gzip: 65.92 kB
✓ built in 12.98s
```
**Build Status**: `PASS` (0 errors, 0 warnings).

### 8.3 Core Application Test Suites
1. `backend/scripts/test_allocation_consistency.js`: `PASS` (20 Passed, 0 Failed)
2. `backend/scripts/test_core_application.js`: `PASS` (26 Passed, 0 Failed)
3. `backend/scripts/test_frontend_five_modules.js`: `PASS` (25 Passed, 0 Failed)

---

## 9. Whether the Issue is Fully Fixed

**STATUS: FULLY FIXED (PASS)**

1. Navigating to **Execute Warehouse Stock Allocation** now successfully retrieves and displays all 12 genuine pending relief requests, including **Request #47**.
2. Clicking **Allocate Stock** on Request #47 from the **Admin Dashboard** now automatically navigates to the allocation engine, pre-selects Request #47 in the dropdown, and immediately loads live stock options for `MED_KIT`.
3. The admin can now select either **Palakkad Regional Depot (225 Kits available)** or **Ernakulam Coastal Hub (200 Kits available)** to complete the allocation.
4. Selecting **Thrissur Central Depot (25 Kits available)** safely triggers insufficient stock rollback protection.

---

## 10. Any Remaining Issues

- **Remaining Technical Issues**: **NONE**.
- **Request #47 Allocation State**: `NOT TESTED` (Intentionally preserved in `PENDING` state per Strict Database Protection Rules so the user/admin can execute the real allocation through the interface).
