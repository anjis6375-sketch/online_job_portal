const { getDb } = require('../config/database');

function getRecruiterStats(req, res) {
  const db = getDb();
  const recruiterId = req.user.id;

  const companiesCount = db
    .prepare('SELECT COUNT(*) AS count FROM companies WHERE owner_id = ?')
    .get(recruiterId).count;
  const jobsSummary = db
    .prepare(
      `SELECT
         COUNT(*) AS totalJobs,
         SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS openJobs,
         SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS closedJobs,
         SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draftJobs,
         COALESCE(SUM(views_count), 0) AS totalViews
       FROM jobs
       WHERE recruiter_id = ?`
    )
    .get(recruiterId);

  const applicationsByStatus = db
    .prepare(
      `SELECT a.status, COUNT(*) AS count
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       WHERE j.recruiter_id = ?
       GROUP BY a.status`
    )
    .all(recruiterId);

  res.json({
    success: true,
    data: {
      companiesCount,
      jobs: {
        total: jobsSummary.totalJobs || 0,
        open: jobsSummary.openJobs || 0,
        closed: jobsSummary.closedJobs || 0,
        draft: jobsSummary.draftJobs || 0,
        totalViews: jobsSummary.totalViews || 0,
      },
      applicationsByStatus,
    },
  });
}

function getAdminStats(_req, res) {
  const db = getDb();

  const usersByRole = db
    .prepare('SELECT role, COUNT(*) AS count FROM users GROUP BY role')
    .all();
  const totalCompanies = db.prepare('SELECT COUNT(*) AS count FROM companies').get().count;
  const jobsByStatus = db
    .prepare('SELECT status, COUNT(*) AS count FROM jobs GROUP BY status')
    .all();
  const applicationsByStatus = db
    .prepare('SELECT status, COUNT(*) AS count FROM applications GROUP BY status')
    .all();

  res.json({
    success: true,
    data: {
      usersByRole,
      totalCompanies,
      jobsByStatus,
      applicationsByStatus,
    },
  });
}

module.exports = {
  getRecruiterStats,
  getAdminStats,
};
