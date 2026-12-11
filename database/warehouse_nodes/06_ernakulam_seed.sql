-- =====================================================================
-- Distributed Disaster Relief Resource Management System
-- Ernakulam Warehouse Node Seed Data
-- Database: warehouse_ernakulam_db
-- =====================================================================

USE warehouse_ernakulam_db;

-- 1. Warehouse Metadata
INSERT INTO warehouse_info (warehouse_code, warehouse_name, district, address, manager_name, manager_contact, capacity_sqft)
VALUES ('EKM', 'Ernakulam Coastal & Regional Logistics Base', 'Ernakulam', 'Seaport-Airport Road, Kalamassery, Kochi - 682033', 'Anand Varma', '+91 94473 45678', 40000)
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

-- 3. Initial Authoritative Inventory for Ernakulam
-- Ernakulam has 100 Food Packets (as described in the project scenario!)
INSERT INTO inventory (warehouse_code, resource_code, available_quantity, safety_stock_threshold) VALUES
('EKM', 'FOOD_PKT', 100, 30),
('EKM', 'WATER_LITRE', 1500, 200),
('EKM', 'MED_KIT', 200, 35),
('EKM', 'BLANKET', 500, 60),
('EKM', 'CLOTH_SET', 300, 50),
('EKM', 'FIRST_AID', 150, 30)
ON DUPLICATE KEY UPDATE 
    available_quantity = VALUES(available_quantity);

