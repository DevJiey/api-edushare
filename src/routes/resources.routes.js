const express = require('express');
const {
  listApprovedResources,
  listMyResources,
  createResource,
  toggleUpvote,
  downloadResource,
  toggleInstructorVerify,
  reportResource,
} = require('../controllers/resources.controller');
const {
  authenticate,
  optionalAuthenticate,
  requireActive,
  requireRole,
} = require('../middleware/auth');
const { uploadResource } = require('../middleware/upload');

const router = express.Router();

// Sprint 3: Hybrid Search & Filter (optional auth to include user_upvoted state)
router.get('/', optionalAuthenticate, listApprovedResources);

// Sprint 2: Logged-in user's own submissions
router.get('/mine', authenticate, listMyResources);

// Sprint 2: Upload a new resource (active verified accounts only)
router.post('/', authenticate, requireActive, uploadResource.single('file'), createResource);

// Sprint 3: Single-click offline file download
router.get('/:id/download', optionalAuthenticate, downloadResource);

// Sprint 3: Upvote toggle (composite PK prevents duplicate upvotes)
router.post('/:id/upvote', authenticate, requireActive, toggleUpvote);

// Sprint 4: Instructor-only verification badge toggle
router.patch(
  '/:id/verify',
  authenticate,
  requireActive,
  requireRole('instructor'),
  toggleInstructorVerify
);

// Sprint 4: Content flag / copyright & inaccuracy report
router.post('/:id/report', authenticate, requireActive, reportResource);

module.exports = router;
