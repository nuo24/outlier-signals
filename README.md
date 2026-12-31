[![OUTLIER Signals, an independent Profound field study by Nathan Okolo](docs/cover.png)](https://nuo24.github.io/outlier-signals/)

# OUTLIER Signals + Enrich + People + Creative

**Which marketing teams are hiring to improve visibility in AI answers?** I built a research workflow that converts public job postings into an account list a go-to-market team can inspect before acting. This is an independent study of a use case for [Profound](https://www.tryprofound.com/features). I have no affiliation with Profound or access to its customer data.

**[Run the five-point test](https://nuo24.github.io/outlier-signals/cutoff.html) · [Try Creative](https://nuo24.github.io/outlier-signals/#creative) · [Open the explorer](https://nuo24.github.io/outlier-signals/) · [Enrich accounts](https://nuo24.github.io/outlier-signals/#enrich) · [Find people](https://nuo24.github.io/outlier-signals/#people) · [Read the case study](https://nuo24.github.io/outlier-signals/#study) · [Watch 60 seconds](https://nuo24.github.io/outlier-signals/signals.mp4) · [Try a different cutoff](https://nuo24.github.io/outlier-signals/#method)**

## The result

I selected 45 companies across software, finance, commerce and services, including agencies and publicly documented customers as controls. The December 31, 2026 UTC snapshot covered 24 Ashby, 16 Greenhouse and 5 Lever boards. The list deliberately includes promising examples. These counts cannot be extrapolated to the market.

| Step | Observed in this run |
| --- | ---: |
| Public postings read | 3,656 |
| Postings with direct evidence in tracked roles | 49 |
| Distinct role records after 11 merges | 38 |
| Companies flagged by broad keywords | 28 |
| Companies with direct AI search evidence | 24 |
| Companies with signals held for relationship or partner checks | 7 |
| Below the 70-point threshold, after holds | 2 |
| Priority accounts for research | **15** |

The resulting review list was **46% smaller** than the broad keyword list, calculated as (28 − 15) / 28. This is a reduction in review volume. Precision, time saved, pipeline and revenue remain unmeasured. The Held tab shows ten companies because it also includes three without matching roles.

## OUTLIER Creative

[Open the campaign studio](https://nuo24.github.io/outlier-signals/#creative) · [Watch The Dress Code](https://nuo24.github.io/outlier-signals/creative/dress-code.mp4) · [Watch the code-rendered version](https://nuo24.github.io/outlier-signals/creative/motion.mp4)

**Can one shoot support multiple creative tests?** N8 Finds is the first example. A fictional stylist arrives at a formal rooftop party in a white tee and wide denim. The brief keeps the joke visible with the sound off. A generated still anchors three feed layouts, a Story export and a silent 7-second edit. One separately generated 10-second Higgsfield Magi 2 take supplies voice and animation. A local template adds captions, branding and an end card for an 11.6-second vertical film. Subsequent CTA versions reuse the source. No ad spend or conversion lift is claimed.

- **Static ad** — choose a treatment, edit copy and accent, switch between 1080 × 1350 and 1080 × 1920, or replace the still under Photo & direction. PNG export stays in-browser. Short lines work best with the subject on the right.
- **Short video** — compare the two finished examples. Select Live titles to play your own motion edit. Recording uses MediaRecorder where available. Use the optional renderer for a predictable MP4.
- **AI prompts** — the exact film prompt is fixed for reproducibility. Other templates follow your brief. Image generation and video generation happen externally. Copying a prompt or editing the template never runs a paid model.
- Campaign media stays separate from the professional publishing workflow. There is no social publishing control in Creative.

**Test design.** The three treatments are concept explorations. For a controlled experiment change only one hook or CTA, keep audience and destination fixed, and use unique campaign tags. Check qualified outbound clicks per thousand impressions, then settled commission per attributed visit when available. Confirm rights, relevant affiliate disclosures and availability before any commercial use. Generated styling is illustrative.

Inspired by Graphed’s [Static Ads](https://github.com/graphed-inc/marketing-skills/tree/main/skills/static-ads), [UGC Studio](https://github.com/graphed-inc/marketing-skills/tree/main/skills/ugc-studio) and [Seedance direction](https://github.com/graphed-inc/marketing-skills/blob/main/skills/ugc-studio/app/prompts/seedance.txt). This implementation uses original code and prompts. It separates factual claims from visual fiction, fixes dialogue and timing, and keeps typography and calls to action editable without a new generation.

### Offline exports

Use Node 22, FFmpeg with libx264, and local fonts. The browser version needs none of these. Run from the repository root. Use a fresh output folder for each batch.

```sh
npm install --no-save --package-lock=false @napi-rs/canvas@0.1.80
node render.cjs private/demo
# Or use a downloaded brief and your own local JPEG
node render.cjs private/custom private/brief.json private/look.jpg
# Optional replacement CTA for the raw rooftop take
node finish.cjs private/rooftop-take.mp4 "Find your fit"
```

The last command is specific to a raw 10-second 1080 × 1920 clip with audio. Supply the original or adapt the captions and cue times in [finish.cjs](finish.cjs) for new footage. The published MP4 is already captioned. Fonts and line widths may vary by platform. The generated still and films are project examples. No third-party product photos or private prompts from another project are bundled.

## Professional LinkedIn research

The [five-point test](https://nuo24.github.io/outlier-signals/cutoff.html) is a standalone example of a reproducible field note. It uses a frozen, reduced snapshot so future feed refreshes cannot change the result. Compare which companies move in and out, inspect the public role evidence and decide whether the loss of coverage is worth the reduction in workload.

Run `python3 editorial.py private/editorial` with your own local metadata. Keep all personal research files outside the public site. The analyzer generates a weekday search plan, score table and Markdown report. A connected research agent or reviewer supplies observations. This command alone does not collect posts.

- `people.json` is a list of objects with `author` (profile slug) and `name`.
- `posts.json` and optional `observations/*.json` each contain an array of original post observations with author slug, canonical LinkedIn post URL in `url`, ISO day strings `date` and `observed`, a short `topic` tag, source, reactions and comments. Omit unavailable counts or set them to null. Repeated activities use the latest usable snapshot.
- Compare reactions plus comments against at least five other posts by the same person within a year of the post, excluding the post itself. Exclude data observed before day three, incomplete counters and uncertain pairs of zeros. Flag 2× or higher with 20+ interactions for editorial review. Treat announcements and milestones separately. No impression or reach estimates. This retrospective comparison is for topic selection and cannot predict the performance of a new post.
- Keep the source link and an independent record of the experiment. Write from your own evidence. Review technical and factual claims before building a new professional queue. No public social posts are generated from the ad editor.

### Optional scheduling

The optional local helper uses [Buffer’s API](https://buffer.com/api), [asset upload](https://developers.buffer.com/guides/hosting-media.html) and [scheduled posts](https://developers.buffer.com/examples/create-scheduled-post.html). The free plan has limits. Check available slots and the intended LinkedIn account in Buffer. A successful schedule receipt confirms queueing. Check delivery in Buffer after each due time.

1. Connect a LinkedIn profile in Buffer. Create a personal API key with account, organization and channel read access, post write access and asset write access for media. Keep it out of Git. Set `BUFFER_API_KEY` privately or on macOS use `security add-generic-password -a "$USER" -s outlier-buffer -w` and enter the key at the hidden prompt.
2. Save a separate professional draft array into `private/queue/linkedin.json`. Put the matching media in that folder, checking each filename and extension. Set `dueAt` on offline drafts, e.g. an ISO timestamp with timezone. Each draft needs lane set to `marketing-engineering`, type, text, dueAt and an optional file basename. Legacy queues and known demo attachments are rejected. A text draft needs no attachment. Preview the exact files locally. Keep fewer than 11 posts per batch.
3. Get a LinkedIn ID with `node linkedin.cjs --channels`. Preview with `node linkedin.cjs private/queue/linkedin.json --channel CHANNEL_ID`. Preview needs no token and never uploads. Review the destination, copy, times and media.
4. Only when ready to publish, repeat that preview command with `--schedule REVIEW_CODE` using its exact printed code. This uploads attachments and queues automatic publishing. Edits invalidate that code. Buffer holds the schedule so the laptop can sleep.

Local receipts in `private/receipts` suppress repeat requests from this checkout. A pending receipt blocks replay after an ambiguous failure. Check the Buffer queue before reconciling it. Avoid parallel checkouts. The adapter is tested against simulated responses. Live use requires a connected account. There is no automated liking, commenting or login scripting.

## OUTLIER People

**[Find a decision-maker](https://nuo24.github.io/outlier-signals/#people)** · Try Profound, then HubSpot. Open each role citation to judge the match. Use **People CSV** for the visible people and evidence. The list can be empty. Site coverage varies across companies.

1. **Signals** suggests a role based on hiring evidence. Choose **Find decision-makers** in the account brief.
2. **Enrich** researches each domain. The People view shares the same batch. Use **Paste CSV → Match locally → Find for all** to process multiple companies.
3. **People** checks company structured data and up to two additional first-party pages. The Profound and HubSpot examples have source URL hints for the newsroom or management directory. Names and titles are extracted at lookup time. A matched Wikidata CEO statement without an end date can serve as a fallback.
4. The ranker prioritizes matching functional ownership, then marketing leadership, related growth roles, commercial leadership and executive fallbacks. Confirm current employment and decision authority before acting. Domain conflicts, CRM restrictions, Signals holds and known ownership checks suppress people lookups. A company outside the watchlist can be researched while remaining on hold for CRM import.

**Email status matters.** Public pages can contain a matching work address. The browser labels it unverified and never generates a guessed address. The public dashboard requests no credentials. The private verifier uses a separate export and never sends mail. A positive result is a provider assessment at a point in time. It cannot guarantee inbox placement or prove the person owns a purchasing decision.

### Private verification on Hunter Free

From a trusted local checkout on macOS, run `./verify-people.command` with Node 20+ installed. The launcher accepts HUNTER_API_KEY, then tries your macOS Keychain service outlier-hunter for the current user, then prompts with hidden input. Enter the domain and, if prompted, a [Hunter Free API key](https://hunter.io/api-keys) at the hidden terminal prompt. The launcher writes only verified rows under `private/`. An empty result has headers only. Keep keys and exports off GitHub. Never paste your key into the public demo or a chat.

For a batch, supply `HUNTER_API_KEY` through your local environment, then run these commands. The first produces public research without Hunter. The second uses your free allowance.

```sh
mkdir -p private
node enrich.js --domain tryprofound.com --format people > private/research.csv
node enrich.js --input private/input.csv --format verified --hunter-free --max-requests 3 > private/verified.csv
```

The [local adapter](hunter.js) checks the [Hunter account](https://hunter.io/api-documentation/v2) first. It stops unless the Free plan and remaining pooled credits are confirmed. Three lookup requests per run is the default, shared across domains, excluding the free account check. Each lookup can use part of your [monthly allowance](https://hunter.io/pricing). The adapter sends the company domain and candidate names or business addresses to Hunter. It uses department search when a relevant marketing lead is missing, then Finder as needed and a separate Verifier check. The verified file excludes generic inboxes, personal domains, mismatched identities, catch-all addresses, unknown results and failed checks. Use `--format people --hunter-free` to inspect status and provenance alongside any verified rows. CRM route remains a separate field.

### Design references

[Enrichment Tables](https://github.com/graphed-inc/marketing-skills/tree/1bc7bcd3dfbf6a02d6b5fa940589fe02b3eb5750/skills/enrichment-tables) and [Enrich LinkedIn Engagers](https://github.com/graphed-inc/marketing-skills/tree/1bc7bcd3dfbf6a02d6b5fa940589fe02b3eb5750/skills/enrich-linkedin-engagers) informed the sequence of discovery, deduplication, suppression and verification. OUTLIER uses its own public-source adapters, skips LinkedIn scraping, and excludes catch-all results. [Graphed MIT license](third_party/graphed/LICENSE).


## OUTLIER Enrich

### Research a company outside the watchlist

[Open live research](https://nuo24.github.io/outlier-signals/#enrich), enter a public website such as `supabase.com` and choose **Research company**. For a name such as “Profound”, choose the correct suggested domain first. Suggestions can be incomplete or ambiguous. A domain works independently of the name index.

For a batch, use **Paste CSV → Match locally → Research all → Export audit**. Research all checks every unique domain in the active batch, even if you have a filter on screen. Stop keeps completed rows. Additional lookups join the current list. Reset returns to the original snapshot. Export audit includes the filtered rows, sources, timestamps, missing-data notes and any CRM restrictions you supplied.

```csv
domain,company,product_category,crm_status
supabase.com,,,prospect
tryprofound.com,Profound,,
https://www.stripe.com/,,,
```

| Evidence | How [live research](docs/live.js) handles it |
| --- | --- |
| Company identity | Name suggestions use the watchlist, Wikidata and Clearbit autocomplete. Match external records by domain and flag cross-domain redirects. |
| Website | Read the official homepage via [Jina Reader](https://jina.ai/reader/). Prefer its metadata and structured identity. [Microlink](https://microlink.io/pricing) provides a limited metadata fallback. Product categories inferred from keywords and possible funding mentions need human review. |
| Industry and company facts | [Wikidata](https://www.wikidata.org/) must return a unique match for the official website. Founding year, location, industry and dated employee counts are optional. An old count can be the latest one available. |
| Developer activity | Check the [GitHub organization](https://docs.github.com/en/rest/orgs/orgs) website against the domain. Report public repository count and sample recent languages and push dates from up to 20 recently pushed repos, excluding forks and archives. Public projects reveal only part of a company’s stack. |
| Hiring | Follow an Ashby, Lever or Greenhouse link from the homepage or linked careers page, or use a known board from Signals or the Profound and Stripe examples. Count public listings and broad GTM title matches. Show up to three role links with engineering titles first. No board found leaves the count blank. |

The eight-field indicator measures availability of title, summary, category, founding year, location, dated headcount, GitHub organization and hiring feed. It does not estimate buying intent. Today's public data sits alongside the dated Signals evidence. New companies stay out of the scored CRM handoff until the account is reviewed and added to Signals. Use **Export audit** to take those new company profiles with you.

**Free usage and privacy.** Public research requires no account, key or server deployment. Private verification is optional. The page starts offline matching without any external lookup. Name searches send the search term to suggestion providers. Live requests send normalized domains, public site identifiers and derived search terms directly from the browser or CLI to the providers above. Providers can log requests. Pasted CRM fields and input URL paths stay local. Use only public domains. Public role research runs automatically. No CRM writes or outreach. The app keeps a short in-memory cache and processes one company at a time. It respects [Reader](https://jina.ai/reader/) pacing and stops calling a provider for the session after HTTP 429. [GitHub](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) and other services have separate quotas. Blocked, stale, oversized or unavailable pages can yield incomplete records. Try small batches first.

### Live CLI

Node 20+ runs the same adapters. Results go to standard output. Counts and progress go to standard error. Use a domain for one lookup or a CSV for a batch.

```sh
mkdir -p private
node enrich.js --find "Profound"
node enrich.js --domain tryprofound.com > private/profound.csv
node enrich.js --live --input private/input.csv > private/audit.csv
```

### Original Signals cohort


[Open the free enrichment tool](https://nuo24.github.io/outlier-signals/#enrich) and choose **Hold → Brex**. The hiring evidence is strong, but the acquisition by Capital One creates a risk of assigning the company to the wrong team. The record links to both the role and the acquisition announcement so a reviewer can decide who owns it.

| Result from the priority list | Accounts |
| --- | ---: |
| Matched to a product category with a dated company source | 15 |
| Held for ownership, brand or alias checks | 4 |
| Available for CRM review | 11 |

The four checks concern Brex and Capital One, Inspira’s admissions brand and its parent group, Showpad and Bigtincan, and StackAI’s domains and Asana. **Review** still requires a live job check and a CRM lookup. These counts describe research decisions. They establish neither buyer intent nor sales opportunities.

### Try your own data

Choose **Paste CSV → Try sample data → Match locally**. Seven illustrative rows become six domains. Two can go to review. The sample CRM statuses are fictional. Reset restores the published cohort.

- Paste up to 500 rows and 250,000 characters. Each field allows 500 characters. Include `domain` and optionally `company`, `product_category` and `crm_status`. Use only company information. The page processes the input in memory. Reset or reload clears the active list.
- The [matching engine](docs/enrich-core.js) strips URL paths and ordinary www prefixes. It keeps distinct subdomains separate and groups identical hosts before making decisions. The first nonblank input wins for each field. Signals supplies missing names and the [research catalog](docs/research.js) supplies missing product categories. Segment preference changes display order independently of hiring evidence.
- A conflicting duplicate, any CRM status other than blank or `prospect`, missing research, a relationship flag or a non-priority Signals result blocks handoff. Unknown domains stay visible on hold. The offline catalog covers 45 snapshot domains and 15 reviewed categories. Use Research all to expand beyond this snapshot.
- **Export audit** keeps the filtered evidence and reasons, including holds. **Export for review** offers Clay or HubSpot mapping. A pasted list limits exports from both tabs until reset or reload. Keep exported files private.

### Run a batch offline

The browser and [command line](enrich.js) share the matching and CSV logic. Node 20+ is sufficient. Output goes to standard output and counts go to standard error.

```sh
mkdir -p private
node enrich.js > private/audit.csv
node enrich.js --format hubspot > private/companies.csv
# Optional, after supplying your own CSV and running the Signals refresh below
node enrich.js --input private/input.csv --signals private/data.js --segment Software --format clay > private/review.csv
```

To expand the scored watchlist, add boards to a private copy of [the watchlist](accounts.csv), run `python3 signals.py --watchlist private/accounts.csv` and supply `--research private/catalog.json` with your complete reviewed array. Use the fields in [research.js](docs/research.js), omitting the assignment and final semicolon for plain JSON. Include one row per domain with a product category, source URL and UTC review date. Record the related company, reason and relationship source whenever a match needs verification. The command reads JSON as data and never executes supplied files.

### Adapted from Graphed

I adapted the domain rules from [TAM Database](https://github.com/graphed-inc/marketing-skills/blob/1bc7bcd3dfbf6a02d6b5fa940589fe02b3eb5750/skills/tam-database/app/packages/core/src/tam/normalize.ts). [Enrichment Tables](https://github.com/graphed-inc/marketing-skills/blob/1bc7bcd3dfbf6a02d6b5fa940589fe02b3eb5750/skills/enrichment-tables/SKILL.md) informed the fill-missing workflow. [TAM Map](https://github.com/graphed-inc/marketing-skills/blob/1bc7bcd3dfbf6a02d6b5fa940589fe02b3eb5750/skills/tam-map/app/lib/score.mjs) informed the separation of market fit from signal strength. OUTLIER uses a local catalog, explicit segment preference and its own hiring score. The [Graphed MIT license](third_party/graphed/LICENSE) is included. No Graphed account or credentials are required.

## Inspect the decisions

- **[Reducto](https://jobs.ashbyhq.com/reducto/d8b56657-c660-4619-b918-a65e695b801e) → Review.** A search lead and a content role suggest a concrete use case. Which parsing APIs appear for questions about tables in financial statements? Compare brand mentions with citations to developer documentation.
- **[DoorDash](https://job-boards.greenhouse.io/doordashusa/jobs/8501052) → Hold.** The account earned 100 points, but a posting mentioned Profound. Confirm the relationship with the account team before routing. A named tool could simply be a desired skill.
- **[Figma](https://boards.greenhouse.io/figma/jobs/6281440004?gh_jid=6281440004) → Exclude.** A geographic holdout test contains the token “geo.” The focused rule found no evidence of generative engine optimization.
- **[Ramp](https://www.tryprofound.com/customers/ramp) → Hold.** Profound has published a customer story. A named account list provides a second check even if the posting never mentions the vendor.

## Architecture

```mermaid
flowchart LR
  A[Public ATS feeds] --> B[Normalize roles]
  B --> C[Match AI search language]
  C --> D[Merge repeated roles]
  D --> E[Score by domain]
  E --> F{Check holds}
  F -->|Agency or relationship| H[Hold]
  F -->|Below 70| W[Watch]
  F -->|70 or more| P[Research brief]
  P --> X[Reviewed CSV]
```

The [watchlist](accounts.csv) supplies a canonical domain, segment and topic. [Adapters](sources.py) read official public APIs and keep listing URLs. [Scoring](signals.py) checks titles in marketing, organic growth, content and related functions. The broad comparison includes SEO, GEO and ChatGPT. The focused version checks direct terms such as AEO, AI search and answer engines. GEO needs nearby SEO language or another direct signal.

Within a domain, repeated titles merge. For descriptions with more than 30 distinct four-word phrases, a Jaccard overlap of at least 0.85 also merges title variants. The strongest representative survives. Distinct records are proxies for different responsibilities. They cannot establish headcount.

| Factor | Weight |
| --- | ---: |
| Direct AI search signal | 40 |
| Explicit AI search title | 20 |
| Ownership language near the match | 15 |
| Measurement language near the match | 15 |
| Multiple distinct records | 10 |

Each factor counts once per account. Nearby means within 145 characters on either side of a match, or the first 290 characters for a title-only signal. The score measures the strength of the available text. It is a heuristic with no probability interpretation. Titles and sites change, ambiguous verbs can overstate ownership, and the public customer examples cover only part of a possible customer base. Sources may close after capture.

## Run it yourself

Open `docs/index.html` directly, or serve only the static directory. No API keys, paid integrations or package installation required. Python 3.11+, curl and Node 20+ cover the full test suite.

```sh
python3 -m unittest
node --test tests/*.test.js
python3 -m http.server 8080 --bind 127.0.0.1 -d docs
```

Visit [localhost:8080](http://localhost:8080). Try **Quick tour**. Switch to **Held**, select DoorDash, then go to **Method** and move the threshold to 100. Two accounts in this snapshot still pass.

### Refresh privately

```sh
python3 signals.py --watchlist accounts.csv
```

The default output is `private/data.js`. The collector requests the public feeds once per board and keeps the full descriptions in memory. A failed feed prevents replacement unless `--allow-partial` is supplied. Failed boards are marked unavailable. An all-failed scan always stops. Review links, snippets, account mappings and holds before publishing any snapshot. To try a new data file locally, copy `docs` to `private/preview`, replace its `data.js`, then serve only that preview folder. Keep the dated case study, tour, video and social card consistent with any new public release.

### Handoff and measurement

[CSV export](docs/export.js) includes priority accounts that also pass Enrich checks across all filtered pages. In [Clay](https://university.clay.com/docs/csv-import-overview), review sources before enabling paid enrichment. In [HubSpot](https://developers.hubspot.com/docs/api-reference/latest/crm/understanding-the-crm), check domain matches and map or skip custom properties. No automatic upload or outreach occurs. Suggested owners are job functions, not identified individuals.

For a small visibility audit, run the same three neutral questions across three answer engines in a consistent market. The [worksheet](docs/pilot.csv) is blank. Record time, market, model version, an evidence reference and two separate binary observations. Use 1 or 0 for a Reducto mention and a direct citation of reducto.ai. Leave all six fields blank for an untested combination. Keep evidence private.

```sh
mkdir -p private
python3 pilot.py private/baseline.csv --create
# After recording observations
python3 pilot.py private/baseline.csv
```

The evaluator reports separate denominators for completed observations and coverage. Compare against a repeat run before drawing conclusions. A single response is sensitive to model, timing and location.

## Sources and credit

- I adapted the feed normalization approach from my earlier [OUTLIER job search project](https://github.com/nuo24/outlier-job-search/blob/4eb8fc466a3220b7370c5bba163e3cff50a715df/feeds.py). [HiringSignals](https://github.com/Teycir/HiringSignals) informed the evidence trail design. No code from that project is bundled.
- Public feeds follow the [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api), [Greenhouse](https://developers.greenhouse.io/job-board.html) and [Lever](https://github.com/lever/postings-api) interfaces. Employers own their listing text. Only short extracts and source links are included.
- [Profound’s product](https://www.tryprofound.com/features), [customer examples](https://www.tryprofound.com/customers) and [Ramp study](https://www.tryprofound.com/customers/ramp) informed the use case. Prompts are proposals for measurement.
- [Inter](https://rsms.me/inter/) is distributed under the [SIL Open Font License](docs/OFL.txt). The site uses static HTML, CSS and JavaScript. Live searches rely on the external providers listed above.

Built by [Nathan Okolo](https://github.com/nuo24).
