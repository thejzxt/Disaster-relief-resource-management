-- =====================================================================
-- Distributed Disaster Relief Resource Management System
-- Palakkad Warehouse Node Seed Data
-- Database: warehouse_palakkad_db
-- =====================================================================

USE warehouse_palakkad_db;

-- 1. Warehouse Metadata
INSERT INTO warehouse_info (warehouse_code, warehouse_name, district, address, manager_name, manager_contact, capacity_sqft)
VALUES ('PKD', 'Palakkad Emergency Resource Depot', 'Palakkad', 'KINFRA Integrated Industrial Park, Kanjikode, Palakkad - 678621', 'Rajesh Menon', '+91 94472 34567', 30000)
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

-- 3. Initial Authoritative Inventory for Palakkad
-- Palakkad has 200 Food Packets (as described in the project scenario!)
INSERT INTO inventory (warehouse_code, resource_code, available_quantity, safety_stock_threshold) VALUES
('PKD', 'FOOD_PKT', 200, 40),
('PKD', 'WATER_LITRE', 1200, 150),
('PKD', 'MED_KIT', 90, 20),
('PKD', 'BLANKET', 350, 40),
('PKD', 'CLOTH_SET', 220, 30),
('PKD', 'FIRST_AID', 80, 15)
ON DUPLICATE KEY UPDATE 
    available_quantity = VALUES(available_quantity);

