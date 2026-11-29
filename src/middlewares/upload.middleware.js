const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const config = require('../config/env');
const { BadRequestError } = require('../utils/errors');

function createStorage(subfolder) {
  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      const targetDir = path.join(config.uploadDir, subfolder);
      fs.mkdirSync(targetDir, { recursive: true });
      cb(null, targetDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      cb(null, uniqueName);
    },
  });
}

const resumeUpload = multer({
  storage: createStorage('resumes'),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedExt = new Set(['.pdf', '.doc', '.docx']);
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedExt.has(ext)) {
      return cb(new BadRequestError('Only PDF, DOC, and DOCX resume files are allowed'));
    }
    return cb(null, true);
  },
});

const logoUpload = multer({
  storage: createStorage('logos'),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedExt = new Set(['.png', '.jpg', '.jpeg', '.webp']);
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedExt.has(ext)) {
      return cb(new BadRequestError('Only PNG, JPG, JPEG, and WEBP logo images are allowed'));
    }
    return cb(null, true);
  },
});

module.exports = {
  resumeUpload,
  logoUpload,
};
