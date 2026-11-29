const express = require('express');
const jobController = require('../controllers/job.controller');
const { authenticate, optionalAuth, authorize } = require('../middlewares/auth.middleware');
const { validateJob, validateJobStatus } = require('../validators/schemas');

const router = express.Router();

router.get('/', jobController.listJobs);
router.get('/my', authenticate, authorize('recruiter', 'admin'), jobController.listMyJobs);
router.get('/saved/me', authenticate, authorize('candidate'), jobController.listSavedJobs);
router.get('/:id', optionalAuth, jobController.getJobById);

router.post(
  '/',
  authenticate,
  authorize('recruiter', 'admin'),
  validateJob(true),
  jobController.createJob
);
router.put(
  '/:id',
  authenticate,
  authorize('recruiter', 'admin'),
  validateJob(false),
  jobController.updateJob
);
router.patch(
  '/:id/status',
  authenticate,
  authorize('recruiter', 'admin'),
  validateJobStatus,
  jobController.updateJobStatus
);
router.delete('/:id', authenticate, authorize('recruiter', 'admin'), jobController.deleteJob);
router.post('/:id/save', authenticate, authorize('candidate'), jobController.toggleSaveJob);

module.exports = router;
