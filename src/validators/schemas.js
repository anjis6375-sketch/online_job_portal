const { BadRequestError } = require('../utils/errors');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WORK_MODES = ['onsite', 'remote', 'hybrid'];
const JOB_TYPES = ['full-time', 'part-time', 'contract', 'internship', 'freelance'];
const EXPERIENCE_LEVELS = ['entry', 'mid', 'senior', 'lead', 'executive'];
const JOB_STATUSES = ['draft', 'open', 'closed'];
const APPLICATION_STATUSES = ['pending', 'reviewing', 'shortlisted', 'interview', 'offered', 'rejected'];

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateOrThrow(errors) {
  if (errors.length > 0) {
    throw new BadRequestError('Validation failed', errors);
  }
}

function validateRegister(req, _res, next) {
  const { fullName, email, password, role } = req.body || {};
  const errors = [];

  if (!isNonEmptyString(fullName) || fullName.trim().length < 2) {
    errors.push({ field: 'fullName', message: 'Full name must be at least 2 characters' });
  }
  if (!isNonEmptyString(email) || !EMAIL_REGEX.test(email.trim())) {
    errors.push({ field: 'email', message: 'Valid email address is required' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    errors.push({ field: 'password', message: 'Password must be at least 6 characters' });
  }
  if (role !== undefined && !['candidate', 'recruiter'].includes(role)) {
    errors.push({ field: 'role', message: "Role must be either 'candidate' or 'recruiter'" });
  }

  validateOrThrow(errors);
  next();
}

function validateLogin(req, _res, next) {
  const { email, password } = req.body || {};
  const errors = [];

  if (!isNonEmptyString(email) || !EMAIL_REGEX.test(email.trim())) {
    errors.push({ field: 'email', message: 'Valid email address is required' });
  }
  if (!isNonEmptyString(password)) {
    errors.push({ field: 'password', message: 'Password is required' });
  }

  validateOrThrow(errors);
  next();
}

function validateChangePassword(req, _res, next) {
  const { currentPassword, newPassword } = req.body || {};
  const errors = [];

  if (!isNonEmptyString(currentPassword)) {
    errors.push({ field: 'currentPassword', message: 'Current password is required' });
  }
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    errors.push({ field: 'newPassword', message: 'New password must be at least 6 characters' });
  }

  validateOrThrow(errors);
  next();
}

function validateUpdateProfile(req, _res, next) {
  const { fullName, experienceYears, skills } = req.body || {};
  const errors = [];

  if (fullName !== undefined && (!isNonEmptyString(fullName) || fullName.trim().length < 2)) {
    errors.push({ field: 'fullName', message: 'Full name must be at least 2 characters' });
  }
  if (
    experienceYears !== undefined &&
    (!Number.isInteger(Number(experienceYears)) || Number(experienceYears) < 0 || Number(experienceYears) > 70)
  ) {
    errors.push({ field: 'experienceYears', message: 'Experience years must be between 0 and 70' });
  }
  if (skills !== undefined && !Array.isArray(skills)) {
    errors.push({ field: 'skills', message: 'Skills must be an array of strings' });
  }

  validateOrThrow(errors);
  next();
}

function validateCompany(isCreate = true) {
  return (req, _res, next) => {
    const { name } = req.body || {};
    const errors = [];

    if (isCreate && (!isNonEmptyString(name) || name.trim().length < 2)) {
      errors.push({ field: 'name', message: 'Company name must be at least 2 characters' });
    } else if (!isCreate && name !== undefined && (!isNonEmptyString(name) || name.trim().length < 2)) {
      errors.push({ field: 'name', message: 'Company name must be at least 2 characters' });
    }

    validateOrThrow(errors);
    next();
  };
}

function validateJob(isCreate = true) {
  return (req, _res, next) => {
    const {
      companyId,
      title,
      description,
      location,
      workMode,
      jobType,
      experienceLevel,
      salaryMin,
      salaryMax,
      skills,
      status,
    } = req.body || {};
    const errors = [];

    if (isCreate) {
      if (!companyId || !Number.isInteger(Number(companyId))) {
        errors.push({ field: 'companyId', message: 'Valid companyId is required' });
      }
      if (!isNonEmptyString(title) || title.trim().length < 3) {
        errors.push({ field: 'title', message: 'Job title must be at least 3 characters' });
      }
      if (!isNonEmptyString(description) || description.trim().length < 10) {
        errors.push({ field: 'description', message: 'Job description must be at least 10 characters' });
      }
      if (!isNonEmptyString(location)) {
        errors.push({ field: 'location', message: 'Job location is required' });
      }
    } else {
      if (title !== undefined && (!isNonEmptyString(title) || title.trim().length < 3)) {
        errors.push({ field: 'title', message: 'Job title must be at least 3 characters' });
      }
      if (description !== undefined && (!isNonEmptyString(description) || description.trim().length < 10)) {
        errors.push({ field: 'description', message: 'Job description must be at least 10 characters' });
      }
      if (location !== undefined && !isNonEmptyString(location)) {
        errors.push({ field: 'location', message: 'Job location cannot be empty' });
      }
    }

    if (workMode !== undefined && !WORK_MODES.includes(workMode)) {
      errors.push({ field: 'workMode', message: `workMode must be one of: ${WORK_MODES.join(', ')}` });
    }
    if (jobType !== undefined && !JOB_TYPES.includes(jobType)) {
      errors.push({ field: 'jobType', message: `jobType must be one of: ${JOB_TYPES.join(', ')}` });
    }
    if (experienceLevel !== undefined && !EXPERIENCE_LEVELS.includes(experienceLevel)) {
      errors.push({
        field: 'experienceLevel',
        message: `experienceLevel must be one of: ${EXPERIENCE_LEVELS.join(', ')}`,
      });
    }
    if (status !== undefined && !JOB_STATUSES.includes(status)) {
      errors.push({ field: 'status', message: `status must be one of: ${JOB_STATUSES.join(', ')}` });
    }
    if (salaryMin !== undefined && salaryMin !== null && Number(salaryMin) < 0) {
      errors.push({ field: 'salaryMin', message: 'salaryMin cannot be negative' });
    }
    if (salaryMax !== undefined && salaryMax !== null && Number(salaryMax) < 0) {
      errors.push({ field: 'salaryMax', message: 'salaryMax cannot be negative' });
    }
    if (
      salaryMin !== undefined &&
      salaryMax !== undefined &&
      salaryMin !== null &&
      salaryMax !== null &&
      Number(salaryMin) > Number(salaryMax)
    ) {
      errors.push({ field: 'salaryMax', message: 'salaryMax must be greater than or equal to salaryMin' });
    }
    if (skills !== undefined && !Array.isArray(skills)) {
      errors.push({ field: 'skills', message: 'skills must be an array of strings' });
    }

    validateOrThrow(errors);
    next();
  };
}

function validateJobStatus(req, _res, next) {
  const { status } = req.body || {};
  if (!JOB_STATUSES.includes(status)) {
    throw new BadRequestError(`status must be one of: ${JOB_STATUSES.join(', ')}`);
  }
  next();
}

function validateApplicationStatus(req, _res, next) {
  const { status } = req.body || {};
  if (!APPLICATION_STATUSES.includes(status)) {
    throw new BadRequestError(`status must be one of: ${APPLICATION_STATUSES.join(', ')}`);
  }
  next();
}

module.exports = {
  validateRegister,
  validateLogin,
  validateChangePassword,
  validateUpdateProfile,
  validateCompany,
  validateJob,
  validateJobStatus,
  validateApplicationStatus,
};
