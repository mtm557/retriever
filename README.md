# Retriever

Fresh remote jobs, fetched every hour straight from companies' own career pages.

- **The site** is one page: `public/index.html`. It reads `public/jobs.json`.
- **The fetcher** (`scripts/fetch-jobs.mjs`) reads the public job feeds of the companies in `companies.json`, keeps only fully remote jobs, dates each one, drops anything older than 30 days (60 for environmental jobs), and rewrites `public/jobs.json` and the digest feed `public/feed.xml`.
- **GitHub Actions** runs the fetcher every hour and publishes the site on GitHub Pages. Hosting is free for a public repository, with no server to look after.

The `public/jobs.json` in this folder is **sample data** (the site shows a "Preview data" banner). The first fetch replaces it with real jobs.

---

## Launch it (about 15 minutes)

1. **Make a GitHub repository.** Sign in at github.com, click **New repository**, name it `retriever`, set it to **Public**, and create it.
2. **Upload this folder.** The easiest way is [GitHub Desktop](https://desktop.github.com): *File › Add local repository*, choose this folder, then *Publish*. Or from a terminal inside this folder:
   ```
   git init && git add . && git commit -m "Retriever"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/retriever.git
   git push -u origin main
   ```
   Make sure the hidden `.github` folder is uploaded; it holds the hourly schedule. (The drag-and-drop uploader on github.com can skip hidden folders, so use one of the two ways above.)
3. **Turn on Pages.** In the repository: *Settings › Pages › Build and deployment › Source*: choose **GitHub Actions**.
4. **Run it once.** *Actions* tab › **Update jobs and deploy** › **Run workflow**. In a minute or two it finishes and shows your site's address (`https://YOUR-USERNAME.github.io/retriever/`). After that it runs by itself every hour.
5. **Optional: your own domain.** *Settings › Pages › Custom domain*, then follow GitHub's instructions for your domain provider.

If step 4 fails on "Save job data", go to *Settings › Actions › General › Workflow permissions*, choose **Read and write permissions**, and run it again.

---

## Adding companies

Each line in `companies.json` is one company:

```json
{ "name": "Talkspace", "ats": "greenhouse", "slug": "talkspace", "field": "Healthcare" }
```

To find `ats` and `slug`, open the company's careers page and click into any job. The address tells you:

| The job page address looks like | `ats` | `slug` is |
|---|---|---|
| `boards.greenhouse.io/talkspace/...` or `job-boards.greenhouse.io/talkspace/...` | `greenhouse` | `talkspace` |
| `jobs.lever.co/lyrahealth/...` | `lever` | `lyrahealth` |
| `jobs.ashbyhq.com/zapier/...` | `ashby` | `zapier` |
| `apply.workable.com/climateworks-foundation-1/...` | `workable` | `climateworks-foundation-1` |
| `ecochain.recruitee.com/...` | `recruitee` | `ecochain` |
| `americanrivers.bamboohr.com/careers/...` | `bamboohr` | `americanrivers` |

Workable, Recruitee and BambooHR boards live at names anyone can claim, so `americanrivers.bamboohr.com` could belong to a different company with the same name. The checker's "Board says" column shows the name each board reports; read it before adding. BambooHR boards often only say "Current Openings", so open the board and look at the job titles.

Some companies embed these boards in their own site. If you don't see one of those addresses, click "Apply" on a job; it often opens on one of them.

`field` is the company's main area, one of: Healthcare, Environmental science, Data, Software, IT & security, Product, Design, Customer success, Sales, Marketing, Writing & content, Education, Finance, People & HR, Legal, Operations. Each job is sorted into a field from its own title first, so a nurse job at a software company still lands under Healthcare; the company's field is only the fallback.

Optional: add `"remoteFirst": true` for a Greenhouse company whose job locations don't say "Remote" even though the whole company is remote. Only do this if you've checked.

A company that stops working (renamed board, switched systems) doesn't break anything: its last known jobs stay up, the run log shows a `!` line for it, and `jobs.json` lists it under `failedCompanies`.

The first 50 companies were checked on December 4, 2026, and the 11 added on December 7 (including six environmental employers: Carbon Direct, Planet Labs, Spark Climate Solutions, Evergreen Action, Voltus and KoBold Metals) were checked between December 5 and 7. Environmental science needs the most growth: those employers are spread across many small organizations. Use `"field": "Environmental science"` for any environmental organization, so all its roles appear under Environmental science. The more companies you add, the more fresh jobs show up each day. A few hundred is a good target.

On December 8, 2026, a search of about 520 environmental organizations across six hiring systems added 48 more environmental employers (Apex Companies, Woodard & Curran, Eastern Research Group, Watershed, Kraken, Center for Biological Diversity, American Rivers, ClimateWorks Foundation and others), plus Reflective. A second pass the same day checked 529 US climate startups and adjacent companies (`data/env-candidates-3.json`) and added 73 more, from carbon removal, nuclear, geothermal, storage, EVs and grid software to resale, recycling and outdoor apps. A third pass checked 655 remote-friendly companies in software, finance, sales, HR, marketing, data and operations (`data/broad-candidates.json`) and added 212 that had remote jobs open, bringing the list to 508. Adjacent companies keep their own field (onX is Software, GoodLeap is Finance) so the Environmental science category stays honest. `scripts/probe-ats.mjs` and its "Probe hiring systems" workflow repeat that search for the lists in `data/env-candidates*.json`.

---

### Checking many companies at once

Put candidates in `data/candidates.json` (name, `"ats": "any"`, slug, field), then go to *Actions* › **Check candidate companies** › **Run workflow**. In about a minute the run's summary shows every board it found, which hiring system it uses, and how many remote jobs it has, posted in the last 30 and 7 days. The log ends with ready-to-paste lines for `companies.json`.

Before adding a company whose slug is a common word (like `found`, `relay` or `cube`), open its feed and check it's the company you meant. Several turned out to be different companies with the same name.

---

## Federal jobs from USAJOBS (optional, free)

Retriever can also list remote federal jobs from USAJOBS, the government's official job site. Its API is free, and its public data may be republished without asking. These jobs are labeled "via USAJOBS" and link to the official announcement. They're strong in environmental science (EPA, USGS, NOAA, Forest Service, Fish & Wildlife) and healthcare (VA, IHS).

1. Request a key at https://developer.usajobs.gov (*API Request*). It arrives by email.
2. In the repository: *Settings › Secrets and variables › Actions › New repository secret*. Add **`USAJOBS_API_KEY`** (the key) and **`USAJOBS_EMAIL`** (the email you used to request it).
3. *Actions* › **Update jobs and deploy** › **Run workflow**. The log should show `✓ USAJOBS: N remote jobs`.

Until both secrets exist, USAJOBS is simply skipped.

---

## How freshness works

A job is dated, most trustworthy first, by:

1. the publish date the company's hiring system gives (Lever's `createdAt`, Ashby's `publishedAt`, Greenhouse's `first_published`);
2. otherwise, the hour Retriever first saw it, but only for companies Retriever was already watching. When you add a new company, its existing backlog is never shown as "Just dropped";
3. otherwise the date is unknown: the job appears under **All** as "Older listing" but never in the fresh views.

## What visitors see

- **The board shows the past 7 days** by default, newest first, with quicker views for the last 6 hours, 24 hours and 3 days.
- **"Include jobs older than a week"** shows everything still listed: jobs up to 30 days old, plus "Older listing" jobs whose date isn't known.
- **At 30 days the fetcher removes a job** from `jobs.json`. Environmental jobs stay 60 days, because nonprofits, agencies and consultancies keep roles open longer.
- **Saved and Applied.** Each job has *Save* and *Mark applied* buttons. Those jobs appear under the **Saved** and **Applied** tabs, and stay there after the job leaves the board (marked "No longer on the board"), until the visitor removes them. They're kept in the visitor's own browser (local storage), so there's no account to make, but they don't follow the visitor to another device or browser, and clearing site data erases them.
- **Fields:** each job is sorted into one of 16 fields from its own title (the company's field is only the fallback).
- **Experience:** Any, Entry level, Mid level, or Senior & lead, worked out from the title. Intern, junior, associate, assistant, graduate, apprentice or a "I" level means entry level; "II" is mid level; senior, staff, principal, lead, head, director, VP, chief or "III"+ means senior. Physician assistants are not treated as entry level. Entry-level jobs get a green badge.
- **Where you can work:** US, Canada, UK, Europe, Latin America or Asia-Pacific, read from the job's location (US state names count as US). Jobs that say "anywhere," or only "Remote," show under every region so nothing is hidden by mistake.
- **Environmental science** is a category like the others. It covers environmental roles at any company plus every role at organizations marked `Environmental science`. Selecting it shows a row of topic filters (Environmental science & compliance, Climate & energy, Conservation & ecology, Water, soil & air, Sustainability & ESG, Environmental health & safety, Earth data & GIS, Food & agriculture, Policy & advocacy, Other roles at green orgs); only topics with jobs appear. Link it as `?field=Environmental+science`. Old `?tab=env` links still open it.
- **Dark mode** follows the visitor's system setting until they press the moon/sun button; their choice is remembered on that browser.

---

## The Fetch: daily and weekly digests

The signup box shows "Launching soon" until you connect a newsletter service. Make an account with any provider that gives you an HTML form address that accepts an `email` field (Buttondown, Mailchimp, ConvertKit and others do), then paste that address into `newsletterAction` near the top of `public/index.html`.

The form also sends a `frequency` field, `daily` or `weekly`. Create a matching field, tag or group in your provider so you can split subscribers into the two lists.

To fill the emails, use **`feed.xml`** (`https://YOUR-USERNAME.github.io/retriever/feed.xml`). It's an RSS feed of every job posted in the past 7 days, rewritten every hour. Many providers can send an "RSS to email" campaign automatically on a schedule, and include only the items that are new since the last send. Set one up daily for the daily list and one weekly for the weekly list.

The feed's own address is worked out from the GitHub repository. If you add your own domain, set a `SITE_URL` variable (for example `https://jobs.example.com/`) in *Settings › Secrets and variables › Actions › Variables*. The workflow passes it to the fetcher (already wired up as `SITE_URL: ${{ vars.SITE_URL }}`; empty means the GitHub address).

---

## Working on it on your own computer

You need [Node.js](https://nodejs.org) 20 or newer.

```
npm test                          # checks the fetcher with recorded sample responses
npm run fetch                     # pulls real jobs into public/jobs.json
python3 -m http.server -d public  # then open http://localhost:8000
```

## Good to know

- The feeds used are the public ones these hiring systems publish so job boards can list jobs. Retriever does not read LinkedIn or any site that forbids it.
- "Fetch it" links go straight to the company's own job page; Retriever never sees applications.
- GitHub can start scheduled runs a few minutes late, and pauses schedules in repositories with no activity for 60 days. The hourly data commits normally count as activity; if the schedule ever stops, re-enable it in the *Actions* tab.
- Each hourly run saves a small commit with the new data. That's expected.
