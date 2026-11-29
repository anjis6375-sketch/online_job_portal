const fs = require('node:fs');
const path = require('node:path');

const OWNER = 'anjis6375-sketch';
const REPO = 'online_job_portal';
const BRANCH = 'main';
const API_BASE = `https://api.github.com/repos/${OWNER}/${REPO}`;

const IGNORED_DIRS = new Set(['node_modules', '.git', 'data', 'uploads']);
const IGNORED_FILES = new Set(['.env']);

function collectFiles(rootDir, currentDir = rootDir) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');

    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      files.push(...collectFiles(rootDir, fullPath));
    } else if (entry.isFile()) {
      if (IGNORED_FILES.has(entry.name) || entry.name.endsWith('.log')) continue;
      files.push({ relPath, fullPath });
    }
  }

  return files;
}

async function ghRequest(endpoint, token, options = {}) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'online-job-portal-uploader',
      ...(options.headers || {}),
    },
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} on ${endpoint}: ${data?.message || text}`);
  }
  return data;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const rootDir = process.cwd();
  const files = collectFiles(rootDir);

  if (dryRun) {
    console.log(`Dry run: ${files.length} files ready to push to ${OWNER}/${REPO}@${BRANCH}:`);
    for (const f of files) {
      console.log(` - ${f.relPath}`);
    }
    return;
  }

  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.error('Missing GITHUB_TOKEN environment variable.');
    console.error('Set it in PowerShell and re-run:');
    console.error('  $env:GITHUB_TOKEN = "github_pat_..."');
    console.error('  node src/scripts/push-to-github.js');
    process.exit(1);
  }

  let headCommitSha = null;
  let baseTreeSha = null;

  try {
    const ref = await ghRequest(`/git/ref/heads/${BRANCH}`, token);
    headCommitSha = ref.object.sha;
    const commit = await ghRequest(`/git/commits/${headCommitSha}`, token);
    baseTreeSha = commit.tree.sha;
  } catch (err) {
    if (!err.message.includes('404') && !err.message.includes('409')) {
      throw err;
    }
    // Initialize empty repo with README.md so Git Data API has a base commit
    const readmePath = path.join(rootDir, 'README.md');
    const readmeContent = fs.existsSync(readmePath)
      ? fs.readFileSync(readmePath).toString('base64')
      : Buffer.from('# Online Job Portal Backend\n').toString('base64');

    const initRes = await ghRequest('/contents/README.md', token, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'chore: initialize repository',
        content: readmeContent,
        branch: BRANCH,
      }),
    });
    headCommitSha = initRes.commit.sha;
    baseTreeSha = initRes.commit.tree.sha;
  }

  console.log(`Uploading ${files.length} files to ${OWNER}/${REPO} (${BRANCH})...`);

  const treeEntries = [];
  for (const file of files) {
    const contentBase64 = fs.readFileSync(file.fullPath).toString('base64');
    const blob = await ghRequest('/git/blobs', token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: contentBase64,
        encoding: 'base64',
      }),
    });
    treeEntries.push({
      path: file.relPath,
      mode: '100644',
      type: 'blob',
      sha: blob.sha,
    });
  }

  const tree = await ghRequest('/git/trees', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: treeEntries,
    }),
  });

  const commit = await ghRequest('/git/commits', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'feat: add complete Node.js/Express online job portal backend with JWT',
      tree: tree.sha,
      parents: [headCommitSha],
    }),
  });

  await ghRequest(`/git/refs/heads/${BRANCH}`, token, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sha: commit.sha,
      force: false,
    }),
  });

  console.log(`Successfully pushed ${files.length} files! Commit: ${commit.sha}`);
  console.log(`Repository URL: https://github.com/${OWNER}/${REPO}`);
}

main().catch((err) => {
  console.error('Push failed:', err.message);
  process.exit(1);
});
