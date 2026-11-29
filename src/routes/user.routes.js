const express = require('express');
const userController = require('../controllers/user.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { resumeUpload } = require('../middlewares/upload.middleware');
const { validateUpdateProfile } = require('../validators/schemas');

const router = express.Router();

router.get('/profile', authenticate, userController.getProfile);
router.put('/profile', authenticate, validateUpdateProfile, userController.updateProfile);
router.post(
  '/profile/resume',
  authenticate,
  resumeUpload.single('resume'),
  userController.uploadResume
);

// Admin user management
router.get('/', authenticate, authorize('admin'), userController.listUsers);
router.patch('/:id/status', authenticate, authorize('admin'), userController.toggleUserStatus);

module.exports = router;
