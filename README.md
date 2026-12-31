[![OUTLIER Signals, an independent Profound field study by Nathan Okolo](docs/cover.png)](https://nuo24.github.io/outlier-signals/)

# OUTLIER Signals

**Which marketing teams are hiring to improve visibility in AI answers?** I built a research workflow that converts public job postings into an account list a go-to-market team can inspect before acting. This is an independent study of a use case for [Profound](https://www.tryprofound.com/features). I have no affiliation with Profound or access to its customer data.

**[Open the explorer](https://nuo24.github.io/outlier-signals/) · [Read the case study](https://nuo24.github.io/outlier-signals/#study) · [Watch 60 seconds](https://nuo24.github.io/outlier-signals/signals.mp4) · [Try a different cutoff](https://nuo24.github.io/outlier-signals/#method)**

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
node --test tests/export.test.js
python3 -m http.server 8080 --bind 127.0.0.1 -d docs
```

Visit [localhost:8080](http://localhost:8080). Try **Quick tour**. Switch to **Held**, select DoorDash, then go to **Method** and move the threshold to 100. Two accounts in this snapshot still pass.

### Refresh privately

```sh
python3 signals.py --watchlist accounts.csv
```

The default output is `private/data.js`. The collector requests the public feeds once per board and keeps the full descriptions in memory. A failed feed prevents replacement unless `--allow-partial` is supplied. Failed boards are marked unavailable. An all-failed scan always stops. Review links, snippets, account mappings and holds before publishing any snapshot. To try a new data file locally, copy `docs` to `private/preview`, replace its `data.js`, then serve only that preview folder. Keep the dated case study, tour, video and social card consistent with any new public release.

### Handoff and measurement

[CSV export](docs/export.js) includes only priority accounts across all filtered pages. In [Clay](https://university.clay.com/docs/csv-import-overview), review sources before enabling paid enrichment. In [HubSpot](https://developers.hubspot.com/docs/api-reference/latest/crm/understanding-the-crm), check domain matches and map or skip custom properties. No automatic upload or outreach occurs. Suggested owners are job functions, not identified individuals.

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
- [Inter](https://rsms.me/inter/) is distributed under the [SIL Open Font License](docs/OFL.txt). The site uses static HTML, CSS and JavaScript with no third-party tracking.

Built by [Nathan Okolo](https://github.com/nuo24).
