const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authenticateToken = require('../middleware/auth');
const { requireRole } = require('../middleware/roleCheck');

// Public endpoints (Strictly limited to sign-in and first-time setup detection)
router.get('/setup-status', authController.getSetupStatus);
router.post('/setup-admin', authController.setupInitialAdmin);
router.post('/login', authController.login);

// Authenticated session
router.get('/me', authenticateToken, authController.getMe);

// Admin-only user management endpoints
router.get('/users', authenticateToken, requireRole(['ADMIN']), authController.listUsers);
router.post('/users', authenticateToken, requireRole(['ADMIN']), authController.createUser);
router.put('/users/:id', authenticateToken, requireRole(['ADMIN']), authController.updateUser);
router.patch('/users/:id/status', authenticateToken, requireRole(['ADMIN']), authController.toggleUserStatus);
router.post('/users/:id/reset-password', authenticateToken, requireRole(['ADMIN']), authController.resetUserPassword);

module.exports = router;
