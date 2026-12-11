-- =====================================================================
-- Distributed Disaster Relief Resource Management System
-- Thrissur Warehouse Node Seed Data
-- Database: warehouse_thrissur_db
-- =====================================================================

USE warehouse_thrissur_db;

-- 1. Warehouse Metadata
INSERT INTO warehouse_info (warehouse_code, warehouse_name, district, address, manager_name, manager_contact, capacity_sqft)
VALUES ('TCR', 'Thrissur Central Relief Hub', 'Thrissur', 'Civil Station Road, Ramavarmapuram, Thrissur - 680631', 'Suresh Kumar', '+91 94471 23456', 25000)
ON DUPLICATE KEY UPDATE warehouse_name = VALUES(warehouse_name);

-- 2. Resource Master
INSERT INTO resources (resource_code, resource_name, category, unit_of_measure, description) VALUES
('FOOD_PKT', 'Emergency Ready-to-Eat Food Packets', 'Food & Ration', 'Packets', 'High-calorie non-perishable relief ration packets'),
('WATER_LITRE', 'Purified Bottled Drinking Water', 'Water & Sanitation', 'Litres', '1-Litre safe drinking water bottles'),
('MED_KIT', 'Essential Emergency Medicine Kits', 'Medical', 'Kits', 'Standard emergency disaster medical kit with antibiotics & ORS'),
('BLANKET', 'Thermal Winter Relief Blankets', 'Shelter & Bedding', 'Pieces', 'Fleece thermal insulating emergency relief blankets'),
('CLOTH_SET', 'Adult & Children Emergency Clothing Sets', 'Clothing', 'Sets', 'Durable emergency disaster replacement clothing kits'),
('FIRST_AID', 'Trauma First-Aid Supplies Kit', 'Medical', 'Kits', 'Bandages, antiseptics, gauze, splints, and burn dressing')
ON DUPLICATE KEY UPDATE resource_name = VALUES(resource_name);

-- 3. Initial Authoritative Inventory for Thrissur
-- Thrissur has 300 Food Packets (as described in the project scenario!)
INSERT INTO inventory (warehouse_code, resource_code, available_quantity, safety_stock_threshold) VALUES
('TCR', 'FOOD_PKT', 300, 50),
('TCR', 'WATER_LITRE', 800, 100),
('TCR', 'MED_KIT', 150, 25),
('TCR', 'BLANKET', 400, 50),
('TCR', 'CLOTH_SET', 250, 40),
('TCR', 'FIRST_AID', 120, 20)
ON DUPLICATE KEY UPDATE 
    available_quantity = VALUES(available_quantity);

