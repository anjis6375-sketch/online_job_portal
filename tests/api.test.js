const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../app');
const { initDatabase, closeDatabase } = require('../src/config/database');

let server;
let baseUrl;

async function request(method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { status: res.status, data };
}

describe('Online Job Portal API Integration Tests', () => {
  let recruiterToken;
  let recruiterRefreshToken;
  let candidateToken;
  let companyId;
  let jobId;
  let applicationId;

  before(async () => {
    initDatabase(':memory:');
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeDatabase();
  });

  it('GET /health returns 200 OK', async () => {
    const res = await request('GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.success, true);
  });

  it('registers recruiter and candidate with JWT tokens and blocks duplicate emails', async () => {
    const recRes = await request('POST', '/api/v1/auth/register', {
      body: {
        fullName: 'Rachel Recruiter',
        email: 'recruiter@acme.com',
        password: 'Password123!',
        role: 'recruiter',
      },
    });
    assert.equal(recRes.status, 201);
    assert.ok(recRes.data.data.accessToken);
    assert.ok(recRes.data.data.refreshToken);
    assert.equal(recRes.data.data.user.role, 'recruiter');
    recruiterToken = recRes.data.data.accessToken;
    recruiterRefreshToken = recRes.data.data.refreshToken;

    const dupRes = await request('POST', '/api/v1/auth/register', {
      body: {
        fullName: 'Rachel Duplicate',
        email: 'recruiter@acme.com',
        password: 'Password123!',
        role: 'recruiter',
      },
    });
    assert.equal(dupRes.status, 409);

    const candRes = await request('POST', '/api/v1/auth/register', {
      body: {
        fullName: 'Carl Candidate',
        email: 'carl@example.com',
        password: 'Password123!',
        role: 'candidate',
      },
    });
    assert.equal(candRes.status, 201);
    assert.equal(candRes.data.data.user.role, 'candidate');
    candidateToken = candRes.data.data.accessToken;
  });

  it('supports JWT /auth/me, refresh token rotation, and rejects revoked refresh token', async () => {
    const meRes = await request('GET', '/api/v1/auth/me', { token: recruiterToken });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.data.user.email, 'recruiter@acme.com');

    const refreshRes = await request('POST', '/api/v1/auth/refresh', {
      body: { refreshToken: recruiterRefreshToken },
    });
    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.data.data.accessToken);
    assert.notEqual(refreshRes.data.data.refreshToken, recruiterRefreshToken);

    const replayRes = await request('POST', '/api/v1/auth/refresh', {
      body: { refreshToken: recruiterRefreshToken },
    });
    assert.equal(replayRes.status, 401);

    recruiterToken = refreshRes.data.data.accessToken;
    recruiterRefreshToken = refreshRes.data.data.refreshToken;
  });

  it('enforces RBAC on company and job creation', async () => {
    const forbiddenCompany = await request('POST', '/api/v1/companies', {
      token: candidateToken,
      body: { name: 'Candidate Corp' },
    });
    assert.equal(forbiddenCompany.status, 403);

    const compRes = await request('POST', '/api/v1/companies', {
      token: recruiterToken,
      body: {
        name: 'Acme Cloud Inc',
        industry: 'Technology',
        location: 'New York, NY',
        description: 'Cloud infrastructure engineering',
      },
    });
    assert.equal(compRes.status, 201);
    companyId = compRes.data.data.company.id;

    const jobRes = await request('POST', '/api/v1/jobs', {
      token: recruiterToken,
      body: {
        companyId,
        title: 'Backend Node.js Engineer',
        description: 'Build scalable JWT-authenticated REST services with Express.js.',
        location: 'Remote',
        workMode: 'remote',
        jobType: 'full-time',
        experienceLevel: 'mid',
        salaryMin: 110000,
        salaryMax: 150000,
        skills: ['Node.js', 'Express.js', 'JWT', 'SQL'],
      },
    });
    assert.equal(jobRes.status, 201);
    jobId = jobRes.data.data.job.id;
  });

  it('searches, filters, and bookmarks jobs', async () => {
    const searchRes = await request('GET', '/api/v1/jobs?q=Node.js&workMode=remote&minSalary=100000');
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.data.data.jobs.length, 1);
    assert.equal(searchRes.data.data.jobs[0].id, jobId);

    const saveRes = await request('POST', `/api/v1/jobs/${jobId}/save`, {
      token: candidateToken,
    });
    assert.equal(saveRes.status, 201);
    assert.equal(saveRes.data.data.saved, true);

    const savedList = await request('GET', '/api/v1/jobs/saved/me', {
      token: candidateToken,
    });
    assert.equal(savedList.status, 200);
    assert.equal(savedList.data.data.jobs.length, 1);
  });

  it('updates candidate profile, applies to job, prevents duplicates, and manages status', async () => {
    const profileRes = await request('PUT', '/api/v1/users/profile', {
      token: candidateToken,
      body: {
        headline: 'Backend Developer',
        skills: ['Node.js', 'Express.js', 'SQLite'],
        experienceYears: 4,
      },
    });
    assert.equal(profileRes.status, 200);
    assert.deepEqual(profileRes.data.data.user.skills, ['Node.js', 'Express.js', 'SQLite']);

    const applyRes = await request('POST', `/api/v1/applications/jobs/${jobId}/apply`, {
      token: candidateToken,
      body: {
        coverLetter: 'Excited to contribute to Acme Cloud Inc!',
        expectedSalary: 130000,
      },
    });
    assert.equal(applyRes.status, 201);
    applicationId = applyRes.data.data.application.id;

    const dupApplyRes = await request('POST', `/api/v1/applications/jobs/${jobId}/apply`, {
      token: candidateToken,
      body: { coverLetter: 'Second try' },
    });
    assert.equal(dupApplyRes.status, 409);

    const applicantsRes = await request('GET', `/api/v1/applications/jobs/${jobId}`, {
      token: recruiterToken,
    });
    assert.equal(applicantsRes.status, 200);
    assert.equal(applicantsRes.data.data.applications.length, 1);

    const updateStatusRes = await request('PATCH', `/api/v1/applications/${applicationId}/status`, {
      token: recruiterToken,
      body: {
        status: 'shortlisted',
        recruiterNotes: 'Strong Node.js background',
      },
    });
    assert.equal(updateStatusRes.status, 200);
    assert.equal(updateStatusRes.data.data.application.status, 'shortlisted');

    const statsRes = await request('GET', '/api/v1/stats/recruiter', {
      token: recruiterToken,
    });
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.data.data.companiesCount, 1);
    assert.equal(statsRes.data.data.jobs.open, 1);

    const withdrawRes = await request('PATCH', `/api/v1/applications/${applicationId}/withdraw`, {
      token: candidateToken,
    });
    assert.equal(withdrawRes.status, 200);
  });

  it('logs out and revokes refresh token', async () => {
    const logoutRes = await request('POST', '/api/v1/auth/logout', {
      token: recruiterToken,
      body: { refreshToken: recruiterRefreshToken },
    });
    assert.equal(logoutRes.status, 200);

    const postLogoutRefresh = await request('POST', '/api/v1/auth/refresh', {
      body: { refreshToken: recruiterRefreshToken },
    });
    assert.equal(postLogoutRefresh.status, 401);
  });
});
