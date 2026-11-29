const express = require('express');
const statsController = require('../controllers/stats.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/recruiter', authenticate, authorize('recruiter', 'admin'), statsController.getRecruiterStats);
router.get('/admin', authenticate, authorize('admin'), statsController.getAdminStats);

module.exports = router;
