const crypto = require('node:crypto');
const { getDb } = require('../config/database');
const { formatCompanyRow, slugify } = require('../utils/formatters');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../utils/errors');

function ensureUniqueSlug(db, name) {
  const base = slugify(name) || 'company';
  const existing = db.prepare('SELECT id FROM companies WHERE slug = ?').get(base);
  if (!existing) return base;
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

function assertCompanyOwner(company, user) {
  if (user.role !== 'admin' && company.owner_id !== user.id) {
    throw new ForbiddenError('You do not have permission to modify this company');
  }
}

function createCompany(req, res) {
  const db = getDb();
  const { name, industry, size, website, location, description } = req.body;
  const slug = ensureUniqueSlug(db, name);

  const result = db
    .prepare(
      `INSERT INTO companies (owner_id, name, slug, industry, size, website, location, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      name.trim(),
      slug,
      industry || null,
      size || null,
      website || null,
      location || null,
      description || null
    );

  const row = db.prepare('SELECT * FROM companies WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({
    success: true,
    message: 'Company created successfully',
    data: { company: formatCompanyRow(row) },
  });
}

function listCompanies(req, res) {
  const db = getDb();
  const { page, limit, offset } = parsePagination(req.query);
  const { q, industry, location } = req.query;

  const conditions = [];
  const params = [];

  if (q && q.trim()) {
    conditions.push('(c.name LIKE ? OR c.description LIKE ?)');
    const pattern = `%${q.trim()}%`;
    params.push(pattern, pattern);
  }
  if (industry && industry.trim()) {
    conditions.push('c.industry LIKE ?');
    params.push(`%${industry.trim()}%`);
  }
  if (location && location.trim()) {
    conditions.push('c.location LIKE ?');
    params.push(`%${location.trim()}%`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const totalRow = db
    .prepare(`SELECT COUNT(*) AS total FROM companies c ${whereClause}`)
    .get(...params);

  const rows = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM jobs j WHERE j.company_id = c.id AND j.status = 'open') AS open_jobs_count
       FROM companies c
       ${whereClause}
       ORDER BY c.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({
    success: true,
    data: {
      companies: rows.map(formatCompanyRow),
      pagination: buildPaginationMeta(totalRow.total, page, limit),
    },
  });
}

function listMyCompanies(req, res) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM jobs j WHERE j.company_id = c.id AND j.status = 'open') AS open_jobs_count
       FROM companies c
       WHERE c.owner_id = ?
       ORDER BY c.created_at DESC`
    )
    .all(req.user.id);

  res.json({
    success: true,
    data: { companies: rows.map(formatCompanyRow) },
  });
}

function getCompanyById(req, res) {
  const db = getDb();
  const companyId = Number(req.params.id);
  const row = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM jobs j WHERE j.company_id = c.id AND j.status = 'open') AS open_jobs_count
       FROM companies c
       WHERE c.id = ?`
    )
    .get(companyId);

  if (!row) {
    throw new NotFoundError('Company not found');
  }

  res.json({
    success: true,
    data: { company: formatCompanyRow(row) },
  });
}

function updateCompany(req, res) {
  const db = getDb();
  const companyId = Number(req.params.id);
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(companyId);

  if (!company) {
    throw new NotFoundError('Company not found');
  }
  assertCompanyOwner(company, req.user);

  const { name, industry, size, website, location, description } = req.body;
  db.prepare(
    `UPDATE companies
     SET name = ?,
         industry = ?,
         size = ?,
         website = ?,
         location = ?,
         description = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    name !== undefined ? name.trim() : company.name,
    industry !== undefined ? industry : company.industry,
    size !== undefined ? size : company.size,
    website !== undefined ? website : company.website,
    location !== undefined ? location : company.location,
    description !== undefined ? description : company.description,
    companyId
  );

  const updated = db.prepare('SELECT * FROM companies WHERE id = ?').get(companyId);
  res.json({
    success: true,
    message: 'Company updated successfully',
    data: { company: formatCompanyRow(updated) },
  });
}

function uploadCompanyLogo(req, res) {
  if (!req.file) {
    throw new BadRequestError('Logo image file is required (field name: logo)');
  }

  const db = getDb();
  const companyId = Number(req.params.id);
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(companyId);

  if (!company) {
    throw new NotFoundError('Company not found');
  }
  assertCompanyOwner(company, req.user);

  const logoUrl = `/uploads/logos/${req.file.filename}`;
  db.prepare(
    `UPDATE companies SET logo_url = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(logoUrl, companyId);

  const updated = db.prepare('SELECT * FROM companies WHERE id = ?').get(companyId);
  res.json({
    success: true,
    message: 'Company logo uploaded successfully',
    data: { logoUrl, company: formatCompanyRow(updated) },
  });
}

function deleteCompany(req, res) {
  const db = getDb();
  const companyId = Number(req.params.id);
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(companyId);

  if (!company) {
    throw new NotFoundError('Company not found');
  }
  assertCompanyOwner(company, req.user);

  db.prepare('DELETE FROM companies WHERE id = ?').run(companyId);
  res.json({
    success: true,
    message: 'Company deleted successfully',
  });
}

module.exports = {
  createCompany,
  listCompanies,
  listMyCompanies,
  getCompanyById,
  updateCompany,
  uploadCompanyLogo,
  deleteCompany,
};
