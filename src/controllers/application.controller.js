const { getDb } = require('../config/database');
const { formatApplicationRow } = require('../utils/formatters');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} = require('../utils/errors');

function applyToJob(req, res) {
  const db = getDb();
  const jobId = Number(req.params.jobId);
  const { coverLetter, expectedSalary, resumeUrl } = req.body || {};

  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
  if (!job || job.status !== 'open') {
    throw new NotFoundError('Open job posting not found');
  }

  if (job.application_deadline && new Date(job.application_deadline) < new Date()) {
    throw new BadRequestError('Application deadline for this job has passed');
  }

  const existing = db
    .prepare('SELECT id, status FROM applications WHERE job_id = ? AND candidate_id = ?')
    .get(jobId, req.user.id);

  if (existing && existing.status !== 'withdrawn') {
    throw new ConflictError('You have already applied to this job');
  }

  const uploadedResume = req.file ? `/uploads/resumes/${req.file.filename}` : null;
  const finalResumeUrl = uploadedResume || resumeUrl || req.user.resumeUrl || null;

  let applicationId;
  if (existing && existing.status === 'withdrawn') {
    db.prepare(
      `UPDATE applications
       SET resume_url = ?, cover_letter = ?, expected_salary = ?,
           status = 'pending', recruiter_notes = NULL,
           applied_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      finalResumeUrl,
      coverLetter || null,
      expectedSalary !== undefined && expectedSalary !== '' ? Number(expectedSalary) : null,
      existing.id
    );
    applicationId = existing.id;
  } else {
    const result = db
      .prepare(
        `INSERT INTO applications (job_id, candidate_id, resume_url, cover_letter, expected_salary)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        jobId,
        req.user.id,
        finalResumeUrl,
        coverLetter || null,
        expectedSalary !== undefined && expectedSalary !== '' ? Number(expectedSalary) : null
      );
    applicationId = Number(result.lastInsertRowid);
  }

  const created = db
    .prepare(
      `SELECT a.*, j.title AS job_title, j.location AS job_location,
              j.job_type, j.work_mode, j.status AS job_status,
              c.name AS company_name, c.logo_url AS company_logo_url
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = j.company_id
       WHERE a.id = ?`
    )
    .get(applicationId);

  res.status(201).json({
    success: true,
    message: 'Application submitted successfully',
    data: { application: formatApplicationRow(created) },
  });
}

function listMyApplications(req, res) {
  const db = getDb();
  const { page, limit, offset } = parsePagination(req.query);
  const { status } = req.query;

  const conditions = ['a.candidate_id = ?'];
  const params = [req.user.id];

  if (status) {
    conditions.push('a.status = ?');
    params.push(status);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const totalRow = db
    .prepare(`SELECT COUNT(*) AS total FROM applications a ${whereClause}`)
    .get(...params);

  const rows = db
    .prepare(
      `SELECT a.*, j.title AS job_title, j.location AS job_location,
              j.job_type, j.work_mode, j.status AS job_status,
              c.name AS company_name, c.logo_url AS company_logo_url
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = j.company_id
       ${whereClause}
       ORDER BY a.applied_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({
    success: true,
    data: {
      applications: rows.map(formatApplicationRow),
      pagination: buildPaginationMeta(totalRow.total, page, limit),
    },
  });
}

function listJobApplications(req, res) {
  const db = getDb();
  const jobId = Number(req.params.jobId);
  const { page, limit, offset } = parsePagination(req.query);
  const { status } = req.query;

  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
  if (!job) {
    throw new NotFoundError('Job not found');
  }
  if (req.user.role !== 'admin' && job.recruiter_id !== req.user.id) {
    throw new ForbiddenError('You do not have permission to view applications for this job');
  }

  const conditions = ['a.job_id = ?'];
  const params = [jobId];

  if (status) {
    conditions.push('a.status = ?');
    params.push(status);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const totalRow = db
    .prepare(`SELECT COUNT(*) AS total FROM applications a ${whereClause}`)
    .get(...params);

  const rows = db
    .prepare(
      `SELECT a.*,
              u.full_name AS candidate_name,
              u.email AS candidate_email,
              u.headline AS candidate_headline,
              u.location AS candidate_location,
              u.experience_years AS candidate_experience_years,
              u.skills AS candidate_skills,
              u.resume_url AS candidate_profile_resume_url
       FROM applications a
       JOIN users u ON u.id = a.candidate_id
       ${whereClause}
       ORDER BY a.applied_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({
    success: true,
    data: {
      applications: rows.map(formatApplicationRow),
      pagination: buildPaginationMeta(totalRow.total, page, limit),
    },
  });
}

function getApplicationById(req, res) {
  const db = getDb();
  const applicationId = Number(req.params.id);

  const row = db
    .prepare(
      `SELECT a.*,
              j.recruiter_id,
              j.title AS job_title, j.location AS job_location,
              j.job_type, j.work_mode, j.status AS job_status,
              c.name AS company_name, c.logo_url AS company_logo_url,
              u.full_name AS candidate_name,
              u.email AS candidate_email,
              u.headline AS candidate_headline,
              u.location AS candidate_location,
              u.experience_years AS candidate_experience_years,
              u.skills AS candidate_skills,
              u.resume_url AS candidate_profile_resume_url
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = j.company_id
       JOIN users u ON u.id = a.candidate_id
       WHERE a.id = ?`
    )
    .get(applicationId);

  if (!row) {
    throw new NotFoundError('Application not found');
  }

  const isCandidateOwner = row.candidate_id === req.user.id;
  const isRecruiterOwner = row.recruiter_id === req.user.id;
  if (req.user.role !== 'admin' && !isCandidateOwner && !isRecruiterOwner) {
    throw new ForbiddenError('You do not have permission to view this application');
  }

  res.json({
    success: true,
    data: { application: formatApplicationRow(row) },
  });
}

function updateApplicationStatus(req, res) {
  const db = getDb();
  const applicationId = Number(req.params.id);
  const { status, recruiterNotes } = req.body;

  const row = db
    .prepare(
      `SELECT a.*, j.recruiter_id
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       WHERE a.id = ?`
    )
    .get(applicationId);

  if (!row) {
    throw new NotFoundError('Application not found');
  }
  if (req.user.role !== 'admin' && row.recruiter_id !== req.user.id) {
    throw new ForbiddenError('You do not have permission to update this application');
  }
  if (row.status === 'withdrawn') {
    throw new BadRequestError('Cannot update a withdrawn application');
  }

  db.prepare(
    `UPDATE applications
     SET status = ?,
         recruiter_notes = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    status,
    recruiterNotes !== undefined ? recruiterNotes : row.recruiter_notes,
    applicationId
  );

  const updated = db.prepare('SELECT * FROM applications WHERE id = ?').get(applicationId);
  res.json({
    success: true,
    message: `Application status updated to '${status}'`,
    data: { application: formatApplicationRow(updated) },
  });
}

function withdrawApplication(req, res) {
  const db = getDb();
  const applicationId = Number(req.params.id);

  const row = db.prepare('SELECT * FROM applications WHERE id = ?').get(applicationId);
  if (!row) {
    throw new NotFoundError('Application not found');
  }
  if (row.candidate_id !== req.user.id) {
    throw new ForbiddenError('You can only withdraw your own applications');
  }
  if (row.status === 'withdrawn') {
    throw new BadRequestError('Application is already withdrawn');
  }

  db.prepare(
    `UPDATE applications SET status = 'withdrawn', updated_at = datetime('now') WHERE id = ?`
  ).run(applicationId);

  res.json({
    success: true,
    message: 'Application withdrawn successfully',
  });
}

module.exports = {
  applyToJob,
  listMyApplications,
  listJobApplications,
  getApplicationById,
  updateApplicationStatus,
  withdrawApplication,
};
