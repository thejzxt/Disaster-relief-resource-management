-- =====================================================================
-- Distributed Disaster Relief Resource Management System
-- Central Coordinator Database Seed Data
-- Database: disaster_relief_central
-- =====================================================================

USE disaster_relief_central;

-- 1. Standard Resource Catalog
INSERT INTO resource_catalog (resource_code, resource_name, category, unit, description) VALUES
('FOOD_PKT', 'Emergency Ready-to-Eat Food Packets', 'Food & Ration', 'Packets', 'High-calorie non-perishable relief ration packets'),
('WATER_LITRE', 'Purified Bottled Drinking Water', 'Water & Sanitation', 'Litres', '1-Litre safe drinking water bottles'),
('MED_KIT', 'Essential Emergency Medicine Kits', 'Medical', 'Kits', 'Standard emergency disaster medical kit with antibiotics & ORS'),
('BLANKET', 'Thermal Winter Relief Blankets', 'Shelter & Bedding', 'Pieces', 'Fleece thermal insulating emergency relief blankets'),
('CLOTH_SET', 'Adult & Children Emergency Clothing Sets', 'Clothing', 'Sets', 'Durable emergency disaster replacement clothing kits'),
('FIRST_AID', 'Trauma First-Aid Supplies Kit', 'Medical', 'Kits', 'Bandages, antiseptics, gauze, splints, and burn dressing')
ON DUPLICATE KEY UPDATE resource_name = VALUES(resource_name);

-- 2. Relief Centres (Frontline Disaster Camps)
INSERT INTO relief_centres (id, centre_name, district, contact_person, contact_phone, severity_level) VALUES
(1, 'Meppadi Disaster Relief Camp', 'Wayanad', 'Camp Coordinator (Wayanad)', '+91 00000 00001', 'CRITICAL'),
(2, 'Aluva Priyadarshini Municipal Relief Camp', 'Ernakulam', 'Camp Coordinator (Aluva)', '+91 00000 00002', 'HIGH'),
(3, 'Nilambur Flood Relief Centre', 'Malappuram', 'Camp Coordinator (Nilambur)', '+91 00000 00003', 'HIGH'),
(4, 'Chalakudy Riverbank Evacuation Shelter', 'Thrissur', 'Camp Coordinator (Chalakudy)', '+91 00000 00004', 'MEDIUM'),
(5, 'Attappadi Tribal Health Emergency Depot', 'Palakkad', 'Camp Coordinator (Attappadi)', '+91 00000 00005', 'CRITICAL')
ON DUPLICATE KEY UPDATE centre_name = VALUES(centre_name);

-- Note: Create the initial Administrator via `npm run setup:admin` (or the Login page
-- First-Time Setup prompt) and provision Relief Operator accounts as Admin.
