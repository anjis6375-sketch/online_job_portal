const bcrypt = require('bcryptjs');
const config = require('../config/env');
const { initDatabase, closeDatabase } = require('../config/database');

async function seed() {
  const db = initDatabase(config.dbPath);
  const existingUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;

  if (existingUsers > 0) {
    console.log('Database already contains users. Skipping seed.');
    closeDatabase();
    return;
  }

  const passwordHash = await bcrypt.hash('Password123!', 10);

  const adminRes = db
    .prepare(
      `INSERT INTO users (full_name, email, password_hash, role, headline, location)
       VALUES (?, ?, ?, 'admin', ?, ?)`
    )
    .run('Portal Admin', 'admin@jobportal.dev', passwordHash, 'Platform Administrator', 'Remote');

  const recruiterRes = db
    .prepare(
      `INSERT INTO users (full_name, email, password_hash, role, headline, location)
       VALUES (?, ?, ?, 'recruiter', ?, ?)`
    )
    .run(
      'Sarah Recruiter',
      'recruiter@techcorp.dev',
      passwordHash,
      'Technical Recruiter at TechCorp',
      'San Francisco, CA'
    );

  db.prepare(
    `INSERT INTO users (full_name, email, password_hash, role, headline, location, skills, experience_years)
     VALUES (?, ?, ?, 'candidate', ?, ?, ?, ?)`
  ).run(
    'Alex Candidate',
    'candidate@example.com',
    passwordHash,
    'Full-Stack JavaScript Developer',
    'Austin, TX',
    JSON.stringify(['Node.js', 'Express', 'React', 'SQL']),
    3
  );

  const companyRes = db
    .prepare(
      `INSERT INTO companies (owner_id, name, slug, industry, size, website, location, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(recruiterRes.lastInsertRowid),
      'TechCorp Solutions',
      'techcorp-solutions',
      'Software & Cloud',
      '51-200',
      'https://techcorp.dev',
      'San Francisco, CA',
      'Building developer tools and cloud-native platforms.'
    );

  const companyId = Number(companyRes.lastInsertRowid);
  const recruiterId = Number(recruiterRes.lastInsertRowid);

  db.prepare(
    `INSERT INTO jobs (
       company_id, recruiter_id, title, description, requirements,
       location, work_mode, job_type, experience_level,
       salary_min, salary_max, skills, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`
  ).run(
    companyId,
    recruiterId,
    'Senior Node.js Backend Engineer',
    'Design and scale REST APIs and microservices using Node.js and Express.',
    '4+ years of Node.js, REST API design, and SQL databases.',
    'San Francisco, CA',
    'hybrid',
    'full-time',
    'senior',
    130000,
    170000,
    JSON.stringify(['Node.js', 'Express', 'SQLite', 'JWT'])
  );

  db.prepare(
    `INSERT INTO jobs (
       company_id, recruiter_id, title, description, requirements,
       location, work_mode, job_type, experience_level,
       salary_min, salary_max, skills, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`
  ).run(
    companyId,
    recruiterId,
    'Frontend React Engineer',
    'Build responsive web interfaces for our online hiring platform.',
    '2+ years with React, TypeScript, and modern CSS.',
    'Remote',
    'remote',
    'full-time',
    'mid',
    100000,
    135000,
    JSON.stringify(['React', 'TypeScript', 'CSS'])
  );

  console.log('Seeded database successfully!');
  console.log('Admin ID:', Number(adminRes.lastInsertRowid), '| Password for all seeded users: Password123!');
  closeDatabase();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  closeDatabase();
  process.exit(1);
});
