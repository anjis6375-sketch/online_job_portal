const { getDb } = require('../config/database');
const { formatUserRow } = require('../middlewares/auth.middleware');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { BadRequestError, NotFoundError } = require('../utils/errors');

function getProfile(req, res) {
  res.json({
    success: true,
    data: { user: req.user },
  });
}

function updateProfile(req, res) {
  const db = getDb();
  const {
    fullName,
    phone,
    location,
    headline,
    bio,
    skills,
    experienceYears,
    education,
    linkedinUrl,
    portfolioUrl,
  } = req.body;

  const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

  db.prepare(
    `UPDATE users
     SET full_name = ?,
         phone = ?,
         location = ?,
         headline = ?,
         bio = ?,
         skills = ?,
         experience_years = ?,
         education = ?,
         linkedin_url = ?,
         portfolio_url = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    fullName !== undefined ? fullName.trim() : current.full_name,
    phone !== undefined ? phone : current.phone,
    location !== undefined ? location : current.location,
    headline !== undefined ? headline : current.headline,
    bio !== undefined ? bio : current.bio,
    skills !== undefined ? JSON.stringify(skills) : current.skills,
    experienceYears !== undefined ? Number(experienceYears) : current.experience_years,
    education !== undefined ? education : current.education,
    linkedinUrl !== undefined ? linkedinUrl : current.linkedin_url,
    portfolioUrl !== undefined ? portfolioUrl : current.portfolio_url,
    req.user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({
    success: true,
    message: 'Profile updated successfully',
    data: { user: formatUserRow(updated) },
  });
}

function uploadResume(req, res) {
  if (!req.file) {
    throw new BadRequestError('Resume file is required (field name: resume)');
  }

  const db = getDb();
  const resumeUrl = `/uploads/resumes/${req.file.filename}`;

  db.prepare(
    `UPDATE users SET resume_url = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(resumeUrl, req.user.id);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({
    success: true,
    message: 'Resume uploaded successfully',
    data: {
      resumeUrl,
      user: formatUserRow(updated),
    },
  });
}

function listUsers(req, res) {
  const db = getDb();
  const { page, limit, offset } = parsePagination(req.query);
  const { role, q, isActive } = req.query;

  const conditions = [];
  const params = [];

  if (role) {
    conditions.push('role = ?');
    params.push(role);
  }
  if (isActive !== undefined) {
    conditions.push('is_active = ?');
    params.push(isActive === 'true' || isActive === '1' ? 1 : 0);
  }
  if (q && q.trim()) {
    conditions.push('(full_name LIKE ? OR email LIKE ?)');
    const pattern = `%${q.trim()}%`;
    params.push(pattern, pattern);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const totalRow = db.prepare(`SELECT COUNT(*) AS total FROM users ${whereClause}`).get(...params);
  const rows = db
    .prepare(
      `SELECT * FROM users ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({
    success: true,
    data: {
      users: rows.map(formatUserRow),
      pagination: buildPaginationMeta(totalRow.total, page, limit),
    },
  });
}

function toggleUserStatus(req, res) {
  const db = getDb();
  const targetId = Number(req.params.id);
  const { isActive } = req.body || {};

  if (typeof isActive !== 'boolean') {
    throw new BadRequestError('isActive boolean is required');
  }

  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
  if (!target) {
    throw new NotFoundError('User not found');
  }

  db.prepare(
    `UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(isActive ? 1 : 0, targetId);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
  res.json({
    success: true,
    message: `User ${isActive ? 'activated' : 'deactivated'} successfully`,
    data: { user: formatUserRow(updated) },
  });
}

module.exports = {
  getProfile,
  updateProfile,
  uploadResume,
  listUsers,
  toggleUserStatus,
};
