-- =====================================================================
-- Distributed Disaster Relief Resource Management System
-- Central Coordinator Database Schema
-- Node: disaster_relief_central
-- =====================================================================

CREATE DATABASE IF NOT EXISTS disaster_relief_central
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE disaster_relief_central;

-- 1. Users and RBAC
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('ADMIN', 'WAREHOUSE_MANAGER', 'RELIEF_OPERATOR') NOT NULL,
    warehouse_code VARCHAR(10) NULL COMMENT 'NULL for Admin/Relief Op, or TCR/PKD/EKM for WH Manager',
    full_name VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user_role (role)
) ENGINE=InnoDB;

-- 2. Relief Centres
CREATE TABLE IF NOT EXISTS relief_centres (
    id INT AUTO_INCREMENT PRIMARY KEY,
    centre_name VARCHAR(100) NOT NULL,
    district VARCHAR(50) NOT NULL,
    contact_person VARCHAR(100) NOT NULL,
    contact_phone VARCHAR(20) NOT NULL,
    severity_level ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW') DEFAULT 'HIGH',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_centre_district (district)
) ENGINE=InnoDB;

-- 3. Standard Resource Catalog
CREATE TABLE IF NOT EXISTS resource_catalog (
    resource_code VARCHAR(30) PRIMARY KEY,
    resource_name VARCHAR(100) NOT NULL,
    category VARCHAR(50) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    description TEXT
) ENGINE=InnoDB;

-- 4. Resource Requests
CREATE TABLE IF NOT EXISTS resource_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    relief_centre_id INT NOT NULL,
    requested_by_user_id INT NOT NULL,
    resource_code VARCHAR(30) NOT NULL,
    requested_quantity INT NOT NULL CHECK (requested_quantity > 0),
    allocated_quantity INT NOT NULL DEFAULT 0 CHECK (allocated_quantity >= 0),
    status ENUM('PENDING', 'PROCESSING', 'APPROVED', 'PARTIALLY_ALLOCATED', 'ALLOCATED', 'REJECTED', 'CANCELLED') DEFAULT 'PENDING',
    priority ENUM('URGENT', 'HIGH', 'NORMAL') DEFAULT 'NORMAL',
    remarks TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_req_centre FOREIGN KEY (relief_centre_id) REFERENCES relief_centres(id) ON DELETE RESTRICT,
    CONSTRAINT fk_req_user FOREIGN KEY (requested_by_user_id) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_req_resource FOREIGN KEY (resource_code) REFERENCES resource_catalog(resource_code) ON DELETE RESTRICT,
    INDEX idx_req_status_priority (status, priority),
    INDEX idx_req_created (created_at DESC)
) ENGINE=InnoDB;

-- 5. Distributed Allocation Transaction Log
CREATE TABLE IF NOT EXISTS distributed_tx_log (
    tx_id VARCHAR(64) PRIMARY KEY COMMENT 'UUID generated for allocation transaction',
    request_id INT NOT NULL,
    resource_code VARCHAR(30) NOT NULL,
    total_requested INT NOT NULL,
    total_allocated INT NOT NULL DEFAULT 0,
    phase ENUM('INITIATED', 'PREPARING', 'PREPARED', 'COMMITTING', 'COMMITTED', 'ABORTING', 'ABORTED', 'FAILED') NOT NULL,
    failure_reason TEXT,
    start_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    end_time TIMESTAMP NULL,
    CONSTRAINT fk_tx_request FOREIGN KEY (request_id) REFERENCES resource_requests(id) ON DELETE CASCADE,
    INDEX idx_tx_phase_time (phase, start_time DESC)
) ENGINE=InnoDB;

-- 6. Allocations (Centrally Recorded Successful Allocations)
CREATE TABLE IF NOT EXISTS allocations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tx_id VARCHAR(64) NOT NULL,
    request_id INT NOT NULL,
    warehouse_code VARCHAR(10) NOT NULL,
    resource_code VARCHAR(30) NOT NULL,
    allocated_quantity INT NOT NULL CHECK (allocated_quantity > 0),
    allocated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_alloc_request FOREIGN KEY (request_id) REFERENCES resource_requests(id) ON DELETE RESTRICT,
    CONSTRAINT fk_alloc_tx FOREIGN KEY (tx_id) REFERENCES distributed_tx_log(tx_id) ON DELETE RESTRICT,
    INDEX idx_alloc_request (request_id),
    INDEX idx_alloc_wh (warehouse_code)
) ENGINE=InnoDB;


