const express = require('express');
const router = express.Router();
const requestController = require('../controllers/requestController');
const authenticateToken = require('../middleware/auth');
const { requireRole } = require('../middleware/roleCheck');

// Relief centres list
router.get('/centres', authenticateToken, requestController.getReliefCentres);

// Submit resource request (Relief Operators and Admins)
router.post('/', authenticateToken, requireRole(['RELIEF_OPERATOR', 'ADMIN']), requestController.createRequest);

// List all requests with filters
router.get('/', authenticateToken, requestController.getRequests);

// Request details by id
router.get('/:id', authenticateToken, requestController.getRequestById);

// Cancel eligible request
router.patch('/:id/cancel', authenticateToken, requireRole(['RELIEF_OPERATOR', 'ADMIN']), requestController.cancelRequest);

module.exports = router;

