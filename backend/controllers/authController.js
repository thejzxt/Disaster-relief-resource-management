const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const centralPool = require('../config/centralDb');

function getJwtSecret() {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET environment variable is not configured in backend/.env.');
    }
    return process.env.JWT_SECRET;
}

async function getSetupStatus(req, res) {
    try {
        const [rows] = await centralPool.query(`SELECT COUNT(*) as count FROM users WHERE role = 'ADMIN'`);
        const setupRequired = rows[0].count === 0;
        return res.json({
            success: true,
            setupRequired,
            adminExists: rows[0].count > 0
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

async function setupInitialAdmin(req, res) {
    try {
        const [adminCheck] = await centralPool.query(`SELECT COUNT(*) as count FROM users WHERE role = 'ADMIN'`);
        if (adminCheck[0].count > 0) {
            return res.status(403).json({
                success: false,
                message: 'Forbidden: Initial administrator setup is permanently disabled. An administrator account already exists.'
            });
        }

        const { username, password, fullName } = req.body;

        if (!username || !password || !fullName) {
            return res.status(400).json({
                success: false,
                message: 'Username, password, and full name are required.'
            });
        }

        const trimmedUsername = username.trim();
        const trimmedFullName = fullName.trim();

        if (trimmedUsername.length < 3) {
            return res.status(400).json({
                success: false,
                message: 'Username must be at least 3 characters long.'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password must be at least 8 characters long for security compliance.'
            });
        }

        const [existing] = await centralPool.query(`SELECT id FROM users WHERE username = ?`, [trimmedUsername]);
        if (existing.length > 0) {
            return res.status(409).json({
                success: false,
                message: `Username '${trimmedUsername}' is already registered in the system.`
            });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const [insertRes] = await centralPool.query(
            `INSERT INTO users (username, password_hash, role, warehouse_code, relief_centre_id, full_name, is_active) 
             VALUES (?, ?, 'ADMIN', NULL, NULL, ?, TRUE)`,
            [trimmedUsername, passwordHash, trimmedFullName]
        );
        const adminId = insertRes.insertId;

        return res.status(201).json({
            success: true,
            message: 'Initial administrator account created successfully. The setup endpoint is now permanently locked. You may now sign in.'
        });

    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

async function login(req, res) {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Username and password are required.'
            });
        }

        const [rows] = await centralPool.query(
            `SELECT u.id, u.username, u.password_hash, u.role, u.warehouse_code, u.relief_centre_id, u.full_name, u.is_active,
                    rc.centre_name AS assigned_centre_name, rc.district, rc.severity_level
             FROM users u
             LEFT JOIN relief_centres rc ON u.relief_centre_id = rc.id
             WHERE u.username = ?`,
            [username.trim()]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password.'
            });
        }

        const user = rows[0];

        if (user.role !== 'ADMIN' && user.role !== 'RELIEF_OPERATOR') {
            return res.status(403).json({
                success: false,
                message: 'Access restricted: Only Administrator and Relief Operator accounts can access this system.'
            });
        }

        if (user.is_active === 0 || user.is_active === false) {
            return res.status(403).json({
                success: false,
                message: 'Your account has been deactivated. Please contact your system administrator.'
            });
        }

        const isMatch = await bcrypt.compare(password, user.password_hash);
        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password.'
            });
        }

        const payload = {
            id: user.id,
            username: user.username,
            role: user.role,
            relief_centre_id: user.relief_centre_id,
            assigned_centre_name: user.assigned_centre_name,
            district: user.district,
            severity_level: user.severity_level,
            full_name: user.full_name
        };

        const token = jwt.sign(payload, getJwtSecret(), { expiresIn: '12h' });

        return res.json({
            success: true,
            message: 'Authentication successful.',
            token,
            user: payload
        });

    } catch (err) {
        console.error('Login error:', err);
        return res.status(500).json({
            success: false,
            message: 'Server error during authentication: ' + err.message
        });
    }
}

async function getMe(req, res) {
    try {
        const [rows] = await centralPool.query(
            `SELECT u.id, u.username, u.role, u.warehouse_code, u.relief_centre_id, u.full_name, u.is_active,
                    rc.centre_name AS assigned_centre_name, rc.district, rc.severity_level
             FROM users u
             LEFT JOIN relief_centres rc ON u.relief_centre_id = rc.id
             WHERE u.id = ?`,
            [req.user.id]
        );

        if (rows.length === 0 || !rows[0].is_active) {
            return res.status(401).json({ success: false, message: 'Account invalid or deactivated.' });
        }

        return res.json({
            success: true,
            user: rows[0]
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: err.message
        });
    }
}

async function listUsers(req, res) {
    try {
        const [rows] = await centralPool.query(
            `SELECT u.id, u.username, u.role, u.warehouse_code, u.relief_centre_id, u.full_name, u.is_active, u.created_at,
                    rc.centre_name AS relief_centre_name, rc.district AS relief_centre_district
             FROM users u
             LEFT JOIN relief_centres rc ON u.relief_centre_id = rc.id
             ORDER BY u.id ASC`
        );
        return res.json({
            success: true,
            users: rows
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: err.message
        });
    }
}

async function createUser(req, res) {
    try {
        const { username, password, fullName, role, reliefCentreId } = req.body;

        if (!username || !fullName || !role) {
            return res.status(400).json({
                success: false,
                message: 'Username, fullName, and role are required.'
            });
        }

        const validRoles = ['ADMIN', 'RELIEF_OPERATOR'];
        if (!validRoles.includes(role)) {
            return res.status(400).json({
                success: false,
                message: `Invalid role. Allowed roles are: ${validRoles.join(', ')}`
            });
        }

        if (!password || password.trim().length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password is required and must be at least 8 characters long.'
            });
        }

        const effectivePassword = password.trim();

        let finalReliefCentreId = null;

        if (role === 'RELIEF_OPERATOR') {
            if (!reliefCentreId) {
                return res.status(400).json({
                    success: false,
                    message: 'Relief Centre Operators must be assigned to a valid Relief Centre.'
                });
            }
            const [centreCheck] = await centralPool.query('SELECT id FROM relief_centres WHERE id = ?', [reliefCentreId]);
            if (centreCheck.length === 0) {
                return res.status(400).json({ success: false, message: 'Selected relief centre does not exist.' });
            }
            finalReliefCentreId = parseInt(reliefCentreId, 10);
        }

        const [existing] = await centralPool.query('SELECT id FROM users WHERE username = ?', [username.trim()]);
        if (existing.length > 0) {
            return res.status(400).json({ success: false, message: `Username [${username.trim()}] is already taken.` });
        }

        const passwordHash = await bcrypt.hash(effectivePassword, 10);

        const [result] = await centralPool.query(
            `INSERT INTO users (username, password_hash, role, warehouse_code, relief_centre_id, full_name, is_active) 
             VALUES (?, ?, ?, NULL, ?, ?, TRUE)`,
            [username.trim(), passwordHash, role, finalReliefCentreId, fullName.trim()]
        );

        const newUserId = result.insertId;

        return res.status(201).json({
            success: true,
            message: `User [${username.trim()}] created successfully as ${role}.`,
            userId: newUserId,
            user: {
                id: newUserId,
                username: username.trim(),
                role,
                relief_centre_id: finalReliefCentreId,
                full_name: fullName.trim(),
                is_active: true
            }
        });

    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

async function updateUser(req, res) {
    try {
        const { id } = req.params;
        const { fullName, role, warehouseCode, reliefCentreId } = req.body;

        const [users] = await centralPool.query('SELECT * FROM users WHERE id = ?', [id]);
        if (users.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        const targetUser = users[0];
        const validRoles = ['ADMIN', 'RELIEF_OPERATOR'];
        const newRole = role || targetUser.role;

        if (!validRoles.includes(newRole)) {
            return res.status(400).json({ success: false, message: 'Invalid role. Permitted roles: ADMIN, RELIEF_OPERATOR' });
        }

        let finalReliefCentreId = null;

        if (newRole === 'RELIEF_OPERATOR') {
            const centre = reliefCentreId || targetUser.relief_centre_id;
            if (!centre) {
                return res.status(400).json({ success: false, message: 'Relief centre assignment required for Relief Operators.' });
            }
            finalReliefCentreId = parseInt(centre, 10);
        }

        await centralPool.query(
            `UPDATE users 
             SET full_name = ?, role = ?, warehouse_code = NULL, relief_centre_id = ? 
             WHERE id = ?`,
            [fullName ? fullName.trim() : targetUser.full_name, newRole, finalReliefCentreId, id]
        );

        return res.json({
            success: true,
            message: `User [${targetUser.username}] updated successfully.`
        });

    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

async function toggleUserStatus(req, res) {
    try {
        const { id } = req.params;
        const { isActive } = req.body;

        if (parseInt(id, 10) === req.user.id) {
            return res.status(400).json({ success: false, message: 'Security restriction: You cannot deactivate your own administrative account.' });
        }

        const [users] = await centralPool.query('SELECT id, username, is_active FROM users WHERE id = ?', [id]);
        if (users.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        const targetUser = users[0];
        const newStatus = isActive !== undefined ? (isActive ? 1 : 0) : (targetUser.is_active ? 0 : 1);

        await centralPool.query('UPDATE users SET is_active = ? WHERE id = ?', [newStatus, id]);

        return res.json({
            success: true,
            message: `User [${targetUser.username}] has been ${newStatus ? 'activated' : 'deactivated'}.`
        });

    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

async function resetUserPassword(req, res) {
    try {
        const { id } = req.params;
        const { newPassword } = req.body;

        if (!newPassword || newPassword.length < 8) {
            return res.status(400).json({ success: false, message: 'New password must be at least 8 characters long.' });
        }

        const [users] = await centralPool.query('SELECT id, username FROM users WHERE id = ?', [id]);
        if (users.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        const targetUser = users[0];
        const passwordHash = await bcrypt.hash(newPassword, 10);

        await centralPool.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, id]);

        return res.json({
            success: true,
            message: `Password for user [${targetUser.username}] has been reset successfully.`
        });

    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

module.exports = {
    getSetupStatus,
    setupInitialAdmin,
    login,
    getMe,
    listUsers,
    createUser,
    updateUser,
    toggleUserStatus,
    resetUserPassword
};
