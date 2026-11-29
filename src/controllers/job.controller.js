const { getDb } = require('../config/database');
const { formatJobRow } = require('../utils/formatters');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { ForbiddenError, NotFoundError } = require('../utils/errors');

function assertJobOwner(job, user) {
  if (user.role !== 'admin' && job.recruiter_id !== user.id) {
    throw new ForbiddenError('You do not have permission to modify this job');
  }
}

function listJobs(req, res) {
  const db = getDb();
  const { page, limit, offset } = parsePagination(req.query);
  const {
    q,
    location,
    jobType,
    workMode,
    experienceLevel,
    minSalary,
    maxSalary,
    companyId,
    skill,
    sort = 'newest',
  } = req.query;

  const conditions = ["j.status = 'open'"];
  const params = [];

  if (q && q.trim()) {
    conditions.push('(j.title LIKE ? OR j.description LIKE ? OR j.skills LIKE ? OR c.name LIKE ?)');
    const pattern = `%${q.trim()}%`;
    params.push(pattern, pattern, pattern, pattern);
  }
  if (location && location.trim()) {
    conditions.push('j.location LIKE ?');
    params.push(`%${location.trim()}%`);
  }
  if (jobType) {
    conditions.push('j.job_type = ?');
    params.push(jobType);
  }
  if (workMode) {
    conditions.push('j.work_mode = ?');
    params.push(workMode);
  }
  if (experienceLevel) {
    conditions.push('j.experience_level = ?');
    params.push(experienceLevel);
  }
  if (companyId) {
    conditions.push('j.company_id = ?');
    params.push(Number(companyId));
  }
  if (minSalary !== undefined && minSalary !== '') {
    conditions.push('(j.salary_max >= ? OR j.salary_min >= ?)');
    params.push(Number(minSalary), Number(minSalary));
  }
  if (maxSalary !== undefined && maxSalary !== '') {
    conditions.push('(j.salary_min <= ? OR j.salary_max <= ?)');
    params.push(Number(maxSalary), Number(maxSalary));
  }
  if (skill && skill.trim()) {
    conditions.push('j.skills LIKE ?');
    params.push(`%${skill.trim()}%`);
  }

  let orderBy = 'j.created_at DESC';
  if (sort === 'salary_desc') {
    orderBy = 'COALESCE(j.salary_max, j.salary_min, 0) DESC, j.created_at DESC';
  } else if (sort === 'salary_asc') {
    orderBy = 'COALESCE(j.salary_min, j.salary_max, 0) ASC, j.created_at DESC';
  } else if (sort === 'oldest') {
    orderBy = 'j.created_at ASC';
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       ${whereClause}`
    )
    .get(...params);

  const rows = db
    .prepare(
      `SELECT j.*,
              c.name AS company_name,
              c.slug AS company_slug,
              c.logo_url AS company_logo_url,
              c.location AS company_location,
              c.industry AS company_industry
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({
    success: true,
    data: {
      jobs: rows.map(formatJobRow),
      pagination: buildPaginationMeta(totalRow.total, page, limit),
    },
  });
}

function listMyJobs(req, res) {
  const db = getDb();
  const { page, limit, offset } = parsePagination(req.query);
  const { status } = req.query;

  const conditions = ['j.recruiter_id = ?'];
  const params = [req.user.id];

  if (status) {
    conditions.push('j.status = ?');
    params.push(status);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const totalRow = db.prepare(`SELECT COUNT(*) AS total FROM jobs j ${whereClause}`).get(...params);

  const rows = db
    .prepare(
      `SELECT j.*,
              c.name AS company_name,
              c.slug AS company_slug,
              c.logo_url AS company_logo_url,
              c.location AS company_location,
              c.industry AS company_industry,
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id AND a.status != 'withdrawn') AS applicants_count
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       ${whereClause}
       ORDER BY j.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({
    success: true,
    data: {
      jobs: rows.map(formatJobRow),
      pagination: buildPaginationMeta(totalRow.total, page, limit),
    },
  });
}

function getJobById(req, res) {
  const db = getDb();
  const jobId = Number(req.params.id);

  const row = db
    .prepare(
      `SELECT j.*,
              c.name AS company_name,
              c.slug AS company_slug,
              c.logo_url AS company_logo_url,
              c.location AS company_location,
              c.industry AS company_industry,
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id AND a.status != 'withdrawn') AS applicants_count
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       WHERE j.id = ?`
    )
    .get(jobId);

  if (!row) {
    throw new NotFoundError('Job not found');
  }

  const isOwnerOrAdmin =
    req.user && (req.user.role === 'admin' || req.user.id === row.recruiter_id);
  if (row.status === 'draft' && !isOwnerOrAdmin) {
    throw new NotFoundError('Job not found');
  }

  db.prepare('UPDATE jobs SET views_count = views_count + 1 WHERE id = ?').run(jobId);
  row.views_count += 1;

  if (req.user) {
    const saved = db
      .prepare('SELECT 1 FROM saved_jobs WHERE user_id = ? AND job_id = ?')
      .get(req.user.id, jobId);
    const applied = db
      .prepare(
        "SELECT 1 FROM applications WHERE candidate_id = ? AND job_id = ? AND status != 'withdrawn'"
      )
      .get(req.user.id, jobId);
    row.is_saved = Boolean(saved);
    row.has_applied = Boolean(applied);
  }

  res.json({
    success: true,
    data: { job: formatJobRow(row) },
  });
}

function createJob(req, res) {
  const db = getDb();
  const {
    companyId,
    title,
    description,
    requirements,
    responsibilities,
    location,
    workMode = 'onsite',
    jobType = 'full-time',
    experienceLevel = 'mid',
    salaryMin = null,
    salaryMax = null,
    salaryCurrency = 'USD',
    skills = [],
    applicationDeadline = null,
    status = 'open',
  } = req.body;

  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(Number(companyId));
  if (!company) {
    throw new NotFoundError('Company not found');
  }
  if (req.user.role !== 'admin' && company.owner_id !== req.user.id) {
    throw new ForbiddenError('You can only post jobs for companies you own');
  }

  const result = db
    .prepare(
      `INSERT INTO jobs (
         company_id, recruiter_id, title, description, requirements, responsibilities,
         location, work_mode, job_type, experience_level, salary_min, salary_max,
         salary_currency, skills, application_deadline, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      company.id,
      req.user.id,
      title.trim(),
      description.trim(),
      requirements || null,
      responsibilities || null,
      location.trim(),
      workMode,
      jobType,
      experienceLevel,
      salaryMin !== null && salaryMin !== '' ? Number(salaryMin) : null,
      salaryMax !== null && salaryMax !== '' ? Number(salaryMax) : null,
      salaryCurrency,
      JSON.stringify(skills),
      applicationDeadline || null,
      status
    );

  const created = db
    .prepare(
      `SELECT j.*, c.name AS company_name, c.slug AS company_slug,
              c.logo_url AS company_logo_url, c.location AS company_location,
              c.industry AS company_industry
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       WHERE j.id = ?`
    )
    .get(Number(result.lastInsertRowid));

  res.status(201).json({
    success: true,
    message: 'Job created successfully',
    data: { job: formatJobRow(created) },
  });
}

function updateJob(req, res) {
  const db = getDb();
  const jobId = Number(req.params.id);
  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);

  if (!job) {
    throw new NotFoundError('Job not found');
  }
  assertJobOwner(job, req.user);

  const {
    title,
    description,
    requirements,
    responsibilities,
    location,
    workMode,
    jobType,
    experienceLevel,
    salaryMin,
    salaryMax,
    salaryCurrency,
    skills,
    applicationDeadline,
    status,
  } = req.body;

  db.prepare(
    `UPDATE jobs
     SET title = ?,
         description = ?,
         requirements = ?,
         responsibilities = ?,
         location = ?,
         work_mode = ?,
         job_type = ?,
         experience_level = ?,
         salary_min = ?,
         salary_max = ?,
         salary_currency = ?,
         skills = ?,
         application_deadline = ?,
         status = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    title !== undefined ? title.trim() : job.title,
    description !== undefined ? description.trim() : job.description,
    requirements !== undefined ? requirements : job.requirements,
    responsibilities !== undefined ? responsibilities : job.responsibilities,
    location !== undefined ? location.trim() : job.location,
    workMode !== undefined ? workMode : job.work_mode,
    jobType !== undefined ? jobType : job.job_type,
    experienceLevel !== undefined ? experienceLevel : job.experience_level,
    salaryMin !== undefined ? (salaryMin === null ? null : Number(salaryMin)) : job.salary_min,
    salaryMax !== undefined ? (salaryMax === null ? null : Number(salaryMax)) : job.salary_max,
    salaryCurrency !== undefined ? salaryCurrency : job.salary_currency,
    skills !== undefined ? JSON.stringify(skills) : job.skills,
    applicationDeadline !== undefined ? applicationDeadline : job.application_deadline,
    status !== undefined ? status : job.status,
    jobId
  );

  const updated = db
    .prepare(
      `SELECT j.*, c.name AS company_name, c.slug AS company_slug,
              c.logo_url AS company_logo_url, c.location AS company_location,
              c.industry AS company_industry
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       WHERE j.id = ?`
    )
    .get(jobId);

  res.json({
    success: true,
    message: 'Job updated successfully',
    data: { job: formatJobRow(updated) },
  });
}

function updateJobStatus(req, res) {
  const db = getDb();
  const jobId = Number(req.params.id);
  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);

  if (!job) {
    throw new NotFoundError('Job not found');
  }
  assertJobOwner(job, req.user);

  db.prepare(`UPDATE jobs SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
    req.body.status,
    jobId
  );

  res.json({
    success: true,
    message: `Job status updated to '${req.body.status}'`,
  });
}

function deleteJob(req, res) {
  const db = getDb();
  const jobId = Number(req.params.id);
  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);

  if (!job) {
    throw new NotFoundError('Job not found');
  }
  assertJobOwner(job, req.user);

  db.prepare('DELETE FROM jobs WHERE id = ?').run(jobId);
  res.json({
    success: true,
    message: 'Job deleted successfully',
  });
}

function toggleSaveJob(req, res) {
  const db = getDb();
  const jobId = Number(req.params.id);
  const job = db.prepare("SELECT id FROM jobs WHERE id = ? AND status = 'open'").get(jobId);

  if (!job) {
    throw new NotFoundError('Open job not found');
  }

  const existing = db
    .prepare('SELECT 1 FROM saved_jobs WHERE user_id = ? AND job_id = ?')
    .get(req.user.id, jobId);

  if (existing) {
    db.prepare('DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?').run(req.user.id, jobId);
    return res.json({
      success: true,
      message: 'Job removed from saved list',
      data: { saved: false },
    });
  }

  db.prepare('INSERT INTO saved_jobs (user_id, job_id) VALUES (?, ?)').run(req.user.id, jobId);
  return res.status(201).json({
    success: true,
    message: 'Job saved successfully',
    data: { saved: true },
  });
}

function listSavedJobs(req, res) {
  const db = getDb();
  const { page, limit, offset } = parsePagination(req.query);

  const totalRow = db
    .prepare('SELECT COUNT(*) AS total FROM saved_jobs WHERE user_id = ?')
    .get(req.user.id);

  const rows = db
    .prepare(
      `SELECT j.*,
              c.name AS company_name,
              c.slug AS company_slug,
              c.logo_url AS company_logo_url,
              c.location AS company_location,
              c.industry AS company_industry,
              1 AS is_saved
       FROM saved_jobs s
       JOIN jobs j ON j.id = s.job_id
       JOIN companies c ON c.id = j.company_id
       WHERE s.user_id = ?
       ORDER BY s.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(req.user.id, limit, offset);

  res.json({
    success: true,
    data: {
      jobs: rows.map(formatJobRow),
      pagination: buildPaginationMeta(totalRow.total, page, limit),
    },
  });
}

module.exports = {
  listJobs,
  listMyJobs,
  getJobById,
  createJob,
  updateJob,
  updateJobStatus,
  deleteJob,
  toggleSaveJob,
  listSavedJobs,
};
