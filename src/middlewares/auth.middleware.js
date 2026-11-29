const { getDb } = require('../config/database');
const { verifyAccessToken } = require('../utils/jwt');
const { UnauthorizedError, ForbiddenError } = require('../utils/errors');

function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') {
    return null;
  }
  const [scheme, token] = authHeader.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return null;
  }
  return token.trim();
}

function loadActiveUser(userId) {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, full_name, email, role, phone, location, headline, bio, skills,
              experience_years, education, linkedin_url, portfolio_url, resume_url,
              is_active, created_at, updated_at
       FROM users
       WHERE id = ?`
    )
    .get(userId);
}

function formatUserRow(row) {
  if (!row) return null;
  let skills = [];
  try {
    skills = row.skills ? JSON.parse(row.skills) : [];
  } catch {
    skills = [];
  }
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    phone: row.phone,
    location: row.location,
    headline: row.headline,
    bio: row.bio,
    skills,
    experienceYears: row.experience_years,
    education: row.education,
    linkedinUrl: row.linkedin_url,
    portfolioUrl: row.portfolio_url,
    resumeUrl: row.resume_url,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function authenticate(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next(new UnauthorizedError('Access token is missing'));
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new UnauthorizedError('Access token has expired'));
    }
    return next(new UnauthorizedError('Invalid access token'));
  }

  const user = loadActiveUser(payload.sub);
  if (!user) {
    return next(new UnauthorizedError('User account no longer exists'));
  }
  if (!user.is_active) {
    return next(new ForbiddenError('User account has been deactivated'));
  }

  req.user = formatUserRow(user);
  return next();
}

function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next();
  }

  try {
    const payload = verifyAccessToken(token);
    const user = loadActiveUser(payload.sub);
    if (user && user.is_active) {
      req.user = formatUserRow(user);
    }
  } catch {
    // Ignore invalid/expired token on optional auth routes
  }
  return next();
}

function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ForbiddenError(`Role '${req.user.role}' is not authorized to access this resource`)
      );
    }
    return next();
  };
}

module.exports = {
  authenticate,
  optionalAuth,
  authorize,
  formatUserRow,
};
