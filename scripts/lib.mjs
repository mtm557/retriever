// Pure helpers for turning each hiring system's public feed into one job shape.
// No network here, so everything in this file is covered by test/run.test.mjs.

export const FIELDS = [
  'Healthcare', 'Environmental science', 'Data', 'Software', 'IT & security', 'Product', 'Design',
  'Customer success', 'Sales', 'Marketing', 'Writing & content', 'Education', 'Finance',
  'People & HR', 'Legal', 'Operations'
];

// Checked in order against the job title, then the department. First match wins.
// Specific job words come first and broad topic words last, so
// "Behavioral Health Clinician" is Healthcare but "Frontend Engineer, Patient App" is Software,
// and "Environmental Engineer" is Environmental science but "Software Engineer, Climate" is Software.
const RULES = [
  ['People & HR', /\b(recruit\w*|talent acquisition|sourcer)\b/i],
  ['Operations', /\b(executive assistant|chief of staff)\b/i],
  ['Healthcare', /\b(nurse|nursing|rn|lpn|lvn|np|physician|doctor|clinician|therapist|psychologist|psychiatr\w*|counselor|pharmacist|pharmacy tech\w*|dietitian|nutritionist|medical (coder|coding|billing|assistant|scribe)|phlebotom\w*|radiolog\w*|sonograph\w*|lab tech\w*|health coach|revenue cycle|rcm|credentialing|claims|patient (support|care|access|services|advocate|billing|engagement)|care (coordinat\w*|navigat\w*|manag\w*))\b/i],
  ['Environmental science', /\b(environmental|gis|geospatial|remote sensing|wetlands?|restoration|ehs|hse|industrial hygien\w*|ecolog\w*|hydrolog\w*|hydrogeolog\w*|geolog\w*|geoscien\w*|wildlife|forestry|forester|conservation|biodiversity|soil scien\w*|watershed|air quality|water quality|remediation|agronom\w*|naturalist|marine biolog\w*)\b/i],
  ['Education', /\b(curriculum|instructional design\w*|teacher|tutor|instructor|professor|learning experience)\b/i],
  ['IT & security', /\b(it (support|specialist|technician|analyst|administrator|manager|engineer|operations)|help ?desk|service desk|desktop support|system administrator|sysadmin|security|cybersecurity|soc analyst|network administrator|identity and access)\b/i],
  ['Customer success', /\b(customer success|customer support|customer experience|customer service|technical support|support engineer|support specialist|support representative|client success|account manager|implementation|onboarding specialist|technical account)\b/i],
  ['Sales', /\b(sales|account executive|account development|sdr|bdr|business development|solutions? engineer|solutions? architect|pre-?sales|partnerships?|major gifts|fundrais\w*)\b/i],
  ['Other', /\b(electrical|mechanical|civil|chemical|structural|hardware|manufacturing) engineer\w*\b/i],
  ['Software', /\b(software (engineer|developer|development)\w*|engineering manager|engineering director|director of engineering|vp,? engineering)\b/i],
  ['Data', /\b(data|analytics|business intelligence|bi (analyst|developer|engineer)|statistic\w*|statistician|machine learning|ml|quantitative|insights analyst)\b/i],
  ['Software', /\b(engineer\w*|developer|devops|sre|site reliability|software|front[- ]?end|back[- ]?end|full[- ]?stack|infrastructure|qa|sdet|architect|programmer|ai)\b/i],
  ['Design', /\b(designer|design|ux|ui|user research\w*|illustrator)\b/i],
  ['Product', /\b(product manager|product owner|product lead|head of product|product management|product operations|vp,? product)\b/i],
  ['Finance', /\b(finance|financial|accountant|accounting|payroll|controller|tax|audit\w*|fp&a|treasury|bookkeep\w*|billing|accounts (payable|receivable)|actuar\w*|credit|underwrit\w*)\b/i],
  ['Marketing', /\b(marketing|seo|brand|social media|communications|public relations|pr|demand gen\w*|growth|community manag\w*|events?)\b/i],
  ['Writing & content', /\b(writer|writing|editor|editorial|copywrit\w*|content|journalis\w*|proofread\w*|documentation)\b/i],
  ['Education', /\b(teacher|tutor|instructor|curriculum|education|learning|professor|coach|psychometric\w*|efficacy research)\b/i],
  ['People & HR', /\b(recruit\w*|talent|people|hr|human resources|benefits|compensation)\b/i],
  ['Legal', /\b(legal|counsel|attorney|lawyer|paralegal|compliance|privacy|contracts? (manager|specialist|administrator|counsel|attorney)|regulatory)\b/i],
  ['Healthcare', /\b(clinical|medical|health|healthcare|patient|claims|prior auth\w*|pharmacy|therapy|behavioral)\b/i],
  ['Environmental science', /\b(climate|sustainab\w*|carbon|emissions|esg|renewable|solar|clean energy|energy transition|nature|agricultur\w*|land use|earth observation|electrification|energy efficiency|energy storage|heat pumps?|geothermal|hydrogen|ev charging|offshore wind|wind (energy|power|farms?)|ghg|greenhouse gas|net[- ]zero|circular economy|recycling|reforestation|fisheries|regenerative|food systems?|water resources)\b/i],
  ['Operations', /\b(operations|ops|coordinator|project manager|program manager|admin\w*|assistant|logistics|analyst|chief of staff|procurement|supply chain|strategy|office manager|policy)\b/i]
];

export function classifyField(title, department, companyField) {
  for (const text of [title || '', department || '']) {
    if (!text) continue;
    for (const [field, re] of RULES) if (re.test(text)) return field;
  }
  return FIELDS.includes(companyField) ? companyField : 'Other';
}

// ---------- Environmental tab ----------
// A job is "green" when the role itself is environmental, or when it's any role at an
// environmental organization (companies.json field "Environmental science").
export const ENV_TOPICS = [
  'Environmental science & compliance', 'Climate & energy', 'Conservation & ecology', 'Water, soil & air', 'Sustainability & ESG',
  'Environmental health & safety', 'Earth data & GIS', 'Food & agriculture', 'Policy & advocacy'
];
const ENV_TOPIC_RULES = [
  ['Environmental science & compliance', /\b(environmental (scien\w*|specialist|analyst|data|consult\w*|compliance|planner|planning|permitting|assessment|monitoring|engineer\w*|technician|manager|coordinator)|permit\w*|nepa|impact assessment)\b/i],
  ['Climate & energy', /\b(climate|carbon|decarboni\w*|emissions?|energy|solar|wind|renewable\w*|electrification|grid|net[- ]zero|ghg|greenhouse gas|batter(y|ies)|ev charging|electric vehicles?|heat pumps?|geothermal|hydrogen|power systems?)\b/i],
  ['Conservation & ecology', /\b(conservation|ecolog\w*|wildlife|forestry|forester|forests?|biodiversity|habitat|restoration|nature|land (trust|steward\w*|management)|marine|fisheries|naturalist|park)\b/i],
  ['Water, soil & air', /\b(water|hydrolog\w*|hydrogeolog\w*|watershed|wetlands?|soil|air quality|remediation|geolog\w*|geoscien\w*|stormwater|wastewater|groundwater)\b/i],
  ['Sustainability & ESG', /\b(sustainab\w*|esg|circular\w*|impact report\w*|csr|corporate responsibility|life cycle assessment|recycl\w*|zero waste|waste (management|reduction))\b/i],
  ['Environmental health & safety', /\b(ehs|hse|environmental health|health and safety|health & safety|industrial hygien\w*|safety (specialist|manager|officer|coordinator))\b/i],
  ['Earth data & GIS', /\b(gis|geospatial|remote sensing|earth observation|satellite|imagery|mapping|cartograph\w*|weather|meteorolog\w*|climate (data|risk|model\w*))\b/i],
  ['Food & agriculture', /\b(agricultur\w*|agronom\w*|farm\w*|crops?|soil health|regenerative|food (systems?|waste|security)|ranch\w*|growers?|livestock)\b/i],
  ['Policy & advocacy', /\b(policy|policies|advocacy|advocate|legislative|organizer|organizing|public affairs|government relations)\b/i]
];
// Words that make a job green on their own, even at a company that isn't. Each was checked
// against the live board for false hits ("storage" alone, "marine", "lca", "grid" were not safe).
const GREEN_WORDS = new RegExp('\\b(' + [
  'environmental', 'climate', 'carbon', 'sustainab\\w*', 'conservation', 'ecolog\\w*', 'biodiversity', 'wildlife',
  'renewable\\w*', 'clean ?energy', 'clean ?tech', 'decarboni\\w*', 'emissions', 'esg', 'watershed', 'hydrolog\\w*',
  'solar', 'wind (energy|power|farms?|turbines?)', 'offshore wind', 'geothermal', 'green hydrogen', 'electrification',
  'energy (efficiency|storage|transition)', 'battery (storage|recycling|materials)', 'bess', 'ev charging', 'heat pumps?',
  'power grid', 'grid (modernization|integration|interconnection|planning)', 'net[- ]zero', 'ghg', 'greenhouse gas',
  'gis', 'geospatial', 'remote sensing', 'earth observation', 'agronom\\w*', 'regenerative', 'food systems?', 'food waste',
  'circular economy', 'recycling', 'zero waste', 'life cycle assessment', 'reforestation', 'forestry', 'fisheries',
  'ehs', 'hse', 'environmental health', 'water (resources|quality)', 'wastewater', 'stormwater', 'nature[- ]based'
].join('|') + ')\\b', 'i');

export function envInfo(title, department, field, companyField) {
  const text = `${title || ''} | ${department || ''}`;
  const green = field === 'Environmental science' || companyField === 'Environmental science' || GREEN_WORDS.test(text);
  if (!green) return { green: false, envTopics: [] };
  return { green: true, envTopics: ENV_TOPIC_RULES.filter(([, re]) => re.test(text)).map(([name]) => name) };
}


export const LEVELS = ['Entry level', 'Mid level', 'Senior & lead'];
const SENIOR = /\b(senior|sr\.?|staff|principal|lead|head|director|vp|vice president|chief|distinguished|partner)\b/i;
const SENIOR_NUM = /\s(III|IV|V|3|4|5)(?=\s*(?:$|[,(\-–|/]))/;
const ENTRY = /\b(intern|internship|junior|jr\.?|entry[- ]level|new grad\w*|graduate|apprentice\w*|trainee|early career|level (i|1)|associate(?!\s+(director|vice|principal|general|partner|manager|counsel))|(?<!executive |physician )assistant(?!\s+(director|vice|professor|general|manager|controller|counsel)))\b/i;
const ENTRY_NUM = /\s(I|1)(?=\s*(?:$|[,(\-–|/]))/;

const MID_NUM = /\s(II|2)(?=\s*(?:$|[,(\-–|/]))/;

export function classifyLevel(title) {
  const t = String(title || '');
  if (SENIOR.test(t) || SENIOR_NUM.test(t)) return 'Senior & lead';
  if (MID_NUM.test(t)) return 'Mid level';
  if (ENTRY.test(t) || ENTRY_NUM.test(t)) return 'Entry level';
  return 'Mid level';
}

// ---------- Where the job can be done from ----------
export const REGIONS = ['US', 'Canada', 'UK', 'Europe', 'Latin America', 'Asia-Pacific'];
const US_STATES = /(?:,|\s-|\/)\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/;
const REGION_RULES = [
  ['US', /\b(united states|usa|u\.s\.?|us|amer|americas|north america|namer|nationwide|us-?based|alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|puerto rico|district of columbia)\b/i],
  ['Canada', /\b(canada|canadian|toronto|vancouver|montreal|ontario|british columbia|quebec|alberta|americas|north america|namer)\b/i],
  ['UK', /\b(united kingdom|uk|london|england|scotland|wales|manchester|emea)\b/i],
  ['Europe', /\b(europe|european|emea|eu|germany|netherlands|france|spain|portugal|ireland|italy|poland|sweden|denmark|norway|finland|austria|switzerland|belgium|czech\w*|romania|greece|berlin|amsterdam|paris|madrid|lisbon|dublin|united kingdom|uk|london)\b/i],
  ['Latin America', /\b(latin america|latam|mexico|mex|brazil|argentina|colombia|chile|peru|costa rica|uruguay|americas)\b/i],
  ['Asia-Pacific', /\b(apac|asia|australia|new zealand|india|japan|singapore|philippines|korea|bengaluru|bangalore|sydney|tokyo|melbourne)\b/i]
];
const WORLDWIDE = /\b(anywhere|worldwide|global|globally|international)\b/i;

// Returns the regions a job mentions. An empty list means the posting doesn't say,
// and the site then shows it under every region rather than hiding it.
export function regionsFor(location, title) {
  const text = `${location || ''} | ${title || ''}`;
  if (WORLDWIDE.test(text)) return ['Worldwide'];
  const out = REGION_RULES.filter(([, re]) => re.test(text)).map(([name]) => name);
  if (!out.includes('US') && US_STATES.test(location || '')) out.unshift('US');
  return out;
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
const REMOTE_WORDS = /remote|anywhere|distributed|home[- ]based|work from home|wfh/i;
const NOT_REMOTE = /hybrid|on-?site|in[- ]office|office[- ]based/i;

export function greenhouseIsRemote(job, company) {
  const loc = String(job?.location?.name || '');
  const title = String(job?.title || '');
  if (NOT_REMOTE.test(loc) || NOT_REMOTE.test(title)) return false;
  if (REMOTE_WORDS.test(loc) || REMOTE_WORDS.test(title)) return true;
  return Boolean(company.remoteFirst);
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

// ---------- USAJOBS (federal jobs) ----------
// GET https://data.usajobs.gov/api/search?RemoteIndicator=True&ResultsPerPage=500&Page=N
// Headers: Host: data.usajobs.gov, User-Agent: <email used for the key>, Authorization-Key: <key>
// Public data; OPM asks that sites link to the official announcement and not imply endorsement.
const USA_ENV_AGENCIES = /environmental protection|fish and wildlife|geological survey|national park|forest service|oceanic and atmospheric|land management|natural resources conservation|reclamation|ocean energy|surface mining|wildland fire/i;
const USA_HEALTH_AGENCIES = /veterans health|indian health|health and human services|centers for disease|food and drug|national institutes of health|health resources/i;

export function usaJobsAgencyField(org, dept) {
  const text = `${org || ''} | ${dept || ''}`;
  if (USA_ENV_AGENCIES.test(text)) return 'Environmental science';
  if (USA_HEALTH_AGENCIES.test(text)) return 'Healthcare';
  return '';
}

// ---------- Workable ----------
// GET apply.workable.com/api/v1/widget/accounts/{slug}?details=true  (public widget feed for careers pages)
// jobs[]: telecommuting (true = remote), published_on 'YYYY-MM-DD', url, department, locations[]
export function workableIsRemote(j) {
  if (j?.telecommuting === true) return true;
  return /\bremote\b/i.test(String(j?.title || '')) && !NOT_REMOTE.test(String(j?.title || ''));
}

function workablePlace(j) {
  const l = Array.isArray(j?.locations) && j.locations.find((x) => x && !x.hidden);
  const parts = l ? [l.city, l.region, l.country] : [j?.city, j?.state, j?.country];
  return parts.map((x) => String(x || '').trim()).filter(Boolean).join(', ');
}

export function normalizeWorkable(j, company) {
  const department = String(j.department || '').trim();
  return {
    id: `workable:${company.slug}:${j.shortcode}`,
    title: String(j.title || '').trim(),
    company: company.name,
    location: remoteLabel(workablePlace(j)),
    url: j.url || j.shortlink || `https://apply.workable.com/j/${j.shortcode}`,
    department,
    type: String(j.employment_type || ''),
    field: classifyField(j.title, department, company.field),
    salary: null,
    atsPostedAt: toIso(j.published_on || j.created_at)
  };
}

// ---------- Recruitee ----------
// GET {slug}.recruitee.com/api/offers/  (public careers-site feed)
// offers[]: remote (bool), hybrid (bool), on_site (bool), published_at, careers_url, salary {min,max,currency,period}
export function recruiteeIsRemote(o) {
  if (o?.status && o.status !== 'published') return false;
  return o?.remote === true && o?.hybrid !== true;
}

export function normalizeRecruitee(o, company) {
  const department = String(o.department || '').trim();
  const s = o.salary || {};
  const place = String(o.location || [o.city, o.country].filter(Boolean).join(', ')).trim();
  return {
    id: `recruitee:${company.slug}:${o.id}`,
    title: String(o.title || '').trim(),
    company: company.name,
    location: remoteLabel(place),
    url: o.careers_url,
    department,
    type: String(o.employment_type_code || '').replace(/_/g, ' '),
    field: classifyField(o.title, department, company.field),
    salary: cleanSalary(s.min, s.max, s.currency, periodFrom(s.period)),
    atsPostedAt: toIso(String(o.published_at || o.created_at || '').replace(' UTC', 'Z').replace(' ', 'T'))
  };
}

// ---------- BambooHR ----------
// List: GET {slug}.bamboohr.com/careers/list  result[]: locationType "0" on-site, "1" remote, "2" hybrid; no dates
// Detail: GET {slug}.bamboohr.com/careers/{id}/detail  result.jobOpening: datePosted, compensation (free text)
export function bamboohrIsRemote(j) {
  return String(j?.locationType) === '1' || j?.isRemote === true;
}

// "$65,000 - $80,000", "$30-35/hour", "$90k–$110k". Anything else stays unknown.
export function bamboohrSalary(text) {
  const t = String(text || '');
  const m = t.match(/\$\s?(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:-|–|—|to)\s*\$?\s?(\d[\d,]*(?:\.\d+)?)\s*(k)?/i);
  if (!m) return null;
  const num = (v, k) => Number(v.replace(/,/g, '')) * (k ? 1000 : 1);
  const lo = num(m[1], m[2] || m[4]), hi = num(m[3], m[4]);
  const period = /hour|hr\b|hourly/i.test(t) || hi < 500 ? 'hour' : /month/i.test(t) ? 'month' : 'year';
  return cleanSalary(lo, hi, 'USD', period);
}

export function normalizeBamboohr(j, company, detail, cached) {
  const department = String(j.departmentLabel || '').trim();
  const a = j.atsLocation || {}, l = j.location || {};
  const place = [a.city && a.city !== 'Anywhere' ? a.city : l.city, a.state || a.province || l.state, a.country]
    .map((x) => String(x || '').trim()).filter(Boolean).join(', ');
  return {
    id: `bamboohr:${company.slug}:${j.id}`,
    title: String(j.jobOpeningName || '').trim(),
    company: company.name,
    location: remoteLabel(place),
    url: `https://${company.slug}.bamboohr.com/careers/${j.id}`,
    department,
    type: String(j.employmentStatusLabel || ''),
    field: classifyField(j.jobOpeningName, department, company.field),
    salary: detail ? bamboohrSalary(detail.compensation) : cached?.salary || null,
    atsPostedAt: (detail ? toIso(detail.datePosted) : null) || cached?.atsPostedAt || null
  };
}

const USA_RATE = { PA: 'year', PH: 'hour', PM: 'month' };

// Returns a normalized job, or null if the announcement has already closed.
export function normalizeUsaJob(item, nowIso) {
  const d = item?.MatchedObjectDescriptor || {};
  const closes = d.ApplicationCloseDate ? Date.parse(d.ApplicationCloseDate) : NaN;
  if (Number.isFinite(closes) && closes < Date.parse(nowIso)) return null;
  const org = String(d.OrganizationName || '').trim();
  const dept = String(d.DepartmentName || '').trim();
  const category = Array.isArray(d.JobCategory) && d.JobCategory[0] ? String(d.JobCategory[0].Name || '') : '';
  const pay = Array.isArray(d.PositionRemuneration) ? d.PositionRemuneration[0] : null;
  const companyField = usaJobsAgencyField(org, dept);
  const loc = String(d.PositionLocationDisplay || '').trim();
  return {
    id: `usajobs:${d.PositionID || item?.MatchedObjectId}`,
    title: String(d.PositionTitle || '').trim(),
    company: org || dept || 'U.S. federal government',
    location: /remote|anywhere/i.test(loc) ? loc : `Remote (US)${loc ? ' · ' + loc : ''}`,
    url: d.PositionURI,
    department: category,
    type: Array.isArray(d.PositionSchedule) && d.PositionSchedule[0] ? String(d.PositionSchedule[0].Name || '') : '',
    field: classifyField(d.PositionTitle, category, companyField),
    companyField,
    salary: pay ? cleanSalary(pay.MinimumRange, pay.MaximumRange, 'USD', USA_RATE[pay.RateIntervalCode] || null) : null,
    atsPostedAt: toIso(d.PublicationStartDate),
    source: 'USAJOBS'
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
// Environmental hiring moves slower (nonprofits, agencies, consultancies keep roles open
// for months), so green jobs stay listed twice as long.
export const GREEN_MAX_AGE_DAYS = 60;

export function isTooOld(job, nowMs) {
  const ref = job.postedAt || job.firstSeen;
  if (!ref) return false;
  const days = job.green === true ? GREEN_MAX_AGE_DAYS : MAX_AGE_DAYS;
  return nowMs - new Date(ref).getTime() > days * 86400000;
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
