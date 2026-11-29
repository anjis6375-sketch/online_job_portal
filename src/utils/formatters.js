function parseJsonArray(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatCompanyRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    slug: row.slug,
    industry: row.industry,
    size: row.size,
    website: row.website,
    location: row.location,
    description: row.description,
    logoUrl: row.logo_url,
    openJobsCount: row.open_jobs_count !== undefined ? Number(row.open_jobs_count) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatJobRow(row) {
  if (!row) return null;
  const formatted = {
    id: row.id,
    companyId: row.company_id,
    recruiterId: row.recruiter_id,
    title: row.title,
    description: row.description,
    requirements: row.requirements,
    responsibilities: row.responsibilities,
    location: row.location,
    workMode: row.work_mode,
    jobType: row.job_type,
    experienceLevel: row.experience_level,
    salaryMin: row.salary_min,
    salaryMax: row.salary_max,
    salaryCurrency: row.salary_currency,
    skills: parseJsonArray(row.skills),
    applicationDeadline: row.application_deadline,
    status: row.status,
    viewsCount: row.views_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (row.company_name !== undefined) {
    formatted.company = {
      id: row.company_id,
      name: row.company_name,
      slug: row.company_slug,
      logoUrl: row.company_logo_url,
      location: row.company_location,
      industry: row.company_industry,
    };
  }
  if (row.applicants_count !== undefined) {
    formatted.applicantsCount = Number(row.applicants_count);
  }
  if (row.is_saved !== undefined) {
    formatted.isSaved = Boolean(row.is_saved);
  }
  if (row.has_applied !== undefined) {
    formatted.hasApplied = Boolean(row.has_applied);
  }
  return formatted;
}

function formatApplicationRow(row) {
  if (!row) return null;
  const formatted = {
    id: row.id,
    jobId: row.job_id,
    candidateId: row.candidate_id,
    resumeUrl: row.resume_url,
    coverLetter: row.cover_letter,
    expectedSalary: row.expected_salary,
    status: row.status,
    recruiterNotes: row.recruiter_notes,
    appliedAt: row.applied_at,
    updatedAt: row.updated_at,
  };

  if (row.job_title !== undefined) {
    formatted.job = {
      id: row.job_id,
      title: row.job_title,
      location: row.job_location,
      jobType: row.job_type,
      workMode: row.work_mode,
      status: row.job_status,
      companyName: row.company_name,
      companyLogoUrl: row.company_logo_url,
    };
  }

  if (row.candidate_name !== undefined) {
    formatted.candidate = {
      id: row.candidate_id,
      fullName: row.candidate_name,
      email: row.candidate_email,
      headline: row.candidate_headline,
      location: row.candidate_location,
      experienceYears: row.candidate_experience_years,
      skills: parseJsonArray(row.candidate_skills),
      resumeUrl: row.candidate_profile_resume_url,
    };
  }

  return formatted;
}

module.exports = {
  parseJsonArray,
  slugify,
  formatCompanyRow,
  formatJobRow,
  formatApplicationRow,
};
