-- =====================================================================
-- Distributed Disaster Relief Resource Management System
-- Warehouse Node Stored Procedures
-- Applied to: warehouse_thrissur_db, warehouse_palakkad_db, warehouse_ernakulam_db
-- =====================================================================

DROP PROCEDURE IF EXISTS sp_get_warehouse_stock_health;
DROP PROCEDURE IF EXISTS sp_reserve_stock_conditional;

DELIMITER $$

-- Procedure: Assess warehouse stock health, available units, and low-stock alerts
CREATE PROCEDURE sp_get_warehouse_stock_health(
    IN p_warehouse_code VARCHAR(10)
)
BEGIN
    SELECT 
        w.warehouse_code,
        w.warehouse_name,
        w.district,
        COUNT(i.id) AS total_tracked_items,
        COALESCE(SUM(i.available_quantity), 0) AS total_available_units,
        SUM(CASE WHEN i.available_quantity <= i.safety_stock_threshold THEN 1 ELSE 0 END) AS critical_low_stock_items,
        ROUND((SUM(CASE WHEN i.available_quantity > i.safety_stock_threshold THEN 1 ELSE 0 END) / NULLIF(COUNT(i.id), 0)) * 100, 2) AS health_ratio_pct
    FROM warehouse_info w
    LEFT JOIN inventory i ON w.warehouse_code = i.warehouse_code
    WHERE w.warehouse_code = p_warehouse_code
    GROUP BY w.warehouse_code, w.warehouse_name, w.district;
END$$

DELIMITER ;
