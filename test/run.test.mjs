// Run with:  npm test   (or: node --test test/*.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { run } from '../scripts/fetch-jobs.mjs';
import {
  classifyField, greenhouseIsRemote, leverIsRemote, ashbyIsRemote,
  normalizeLever, normalizeAshby, greenhouseSalary, decidePostedAt, isTooOld,
  remoteLabel, ashbyLocation, normalizeGreenhouse, buildFeed
} from '../scripts/lib.mjs';

// ---------- Recorded-shape fixtures (field names match each API's docs) ----------
const GH_LIST = {
  jobs: [
    { id: 101, title: 'Care Coordinator', updated_at: '2026-12-01T10:00:00-05:00', first_published: '2026-12-03T13:00:00-05:00', location: { name: 'Remote, USA' }, absolute_url: 'https://boards.greenhouse.io/acmehealth/jobs/101' },
    { id: 102, title: 'Staff Software Engineer', updated_at: '2026-12-01T10:00:00-05:00', first_published: '2026-10-01T08:00:00-04:00', location: { name: 'Remote, USA' }, absolute_url: 'https://boards.greenhouse.io/acmehealth/jobs/102' },
    { id: 103, title: 'Senior Data Engineer', updated_at: '2026-12-01T10:00:00-05:00', location: { name: 'New York, NY' }, absolute_url: 'https://boards.greenhouse.io/acmehealth/jobs/103' },
    { id: 104, title: 'Office Manager', updated_at: '2026-12-01T10:00:00-05:00', location: { name: 'Hybrid - Remote/NYC' }, absolute_url: 'https://boards.greenhouse.io/acmehealth/jobs/104' }
  ],
  meta: { total: 4 }
};
const GH_DETAIL = {
  101: { id: 101, first_published: '2026-12-03T18:00:00Z', departments: [{ name: 'Clinical Ops' }], pay_input_ranges: [{ min_cents: 2600, max_cents: 3200, currency_type: 'USD', title: 'US' }] },
  102: { id: 102, first_published: '2026-10-01T12:00:00Z', departments: [{ name: 'Engineering' }], pay_input_ranges: [{ min_cents: 16000000, max_cents: 19000000, currency_type: 'USD' }] }
};
const LEVER = [
  { id: 'lv-1', text: 'Behavioral Health Clinician', createdAt: Date.parse('2026-12-03T20:00:00Z'), workplaceType: 'remote', categories: { commitment: 'Full-time', department: 'Clinical Ops', location: 'United States', allLocations: ['United States'] }, hostedUrl: 'https://jobs.lever.co/acme/lv-1', salaryRange: { min: 38.65, max: 38.65, currency: 'USD', interval: 'per-hour-wage' } },
  { id: 'lv-2', text: 'Account Manager', createdAt: Date.parse('2026-12-02T20:00:00Z'), workplaceType: 'hybrid', categories: { location: 'Austin, TX' }, hostedUrl: 'https://jobs.lever.co/acme/lv-2' },
  { id: 'lv-3', text: 'Medical Coder', workplaceType: 'unspecified', categories: { location: 'Remote - US' }, hostedUrl: 'https://jobs.lever.co/acme/lv-3' }
];
const ASHBY = {
  apiVersion: '1',
  jobs: [
    { id: 'ab-1', title: 'Finance Manager, Marketing', department: 'Finance', location: 'NAMER', isListed: true, isRemote: true, workplaceType: 'Remote', employmentType: 'FullTime', publishedAt: '2026-12-03T21:13:45.355+00:00', jobUrl: 'https://jobs.ashbyhq.com/acme/ab-1', compensation: { summaryComponents: [{ compensationType: 'Salary', interval: '1 YEAR', currencyCode: 'USD', minValue: 158300, maxValue: 237500 }, { compensationType: 'EquityPercentage', minValue: null, maxValue: null, interval: '1 YEAR' }] } },
    { id: 'ab-2', title: 'Software Engineer, Android', location: 'New York', isListed: true, isRemote: true, workplaceType: 'Hybrid', publishedAt: '2026-12-03T21:00:00Z', jobUrl: 'https://jobs.ashbyhq.com/acme/ab-2' },
    { id: 'ab-3', title: 'Support Engineer (AMER)', location: 'Remote', isListed: false, workplaceType: 'Remote', publishedAt: '2026-12-03T21:00:00Z', jobUrl: 'https://jobs.ashbyhq.com/acme/ab-3' },
    { id: 'ab-4', title: 'Head of Ecosystem', location: 'Remote', isListed: true, workplaceType: 'Remote', publishedAt: '2026-09-01T00:00:00Z', jobUrl: 'https://jobs.ashbyhq.com/acme/ab-4' }
  ]
};

function fakeFetch(routes, calls = []) {
  return async (url) => {
    calls.push(url);
    const hit = routes.find(([prefix]) => url.startsWith(prefix));
    if (!hit) return { ok: false, status: 404, json: async () => ({}) };
    const body = typeof hit[1] === 'function' ? hit[1](url) : hit[1];
    if (body instanceof Error) throw body;
    return { ok: true, status: 200, json: async () => body };
  };
}

const ROUTES = [
  ['https://boards-api.greenhouse.io/v1/boards/acmehealth/jobs/', (url) => GH_DETAIL[url.match(/jobs\/(\d+)/)[1]]],
  ['https://boards-api.greenhouse.io/v1/boards/acmehealth/jobs', GH_LIST],
  ['https://api.lever.co/v0/postings/acme', LEVER],
  ['https://api.ashbyhq.com/posting-api/job-board/acme', ASHBY]
];
const COMPANIES = [
  { name: 'Acme Health', ats: 'greenhouse', slug: 'acmehealth', field: 'Healthcare' },
  { name: 'Acme Lever', ats: 'lever', slug: 'acme', field: 'Healthcare' },
  { name: 'Acme Ashby', ats: 'ashby', slug: 'acme', field: 'Software' }
];

async function tempRoot(companies = COMPANIES) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'retriever-'));
  await writeFile(path.join(root, 'companies.json'), JSON.stringify(companies));
  await mkdir(path.join(root, 'public'), { recursive: true });
  return root;
}
const readOut = async (root) => JSON.parse(await readFile(path.join(root, 'public', 'jobs.json'), 'utf8'));
const quiet = () => {};

// ---------- Unit tests ----------
test('classifies fields from titles', () => {
  assert.equal(classifyField('Registered Nurse, Telehealth Triage', '', 'Software'), 'Healthcare');
  assert.equal(classifyField('Frontend Engineer, Patient App', '', 'Healthcare'), 'Software');
  assert.equal(classifyField('Billing and Claims Support Representative', '', 'Software'), 'Healthcare');
  assert.equal(classifyField('Technical Support Engineer', '', 'Software'), 'Customer success');
  assert.equal(classifyField('Care Coordinator', '', 'Software'), 'Healthcare');
  assert.equal(classifyField('Health Coach', '', 'Software'), 'Healthcare');
  assert.equal(classifyField('Senior Accountant', '', 'Software'), 'Operations');
  assert.equal(classifyField('Vice President Employer Sales', '', 'Healthcare'), 'Sales');
  assert.equal(classifyField('Product Designer', '', 'Healthcare'), 'Design');
  assert.equal(classifyField('Curriculum Writer', '', 'Software'), 'Education');
  assert.equal(classifyField('Head of Ecosystem', '', 'Software'), 'Software');
  assert.equal(classifyField('Head of Ecosystem', '', 'Unknown'), 'Other');
});

test('remote detection excludes hybrid and on-site', () => {
  assert.equal(greenhouseIsRemote({ location: { name: 'Remote, USA' } }, {}), true);
  assert.equal(greenhouseIsRemote({ location: { name: 'Hybrid - Remote/NYC' } }, {}), false);
  assert.equal(greenhouseIsRemote({ location: { name: 'New York, NY' } }, {}), false);
  assert.equal(greenhouseIsRemote({ location: { name: 'United States' } }, { remoteFirst: true }), true);
  assert.equal(leverIsRemote({ workplaceType: 'remote' }), true);
  assert.equal(leverIsRemote({ workplaceType: 'hybrid', categories: { location: 'Remote' } }), false);
  assert.equal(leverIsRemote({ workplaceType: 'unspecified', categories: { location: 'Remote - US' } }), true);
  assert.equal(ashbyIsRemote({ workplaceType: 'Hybrid', isRemote: true }), false);
  assert.equal(ashbyIsRemote({ workplaceType: 'Remote', isListed: false }), false);
  assert.equal(ashbyIsRemote({ workplaceType: 'Remote' }), true);
});

test('salaries parse from each system', () => {
  assert.deepEqual(normalizeLever(LEVER[0], COMPANIES[1]).salary, { min: 38.65, max: 38.65, currency: 'USD', period: 'hour' });
  assert.deepEqual(normalizeAshby(ASHBY.jobs[0], COMPANIES[2]).salary, { min: 158300, max: 237500, currency: 'USD', period: 'year' });
  assert.deepEqual(greenhouseSalary(GH_DETAIL[101]), { min: 26, max: 32, currency: 'USD', period: 'hour' });
  assert.deepEqual(greenhouseSalary(GH_DETAIL[102]), { min: 160000, max: 190000, currency: 'USD', period: 'year' });
  assert.equal(normalizeAshby(ASHBY.jobs[3], COMPANIES[2]).salary, null);
});

test('freshness never trusts a new company backlog', () => {
  const now = '2026-12-04T00:00:00.000Z';
  assert.equal(decidePostedAt({ atsPostedAt: '2026-12-03T00:00:00.000Z', firstSeen: now, companyKnownBefore: false, nowIso: now }), '2026-12-03T00:00:00.000Z');
  assert.equal(decidePostedAt({ atsPostedAt: null, firstSeen: now, companyKnownBefore: false, nowIso: now }), null);
  assert.equal(decidePostedAt({ atsPostedAt: null, firstSeen: now, companyKnownBefore: true, nowIso: now }), now);
  assert.equal(decidePostedAt({ atsPostedAt: '2027-01-01T00:00:00.000Z', firstSeen: now, companyKnownBefore: true, nowIso: now }), now);
  assert.equal(isTooOld({ postedAt: '2026-10-01T00:00:00Z' }, Date.parse(now)), true);
  assert.equal(isTooOld({ postedAt: '2026-11-20T00:00:00Z' }, Date.parse(now)), false);
});

test('locations always say remote; Ashby prefers its remote location over the office', () => {
  assert.equal(remoteLabel('Pennsylvania'), 'Remote (Pennsylvania)');
  assert.equal(remoteLabel('Remote, USA'), 'Remote, USA');
  assert.equal(remoteLabel(''), 'Remote');
  assert.equal(ashbyLocation({ location: 'New York, NY (HQ)', secondaryLocations: [{ location: 'Remote (US)' }, { location: 'Denver, CO' }] }), 'Remote (US)');
  assert.equal(ashbyLocation({ location: 'Remote (US)', secondaryLocations: [{ location: 'Remote (Canada)' }] }), 'Remote (US); Remote (Canada)');
  assert.equal(ashbyLocation({ location: 'Washington, D.C.' }), 'Remote (Washington, D.C.)');
  assert.equal(normalizeLever({ id: 'x', text: 'Therapist', categories: { location: 'Ohio' }, hostedUrl: 'https://x' }, COMPANIES[1]).location, 'Remote (Ohio)');
});

test('Greenhouse: date comes from the list; cached department and pay survive later runs', () => {
  const company = COMPANIES[0];
  const listJob = GH_LIST.jobs[0];
  const noDetail = normalizeGreenhouse(listJob, company, null, null);
  assert.equal(noDetail.atsPostedAt, '2026-12-03T18:00:00.000Z');
  const fromCache = normalizeGreenhouse(listJob, company, null, { department: 'Clinical Ops', salary: { min: 26, max: 32, currency: 'USD', period: 'hour' } });
  assert.equal(fromCache.department, 'Clinical Ops');
  assert.equal(fromCache.salary.period, 'hour');
});

test('digest feed: past week only, newest first, escaped', () => {
  const now = '2026-12-04T00:00:00.000Z';
  const jobs = [
    { id: 'a', title: 'R&D <Lead>', company: 'Acme', url: 'https://x/a?b=1&c=2', postedAt: '2026-12-03T00:00:00.000Z', field: 'Software', salary: { min: 100000, max: 120000, currency: 'USD', period: 'year' } },
    { id: 'b', title: 'Nurse', company: 'Care', url: 'https://x/b', postedAt: '2026-12-01T00:00:00.000Z' },
    { id: 'c', title: 'Old', company: 'Care', url: 'https://x/c', postedAt: '2026-11-20T00:00:00.000Z' },
    { id: 'd', title: 'Undated', company: 'Care', url: 'https://x/d', postedAt: null }
  ];
  const feed = buildFeed(jobs, { siteUrl: 'https://me.github.io/retriever/', nowIso: now });
  assert.match(feed, /<title>R&amp;D &lt;Lead&gt; at Acme<\/title>/);
  assert.match(feed, /<link>https:\/\/x\/a\?b=1&amp;c=2<\/link>/);
  assert.match(feed, /USD 100,000–120,000 per year/);
  assert.ok(feed.indexOf('<guid isPermaLink="false">a<') < feed.indexOf('<guid isPermaLink="false">b<'));
  assert.ok(!feed.includes('>c<') && !feed.includes('Undated'));
});

// ---------- End-to-end runs with a fake network ----------
test('first run: keeps only remote, listed, under-30-day jobs with correct dates', async () => {
  const root = await tempRoot();
  const now = new Date('2026-12-04T00:00:00Z');
  await run({ fetchImpl: fakeFetch(ROUTES), now, root, log: quiet });
  const out = await readOut(root);
  const ids = out.jobs.map((j) => j.id).sort();
  assert.deepEqual(ids, [
    'ashby:acme:ab-1',
    'greenhouse:acmehealth:101',
    'lever:acme:lv-1',
    'lever:acme:lv-3'
  ]);
  // GitLab-style old job (Oct 1) and Ashby Sept job are older than 30 days and dropped.
  const byId = Object.fromEntries(out.jobs.map((j) => [j.id, j]));
  assert.equal(byId['greenhouse:acmehealth:101'].postedAt, '2026-12-03T18:00:00.000Z');
  assert.equal(byId['greenhouse:acmehealth:101'].field, 'Healthcare');
  assert.equal(byId['lever:acme:lv-1'].field, 'Healthcare');
  assert.equal(byId['ashby:acme:ab-1'].field, 'Operations');
  assert.equal(byId['ashby:acme:ab-1'].type, 'Full-time');
  // Lever job with no date from a company we just started watching: date unknown, not "fresh".
  assert.equal(byId['lever:acme:lv-3'].postedAt, null);
  // Newest first, unknown dates last.
  assert.equal(out.jobs[out.jobs.length - 1].id, 'lever:acme:lv-3');
  assert.equal(out.jobs[0].id, 'ashby:acme:ab-1');
  assert.equal(out.sample, false);
  const feed = await readFile(path.join(root, 'public', 'feed.xml'), 'utf8');
  assert.match(feed, /<guid isPermaLink="false">ashby:acme:ab-1<\/guid>/);
});

test('second run: a brand-new job at a known company is dated by when we first saw it', async () => {
  const root = await tempRoot();
  await run({ fetchImpl: fakeFetch(ROUTES), now: new Date('2026-12-04T00:00:00Z'), root, log: quiet });
  const lever2 = [...LEVER, { id: 'lv-9', text: 'Prior Authorization Specialist', workplaceType: 'remote', categories: { location: 'Remote' }, hostedUrl: 'https://jobs.lever.co/acme/lv-9' }];
  const routes2 = ROUTES.map((r) => (r[0].includes('lever') ? [r[0], lever2] : r));
  const calls = [];
  await run({ fetchImpl: fakeFetch(routes2, calls), now: new Date('2026-12-04T01:00:00Z'), root, log: quiet });
  const out = await readOut(root);
  const j9 = out.jobs.find((j) => j.id === 'lever:acme:lv-9');
  assert.equal(j9.postedAt, '2026-12-04T01:00:00.000Z');
  // The backlog job stays undated instead of becoming "fresh" on the second run.
  assert.equal(out.jobs.find((j) => j.id === 'lever:acme:lv-3').postedAt, null);
  // Greenhouse details are cached: no second detail call for job 101, and its department and pay are kept.
  assert.equal(calls.filter((u) => u.includes('/jobs/101')).length, 0);
  const j101 = out.jobs.find((j) => j.id === 'greenhouse:acmehealth:101');
  assert.equal(j101.department, 'Clinical Ops');
  assert.deepEqual(j101.salary, { min: 26, max: 32, currency: 'USD', period: 'hour' });
});

test('a failing company keeps its last known jobs; all failing changes nothing', async () => {
  const root = await tempRoot();
  await run({ fetchImpl: fakeFetch(ROUTES), now: new Date('2026-12-04T00:00:00Z'), root, log: quiet });
  const routesDown = ROUTES.filter((r) => !r[0].includes('lever'));
  const res = await run({ fetchImpl: fakeFetch(routesDown), now: new Date('2026-12-04T01:00:00Z'), root, log: quiet });
  assert.deepEqual(res.failures, ['Acme Lever']);
  const out = await readOut(root);
  assert.ok(out.jobs.some((j) => j.id === 'lever:acme:lv-1'));
  assert.deepEqual(out.failedCompanies, ['Acme Lever']);
  const before = await readFile(path.join(root, 'public', 'jobs.json'), 'utf8');
  await assert.rejects(run({ fetchImpl: fakeFetch([]), now: new Date('2026-12-04T02:00:00Z'), root, log: quiet }));
  assert.equal(await readFile(path.join(root, 'public', 'jobs.json'), 'utf8'), before);
});
