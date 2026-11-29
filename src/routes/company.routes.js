const express = require('express');
const companyController = require('../controllers/company.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { logoUpload } = require('../middlewares/upload.middleware');
const { validateCompany } = require('../validators/schemas');

const router = express.Router();

router.get('/', companyController.listCompanies);
router.get('/my', authenticate, authorize('recruiter', 'admin'), companyController.listMyCompanies);
router.get('/:id', companyController.getCompanyById);

router.post(
  '/',
  authenticate,
  authorize('recruiter', 'admin'),
  validateCompany(true),
  companyController.createCompany
);
router.put(
  '/:id',
  authenticate,
  authorize('recruiter', 'admin'),
  validateCompany(false),
  companyController.updateCompany
);
router.post(
  '/:id/logo',
  authenticate,
  authorize('recruiter', 'admin'),
  logoUpload.single('logo'),
  companyController.uploadCompanyLogo
);
router.delete('/:id', authenticate, authorize('recruiter', 'admin'), companyController.deleteCompany);

module.exports = router;
