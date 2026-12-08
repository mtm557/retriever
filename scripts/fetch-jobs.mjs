// Fetches remote jobs from every company in companies.json and writes public/jobs.json.
// Run it with:  node scripts/fetch-jobs.mjs
// GitHub Actions runs it every hour (see .github/workflows/update-jobs.yml).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  greenhouseIsRemote, normalizeGreenhouse,
  leverIsRemote, normalizeLever,
  ashbyIsRemote, normalizeAshby,
  workableIsRemote, normalizeWorkable,
  recruiteeIsRemote, normalizeRecruitee,
  bamboohrIsRemote, normalizeBamboohr,
  decidePostedAt, isTooOld, sortJobs, buildFeed,
  classifyLevel, regionsFor, envInfo, normalizeUsaJob
} from './lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USER_AGENT = 'RetrieverJobsBot/1.0 (remote job board; reads public job-board APIs only)';
const MAX_DETAIL_CALLS_PER_RUN = 600; // Greenhouse needs one extra call per job for its publish date and pay
const STATE_KEEP_DAYS = 45;

// The site's public address, for the digest feed. Set SITE_URL if you use your own domain;
// on GitHub Actions it defaults to https://OWNER.github.io/REPO/.
function siteUrl() {
  const set = String(process.env.SITE_URL || '').trim();
  if (set) return set.endsWith('/') ? set : set + '/';
  const repo = String(process.env.GITHUB_REPOSITORY || '');
  if (repo.includes('/')) {
    const [owner, name] = repo.split('/');
    return name.toLowerCase() === `${owner.toLowerCase()}.github.io` ? `https://${name}/` : `https://${owner}.github.io/${name}/`;
  }
  return 'http://localhost:8000/';
}

async function readJson(file, fallback) {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch { return fallback; }
}

async function writeJson(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 2) + '\n');
}

async function getJson(fetchImpl, url) {
  const res = await fetchImpl(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
    signal: AbortSignal.timeout(30000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.json();
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export async function fetchCompany(company, { fetchImpl, state, budget }) {
  const slug = encodeURIComponent(company.slug);

  if (company.ats === 'greenhouse') {
    const base = `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`;
    const data = await getJson(fetchImpl, base);
    if (!data || !Array.isArray(data.jobs)) throw new Error(`Unexpected Greenhouse response for ${company.slug}`);
    const remote = data.jobs.filter((j) => greenhouseIsRemote(j, company));
    return mapLimit(remote, 4, async (job) => {
      const id = `greenhouse:${company.slug}:${job.id}`;
      const cached = state.jobs[id];
      if (cached && cached.detailFetched) return normalizeGreenhouse(job, company, null, cached);
      if (budget.left <= 0) return normalizeGreenhouse(job, company, null, null);
      budget.left -= 1;
      let detail = null;
      try { detail = await getJson(fetchImpl, `${base}/${job.id}?pay_transparency=true`); } catch { detail = null; }
      const n = normalizeGreenhouse(job, company, detail, null);
      return detail ? { ...n, _detailFetched: true } : n;
    });
  }

  if (company.ats === 'lever') {
    const data = await getJson(fetchImpl, `https://api.lever.co/v0/postings/${slug}?mode=json`);
    if (!Array.isArray(data)) throw new Error(`Unexpected Lever response for ${company.slug}`);
    return data.filter(leverIsRemote).map((p) => normalizeLever(p, company));
  }

  if (company.ats === 'ashby') {
    const data = await getJson(fetchImpl, `https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`);
    if (!data || !Array.isArray(data.jobs)) throw new Error(`Unexpected Ashby response for ${company.slug}`);
    return data.jobs.filter(ashbyIsRemote).map((j) => normalizeAshby(j, company));
  }

  if (company.ats === 'workable') {
    const data = await getJson(fetchImpl, `https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true`);
    if (!data || !Array.isArray(data.jobs)) throw new Error(`Unexpected Workable response for ${company.slug}`);
    return data.jobs.filter(workableIsRemote).map((j) => normalizeWorkable(j, company));
  }

  if (company.ats === 'recruitee') {
    const data = await getJson(fetchImpl, `https://${slug}.recruitee.com/api/offers/`);
    if (!data || !Array.isArray(data.offers)) throw new Error(`Unexpected Recruitee response for ${company.slug}`);
    return data.offers.filter(recruiteeIsRemote).map((o) => normalizeRecruitee(o, company));
  }

  if (company.ats === 'bamboohr') {
    const base = `https://${slug}.bamboohr.com/careers`;
    const data = await getJson(fetchImpl, `${base}/list`);
    if (!data || !Array.isArray(data.result)) throw new Error(`Unexpected BambooHR response for ${company.slug}`);
    // The list has no dates or pay, so each remote job's detail is read once and then cached.
    return mapLimit(data.result.filter(bamboohrIsRemote), 4, async (job) => {
      const cached = state.jobs[`bamboohr:${company.slug}:${job.id}`];
      if (cached && cached.detailFetched) return normalizeBamboohr(job, company, null, cached);
      if (budget.left <= 0) return normalizeBamboohr(job, company, null, null);
      budget.left -= 1;
      let detail = null;
      try { detail = (await getJson(fetchImpl, `${base}/${encodeURIComponent(job.id)}/detail`))?.result?.jobOpening || null; } catch { detail = null; }
      const n = normalizeBamboohr(job, company, detail, null);
      return detail ? { ...n, _detailFetched: true } : n;
    });
  }

  if (company.ats === 'usajobs') {
    const headers = { host: 'data.usajobs.gov', 'user-agent': company.email, 'authorization-key': company.key, accept: 'application/json' };
    const out = [];
    const nowIso = new Date().toISOString();
    for (let page = 1; page <= 20; page++) {
      const res = await fetchImpl(`https://data.usajobs.gov/api/search?RemoteIndicator=True&ResultsPerPage=500&Page=${page}`, { headers, signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} from USAJOBS`);
      const data = await res.json();
      const items = data?.SearchResult?.SearchResultItems;
      if (!Array.isArray(items)) throw new Error('Unexpected USAJOBS response');
      for (const it of items) { const j = normalizeUsaJob(it, nowIso); if (j) out.push(j); }
      const total = Number(data.SearchResult.SearchResultCountAll) || 0;
      if (items.length < 500 || page * 500 >= total) break;
    }
    return out;
  }

  throw new Error(`Unknown ats "${company.ats}" for ${company.name}`);
}

export async function run({ fetchImpl = globalThis.fetch, now = new Date(), root = ROOT, log = console.log, env = process.env } = {}) {
  const listed = await readJson(path.join(root, 'companies.json'), null);
  if (!Array.isArray(listed) || listed.length === 0) throw new Error('companies.json is missing or empty');
  // USAJOBS joins in only when its key and email are set (GitHub secrets USAJOBS_API_KEY and USAJOBS_EMAIL).
  const companies = env.USAJOBS_API_KEY && env.USAJOBS_EMAIL
    ? [...listed, { name: 'USAJOBS', ats: 'usajobs', slug: 'usajobs', field: '', key: env.USAJOBS_API_KEY, email: env.USAJOBS_EMAIL }]
    : listed;

  const statePath = path.join(root, 'data', 'state.json');
  const outPath = path.join(root, 'public', 'jobs.json');
  const state = await readJson(statePath, { companies: {}, jobs: {} });
  state.companies ||= {};
  state.jobs ||= {};
  const previous = await readJson(outPath, { jobs: [] });

  const nowIso = now.toISOString();
  const nowMs = now.getTime();
  const budget = { left: MAX_DETAIL_CALLS_PER_RUN };
  const out = [];
  const failures = [];

  for (const company of companies) {
    const key = `${company.ats}:${company.slug}`;
    let jobs;
    try {
      jobs = await fetchCompany(company, { fetchImpl, state, budget });
    } catch (err) {
      failures.push(company.name);
      log(`! ${company.name}: ${err.message} (keeping its last known jobs)`);
      out.push(...(previous.jobs || []).filter((j) => j.companyKey === key && !isTooOld(j, nowMs)));
      continue;
    }

    const companyKnownBefore = Boolean(state.companies[key]);
    if (!companyKnownBefore) state.companies[key] = nowIso;

    for (const job of jobs) {
      if (!job.title || !job.url) continue;
      let s = state.jobs[job.id];
      if (!s) s = state.jobs[job.id] = { firstSeen: nowIso, baseline: !companyKnownBefore };
      s.lastSeen = nowIso;
      if (job._detailFetched) {
        s.detailFetched = true;
        s.salary = job.salary || null;
        s.atsPostedAt = job.atsPostedAt || null;
        s.department = job.department || '';
      }
      const postedAt = decidePostedAt({
        atsPostedAt: job.atsPostedAt || s.atsPostedAt || null,
        firstSeen: s.firstSeen,
        companyKnownBefore: !s.baseline,
        nowIso
      });
      const record = {
        id: job.id,
        title: job.title,
        company: job.company,
        companyKey: key,
        location: job.location,
        url: job.url,
        department: job.department,
        type: job.type,
        field: job.field,
        level: classifyLevel(job.title),
        regions: regionsFor(job.location, job.title),
        ...envInfo(job.title, job.department, job.field, job.companyField ?? company.field),
        ...(job.source ? { source: job.source } : {}),
        salary: job.salary || s.salary || null,
        postedAt,
        firstSeen: s.firstSeen
      };
      if (!isTooOld(record, nowMs)) out.push(record);
    }
    log(`✓ ${company.name}: ${jobs.length} remote jobs`);
  }

  if (failures.length === companies.length) {
    throw new Error('Every company failed to load, so jobs.json was left unchanged');
  }

  const cutoff = nowMs - STATE_KEEP_DAYS * 86400000;
  for (const [id, s] of Object.entries(state.jobs)) {
    if (!s.lastSeen || new Date(s.lastSeen).getTime() < cutoff) delete state.jobs[id];
  }

  const seen = new Set();
  const jobsOut = sortJobs(out).filter((j) => (seen.has(j.id) ? false : seen.add(j.id)));
  await writeJson(outPath, {
    generatedAt: nowIso,
    sample: false,
    companyCount: companies.length,
    failedCompanies: failures,
    jobs: jobsOut
  });
  await writeFile(path.join(root, 'public', 'feed.xml'), buildFeed(jobsOut, { siteUrl: siteUrl(), nowIso }));
  await writeJson(statePath, state);
  log(`Wrote ${jobsOut.length} jobs from ${companies.length - failures.length}/${companies.length} companies.`);
  return { jobs: jobsOut.length, failures };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((err) => { console.error(err.message); process.exit(1); });
}
