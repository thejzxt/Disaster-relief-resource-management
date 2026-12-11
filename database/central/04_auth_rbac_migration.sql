-- =====================================================================
-- Distributed Disaster Relief Resource Management System
-- Migration 04: RBAC & Authentication Security Enhancements
-- Node: disaster_relief_central
-- =====================================================================

USE disaster_relief_central;

-- 1. Add relief_centre_id to users table for RELIEF_OPERATOR assignment
-- Check and add column if not exists
SET @col_exists = 0;
SELECT COUNT(*) INTO @col_exists 
FROM information_schema.COLUMNS 
WHERE TABLE_SCHEMA = 'disaster_relief_central' 
  AND TABLE_NAME = 'users' 
  AND COLUMN_NAME = 'relief_centre_id';

SET @sql = IF(@col_exists = 0, 
    'ALTER TABLE users ADD COLUMN relief_centre_id INT NULL AFTER warehouse_code, ADD CONSTRAINT fk_user_relief_centre FOREIGN KEY (relief_centre_id) REFERENCES relief_centres(id) ON DELETE SET NULL', 
    'SELECT "Column relief_centre_id already exists"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Add is_active column for account activation/deactivation
SET @col_active_exists = 0;
SELECT COUNT(*) INTO @col_active_exists 
FROM information_schema.COLUMNS 
WHERE TABLE_SCHEMA = 'disaster_relief_central' 
  AND TABLE_NAME = 'users' 
  AND COLUMN_NAME = 'is_active';

SET @sql_active = IF(@col_active_exists = 0, 
    'ALTER TABLE users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE AFTER full_name', 
    'SELECT "Column is_active already exists"');
PREPARE stmt_active FROM @sql_active;
EXECUTE stmt_active;
DEALLOCATE PREPARE stmt_active;

-- 3. Update existing operators with assigned relief centres if currently NULL
UPDATE users SET relief_centre_id = 1 WHERE username = 'operator_wayanad' AND relief_centre_id IS NULL;
UPDATE users SET relief_centre_id = 2 WHERE username = 'operator_aluva' AND relief_centre_id IS NULL;

