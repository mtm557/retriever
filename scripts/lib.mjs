// Pure helpers for turning each hiring system's public feed into one job shape.
// No network here, so everything in this file is covered by test/lib.test.mjs.

export const FIELDS = ['Healthcare', 'Software', 'Customer success', 'Operations', 'Sales', 'Education', 'Design'];

// Checked in order against the job title, then the department. First match wins.
// Strong clinical words come before Software, broad health words come after it,
// so "Behavioral Health Clinician" is Healthcare but "Frontend Engineer, Patient App" is Software.
const RULES = [
  ['Healthcare', /\b(nurse|rn|lpn|np|physician|doctor|clinician|therapist|psychologist|psychiatr\w*|counselor|pharmacist|dietitian|nutritionist|medical coder|phlebotom\w*|radiolog\w*|sonograph\w*|lab tech\w*|medical assistant|health coach)\b/i],
  ['Customer success', /\b(customer success|customer support|customer experience|technical support|support engineer|support specialist|client success|account manager|implementation|onboarding specialist|technical account)\b/i],
  ['Software', /\b(engineer\w*|developer|devops|sre|site reliability|software|front[- ]?end|back[- ]?end|full[- ]?stack|data scien\w*|machine learning|security|infrastructure|qa|sdet|architect|programmer|data engineer)\b/i],
  ['Design', /\b(designer|design|ux|ui|user research\w*|illustrator|brand)\b/i],
  ['Sales', /\b(sales|account executive|account development|sdr|bdr|business development|partnerships?|revenue|growth)\b/i],
  ['Education', /\b(teacher|tutor|instructor|curriculum|education|learning|professor|coach)\b/i],
  ['Healthcare', /\b(clinical|medical|health|healthcare|patient|care coordinat\w*|care navigat\w*|claims|prior auth\w*|pharmacy|therapy|behavioral|nursing)\b/i],
  ['Operations', /\b(operations|ops|coordinator|project manager|program manager|recruit\w*|talent|people|hr|finance|financial|accountant|accounting|payroll|legal|counsel|admin\w*|assistant|logistics|analyst|chief of staff)\b/i]
];

export function classifyField(title, department, companyField) {
  for (const text of [title || '', department || '']) {
    if (!text) continue;
    for (const [field, re] of RULES) if (re.test(text)) return field;
  }
  return FIELDS.includes(companyField) ? companyField : 'Other';
}

function toIso(value) {
  if (value === null || value === undefined || value === '') return null;
  const d = typeof value === 'number' ? new Date(value) : new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function periodFrom(text) {
  const t = String(text || '').toLowerCase();
  if (t.includes('hour')) return 'hour';
  if (t.includes('month')) return 'month';
  if (t.includes('year') || t.includes('annual')) return 'year';
  return null;
}

function cleanSalary(min, max, currency, period) {
  const lo = Number(min), hi = Number(max);
  const hasLo = Number.isFinite(lo) && lo > 0, hasHi = Number.isFinite(hi) && hi > 0;
  if (!hasLo && !hasHi || !period) return null;
  return {
    min: hasLo ? lo : hi,
    max: hasHi ? hi : lo,
    currency: (currency || 'USD').toUpperCase(),
    period
  };
}

// Every job we keep is remote, so make that visible when the feed only names a place
// ("Pennsylvania" from a state-licensed telehealth role reads like an office otherwise).
export function remoteLabel(location) {
  const loc = String(location || '').trim();
  if (!loc) return 'Remote';
  return /remote|anywhere|distributed|virtual|work from home|wfh/i.test(loc) ? loc : `Remote (${loc})`;
}

const EMPLOYMENT = { FullTime: 'Full-time', PartTime: 'Part-time', Contract: 'Contract', Intern: 'Internship', Temporary: 'Temporary' };

// ---------- Greenhouse ----------
// List: GET boards-api.greenhouse.io/v1/boards/{slug}/jobs  (location.name, first_published, no departments)
// Detail: GET .../jobs/{id}?pay_transparency=true  (departments, pay_input_ranges)
export function greenhouseIsRemote(job, company) {
  const loc = String(job?.location?.name || '');
  if (/hybrid/i.test(loc)) return false;
  if (/remote|anywhere|distributed/i.test(loc)) return true;
  return Boolean(company.remoteFirst) && !/on-?site|in[- ]office/i.test(loc);
}

export function greenhouseSalary(detail) {
  const r = Array.isArray(detail?.pay_input_ranges) ? detail.pay_input_ranges[0] : null;
  if (!r) return null;
  const min = Number(r.min_cents) / 100, max = Number(r.max_cents) / 100;
  // Greenhouse does not say the pay period. Ranges under $500 are hourly; the rest are yearly.
  const top = Math.max(min || 0, max || 0);
  return cleanSalary(min, max, r.currency_type, top > 0 && top < 500 ? 'hour' : 'year');
}

// `cached` is what an earlier run saved from the detail call (department, salary), so later
// runs don't need the detail again. The list already carries first_published.
export function normalizeGreenhouse(job, company, detail, cached) {
  const fromDetail = detail && Array.isArray(detail.departments) && detail.departments[0] ? detail.departments[0].name : '';
  const fromList = Array.isArray(job.departments) && job.departments[0] ? job.departments[0].name : '';
  const department = fromDetail || fromList || cached?.department || '';
  return {
    id: `greenhouse:${company.slug}:${job.id}`,
    title: String(job.title || '').trim(),
    company: company.name,
    location: remoteLabel(job?.location?.name),
    url: job.absolute_url,
    department,
    type: '',
    field: classifyField(job.title, department, company.field),
    salary: detail ? greenhouseSalary(detail) : cached?.salary || null,
    atsPostedAt: toIso(job.first_published) || (detail ? toIso(detail.first_published) : null) || cached?.atsPostedAt || null
  };
}

// ---------- Lever ----------
// GET api.lever.co/v0/postings/{slug}?mode=json  (array; workplaceType remote|hybrid|on-site|unspecified; createdAt ms)
export function leverIsRemote(p) {
  const wt = String(p?.workplaceType || '').toLowerCase();
  if (wt === 'remote') return true;
  if (wt === 'hybrid' || wt === 'on-site' || wt === 'onsite') return false;
  const loc = [p?.categories?.location, ...(p?.categories?.allLocations || [])].join(' ');
  return /remote/i.test(loc) && !/hybrid/i.test(loc);
}

export function normalizeLever(p, company) {
  const c = p.categories || {};
  const department = c.department || c.team || '';
  const sr = p.salaryRange;
  return {
    id: `lever:${company.slug}:${p.id}`,
    title: String(p.text || '').trim(),
    company: company.name,
    location: remoteLabel(c.location || (c.allLocations || []).join(', ')),
    url: p.hostedUrl,
    department,
    type: c.commitment || '',
    field: classifyField(p.text, department, company.field),
    salary: sr ? cleanSalary(sr.min, sr.max, sr.currency, periodFrom(sr.interval)) : null,
    atsPostedAt: toIso(p.createdAt)
  };
}

// ---------- Ashby ----------
// GET api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true
// jobs[].workplaceType OnSite|Remote|Hybrid (isRemote is also true for Hybrid, so it is not used alone)
export function ashbyIsRemote(j) {
  if (j?.isListed === false) return false;
  if (j?.workplaceType) return j.workplaceType === 'Remote';
  return j?.isRemote === true && !/hybrid/i.test(String(j?.location || ''));
}

export function ashbySalary(j) {
  const parts = j?.compensation?.summaryComponents;
  if (!Array.isArray(parts)) return null;
  const s = parts.find((c) => c && c.compensationType === 'Salary' && (c.minValue != null || c.maxValue != null));
  return s ? cleanSalary(s.minValue, s.maxValue, s.currencyCode, periodFrom(s.interval)) : null;
}

// Ashby's primary location is often the office (Ramp: "New York, NY (HQ)") with the
// remote option in secondaryLocations. Show the remote ones when there are any.
export function ashbyLocation(j) {
  const all = [j?.location, ...(Array.isArray(j?.secondaryLocations) ? j.secondaryLocations.map((s) => s && s.location) : [])]
    .map((l) => String(l || '').trim()).filter(Boolean);
  const remote = [...new Set(all.filter((l) => /remote|anywhere/i.test(l)))];
  return remote.length ? remote.join('; ') : remoteLabel(all[0]);
}

export function normalizeAshby(j, company) {
  const department = j.department || j.team || '';
  return {
    id: `ashby:${company.slug}:${j.id || j.jobUrl}`,
    title: String(j.title || '').trim(),
    company: company.name,
    location: ashbyLocation(j),
    url: j.jobUrl || j.applyUrl,
    department,
    type: EMPLOYMENT[j.employmentType] || '',
    field: classifyField(j.title, department, company.field),
    salary: ashbySalary(j),
    atsPostedAt: toIso(j.publishedAt)
  };
}

// ---------- Freshness ----------
// postedAt rules, most trustworthy first:
// 1. the hiring system's own publish date, when it gives one;
// 2. otherwise the first time we saw the job, but only if we were already watching that
//    company before (so a brand-new company's backlog is never shown as "just dropped");
// 3. otherwise unknown (null): the job is listed under "All" but never in the fresh views.
export function decidePostedAt({ atsPostedAt, firstSeen, companyKnownBefore, nowIso }) {
  if (atsPostedAt) return atsPostedAt > nowIso ? nowIso : atsPostedAt;
  if (companyKnownBefore && firstSeen) return firstSeen;
  return null;
}

export const MAX_AGE_DAYS = 30;

export function isTooOld(job, nowMs) {
  const ref = job.postedAt || job.firstSeen;
  if (!ref) return false;
  return nowMs - new Date(ref).getTime() > MAX_AGE_DAYS * 86400000;
}

export function sortJobs(jobs) {
  return [...jobs].sort((a, b) => {
    if (a.postedAt && b.postedAt) return b.postedAt.localeCompare(a.postedAt);
    if (a.postedAt) return -1;
    if (b.postedAt) return 1;
    return (b.firstSeen || '').localeCompare(a.firstSeen || '');
  });
}

// ---------- Digest feed ----------
// An RSS feed of the jobs posted in the past week, newest first. Newsletter services that send
// "RSS to email" campaigns (daily or weekly) only send the items that are new since their last send.
export const FEED_DAYS = 7;

function xml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]))
    // characters XML 1.0 does not allow
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function feedSalary(s) {
  if (!s) return '';
  const fmt = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: s.period === 'hour' ? 2 : 0 });
  const range = s.min === s.max ? fmt(s.min) : `${fmt(s.min)}–${fmt(s.max)}`;
  return `${s.currency} ${range}${s.period === 'hour' ? ' per hour' : s.period === 'month' ? ' per month' : ' per year'}`;
}

export function buildFeed(jobs, { siteUrl, nowIso }) {
  const nowMs = new Date(nowIso).getTime();
  const recent = jobs
    .filter((j) => j.postedAt && nowMs - new Date(j.postedAt).getTime() <= FEED_DAYS * 86400000)
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt));
  const items = recent.map((j) => {
    const details = [j.company, j.location, feedSalary(j.salary), j.field].filter(Boolean).join(' · ');
    return [
      '    <item>',
      `      <title>${xml(`${j.title} at ${j.company}`)}</title>`,
      `      <link>${xml(j.url)}</link>`,
      `      <guid isPermaLink="false">${xml(j.id)}</guid>`,
      `      <pubDate>${new Date(j.postedAt).toUTCString()}</pubDate>`,
      j.field ? `      <category>${xml(j.field)}</category>` : null,
      `      <description>${xml(details)}</description>`,
      '    </item>'
    ].filter(Boolean).join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>Retriever: remote jobs from the past week</title>',
    `    <link>${xml(siteUrl)}</link>`,
    `    <atom:link href="${xml(siteUrl + 'feed.xml')}" rel="self" type="application/rss+xml"/>`,
    '    <description>Fresh remote jobs, straight from company career pages. Each job links to the company\'s own application.</description>',
    '    <language>en</language>',
    `    <lastBuildDate>${new Date(nowIso).toUTCString()}</lastBuildDate>`,
    ...items,
    '  </channel>',
    '</rss>',
    ''
  ].join('\n');
}
