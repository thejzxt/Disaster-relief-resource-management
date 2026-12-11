const centralPool = require('../config/centralDb');

/**
 * List Relief Centres
 */
async function getReliefCentres(req, res) {
    try {
        let query = 'SELECT * FROM relief_centres';
        const params = [];

        // If Relief Operator, optionally return only their assigned centre or all for reference
        if (req.user && req.user.role === 'RELIEF_OPERATOR' && req.user.relief_centre_id) {
            query += ' WHERE id = ?';
            params.push(req.user.relief_centre_id);
        } else {
            query += ' ORDER BY district, centre_name';
        }

        const [rows] = await centralPool.query(query, params);
        return res.json({ success: true, centres: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

/**
 * Submit New Resource Request
 * Strict Ownership Enforcement: Relief Operators can only request for their assigned centre!
 */
async function createRequest(req, res) {
    try {
        const { reliefCentreId, resourceCode, requestedQuantity, priority, reason, additionalDetails, remarks } = req.body;

        if (!resourceCode || !requestedQuantity) {
            return res.status(400).json({ 
                success: false, 
                message: 'resourceCode and requestedQuantity are required.' 
            });
        }

        let targetCentreId = reliefCentreId;

        // Scoping for Relief Operator
        if (req.user.role === 'RELIEF_OPERATOR') {
            if (!req.user.relief_centre_id) {
                return res.status(403).json({
                    success: false,
                    message: 'Forbidden: You have not been assigned to a relief centre yet. Contact your administrator.'
                });
            }

            if (reliefCentreId && parseInt(reliefCentreId, 10) !== req.user.relief_centre_id) {
                return res.status(403).json({
                    success: false,
                    message: 'Forbidden: You are strictly restricted to submitting requests for your assigned relief centre.'
                });
            }
            targetCentreId = req.user.relief_centre_id;
        } else if (!targetCentreId) {
            return res.status(400).json({ success: false, message: 'reliefCentreId is required.' });
        }

        const qty = parseInt(requestedQuantity, 10);
        if (isNaN(qty) || qty <= 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Requested quantity must be a positive integer.' 
            });
        }

        const validPriorities = ['CRITICAL', 'URGENT', 'HIGH', 'NORMAL'];
        const normalizedPriority = (priority && typeof priority === 'string') ? priority.toUpperCase() : 'NORMAL';
        const reqPriority = validPriorities.includes(normalizedPriority) ? normalizedPriority : 'NORMAL';

        const finalReason = reason ? reason.trim() : null;
        const finalDetails = additionalDetails ? additionalDetails.trim() : null;
        const finalRemarks = remarks ? remarks.trim() : (finalReason ? `${finalReason}${finalDetails ? ' | ' + finalDetails : ''}` : '');

        const [result] = await centralPool.query(
            `INSERT INTO resource_requests (
                relief_centre_id, requested_by_user_id, resource_code, 
                requested_quantity, priority, reason, additional_details, remarks, status
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
            [targetCentreId, req.user.id, resourceCode, qty, reqPriority, finalReason, finalDetails, finalRemarks]
        );

        return res.status(201).json({
            success: true,
            message: 'Resource request registered successfully.',
            requestId: result.insertId
        });

    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

/**
 * Get All Resource Requests (with role-based scoping)
 */
async function getRequests(req, res) {
    try {
        const { status, priority, centreId } = req.query;

        let query = `
            SELECT 
                r.*, 
                rc.centre_name, 
                rc.district, 
                rc.severity_level,
                c.resource_name, 
                c.unit,
                u.full_name AS requested_by
            FROM resource_requests r
            JOIN relief_centres rc ON r.relief_centre_id = rc.id
            JOIN resource_catalog c ON r.resource_code = c.resource_code
            JOIN users u ON r.requested_by_user_id = u.id
            WHERE 1=1
        `;
        const params = [];

        // Strict Role Scoping
        if (req.user.role === 'RELIEF_OPERATOR') {
            query += ' AND r.relief_centre_id = ?';
            params.push(req.user.relief_centre_id || -1);
        } else if (centreId) {
            query += ' AND r.relief_centre_id = ?';
            params.push(centreId);
        }

        if (status) {
            if (Array.isArray(status)) {
                query += ` AND r.status IN (${status.map(() => '?').join(', ')})`;
                params.push(...status);
            } else if (typeof status === 'string' && status.includes(',')) {
                const statusList = status.split(',').map(s => s.trim()).filter(Boolean);
                query += ` AND r.status IN (${statusList.map(() => '?').join(', ')})`;
                params.push(...statusList);
            } else {
                query += ' AND r.status = ?';
                params.push(status);
            }
        }
        if (priority) {
            if (Array.isArray(priority)) {
                query += ` AND r.priority IN (${priority.map(() => '?').join(', ')})`;
                params.push(...priority);
            } else if (typeof priority === 'string' && priority.includes(',')) {
                const priorityList = priority.split(',').map(p => p.trim()).filter(Boolean);
                query += ` AND r.priority IN (${priorityList.map(() => '?').join(', ')})`;
                params.push(...priorityList);
            } else {
                query += ' AND r.priority = ?';
                params.push(priority);
            }
        }

        query += ' ORDER BY r.created_at DESC';

        const [rows] = await centralPool.query(query, params);
        return res.json({ success: true, requests: rows });

    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

/**
 * Get Single Request Details (with allocations)
 */
async function getRequestById(req, res) {
    try {
        const { id } = req.params;

        const [requests] = await centralPool.query(
            `SELECT r.*, rc.centre_name, rc.district, c.resource_name, c.unit 
             FROM resource_requests r
             JOIN relief_centres rc ON r.relief_centre_id = rc.id
             JOIN resource_catalog c ON r.resource_code = c.resource_code
             WHERE r.id = ?`,
            [id]
        );

        if (requests.length === 0) {
            return res.status(404).json({ success: false, message: 'Request not found.' });
        }

        const request = requests[0];

        // Ownership authorization check for Relief Operator
        if (req.user.role === 'RELIEF_OPERATOR' && request.relief_centre_id !== req.user.relief_centre_id) {
            return res.status(403).json({ success: false, message: 'Forbidden: Access denied to requests outside your assigned relief centre.' });
        }

        const [allocations] = await centralPool.query(
            `SELECT a.* 
             FROM allocations a
             WHERE a.request_id = ?`,
            [id]
        );

        return res.json({
            success: true,
            request,
            allocations
        });

    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

/**
 * Cancel Request (Only allowed if PENDING and owned by the centre/user)
 */
async function cancelRequest(req, res) {
    try {
        const { id } = req.params;

        const [requests] = await centralPool.query('SELECT * FROM resource_requests WHERE id = ?', [id]);
        if (requests.length === 0) {
            return res.status(404).json({ success: false, message: 'Request not found.' });
        }

        const request = requests[0];

        // Ownership check for Relief Operator
        if (req.user.role === 'RELIEF_OPERATOR' && request.relief_centre_id !== req.user.relief_centre_id) {
            return res.status(403).json({ success: false, message: 'Forbidden: You cannot cancel requests belonging to other relief centres.' });
        }

        if (request.status !== 'PENDING') {
            return res.status(400).json({ 
                success: false, 
                message: `Unable to cancel: Request has already transitioned to [${request.status}].` 
            });
        }

        await centralPool.query(`UPDATE resource_requests SET status = 'CANCELLED' WHERE id = ?`, [id]);

        return res.json({ success: true, message: 'Request cancelled successfully.' });

    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

module.exports = {
    getReliefCentres,
    createRequest,
    getRequests,
    getRequestById,
    cancelRequest
};
