// One-off research probe: tries each candidate slug on seven hiring systems and
// records which boards exist, how many jobs they list, the organization name the
// board reports (to catch same-name mixups), and one raw job from each new system.
// Run on GitHub: Actions tab > "Probe hiring systems" > Run workflow.
import { readFile, writeFile } from 'node:fs/promises';

const UA = 'RetrieverJobsBot/1.0 (remote job board; reads public job-board APIs only)';

async function get(url, opts = {}) {
  try {
    const res = await fetch(url, { ...opts, headers: { 'user-agent': UA, accept: 'application/json', ...(opts.headers || {}) }, redirect: 'manual', signal: AbortSignal.timeout(20000) });
    if (!res.ok) return null;
    const text = await res.text();
    try { return JSON.parse(text); } catch { return null; }
  } catch { return null; }
}

const SYSTEMS = {
  greenhouse: async (s) => { const d = await get(`https://boards-api.greenhouse.io/v1/boards/${s}/jobs`); return d && Array.isArray(d.jobs) ? { jobs: d.jobs } : null; },
  lever: async (s) => { const d = await get(`https://api.lever.co/v0/postings/${s}?mode=json`); return Array.isArray(d) && d.length ? { jobs: d } : null; },
  ashby: async (s) => { const d = await get(`https://api.ashbyhq.com/posting-api/job-board/${s}?includeCompensation=true`); return d && Array.isArray(d.jobs) ? { jobs: d.jobs } : null; },
  workable: async (s) => { const d = await get(`https://apply.workable.com/api/v1/widget/accounts/${s}?details=true`); return d && Array.isArray(d.jobs) ? { jobs: d.jobs, org: d.name } : null; },
  recruitee: async (s) => { const d = await get(`https://${s}.recruitee.com/api/offers/`); return d && Array.isArray(d.offers) ? { jobs: d.offers, org: d.offers[0]?.company_name } : null; },
  bamboohr: async (s) => { const d = await get(`https://${s}.bamboohr.com/careers/list`); return d && Array.isArray(d.result) ? { jobs: d.result } : null; },
  workable3: async (s) => {
    const d = await get(`https://apply.workable.com/api/v3/accounts/${s}/jobs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '', location: [], department: [], worktype: [], remote: [] }) });
    return d && Array.isArray(d.results) ? { jobs: d.results, org: String(d.total ?? '') } : null;
  }
};
const NEW = new Set(['workable', 'recruitee', 'bamboohr', 'workable3']);

function trim(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    out[k] = typeof v === 'string' && v.length > 160 ? v.slice(0, 160) + '…' : v;
  }
  return out;
}

async function main() {
  const cands = JSON.parse(await readFile(process.argv[2] || 'data/env-candidates.json', 'utf8'));
  const existing = new Set(JSON.parse(await readFile('companies.json', 'utf8')).map((c) => c.slug.toLowerCase()));
  const tasks = [];
  for (const c of cands) for (const slug of c.slugs) if (!existing.has(slug.toLowerCase())) for (const sys of Object.keys(SYSTEMS)) tasks.push({ c, slug, sys });
  const found = [];
  const samples = {};
  let i = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (i < tasks.length) {
      const t = tasks[i++];
      const r = await SYSTEMS[t.sys](encodeURIComponent(t.slug));
      if (!r) continue;
      found.push({ name: t.c.name, field: t.c.field || 'Environmental science', ats: t.sys, slug: t.slug, org: r.org || '', total: r.jobs.length, titles: r.jobs.slice(0, 4).map((j) => j.title || j.text || j.name || j.jobOpeningName) });
      if (NEW.has(t.sys) && r.jobs.length && (!samples[t.sys] || samples[t.sys].length < 3)) (samples[t.sys] ||= []).push({ slug: t.slug, job: trim(r.jobs[0]) });
    }
  }));
  // BambooHR lists carry no date; fetch one detail to learn the shape.
  const bb = found.find((f) => f.ats === 'bamboohr' && f.total);
  if (bb) {
    const list = await get(`https://${bb.slug}.bamboohr.com/careers/list`);
    const id = list?.result?.[0]?.id;
    if (id) samples.bamboohr_detail = trim((await get(`https://${bb.slug}.bamboohr.com/careers/${id}/detail`))?.result?.jobOpening);
  }
  found.sort((a, b) => a.ats.localeCompare(b.ats) || b.total - a.total);
  console.log(`Probed ${tasks.length} slug/system pairs for ${cands.length} organizations. Found ${found.length} boards.`);
  for (const f of found) console.log(`FOUND ${f.ats.padEnd(10)} ${f.slug.padEnd(32)} jobs=${String(f.total).padStart(4)}  org="${f.org}"  name="${f.name}"  e.g. ${JSON.stringify(f.titles)}`);
  console.log('\nSAMPLES_START\n' + JSON.stringify(samples, null, 1) + '\nSAMPLES_END');
  await writeFile('probe-report.json', JSON.stringify({ found, samples }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
