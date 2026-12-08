// Checks candidate companies before you add them to companies.json.
// Each candidate is tried on Greenhouse, Lever and Ashby (or only the system you name;
// Workable, Recruitee and BambooHR are checked only when named, because their
// subdomain slugs often belong to an unrelated organization with the same name),
// and the report shows how many remote jobs each has, and how many were posted recently.
//
// Run it on GitHub: Actions tab > "Check candidate companies" > Run workflow.
// Or on your computer: node scripts/check-companies.mjs data/candidates.json
import { readFile, writeFile } from 'node:fs/promises';
import { greenhouseIsRemote, leverIsRemote, ashbyIsRemote, workableIsRemote, recruiteeIsRemote, bamboohrIsRemote } from './lib.mjs';

const USER_AGENT = 'RetrieverJobsBot/1.0 (remote job board; reads public job-board APIs only)';
const DAY = 86400000;

async function getJson(url) {
  const res = await fetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) return null;
  try { return await res.json(); } catch { return null; }
}

async function getText(url) {
  try {
    const res = await fetch(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(20000) });
    return res.ok ? await res.text() : '';
  } catch { return ''; }
}

function titleOf(html) {
  const og = html.match(/<meta[^>]+property=["']og:(?:site_name|title)["'][^>]+content=["']([^"']+)/i);
  const t = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return String((og && og[1]) || (t && t[1]) || '').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim().slice(0, 80);
}

// The name the board itself shows, so a same-named stranger is easy to spot in the report.
async function boardName(ats, slug, data) {
  if (ats === 'greenhouse') return (await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}`))?.name || '';
  if (ats === 'workable') return data?.name || '';
  if (ats === 'recruitee') return data?.offers?.[0]?.company_name || titleOf(await getText(`https://${slug}.recruitee.com/`));
  if (ats === 'lever') return titleOf(await getText(`https://jobs.lever.co/${slug}`));
  if (ats === 'ashby') return titleOf(await getText(`https://jobs.ashbyhq.com/${slug}`));
  if (ats === 'bamboohr') return titleOf(await getText(`https://${slug}.bamboohr.com/careers`));
  return '';
}

function ageDays(iso, now) {
  const t = typeof iso === 'number' ? iso : Date.parse(iso || '');
  return Number.isFinite(t) ? (now - t) / DAY : null;
}

// Returns { ats, org, remote, recent30, recent7 } for the first system that has this board, or null.
export async function probe(c, now = Date.now()) {
  const slug = encodeURIComponent(c.slug);
  const tries = c.ats && c.ats !== 'any' ? [c.ats] : ['greenhouse', 'lever', 'ashby'];
  for (const ats of tries) {
    let jobs = null;
    let d = null;
    if (ats === 'greenhouse') {
      d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`);
      if (d && Array.isArray(d.jobs)) jobs = d.jobs.filter((j) => greenhouseIsRemote(j, c)).map((j) => ageDays(j.first_published || j.updated_at, now));
    } else if (ats === 'lever') {
      d = await getJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
      if (Array.isArray(d) && d.length) jobs = d.filter(leverIsRemote).map((p) => ageDays(p.createdAt, now));
    } else if (ats === 'ashby') {
      d = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
      if (d && Array.isArray(d.jobs)) jobs = d.jobs.filter(ashbyIsRemote).map((j) => ageDays(j.publishedAt, now));
    } else if (ats === 'workable') {
      d = await getJson(`https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true`);
      if (d && Array.isArray(d.jobs)) jobs = d.jobs.filter(workableIsRemote).map((j) => ageDays(j.published_on, now));
    } else if (ats === 'recruitee') {
      d = await getJson(`https://${slug}.recruitee.com/api/offers/`);
      if (d && Array.isArray(d.offers)) jobs = d.offers.filter(recruiteeIsRemote).map((o) => ageDays(String(o.published_at || '').replace(' UTC', 'Z').replace(' ', 'T'), now));
    } else if (ats === 'bamboohr') {
      // No dates in the list; count every remote job as recent so the board shows up for review.
      d = await getJson(`https://${slug}.bamboohr.com/careers/list`);
      if (d && Array.isArray(d.result)) jobs = d.result.filter(bamboohrIsRemote).map(() => 0);
    }
    if (jobs) {
      return {
        ats,
        org: await boardName(ats, slug, d),
        remote: jobs.length,
        recent30: jobs.filter((a) => a !== null && a <= 30).length,
        recent7: jobs.filter((a) => a !== null && a <= 7).length
      };
    }
  }
  return null;
}

async function main() {
  const file = process.argv[2] || 'data/candidates.json';
  const candidates = JSON.parse(await readFile(file, 'utf8'));
  const existing = JSON.parse(await readFile('companies.json', 'utf8'));
  const have = new Set(existing.map((c) => c.slug.toLowerCase()));
  const now = Date.now();
  const rows = [];
  let i = 0;
  // A few at a time, to be polite to the hiring systems.
  const queue = candidates.filter((c) => !have.has(String(c.slug).toLowerCase()));
  await Promise.all(Array.from({ length: Number(process.env.CHECK_CONCURRENCY) || 6 }, async () => {
    while (i < queue.length) {
      const c = queue[i++];
      let r = null;
      try { r = await probe(c, now); } catch { r = null; }
      rows.push({ ...c, found: Boolean(r), ...(r || {}) });
    }
  }));
  rows.sort((a, b) => (b.recent30 || 0) - (a.recent30 || 0) || (b.remote || 0) - (a.remote || 0));

  const good = rows.filter((r) => r.found && r.recent30 > 0);
  const lines = [
    `Checked ${queue.length} candidates (${candidates.length - queue.length} already in companies.json).`,
    `${rows.filter((r) => r.found).length} boards found; ${good.length} have remote jobs posted in the last 30 days.`,
    '',
    '| Company | Board says | Field | System | Slug | Remote jobs | Last 30 days | Last 7 days |',
    '|---|---|---|---|---|---|---|---|',
    ...rows.filter((r) => r.found).map((r) => `| ${r.name} | ${r.org || ''} | ${r.field} | ${r.ats} | ${r.slug} | ${r.remote} | ${r.recent30} | ${r.recent7} |`),
    '',
    'Not found: ' + (rows.filter((r) => !r.found).map((r) => r.slug).join(', ') || 'none')
  ];
  const report = lines.join('\n');
  console.log(report);
  // Ready-to-paste lines for companies.json, for every board with recent remote jobs.
  const paste = good.map((r) => JSON.stringify({ name: r.name, ats: r.ats, slug: r.slug, field: r.field }));
  console.log('\nREADY_TO_ADD_START\n' + paste.join('\n') + '\nREADY_TO_ADD_END');
  await writeFile('check-report.json', JSON.stringify(rows, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) await writeFile(process.env.GITHUB_STEP_SUMMARY, report + '\n');
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
