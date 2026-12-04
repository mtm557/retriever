# Retriever

Fresh remote jobs, fetched every hour straight from companies' own career pages.

- **The site** is one page: `public/index.html`. It reads `public/jobs.json`.
- **The fetcher** (`scripts/fetch-jobs.mjs`) reads the public job feeds of the companies in `companies.json`, keeps only fully remote jobs, dates each one, drops anything older than 30 days, and rewrites `public/jobs.json` and the digest feed `public/feed.xml`.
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

Some companies embed these boards in their own site. If you don't see one of those addresses, click "Apply" on a job; it often opens on one of them.

`field` is the company's main area (Healthcare, Software, Customer success, Operations, Sales, Education or Design). Each job is sorted into a field from its own title first, so a nurse job at a software company still lands under Healthcare; the company's field is only the fallback.

Optional: add `"remoteFirst": true` for a Greenhouse company whose job locations don't say "Remote" even though the whole company is remote. Only do this if you've checked.

A company that stops working (renamed board, switched systems) doesn't break anything: its last known jobs stay up, the run log shows a `!` line for it, and `jobs.json` lists it under `failedCompanies`.

All 50 companies in the list were checked and returned live remote jobs posted within the last 30 days on December 4, 2026. The more companies you add, the more fresh jobs show up each day. A few hundred is a good target.

---

## How freshness works

A job is dated, most trustworthy first, by:

1. the publish date the company's hiring system gives (Lever's `createdAt`, Ashby's `publishedAt`, Greenhouse's `first_published`);
2. otherwise, the hour Retriever first saw it, but only for companies Retriever was already watching. When you add a new company, its existing backlog is never shown as "Just dropped";
3. otherwise the date is unknown: the job appears under **All** as "Older listing" but never in the fresh views.

## What visitors see

- **The board shows the past 7 days** by default, newest first, with quicker views for the last 6 hours, 24 hours and 3 days.
- **"Include jobs older than a week"** shows everything still listed: jobs up to 30 days old, plus "Older listing" jobs whose date isn't known.
- **At 30 days the fetcher removes a job** from `jobs.json`.
- **Saved and Applied.** Each job has *Save* and *Mark applied* buttons. Those jobs appear under the **Saved** and **Applied** tabs, and stay there after the job leaves the board (marked "No longer on the board"), until the visitor removes them. They're kept in the visitor's own browser (local storage), so there's no account to make, but they don't follow the visitor to another device or browser, and clearing site data erases them.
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
