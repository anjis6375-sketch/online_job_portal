const bcrypt = require('bcryptjs');
const { getDb } = require('../config/database');
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require('../utils/jwt');
const { formatUserRow } = require('../middlewares/auth.middleware');
const {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} = require('../utils/errors');

function storeRefreshToken(db, userId, refreshToken) {
  const payload = verifyRefreshToken(refreshToken);
  const expiresAt = new Date(payload.exp * 1000).toISOString();
  db.prepare(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES (?, ?, ?)`
  ).run(userId, hashToken(refreshToken), expiresAt);
}

function issueTokenPair(db, userRow) {
  const user = formatUserRow(userRow);
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  storeRefreshToken(db, user.id, refreshToken);
  return { user, accessToken, refreshToken };
}

async function register(req, res) {
  const db = getDb();
  const { fullName, email, password, role = 'candidate', phone, location, headline } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const result = db
    .prepare(
      `INSERT INTO users (full_name, email, password_hash, role, phone, location, headline)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      fullName.trim(),
      normalizedEmail,
      passwordHash,
      role,
      phone ? phone.trim() : null,
      location ? location.trim() : null,
      headline ? headline.trim() : null
    );

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(result.lastInsertRowid));
  const tokens = issueTokenPair(db, userRow);

  res.status(201).json({
    success: true,
    message: 'Registration successful',
    data: tokens,
  });
}

async function login(req, res) {
  const db = getDb();
  const { email, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
  if (!userRow) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const passwordMatches = await bcrypt.compare(password, userRow.password_hash);
  if (!passwordMatches) {
    throw new UnauthorizedError('Invalid email or password');
  }

  if (!userRow.is_active) {
    throw new ForbiddenError('Your account has been deactivated');
  }

  const tokens = issueTokenPair(db, userRow);
  res.json({
    success: true,
    message: 'Login successful',
    data: tokens,
  });
}

function refresh(req, res) {
  const db = getDb();
  const { refreshToken } = req.body || {};
  if (!refreshToken || typeof refreshToken !== 'string') {
    throw new BadRequestError('refreshToken is required');
  }

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch (err) {
    throw new UnauthorizedError(
      err.name === 'TokenExpiredError' ? 'Refresh token has expired' : 'Invalid refresh token'
    );
  }

  const tokenHash = hashToken(refreshToken);
  const stored = db
    .prepare(
      `SELECT id, user_id, expires_at, revoked_at
       FROM refresh_tokens
       WHERE token_hash = ?`
    )
    .get(tokenHash);

  if (!stored || stored.revoked_at || new Date(stored.expires_at) <= new Date()) {
    throw new UnauthorizedError('Refresh token is invalid or revoked');
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
  if (!userRow || !userRow.is_active) {
    throw new UnauthorizedError('User account is unavailable');
  }

  // Rotate refresh token
  db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE id = ?`).run(stored.id);
  const tokens = issueTokenPair(db, userRow);

  res.json({
    success: true,
    message: 'Token refreshed',
    data: tokens,
  });
}

function logout(req, res) {
  const db = getDb();
  const { refreshToken, allDevices } = req.body || {};

  if (allDevices) {
    db.prepare(
      `UPDATE refresh_tokens
       SET revoked_at = datetime('now')
       WHERE user_id = ? AND revoked_at IS NULL`
    ).run(req.user.id);
  } else if (refreshToken && typeof refreshToken === 'string') {
    db.prepare(
      `UPDATE refresh_tokens
       SET revoked_at = datetime('now')
       WHERE token_hash = ? AND user_id = ? AND revoked_at IS NULL`
    ).run(hashToken(refreshToken), req.user.id);
  }

  res.json({
    success: true,
    message: 'Logged out successfully',
  });
}

function getMe(req, res) {
  res.json({
    success: true,
    data: { user: req.user },
  });
}

async function changePassword(req, res) {
  const db = getDb();
  const { currentPassword, newPassword } = req.body;

  const userRow = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user.id);
  const matches = await bcrypt.compare(currentPassword, userRow.password_hash);
  if (!matches) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  db.prepare(
    `UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(newHash, req.user.id);

  // Revoke existing refresh tokens after password change
  db.prepare(
    `UPDATE refresh_tokens
     SET revoked_at = datetime('now')
     WHERE user_id = ? AND revoked_at IS NULL`
  ).run(req.user.id);

  res.json({
    success: true,
    message: 'Password changed successfully. Please log in again with your new password.',
  });
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  getMe,
  changePassword,
};
