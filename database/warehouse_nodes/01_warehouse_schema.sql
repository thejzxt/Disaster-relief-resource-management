-- =====================================================================
-- Distributed Disaster Relief Resource Management System
-- Warehouse Node Database Schema (Template)
-- Applied to: warehouse_thrissur_db, warehouse_palakkad_db, warehouse_ernakulam_db
-- =====================================================================

-- 1. Warehouse Local Metadata
CREATE TABLE IF NOT EXISTS warehouse_info (
    warehouse_code VARCHAR(10) PRIMARY KEY COMMENT 'TCR, PKD, EKM',
    warehouse_name VARCHAR(100) NOT NULL,
    district VARCHAR(50) NOT NULL,
    address TEXT NOT NULL,
    manager_name VARCHAR(100) NOT NULL,
    manager_contact VARCHAR(20) NOT NULL,
    capacity_sqft INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Local Resource Master
CREATE TABLE IF NOT EXISTS resources (
    resource_code VARCHAR(30) PRIMARY KEY,
    resource_name VARCHAR(100) NOT NULL,
    category VARCHAR(50) NOT NULL,
    unit_of_measure VARCHAR(20) NOT NULL,
    description TEXT
) ENGINE=InnoDB;

-- 3. Authoritative Warehouse Inventory
CREATE TABLE IF NOT EXISTS inventory (
    id INT AUTO_INCREMENT PRIMARY KEY,
    warehouse_code VARCHAR(10) NOT NULL,
    resource_code VARCHAR(30) NOT NULL,
    available_quantity INT NOT NULL DEFAULT 0 CHECK (available_quantity >= 0),
    safety_stock_threshold INT NOT NULL DEFAULT 20,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_wh_resource UNIQUE (warehouse_code, resource_code),
    CONSTRAINT fk_inv_wh FOREIGN KEY (warehouse_code) REFERENCES warehouse_info(warehouse_code),
    CONSTRAINT fk_inv_res FOREIGN KEY (resource_code) REFERENCES resources(resource_code),
    -- B-tree index for high-speed stock check
    INDEX idx_inv_res_avail (resource_code, available_quantity)
) ENGINE=InnoDB;

