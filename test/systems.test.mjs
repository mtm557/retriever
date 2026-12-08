// Workable, Recruitee and BambooHR readers. Fixture shapes copied from live
// responses recorded by scripts/probe-ats.mjs on GitHub (Dec 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { run } from '../scripts/fetch-jobs.mjs';
import {
  workableIsRemote, normalizeWorkable, recruiteeIsRemote, normalizeRecruitee,
  bamboohrIsRemote, normalizeBamboohr, bamboohrSalary
} from '../scripts/lib.mjs';

const WORKABLE = {
  name: 'ClimateWorks Foundation',
  jobs: [
    { title: 'Applied Artificial Intelligence Manager', shortcode: '341ECEB750', employment_type: 'Full-time', telecommuting: true, department: 'Advisory & Insights', url: 'https://apply.workable.com/j/341ECEB750', published_on: '2026-11-05', created_at: '2026-10-29', country: 'United States', city: '', state: '', locations: [{ country: 'United States', countryCode: 'US', city: '', region: null, hidden: false }] },
    { title: 'Office Coordinator', shortcode: 'AAA1', employment_type: 'Full-time', telecommuting: false, department: 'Operations', url: 'https://apply.workable.com/j/AAA1', published_on: '2026-11-20', country: 'United States', city: 'San Francisco', state: 'California', locations: [] }
  ]
};

const RECRUITEE = {
  offers: [
    { id: 2802470, title: 'Office Manager', status: 'published', remote: false, hybrid: false, on_site: true, published_at: '2026-10-29 14:17:25 UTC', careers_url: 'https://ecochain.recruitee.com/o/office-manager', location: 'Amsterdam, Noord-Holland, Netherlands', department: 'Other', employment_type_code: 'parttime_fixed_term', salary: { min: null, max: null, period: 'month', currency: 'EUR' } },
    { id: 2802471, title: 'LCA Consultant', status: 'published', remote: true, hybrid: false, on_site: false, published_at: '2026-12-01 09:00:00 UTC', careers_url: 'https://ecochain.recruitee.com/o/lca-consultant', location: 'Netherlands', department: 'Consulting', employment_type_code: 'fulltime_permanent', salary: { min: '4000', max: '5200', period: 'month', currency: 'EUR' } },
    { id: 2802472, title: 'Sales Lead', status: 'published', remote: true, hybrid: true, published_at: '2026-12-01 09:00:00 UTC', careers_url: 'https://ecochain.recruitee.com/o/sales', location: 'Amsterdam' }
  ]
};

const BAMBOO_LIST = {
  meta: { totalCount: 2 },
  result: [
    { id: '234', jobOpeningName: 'Director, River Restoration, MAR ', departmentLabel: 'Mid-Atlantic Region', employmentStatusLabel: 'Full-Time', location: { city: null, state: null }, atsLocation: { country: 'United States', state: 'Pennsylvania', province: null, city: 'Anywhere' }, isRemote: null, locationType: '1' },
    { id: '35', jobOpeningName: 'Production Associate', departmentLabel: 'Production', employmentStatusLabel: 'Full Time', location: { city: 'Lebanon', state: 'Tennessee' }, atsLocation: { country: null, state: null, province: null, city: null }, isRemote: null, locationType: '0' }
  ]
};
const BAMBOO_DETAIL = { result: { jobOpening: { jobOpeningName: 'Director, River Restoration, MAR', datePosted: '2026-11-30', compensation: '$95,000 - $115,000 per year', locationType: '1' } } };

test('Workable: telecommuting jobs only, dated by published_on', () => {
  assert.equal(workableIsRemote(WORKABLE.jobs[0]), true);
  assert.equal(workableIsRemote(WORKABLE.jobs[1]), false);
  const j = normalizeWorkable(WORKABLE.jobs[0], { name: 'ClimateWorks Foundation', slug: 'climateworks-foundation-1', field: 'Environmental science' });
  assert.equal(j.id, 'workable:climateworks-foundation-1:341ECEB750');
  assert.equal(j.location, 'Remote (United States)');
  assert.equal(j.atsPostedAt, '2026-11-05T00:00:00.000Z');
  assert.equal(j.url, 'https://apply.workable.com/j/341ECEB750');
});

test('Recruitee: remote but not hybrid; dates and monthly pay parse', () => {
  assert.deepEqual(RECRUITEE.offers.map(recruiteeIsRemote), [false, true, false]);
  const j = normalizeRecruitee(RECRUITEE.offers[1], { name: 'Ecochain', slug: 'ecochain', field: 'Environmental science' });
  assert.equal(j.atsPostedAt, '2026-12-01T09:00:00.000Z');
  assert.deepEqual(j.salary, { min: 4000, max: 5200, currency: 'EUR', period: 'month' });
  assert.equal(j.location, 'Remote (Netherlands)');
});

test('BambooHR: locationType 1 is remote; pay text parses when it is a clear range', () => {
  assert.deepEqual(BAMBOO_LIST.result.map(bamboohrIsRemote), [true, false]);
  assert.deepEqual(bamboohrSalary('$95,000 - $115,000 per year'), { min: 95000, max: 115000, currency: 'USD', period: 'year' });
  assert.deepEqual(bamboohrSalary('$30-35/hour'), { min: 30, max: 35, currency: 'USD', period: 'hour' });
  assert.deepEqual(bamboohrSalary('$90k–$110k'), { min: 90000, max: 110000, currency: 'USD', period: 'year' });
  assert.equal(bamboohrSalary('$20 starting pay'), null);
  assert.equal(bamboohrSalary('Competitive'), null);
  const j = normalizeBamboohr(BAMBOO_LIST.result[0], { name: 'American Rivers', slug: 'americanrivers', field: 'Environmental science' }, null, null);
  assert.equal(j.location, 'Remote (Pennsylvania, United States)');
  assert.equal(j.url, 'https://americanrivers.bamboohr.com/careers/234');
  assert.equal(j.atsPostedAt, null);
});

function fakeFetch(routes, calls) {
  return async (url) => {
    calls.push(url);
    const hit = routes.find(([prefix]) => url.startsWith(prefix));
    if (!hit) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => hit[1] };
  };
}

test('end to end: all three systems load; BambooHR details are read once and cached', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'retriever-sys-'));
  await writeFile(path.join(root, 'companies.json'), JSON.stringify([
    { name: 'ClimateWorks Foundation', ats: 'workable', slug: 'climateworks-foundation-1', field: 'Environmental science' },
    { name: 'Ecochain', ats: 'recruitee', slug: 'ecochain', field: 'Environmental science' },
    { name: 'American Rivers', ats: 'bamboohr', slug: 'americanrivers', field: 'Environmental science' }
  ]));
  await mkdir(path.join(root, 'public'), { recursive: true });
  const routes = [
    ['https://apply.workable.com/api/v1/widget/accounts/climateworks-foundation-1', WORKABLE],
    ['https://ecochain.recruitee.com/api/offers/', RECRUITEE],
    ['https://americanrivers.bamboohr.com/careers/234/detail', BAMBOO_DETAIL],
    ['https://americanrivers.bamboohr.com/careers/list', BAMBOO_LIST]
  ];
  const calls = [];
  const now = new Date('2026-12-05T00:00:00Z');
  await run({ fetchImpl: fakeFetch(routes, calls), now, root, log: () => {}, env: {} });
  const out = JSON.parse(await readFile(path.join(root, 'public', 'jobs.json'), 'utf8'));
  const ids = out.jobs.map((j) => j.id).sort();
  assert.deepEqual(ids, ['bamboohr:americanrivers:234', 'recruitee:ecochain:2802471', 'workable:climateworks-foundation-1:341ECEB750']);
  const river = out.jobs.find((j) => j.id === 'bamboohr:americanrivers:234');
  assert.equal(river.postedAt, '2026-11-30T00:00:00.000Z');
  assert.deepEqual(river.salary, { min: 95000, max: 115000, currency: 'USD', period: 'year' });
  assert.equal(river.green, true);
  assert.equal(calls.filter((u) => u.includes('/detail')).length, 1);

  // Second run: detail comes from the cache, not the network.
  const calls2 = [];
  await run({ fetchImpl: fakeFetch(routes, calls2), now: new Date('2026-12-05T01:00:00Z'), root, log: () => {}, env: {} });
  assert.equal(calls2.filter((u) => u.includes('/detail')).length, 0);
  const out2 = JSON.parse(await readFile(path.join(root, 'public', 'jobs.json'), 'utf8'));
  const river2 = out2.jobs.find((j) => j.id === 'bamboohr:americanrivers:234');
  assert.equal(river2.postedAt, '2026-11-30T00:00:00.000Z');
  assert.deepEqual(river2.salary, { min: 95000, max: 115000, currency: 'USD', period: 'year' });
});
