# Online Job Portal Backend (Node.js + Express.js + JWT)

A complete RESTful backend for an online job portal built with **Node.js**, **Express.js (v5)**, **JWT authentication (access + refresh token rotation)**, **bcryptjs**, **Multer** file uploads, and **SQLite (`node:sqlite`)**.

## Features

- **Authentication & Security (`JWT`)**:
  - Register (`candidate` or `recruiter`), Login, Refresh Token Rotation, Logout (single device or all devices), Current User (`/auth/me`), and Password Change.
  - Password hashing with `bcryptjs`, SHA-256 hashed refresh tokens stored in SQLite, `helmet` security headers, and `cors`.
- **Role-Based Access Control (RBAC)**:
  - Roles: `candidate`, `recruiter`, `admin`.
  - Ownership checks ensure recruiters only modify their own companies, jobs, and applicant statuses, and candidates only manage their own profile, saved jobs, and applications.
- **Candidate Profiles & Resumes**:
  - Update skills, headline, bio, experience, education, social links, and upload PDF/DOC/DOCX resumes.
- **Company Management**:
  - Create, list/search, update, delete companies, and upload company logos.
- **Job Postings & Search**:
  - Create/edit/publish/close/draft jobs, filter by keyword (`q`), `location`, `jobType`, `workMode`, `experienceLevel`, `minSalary`, `maxSalary`, `skill`, `companyId`, and `sort` (`newest`, `oldest`, `salary_desc`, `salary_asc`), plus pagination and bookmarking (`/jobs/:id/save`).
- **Job Applications**:
  - Apply to open jobs (with optional resume upload or profile resume), prevent duplicate applications, view candidate applications, review applicants per job, update pipeline status (`pending`, `reviewing`, `shortlisted`, `interview`, `offered`, `rejected`) with recruiter notes, and withdraw applications.
- **Analytics**:
  - Recruiter dashboard stats (`/api/v1/stats/recruiter`) and Admin platform stats (`/api/v1/stats/admin`).

## Quick Start

1. Configure `.env` (already pre-configured for local development; update `JWT_SECRET` and `JWT_REFRESH_SECRET` in production).
2. Seed sample data (optional):
   ```bash
   npm run seed
   ```
3. Start the server:
   ```bash
   npm start
   ```
   Or with auto-reload during development:
   ```bash
   npm run dev
   ```
4. Run automated integration tests:
   ```bash
   npm test
   ```

## API Endpoints (`/api/v1`)

- **Health**: `GET /health`
- **Auth**:
  - `POST /api/v1/auth/register`
  - `POST /api/v1/auth/login`
  - `POST /api/v1/auth/refresh`
  - `POST /api/v1/auth/logout` (Bearer token)
  - `GET /api/v1/auth/me` (Bearer token)
  - `PATCH /api/v1/auth/change-password` (Bearer token)
- **Users**:
  - `GET /api/v1/users/profile`
  - `PUT /api/v1/users/profile`
  - `POST /api/v1/users/profile/resume` (`multipart/form-data`, field `resume`)
  - `GET /api/v1/users` (Admin)
  - `PATCH /api/v1/users/:id/status` (Admin)
- **Companies**:
  - `GET /api/v1/companies`
  - `GET /api/v1/companies/my` (Recruiter/Admin)
  - `GET /api/v1/companies/:id`
  - `POST /api/v1/companies` (Recruiter/Admin)
  - `PUT /api/v1/companies/:id` (Owner/Admin)
  - `POST /api/v1/companies/:id/logo` (`multipart/form-data`, field `logo`)
  - `DELETE /api/v1/companies/:id` (Owner/Admin)
- **Jobs**:
  - `GET /api/v1/jobs`
  - `GET /api/v1/jobs/my` (Recruiter/Admin)
  - `GET /api/v1/jobs/saved/me` (Candidate)
  - `GET /api/v1/jobs/:id`
  - `POST /api/v1/jobs` (Recruiter/Admin)
  - `PUT /api/v1/jobs/:id` (Owner/Admin)
  - `PATCH /api/v1/jobs/:id/status` (Owner/Admin)
  - `DELETE /api/v1/jobs/:id` (Owner/Admin)
  - `POST /api/v1/jobs/:id/save` (Candidate)
- **Applications**:
  - `POST /api/v1/applications/jobs/:jobId/apply` (Candidate)
  - `GET /api/v1/applications/my` (Candidate)
  - `GET /api/v1/applications/jobs/:jobId` (Owner Recruiter/Admin)
  - `GET /api/v1/applications/:id` (Applicant/Owner Recruiter/Admin)
  - `PATCH /api/v1/applications/:id/status` (Owner Recruiter/Admin)
  - `PATCH /api/v1/applications/:id/withdraw` (Applicant Candidate)
- **Stats**:
  - `GET /api/v1/stats/recruiter` (Recruiter/Admin)
  - `GET /api/v1/stats/admin` (Admin)
