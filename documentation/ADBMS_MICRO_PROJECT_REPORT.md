# Advanced Database Management Systems (ADBMS) Micro-Project Report
## Distributed Disaster Relief Resource Management System

**Course**: Advanced Database Management Systems (ADBMS)  
**Architecture**: Distributed Multi-Node Relational Database Architecture (MySQL 8.0)  
**Implementation**: React + Vite + Tailwind CSS, Node.js + Express, MySQL (`mysql2/promise`)  
**Roles Implemented**: Exactly 2 Roles (`ADMIN` and `RELIEF_OPERATOR`)  

---

## 1. Executive Summary & Problem Statement

During humanitarian disaster relief operations (such as floods or landslides), essential supplies—including drinking water, packaged food rations, trauma medical kits, blankets, and temporary tarpaulins—must be mobilized quickly from regional storage depots to frontline relief camps.

Traditional monolithic or single-database logistics architectures suffer from critical limitations in disaster scenarios:
1. **Single Point of Failure (SPOF)**: A failure at the central data center stops regional warehouses from dispatching emergency supplies.
2. **Network Latency & Local Autonomy**: Regional warehouses require independent, authoritative control over their local physical stock.
3. **Data Contention & Race Conditions**: When multiple camps simultaneously demand scarce resources, uncoordinated updates lead to dirty reads, lost updates, and double-allocation anomalies.

To address these challenges, this micro-project implements a **Distributed Disaster Relief Resource Management System** with four logical MySQL database schemas, dedicated connection pools, pessimistic concurrency control (`SELECT ... FOR UPDATE`), automated database triggers, stored procedures, and strict role-based access control.

---

## 2. Distributed Database Topology

```
+---------------------------------------------------------------------------------+
|                               CENTRAL COORDINATOR                               |
|                         Database: disaster_relief_central                       |
|   - User Accounts & RBAC (ADMIN, RELIEF_OPERATOR)                               |
|   - Relief Centres Directory (Wayanad, Aluva, Nilambur, etc.)                   |
|   - Emergency Resource Requests Queue (Status, Priority, Reason)                |
|   - Distributed Transaction Log (`distributed_tx_log`)                          |
|   - Central Resource Allocations Record (`allocations`)                         |
|   - Real-Time Multi-Warehouse Inventory Aggregator                              |
+---------------------------------------------------------------------------------+
                                      |
         +----------------------------+----------------------------+
         | (Dedicated Pool TCR)       | (Dedicated Pool PKD)       | (Dedicated Pool EKM)
         v                            v                            v
+-----------------------+    +-----------------------+    +-----------------------+
|  THRISSUR NODE (TCR)  |    |  PALAKKAD NODE (PKD)  |    | ERNAKULAM NODE (EKM)  |
| warehouse_thrissur_db |    | warehouse_palakkad_db |    | warehouse_ernakulam_db|
|-----------------------|    |-----------------------|    |-----------------------|
| - Local Warehouse Info|    | - Local Warehouse Info|    | - Local Warehouse Info|
| - Authoritative Stock |    | - Authoritative Stock |    | - Authoritative Stock |
| - Stock Validation    |    | - Stock Validation    |    | - Stock Validation    |
| - Stored Procedures   |    | - Stored Procedures   |    | - Stored Procedures   |
+-----------------------+    +-----------------------+    +-----------------------+
```

### Architectural Guarantees:
- **Physical Data Partitioning**: Authoritative inventory records are horizontally partitioned across regional database nodes. Thrissur warehouse stock is stored solely in `warehouse_thrissur_db`, Palakkad stock solely in `warehouse_palakkad_db`, and Ernakulam stock solely in `warehouse_ernakulam_db`.
- **Independent Connection Pools**: The backend application (`backend/config/warehouseDb.js`) maintains separate, isolated MySQL connection pools for each warehouse node. Operations on one warehouse node do not hold locks or block transactions on other nodes.

---

## 3. Core ADBMS Concepts Demonstrated

### A. ACID Transaction Management & Pessimistic Concurrency Control
When allocating scarce resources to an emergency request:
1. The administrator reviews real-time stock across warehouse nodes.
2. An allocation request begins an explicit transaction (`START TRANSACTION`) on the chosen warehouse database node.
3. The query executes a row-level exclusive lock:
   ```sql
   SELECT available_quantity 
   FROM inventory 
   WHERE warehouse_code = ? AND resource_code = ? 
   FOR UPDATE;
   ```
4. **Safety Verification**:
   - If `available_quantity < requested_quantity`, the transaction immediately issues a `ROLLBACK`, preventing negative stock balances.
   - If stock is sufficient, the inventory is decremented:
     ```sql
     UPDATE inventory 
     SET available_quantity = available_quantity - ? 
     WHERE warehouse_code = ? AND resource_code = ?;
     ```
   - The transaction commits (`COMMIT`), releasing the row lock.
5. Upon successful warehouse commit, the central coordinator logs the allocation in `allocations`, records the transaction in `distributed_tx_log`, and updates request status to `ALLOCATED`.

### B. Database Integrity Constraints & Stock Boundary Validation
Inventory replenishment and allocations enforce strict data integrity rules directly within MySQL:
- Direct stock updates enforce `(available_quantity + delta) >= 0` at the SQL level, preventing accidental negative inventory balances.
- Allocation procedures use exclusive row locks (`FOR UPDATE`) to evaluate available stock against required quantities, automatically issuing a `ROLLBACK` on insufficient stock.
- The `inventory` table enforces `CHECK (available_quantity >= 0)` constraints, guaranteeing that inventory balances remain strictly non-negative under all operational conditions.

### C. Stored Procedures for Encapsulated Business Logic
Each warehouse database node implements `sp_get_warehouse_stock_health(IN p_warehouse_code VARCHAR(10))`:
- Aggregates all tracked resource items for that depot.
- Computes total available units, items flagged below threshold safety levels, and the overall availability ratio percentage.
- Offloads intensive analytical aggregation from the application layer into the database storage engine.

### D. Distributed Data Partitioning & Real-Time Aggregation
- **Horizontal Data Partitioning**: Regional warehouse stocks are strictly partitioned across Thrissur (`warehouse_thrissur_db`), Palakkad (`warehouse_palakkad_db`), and Ernakulam (`warehouse_ernakulam_db`).
- **Real-Time Distributed Reads**: Rather than maintaining a stale central cache or complex replication workers, the coordinator reads live authoritative balances directly from the three warehouse databases in parallel.
- **Strong Consistency**: Stock replenishments and transactional allocations immediately reflect in global inventory views without replication lag or synchronization failures.

### E. Role-Based Access Control (RBAC) & Camp Data Isolation
The system enforces strict two-role authorization via JWT authentication and database foreign keys:
- **`ADMIN`**:
  - Unrestricted system-wide management.
  - Access to all three warehouse databases (TCR, PKD, EKM).
  - Ability to review all camp requests, perform allocations, and manage operator credentials.
- **`RELIEF_OPERATOR`**:
  - Scoped strictly to the frontline relief camp assigned to their account (`users.relief_centre_id`).
  - Requests submitted by the operator automatically inherit their assigned camp ID.
  - Operator endpoints enforce `WHERE relief_centre_id = req.user.relief_centre_id`, guaranteeing complete data isolation between different relief camps.

---

## 4. Final Application Modules

### Admin Modules
1. **Dashboard**: High-level operational metrics: total regional warehouses, registered relief centres, active emergency requests, pending requests, and total allocated supplies.
2. **Warehouse Inventory**:
   - Tabbed view across Thrissur (`TCR`), Palakkad (`PKD`), and Ernakulam (`EKM`) depots.
   - Authoritative real-time stock balances queried directly from individual warehouse database nodes.
   - Stock replenishment action (Stock-In) with non-negative boundary validation.
   - Stored procedure execution displaying live depot health and availability ratios.
3. **Relief Requests**: Comprehensive queue of all emergency supply requests submitted by frontline operators, with status indicators (Pending, Allocated) and priority filters (Critical, High, Normal).
4. **Resource Allocation**:
   - Real-time multi-warehouse availability lookup for the requested item.
   - Transactional allocation execution with row-level locks (`SELECT ... FOR UPDATE`).
   - Central allocation records linking allocations to central transaction IDs.
5. **Operator Management**:
   - Provisioning of frontline camp operator accounts with camp assignments.
   - Account activation and deactivation toggle.
   - Administrative password reset.

### Relief Operator Modules
1. **Operator Dashboard**: Camp overview displaying the assigned camp name, district, active camp requests, and immediate request submission shortcut.
2. **Submit Request**: Clean emergency form with pre-bound assigned camp, resource dropdown from central catalog, requested quantity, priority selector (Critical, High, Normal), and emergency justification text.
3. **My Requests**: Frontline camp request history displaying submitted items, requested vs allocated quantities, emergency priority, and allocation status.

---

## 5. Viva Voce Preparation (Q&A for Examiners)

**Q1: How does this project prove that databases are genuinely distributed rather than monolithic?**  
*Answer*: We configured four distinct MySQL databases on the server: `disaster_relief_central`, `warehouse_thrissur_db`, `warehouse_palakkad_db`, and `warehouse_ernakulam_db`. The backend maintains four separate connection pools. When an administrator inspects inventory in Thrissur, the application establishes a connection strictly to `warehouse_thrissur_db`. Thrissur inventory records do not exist in the central database or other warehouse databases.

**Q2: How does the system handle concurrent allocation requests for the same inventory item?**  
*Answer*: We implement pessimistic concurrency control using MySQL's InnoDB storage engine. Inside an explicit transaction (`START TRANSACTION`), the backend executes `SELECT available_quantity FROM inventory ... FOR UPDATE`. This places an exclusive row-level lock on the record. Any concurrent transaction attempting to read or update that same item must wait until the first transaction commits or rolls back, preventing lost updates and negative stock anomalies.

**Q3: How does the system prevent negative inventory balances during concurrent allocations?**  
*Answer*: The system enforces two levels of protection. First, allocations acquire an exclusive pessimistic row lock using `SELECT ... FOR UPDATE` within an explicit ACID transaction. The application checks `available_quantity < requested_quantity` and immediately executes `ROLLBACK` if stock is insufficient. Second, MySQL table-level `CHECK (available_quantity >= 0)` constraints and `(available_quantity + delta) >= 0` clauses in update statements guarantee that no database write can ever reduce stock below zero.

**Q4: How does the system isolate data between different relief camps?**  
*Answer*: Each relief operator account is linked to a specific `relief_centre_id` via a foreign key in `users`. During login, the user's JWT payload embeds their assigned camp ID. Every request query executed by an operator is filtered with `WHERE rc.id = req.user.relief_centre_id`, preventing operators in Wayanad from viewing or creating requests for camps in Aluva or Nilambur.
