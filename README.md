# Distributed Disaster Relief Resource Management System

An **M.Tech Advanced Database Management Systems (ADBMS)** academic micro-project designed to coordinate emergency relief requests and distribute inventory across regional warehouses using a multi-schema MySQL architecture.

---

## 1. Project Overview

During natural disasters such as floods and landslides, frontline relief camps urgently require essential supplies—including food packets, drinking water, emergency medicine kits, thermal blankets, clothing sets, and trauma first-aid kits—from regional storage depots.

This system addresses two core operational and database challenges:
1. **Decentralized Regional Stock Authority**: Regional warehouse stocks are maintained in dedicated regional MySQL schemas (`TCR`, `PKD`, `EKM`), allowing live authoritative reads and warehouse-local stock updates without central inventory duplication.
2. **Concurrency & Allocation Consistency**: When administering scarce relief stock against competing requests, the backend uses MySQL transactions with row-level exclusive locking (`SELECT ... FOR UPDATE`), idempotency checks, non-negative stock validation, and compensating restoration if a central commit fails after a warehouse deduction.

---

## 2. Key Features

The application implements a strict **two-role** model (`ADMIN` and `RELIEF_OPERATOR`):

### Admin
- **Admin Authentication**: Role-verified JWT sign-in via the Admin Portal and one-time initial administrator provisioning (`setup-admin`) on a fresh installation.
- **Admin Dashboard**: Operational overview displaying total regional warehouses, aggregate stock units, total/pending relief requests, completed allocations count, warehouse breakdowns, and recent pending requests with direct **Allocate Stock** navigation.
- **Warehouse Inventory Management**: Live global consolidated inventory view plus per-warehouse inspection (`TCR`, `PKD`, `EKM`), search/category filtering, stock-in/replenishment updates with non-negative SQL guards, and depot health evaluation via stored procedure.
- **Relief Request Management**: View and filter emergency requests across all relief camps by status and priority (`CRITICAL`, `URGENT`, `HIGH`, `NORMAL`), create requests, inspect request details, and cancel eligible pending requests.
- **Resource Allocation**: Inspect real-time availability across all three warehouse schemas for a requested resource, select a warehouse with sufficient stock, execute transactional stock deduction with `SELECT ... FOR UPDATE` row locking, and review the allocations ledger.
- **Operator Account Management (Backend API & Scripts)**: Backend API endpoints (`/api/auth/users`) and CLI utilities for listing users, provisioning `RELIEF_OPERATOR` accounts bound to a relief centre, toggling activation status, and resetting passwords (managed via API; no separate operator-management page is exposed in the simplified frontend navigation).

### Relief Operator
- **Separate Operator Login**: Dedicated Relief Operator Portal sign-in bound to the operator's assigned relief centre.
- **Assigned Relief-Centre Access**: Strict backend camp-level isolation (`WHERE r.relief_centre_id = ?`) ensuring operators only view and submit demands for their assigned camp.
- **Submit Relief Requests**: Dedicated form pre-bound to the operator's assigned relief camp to select a resource from the central catalog, enter quantity, choose priority, and state the emergency reason/details.
- **View Personal Requests & Track Status**: Camp-scoped request list with live filtering (`ALL`, `PENDING`, `ALLOCATED`, etc.), allocated vs. requested quantities, and status badges.

---

## 3. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React 18, Vite 6, JavaScript (JSX), Tailwind CSS 3, PostCSS, Lucide React |
| **Backend** | Node.js, Express.js (`express` 4), CORS (`cors`), `dotenv`, `uuid` |
| **Database** | MySQL (`mysql2/promise`) with InnoDB tables, views, stored procedures, transactions, and row-level locking |
| **Authentication** | JSON Web Tokens (`jsonwebtoken`) and bcrypt password hashing (`bcryptjs`) |
| **Tooling** | Git, GitHub, MySQL Workbench (optional), npm |

---

## 4. Database Architecture

The project uses **four separate logical MySQL schemas** hosted on the configured MySQL Server instance (connected through dedicated Node.js connection pools in `backend/config/centralDb.js` and `backend/config/warehouseDb.js`), rather than four physically separate database servers:

1. **`disaster_relief_central`** *(Central Coordinator Schema)*:
   - `users`: `ADMIN` and `RELIEF_OPERATOR` accounts, bcrypt password hashes, `is_active` flag, and `relief_centre_id` foreign key.
   - `relief_centres`: Frontline disaster relief camps, districts, contact persons, and severity levels.
   - `resource_catalog`: Master catalog of emergency supply items and units.
   - `resource_requests`: Relief supply requests submitted for camps, priority, requested/allocated quantities, reason, and lifecycle status.
   - `distributed_tx_log`: Central allocation transaction ledger (`tx_id`, `phase`, timestamps, failure details).
   - `allocations`: Authoritative central records linking each fulfilled request to its `tx_id`, `warehouse_code`, and `allocated_quantity`.
   - `v_pending_requests_queue`: Priority-ordered SQL view of pending/active relief requests.

2. **`warehouse_thrissur_db`** *(Thrissur Warehouse Schema — `TCR`)*
3. **`warehouse_palakkad_db`** *(Palakkad Warehouse Schema — `PKD`)*
4. **`warehouse_ernakulam_db`** *(Ernakulam Warehouse Schema — `EKM`)*

Each warehouse schema independently maintains:
- `warehouse_info`: Local depot metadata.
- `resources`: Local resource catalog metadata.
- `inventory`: Authoritative local stock balances (`available_quantity` with `CHECK (available_quantity >= 0)`, `safety_stock_threshold`, and composite index `idx_inv_res_avail`).
- `sp_get_warehouse_stock_health`: Stored procedure returning tracked items count, total available units, critical low-stock count, and health ratio percentage.

---

## 5. ADBMS Concepts Demonstrated

- **Distributed Schema Partitioning**: Regional inventory is separated into three dedicated warehouse schemas (`warehouse_thrissur_db`, `warehouse_palakkad_db`, `warehouse_ernakulam_db`), each accessed via an isolated `mysql2` pool.
- **Distributed Inventory Retrieval**: The backend queries all three warehouse schemas directly in real time (`/api/inventory/consolidated` and `/api/allocations/stock/:resourceCode`) instead of relying on stale replicated central summaries.
- **Centralized Request & Allocation Management**: `disaster_relief_central` acts as the central coordinator for demand intake, camp assignments, allocation history, and transaction logging.
- **MySQL Transaction Management**: Stock allocations use explicit `beginTransaction()`, `commit()`, and `rollback()` sequences on both central and warehouse connections, paired with idempotency checks and automated warehouse stock restoration (compensation) if a central insert/update fails after warehouse commit.
- **Row-Level Locking (`SELECT ... FOR UPDATE`)**: Both the central `resource_requests` row and the target warehouse `inventory` row are locked with `SELECT ... FOR UPDATE` to prevent race conditions, double allocation, and negative stock balances.
- **Database Security & Role-Based Access Control (RBAC)**: JWT verification, bcrypt hashing, role middleware (`ADMIN`, `RELIEF_OPERATOR`), `CHECK` constraints (`available_quantity >= 0`, `requested_quantity > 0`), and camp-level SQL scoping.
- **Stored Procedures & Legacy Trigger Cleanup**: Warehouse stock health analysis executes inside MySQL via `sp_get_warehouse_stock_health` (`database/warehouse_nodes/03_warehouse_procedures.sql`).

*(Note: Because the four schemas run through application-coordinated MySQL transactions rather than distributed XA/two-phase commit or MySQL Group Replication, cross-database consistency relies on row locking, idempotency checks, and compensating restoration on partial failure.)*

---

## 6. System Requirements

- **Node.js** (v18+ recommended; verified on Node.js v24.14.0)
- **npm**
- **MySQL Server** (MySQL 8.0+ on `localhost:3306` or configured host/port)
- **MySQL Workbench** *(optional, for inspecting schemas and data)*
- **Git**

---

## 7. Installation and Setup

### 1. Clone the repository
```bash
git clone <your-github-repository-url>
cd ADBMS--PROJECT
```

### 2. Install backend dependencies
```bash
cd backend
npm install
```

### 3. Install frontend dependencies
```bash
cd ../frontend
npm install
```

### 4. Configure backend environment variables
Copy `backend/.env.example` to `backend/.env` and update your local MySQL credentials and JWT secret:
```bash
cd ../backend
cp .env.example .env
```
*(On Windows PowerShell: `Copy-Item .env.example .env`)*

Environment variables defined in `backend/.env.example`:
- `PORT` (default `5000`)
- `NODE_ENV` (`development`)
- `JWT_SECRET` (set a strong private secret key)
- `CENTRAL_DB_HOST`, `CENTRAL_DB_PORT`, `CENTRAL_DB_USER`, `CENTRAL_DB_PASSWORD`, `CENTRAL_DB_NAME`
- `THRISSUR_DB_HOST`, `THRISSUR_DB_PORT`, `THRISSUR_DB_USER`, `THRISSUR_DB_PASSWORD`, `THRISSUR_DB_NAME`
- `PALAKKAD_DB_HOST`, `PALAKKAD_DB_PORT`, `PALAKKAD_DB_USER`, `PALAKKAD_DB_PASSWORD`, `PALAKKAD_DB_NAME`
- `ERNAKULAM_DB_HOST`, `ERNAKULAM_DB_PORT`, `ERNAKULAM_DB_USER`, `ERNAKULAM_DB_PASSWORD`, `ERNAKULAM_DB_NAME`

### 5. Create MySQL schemas and run initialization scripts
Ensure MySQL Server is running, then run the initialization, RBAC migration, and final schema alignment scripts from `backend/`:
```bash
npm run init-db
npm run migrate:auth
node ../database/scripts/final_db_cleanup.js
```
Verify connectivity across all four schemas:
```bash
npm run test-db
```
*(Optional on a fresh setup without an admin account: provision the initial administrator interactively with `npm run setup:admin`, or via the Login UI first-time setup prompt.)*

### 6. Start the backend server
From `backend/`:
```bash
npm start
```
For watch mode during development:
```bash
npm run dev
```

### 7. Start the frontend application
In a second terminal, from `frontend/`:
```bash
npm run dev
```
*(Vite proxies `/api` requests to `http://localhost:5000` per `frontend/vite.config.js`.)*

---

## 8. Application URLs

- **Frontend (Vite Dev Server)**: `http://localhost:3000`
- **Backend API Base URL**: `http://localhost:5000`
- **Backend Health Check**: `http://localhost:5000/api/health`

---

## 9. Testing

Safe verification checks included in the repository:

- **Database Connectivity Check (read-only)**:
  ```bash
  node database/scripts/test_connections.js
  ```
- **Backend Syntax Validation**:
  ```bash
  node --check backend/server.js
  ```
- **Frontend Production Build**:
  ```bash
  cd frontend
  npm run build
  ```

Additional integration and consistency test suites exist in `backend/scripts/` (`test_allocation_consistency.js`, `test_core_application.js`, `test_frontend_five_modules.js`, `complete_verification.js`, `verify_fix_request_47.js`). Because those suites insert test requests and temporarily exercise stock allocations against the configured MySQL databases, run them only against a non-production/test database with `TEST_ADMIN_PASSWORD` and `TEST_OPERATOR_PASSWORD` set in your local environment.

---

## 10. Project Structure

```text
ADBMS--PROJECT/
├── backend/
│   ├── config/                 # Central and warehouse MySQL connection pools
│   ├── controllers/            # Auth, inventory, request, and allocation controllers
│   ├── middleware/             # JWT authentication and role authorization middleware
│   ├── routes/                 # Express route modules (/api/auth, /inventory, /requests, /allocations)
│   ├── scripts/                # Admin provisioning and integration/consistency test scripts
│   ├── .env.example            # Sanitized environment variable template
│   ├── package.json
│   └── server.js               # Express entry point
├── frontend/
│   ├── src/
│   │   ├── components/         # Navbar, Sidebar, Modal, StatusBadge
│   │   ├── context/            # AuthContext (JWT session state)
│   │   ├── pages/              # LoginPage, Dashboard, InventoryPage, RequestPage, AllocationPage, OperatorDashboard
│   │   ├── services/           # Centralized fetch API client (api.js)
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js          # Vite dev server (port 3000) and /api proxy
├── database/
│   ├── central/                # Central schema, views, seed data, and RBAC migration SQL
│   ├── warehouse_nodes/        # Warehouse schema, triggers, stored procedures, and node seeds
│   └── scripts/                # Initialization, backup, migration, and connectivity scripts
├── documentation/
│   └── ADBMS_MICRO_PROJECT_REPORT.md
├── .gitignore
└── README.md
```

---

## 11. Security Notes

- Always create your own `backend/.env` locally from `backend/.env.example` with strong local MySQL credentials and a unique `JWT_SECRET`.
- Never commit `.env` files, private keys, or raw database dump backups (`database/backups/`) to version control.
- Rotate local database passwords and `JWT_SECRET` before deploying or sharing any environment beyond local academic evaluation.

---

## 12. Academic Project

This repository contains an **M.Tech Advanced Database Management Systems (ADBMS)** academic micro-project developed for coursework and technical evaluation.
