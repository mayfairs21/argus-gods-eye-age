# Omniscope 6.5 | Adaptive Intelligence

## Open the release

Extract the complete ZIP. Run Start-Omniscope.cmd on Windows or `python3 launch.py` on Linux or macOS. Python 3.10 or later is required. Visit **Intelligence** to see the new categories or **Foresight → Learning** to inspect the forecast models. For continuing local updates run Run-Foresight.cmd in a separate window. The local collector only refreshes history sources. Your existing VM collectors supply the global snapshots.

### Moving from 6.0

Keep the old release and a consistent backup of both SQLite files. Stop the previous refresh job before switching. Keep the new tools, integration and site directories together. Point AGE_HISTORY_STATE and AGE_FORESIGHT_STATE to the persistent databases used by the 6.0 cycle, or copy the stopped databases into the new private state directory. Use the existing VM schedule and integration/record-cycle.sh, as described in FORESIGHT.md. Keep state/ private. Publish the new site/ as a unit after a successful cycle. Inspect dates and revalidate cached scripts and forecast JSON together.

The forecast engine creates additional tables for sampled predictions, daily model fits and model changes. Existing weather outcomes remain in the scorecard. The learning competition starts at the first new 6.5 issue because prior releases did not record competing predictions. The regional military series has a separate identity. Its comparisons exclude the broader 6.0 conflict series. Historical data stays in the private database. The packaged simulation never writes into live state. No external systems are changed by extracting the archive.

## Report classification

Open **Intelligence → News & public reports** for three collections. The archive uses historical catalog records. Map sources combine the separately saved UCDP and GDELT layers. Latest requests a fresh GDELT news batch on demand. The globe has individual switches for these saved layers. Thermal detections, military aircraft and front-line geometry also have separate switches.

| Category | Evidence used |
|---|---|
| International military actions and tensions | Opposing government forces, cross-border military context, or international actor and escalation language |
| Crime | Criminal incident or prosecution language, named cartels, gang reporting, or police evidence paired with an incident |
| Protests and civil unrest | Demonstrations, protest language or a source protest code without stronger contrary evidence |
| Needs review | Too little information, unclear actors, ambiguous uses of words such as strike, or no clear international context |

Domestic armed incidents without clear crime or international evidence remain in review. A protest about military action can be categorized as a protest. A topic label does not verify an allegation or establish legal guilt. Reports can mention multiple events. URLs and place references do not establish where an event occurred. Source fields retain the original category, headline and automatic classification reason. Original compressed catalog blocks and the two raw map source files remain intact. The browser applies routing at read time. Separate news summaries preserve changed categories in source_category.

The rules in site/routing.js are shared with tools/classify.py. The classifier reads available headlines or readable article paths and selected actor information. It does not fetch article bodies. English-language coverage and source metadata vary. An opaque article ID with a broad violence code is insufficient to infer an international military event. Location alone never qualifies a report. Source references to a conflict or assault do not override these checks.

### Bundled snapshot audit

| Source | Military | Crime | Protests | Review | Rows |
|---|---:|---:|---:|---:|---:|
| Former conflict and conflict_event archive categories | 167 | 81 | 29 | 161 | 438 |
| Former protest archive category | 5 | 0 | 29 | 0 | 34 |
| UCDP map layer | 279 | 134 | 0 | 1,798 | 2,211 |
| GDELT map layer | 3,528 | 758 | 399 | 6,724 | 11,409 |

These are source rows. Articles and places can repeat across groups. Separate archive news and security headlines also receive topic labels when supported. The military index uses only qualifying records after freshness checks and GDELT URL deduplication within a cell. The dated UCDP file is too old for the bundled index. Economic shocks now belong to the economic domain. Crime reporting is a descriptive layer and never forecasts individual behavior.

## What learns

Foresight produces weather-related road and flood report probabilities every successful cycle. The Learning tab shows the selected policy, models being compared, training counts, fitted weights, calibration adjustments, possible changes in error and recent switches. The regional index uses a separate method documented in FORESIGHT.md. News classification follows explicit rules rather than training on its own guesses.

| Policy | Update |
|---|---|
| Reference | Existing regional and analog rates from 6.0, updated as storm history grows |
| Recalibrated | Learns a correction to the log odds in each 10-point probability band. A prior equivalent to 60 cases limits changes from small samples. |
| Weighted | Fits regularized logistic corrections for recent product counts, acceleration, state effects, relevant advisories, river signals and automatically generated signal pairs. Pairs need 30 examples. |

The first successful issue on a UTC date refits from up to 120 days of settled outcomes. Training samples the first available issue at least one horizon length after the prior sample. This limits repeated use of the same storm. States and nearby times can still be correlated. At least 300 scored cases spanning seven issue dates, 20 positives and 20 negatives are required for each model fit. Unready models use the reference estimate. Longer cumulative windows are constrained to have probability at least as high as shorter ones. Missing source signals can reflect lack of coverage.

Each challenger records its prediction before the outcome is known. The private ledger preserves the original issue. Weather verification requires complete date coverage and at least 48 hours after the horizon closes. Comparison uses only settled, eligible sample times with all policies available. Historical replay does not count toward automatic selection.

### When a challenger can take over

One policy applies across all four horizons for each event type. Each horizon requires at least eight distinct scored issue times in three or more fixed seven-day blocks, plus 20 cases of each outcome. Mean Brier error across horizons must improve by more than 2%. No horizon may deteriorate by more than 2% apart from rounding tolerance. The challenger must win a majority of weekly blocks on at least three horizons. The same rules allow a return to the reference model. Changes have a 14-day hold. These are engineering thresholds and do not guarantee future improvement.

The drift check compares the latest four sampled times against eight to 24 earlier times. It flags an increase beyond 1.5 times prior Brier error plus 0.005. It cannot distinguish changes in event frequency, reporting or model behavior by itself. It does not cause an immediate model switch.

### Verification

A separate three-day diagnostic used December 25–27 UTC as the held-out period. The fixed challenger fit used earlier non-overlapping windows with a two-day outcome delay. This retrospective test excludes later advisories and gauges. It tests individual horizons before cross-horizon ordering. It uses the archive's revised records and cannot reproduce all real-time delivery delays.

| One-hour road reports | Brier error on 3,744 cases, 70 positives |
|---|---:|
| Reference | 0.016906 |
| Recalibrated | 0.016266 |
| Weighted | 0.015492 |

The 8.4% relative error reduction for the weighted model is preliminary. The other seven combinations did not meet training requirements. No operational accuracy claim follows from this small sample. An independent synthetic 70-day test exercised selection, hold periods, fallback, ordering, outcome cutoffs and drift detection. It does not measure real-world performance.

The following commands run from a clean release directory. Tests use bundled observations and local simulation. The JavaScript tests use control stubs and markup checks. They do not verify browser rendering or external services.

```bash
python tools/check.py
python tools/test-routing.py
node tools/test-map-routing.cjs
node tools/test-six.cjs
node tools/test-patterns.cjs
python tools/test-foresight.py
python tools/test-learning.py
python tools/replay-learning.py
```
