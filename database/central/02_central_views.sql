-- =====================================================================
-- Distributed Disaster Relief Resource Management System
-- Central Coordinator Database Views
-- Node: disaster_relief_central
-- =====================================================================

USE disaster_relief_central;

-- 1. View: Pending & Active Relief Requests Queue
CREATE OR REPLACE VIEW v_pending_requests_queue AS
SELECT 
    r.id AS request_id,
    rc.centre_name,
    rc.district,
    rc.severity_level,
    r.resource_code,
    c.resource_name,
    c.unit,
    r.requested_quantity,
    r.allocated_quantity,
    (r.requested_quantity - r.allocated_quantity) AS remaining_quantity,
    r.status,
    r.priority,
    u.full_name AS requested_by,
    r.created_at
FROM resource_requests r
JOIN relief_centres rc ON r.relief_centre_id = rc.id
JOIN resource_catalog c ON r.resource_code = c.resource_code
JOIN users u ON r.requested_by_user_id = u.id
WHERE r.status IN ('PENDING', 'PROCESSING', 'PARTIALLY_ALLOCATED')
ORDER BY 
    CASE r.priority 
        WHEN 'URGENT' THEN 1 
        WHEN 'HIGH' THEN 2 
        WHEN 'NORMAL' THEN 3 
    END,
    r.created_at ASC;


