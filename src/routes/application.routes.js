const express = require('express');
const applicationController = require('../controllers/application.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { resumeUpload } = require('../middlewares/upload.middleware');
const { validateApplicationStatus } = require('../validators/schemas');

const router = express.Router();

router.post(
  '/jobs/:jobId/apply',
  authenticate,
  authorize('candidate'),
  resumeUpload.single('resume'),
  applicationController.applyToJob
);
router.get('/my', authenticate, authorize('candidate'), applicationController.listMyApplications);
router.get(
  '/jobs/:jobId',
  authenticate,
  authorize('recruiter', 'admin'),
  applicationController.listJobApplications
);
router.get('/:id', authenticate, applicationController.getApplicationById);
router.patch(
  '/:id/status',
  authenticate,
  authorize('recruiter', 'admin'),
  validateApplicationStatus,
  applicationController.updateApplicationStatus
);
router.patch(
  '/:id/withdraw',
  authenticate,
  authorize('candidate'),
  applicationController.withdrawApplication
);

module.exports = router;
