# Omniscope Foresight | version 6.9

This release starts with a dated preview from December 28, 2026. It shows what the model computes from the bundled archive. It has no issued forecasts at installation. Use official public warnings and transportation information for operational decisions.

## Running the system

After extraction, run Start-Omniscope.cmd or `python3 launch.py`. Open Foresight and Crime outlook in the navigation or the layers panel. The browser reads static data. Its separate Live feeds feature does not write forecast history.

For a local refresh use Update-History.cmd or `python3 tools/cycle.py`. For continuous updates use Run-Foresight.cmd or `python3 tools/cycle.py --loop`. Stop with Ctrl+C. This records observations and invokes the forecast engine roughly every 15 minutes. The open timeline checks for an updated export at that interval. Reopen Foresight to refresh immediately. A provider failure can leave the prior issue visible. Dates and stale status matter. The local update retrieves the history sources in HISTORY.md. Existing global Omniscope files and river crest inputs need the VM's collectors to stay current.

For the Muse VM, keep the existing build lock and call the following once per existing refresh after preparing the staged data. Replace paths with those of your installation. Keep database files on persistent private storage, outside the public site.

```bash
export AGE_HISTORY_STATE=/persistent/argus/history.sqlite3
export AGE_FORESIGHT_STATE=/persistent/argus/foresight.sqlite3
bash /opt/argus6/integration/record-cycle.sh /opt/argus6/site /path/to/stage/data
```

Use a complete Omniscope-compatible data directory. Publish the upgraded site assets, history, foresight and coherent data snapshot together. Only site/ belongs on Cloudflare. Preserve .gz bytes exactly, without HTTP content decoding. Revalidate foresight/index.json, history/index.json, and daily ledger files. A partial cycle may return nonzero after preserving valid updates. Inspect the collection log and health before publishing. Do not run the loop and scheduled hook concurrently. No scheduling or deployment on your systems has been performed.

Back up both SQLite databases using a consistent SQLite backup and retain the public history. The private forecast database keeps issued inputs, scores, regional cycles and results without pruning. A lost database cannot be rebuilt from the public forecast files. The public ledger contains daily compressed weather rows. Browser export applies to the selected day, region, type and horizon. Regional projections and scores are recorded separately. Plan storage and monitor deployment file counts as history grows. Saved stories and watch areas are browser-local.

## County modeling in 6.7

In Future Timeline, Emerging Events Radar or Forecast Scorecard choose Counties. The county layer models the chance that a new NWS local storm product names the selected county and meets the road or flood criteria below. It cannot establish the actual condition of a particular street. The radar screens for repeated or accelerating reports with relevant precursors. The county radar uses a single source family. Global and state models remain separate.

The five-digit county FIPS code identifies each area. County names are matched within the source state, allowing standard suffix and accent differences. Ambiguous and unmatched rows are excluded. The shipped reconstruction matched 23,890 rows and excluded 1,286. Each qualifying product counts once per county and signal. The application preserves the original history.

The fit uses up to 28 daily origins at the start of the same six-hour UTC block, with complete prior six-hour inputs and 72-hour outcomes. At least 14 covered origins and one named local storm product of any kind in 30 days are required. This modest threshold allows exploration with sparse data. One local product cannot establish reliable calibration. When reports are sparse, reporting practice and missing observations can dominate the results.

The local baseline uses 28 prior windows at the average rate across counties in the same state. That rate is smoothed with 120 national county windows. Comparable signal groups use 100 prior windows at the national rate. A pooled signal estimate receives a maximum weight of 60 percent with recent pressure or 15 percent without it, reduced by the sample fraction n / (n + 60). These are experimental choices. The statewide probability is shown separately and never substituted for a missing county estimate.

The archived county scorecard freezes the fit before a seven-day test period. It evaluates one origin per day in the matching UTC block and requires observed coverage through the horizon. Later updates refit on the rolling sample. Live issuance stores compressed batches in county_issues inside the existing private Foresight database. County outcomes are held separately in county_results with a 48-hour reporting delay and complete-date checks. County totals accumulate model and baseline squared errors. Public counties.gz contains scores, the current estimates and up to four prior issues. Preserve the private database for long-term verification. State-level automatic model switching does not apply to the county layer.

### Optional county crime series

No verified county-wide crime history ships with this archive. To enable Crime outlook → Counties, set OMNISCOPE_COUNTY_CRIME_CSV to a private UTF-8 CSV path before running the cycle. The exact header is **fips,month,category,count**. Use five-digit FIPS including leading zeros, YYYY-MM, the code V, P, BUR, MVT, ROB, LAR or ASS for the same offense definitions as the agency import, and a nonnegative whole count. Use one complete, non-overlapping county total per month per category. Never fill a missing month with zero. No personal details, addresses or individual reports belong in this input. The public export contains monthly aggregates.

At least 48 consecutive completed months and a lead of one to four months are required. The existing monthly baseline, historical errors and prospective comparison apply separately to each county series. State totals and municipal reports cannot substitute for county totals.

## State weather model

The event is at least one NWS local storm product via IEM with a qualifying report for a state, DC or Puerto Rico during the half-open interval from issue through 1, 6, 24 or 72 hours. A product is counted once per state and feature. The timestamp is the first 12 characters of the NWS product ID in UTC, not the reported time of the physical event. A correction may generate a new product. These estimates address reporting probability. They cannot establish when a flood first occurred, a road actually closed, a driver will encounter danger, or conditions at a particular address.

- Flood includes flood, flash flood and coastal flood report types.
- Road uses a transportation term and an impact phrase in the same storm remark, with limited negation exclusions. The classifier can miss reports or count unrelated phrases. It is not a confirmed DOT closure inventory.
- Features count products during the previous six hours. Rain at or above 0.5 inches is a precursor. The road model also uses winter weather, fog, wind and tornado products. The model tracks prior matching reports, the last three two-hour volumes, acceleration and surges. A surge needs at least three products and more than twice the preceding count. Acceleration requires a rising count of at least three and an increasing first difference.
- The reference model’s daily fit considers up to 28 days of hourly origins ending at least 72 hours before the fit, subject to full queried-day coverage. A state and six-hour UTC time block baseline shrinks toward a pooled rate with 24 prior windows. A second rate groups precursor presence, intensity and recent matching reports across regions with 60 prior windows. The model blends the two estimates, weighting the second 75% with active signals and 30% with none. These weights are experimental. The scheme does not adjust for seasonality or time-zone changes. Confidence markers summarize data support, not statistical intervals.
- NWS advisories, NOAA RFC projected flood crests linked to USGS stations and Tennessee gauge changes are displayed as context. The radar requires a precursor and a relevant additional signal, and excludes cases with a matching product in the previous six hours. Same-state evidence can be far apart. Related feeds are not automatically independent. The weighted challenger can learn from these signals as new issues settle. The historical reference replay excludes them. See Guide-6.6.md. No terrain, road speed, congestion or planned closure data enter the probability estimates.
- Issuance requires successful storm collection within 30 minutes and seven completed covered days. A second run within the same UTC quarter hour is skipped. Outcomes settle once after the window ends, two extra days elapse and all window dates have coverage. Missing coverage stays pending. Very late reports, later revisions and downtime exceeding the rolling 46-day settlement range require review. The collection date coverage refers to report valid time and cannot guarantee completeness by product time.

## Initial historical replay

The 12-day evaluation spans December 16–27 UTC with earlier history used for training. Hourly origins with outcomes beyond the end are omitted. Archive timestamps approximate what could have been known. The archive includes later revisions and does not preserve every arrival time. The engine caches replay results per UTC day and model version. Replay rows cannot enter the issued ledger.

| Event | Hours | Windows | Positive | Model Brier | Baseline Brier | Skill |
|---|---:|---:|---:|---:|---:|---:|
| Road | 1 | 14,976 | 170 | 0.01029 | 0.01109 | 7.2% |
| Road | 6 | 14,716 | 543 | 0.03260 | 0.03534 | 7.8% |
| Road | 24 | 13,780 | 1,427 | 0.08664 | 0.09130 | 5.1% |
| Road | 72 | 11,284 | 2,349 | 0.15611 | 0.16160 | 3.4% |
| Flood | 1 | 14,976 | 167 | 0.01028 | 0.01103 | 6.8% |
| Flood | 6 | 14,716 | 537 | 0.03239 | 0.03566 | 9.2% |
| Flood | 24 | 13,780 | 1,331 | 0.08137 | 0.08887 | 8.4% |
| Flood | 72 | 11,284 | 2,017 | 0.14496 | 0.15174 | 4.5% |

Brier score averages squared probability errors. Skill is one minus the model error divided by the baseline error. Positive skill can coexist with poor calibration. In 270 six-hour road windows in the 20–30% band the mean forecast was 21.7% and 51.5% had a report. The UI flags gaps of at least ten percentage points with 30 or more windows. Overlapping windows from the same storm are correlated. Treat this short winter replay as exploratory. Evaluate prospective calibration across seasons, compare with agency forecasts and check the road classifier against independent verified closure labels before operational use.

## Regional models and cascading scenarios

The Global Risk Index uses 20° cells. Each domain selects its own channels and time windows. It combines 60% of the maximum available channel with 40% of the mean. Missing channels are shown, not replaced with zeros. Count inputs use a capped log scale. The caps are design choices, not scientific thresholds. Coverage, region size, source mix and population can dominate the index. Comparing scores across domains can mislead.

| Scope | Bundled evidence | Limit |
|---|---|---|
| International military actions and tensions | Distinct qualifying GDELT article URLs with explicitly verified, sourced event positions, plus fresh weekly UCDP incident trends when available | The seed UCDP series is stale and excluded. News datelines, raw news coordinates and inferred area centers cannot contribute to regional military pressure. News volume is not a count of attacks. Only aggregate 7- and 30-day pressure is projected. |
| Flood, wildfire, storm | GDACS events and NASA FIRMS thermal detections | Thermal detections can be unrelated to wildfires. The global indices estimate no physical hazard probability. |
| Humanitarian | GDACS drought and elevated alerts | No bundled displacement or food price series. |
| Economy and supply | Explicitly matched market and trade headlines at rough market reference points, plus storm context for supply | Headline volume cannot measure actual currency losses, shipment delays or port congestion. |
| Grid | MassOutage snapshot of customers out | U.S. coverage only. Outage counts depend on population and provider coverage. |
| Health | Verified local bulletins and supplied regional inputs | Bulletin volume does not measure cases or transmission. |
| Seismic | Only externally supplied long-term hazard or aftershock assessments | No earthquake timing prediction. The archive's recorded earthquakes remain observations. |

Regional projections hold the current index until a comparable prior cycle exists. Subsequent estimates use bounded, damped momentum, with the prior day preferred. A stable channel set at the target horizon within one hour permits scoring against persistence using mean absolute error. A separate experimental probability models a rise of at least ten index points. It requires at least 20 non-overlapping settled intervals from that cell, domain, horizon and channel set, with starting index within 15 points and at least three positives and three negatives. It uses up to 120 intervals with add-one smoothing. The initial snapshot has no such history. This test cannot establish a probability of an attack, outbreak, economic crisis or disaster.

Scenario Explorer uses user-controlled transmission and sensitivity ranges. Each stage blends transmitted pressure with a regional signal or an explicit assumed background. The central path is illustrative. None of the paths is scientifically established as the most likely. Their values never enter the scorecard.

## Additional regional inputs

Set AGE_SIGNALS to a private JSON array file for the cycle, or pass --signals to tools/foresight.py. Every object needs numeric lat, lon, value from 0 to 1, asof and expires as UTC epoch seconds, and string channel, source and note. Deliver only public, regional, normalized indicators. Record the normalization method and units in note. Source and note will be published. Expired and future inputs are skipped. The last valid row for a cell and channel overrides any default. See DOMAINS in tools/regional.py for channel names including soilSaturation, rainfall, riverStage, foodPrices, displacement, currency, inflation, demand, portCongestion, caseGrowth and environment. Only use aftershockProbability and longTermHazard for documented agency assessments, with location scope, event threshold and validity window in the note. The engine does not independently authenticate supplied observations.

## Checking a clean copy

Run `python tools/check.py`, `python tools/test-foresight.py`, `node tools/test-patterns.cjs` and `node tools/test-six.cjs`. Node is only needed for the developer tests. The tests use the bundled archive and simulated issue times. The interface tests exercise generated markup without an actual browser. External imagery, provider availability and your production setup require separate verification.
