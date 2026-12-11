/**
 * Role-Based Access Control (RBAC) Middleware
 * Enforces role boundaries:
 * - ADMIN
 * - RELIEF_OPERATOR
 */

function requireRole(allowedRoles = []) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ 
                success: false, 
                message: 'Unauthorized: No active user session.' 
            });
        }

        const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

        if (!roles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: `Forbidden: Role [${req.user.role}] does not have permission for this resource. Required: [${roles.join(', ')}]`
            });
        }

        next();
    };
}

module.exports = { requireRole };

