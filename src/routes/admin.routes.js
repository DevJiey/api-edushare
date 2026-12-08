const express = require('express');
const {
  listUsers,
  updateUserStatus,
  getAdminStats,
  listAdminResources,
  updateResourceStatus,
  deleteAdminResource,
  listAdminReports,
  resolveAdminReport,
} = require('../controllers/admin.controller');
const { authenticate, requireActive, requireRole } = require('../middleware/auth');

const router = express.Router();

// All /api/admin routes require an authenticated, active Admin
router.use(authenticate, requireActive, requireRole('admin'));

// Sprint 1: Account Approval
router.get('/users', listUsers);
router.patch('/users/:id/status', updateUserStatus);

// Sprint 4: Impact Analytics
router.get('/stats', getAdminStats);

// Sprint 2: Resource Moderation Queue
router.get('/resources', listAdminResources);
router.patch('/resources/:id/status', updateResourceStatus);
router.delete('/resources/:id', deleteAdminResource);

// Sprint 4: Content Reports & Takedown
router.get('/reports', listAdminReports);
router.patch('/reports/:id/status', resolveAdminReport);

module.exports = router;
