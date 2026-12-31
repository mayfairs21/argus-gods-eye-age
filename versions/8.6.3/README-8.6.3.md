# Omniscope 8.6.3 · Adaptive outage forecasting

Mainline release for 413 counties and parishes in TX, LA and TN. Research mode. The 8.6.2 ensemble remains the champion. No new model issues public alerts.

## Start here

Extract the full release into a new folder. For the patch, stop the viewer and overlay the patch onto a copy of mainline 8.6.2, accepting replacements. Keep any private data and configuration separate. On Windows double-click **Start-Omniscope.cmd** with Python 3.9+ installed. Elsewhere use `python3 launch.py`. The desktop needs no new packages. Refresh an existing browser tab with Ctrl+F5.

Select **Foresight → Adaptive forecast**. The viewer starts in Sumner County, Tennessee. Switch between county maps for both versions, choose an issue and move between 6, 12, 24, 36 and 48 hours. Each probability concerns the six-hour window ending at that horizon. The event is ≥250 customers reported out in any reading, including an ongoing outage. The previous timeline retains wind guidance to 72 hours. The packaged Dec 31 snapshot reconstructs the challenger from the existing dated issue and archived forecast fields. It has no prior observation update. New issues require the Muse service described in muse/SETUP.md.

**Error intelligence** separates missing and sparse windows, lists systematic bias and other signals, and opens the highest-error replay cases. **Model trials** compares probabilities, alert errors, lead time and reliability on identical windows. Expand the threshold table to investigate the tradeoff. Download the compressed CSV for all 74,340 windows. The Muse tab shows a rolling 30-day report once prospective forecasts mature.

## Release decision

The new trial used seven 00 UTC cycles on Jan 20, May 16, Jun 24, Aug 10, Oct 9, Nov 23 and Dec 13 of 2025. None were in the previous release's evaluation or the challenger fit. These are selected dates. Their windows are correlated and do not represent seven independent storms or a full year. Of 14,455 windows, 3,031 met the reporting requirement. Of those, 495 reached the threshold.

| Measure | 8.6.2 ensemble | 8.6.3 adaptive |
| --- | ---: | ---: |
| Brier score | 0.11737 | 0.11315 |
| Expected calibration error | 5.52 pp | 1.30 pp |
| Missed events at 20% | 120 | 226 |
| False alarms at 20% | 933 | 450 |
| Median time to first reported crossing among hits | 30.25 h | 30.25 h |
| Warnings ≥6 h ahead among 300 events with a known low prior | 223 | 147 |

Brier skill was +3.60% overall, +6.68% in Texas, +5.40% in Tennessee, −6.78% in Louisiana and +12.26% for Texas at 48 hours. The thunderstorm group lost 13.63% on only 89 verified windows. This sample contains no independent tropical test. The five previously reviewed 2025 dates yielded +11.50% skill on 2,853 verified windows. Keep these comparisons separate.

The best overall Brier score on the seven new dates came from the weighted blend before the observation update (0.11281). The observation update helped on the five reviewed dates. At an exploratory 12.5% threshold the adaptive forecast missed 112 events with 963 false alarms on the new sample. That threshold was inspected after testing and has no independent validation. The default remains 20%. Require new storm blocks, useful warning performance, calibration, regional and horizon review before any manual promotion.

## What changed

- A forecast-time gate selects a regularized logistic specialist using HRRR gust, temperature and composite reflectivity plus tropical context. The tropical route requires a known storm cycle or active local tropical notice and gust ≥9 m/s. The historical context covers the Sept 10, 11, 26 and 27 cycles. The remaining routes in order use temperature ≤1°C, reflectivity ≥40 dBZ or ≥28 with gust ≥13 m/s, temperature ≥33°C, then ordinary conditions. These are risk proxies. They cannot confirm a weather hazard or outage cause. Missing fields use the champion as the prior.
- Each specialist borrows low-weight background samples. Direct support is 588 tropical, 240 thunderstorm, 178 winter, 23 heat and 9,245 ordinary verified windows. Heat had just three positives. The five routes are experimental and are compared together as a routed model.
- Specialist training and weighting use Sep–Dec 2024 only. Each month's specialist predictions used for weighting exclude that month. 8.6.2 components were frozen earlier. Mean squared errors are smoothed across overall, horizon, regime, region and region-by-horizon-and-regime slices. Texas has three regions. A softmax over negative smoothed errors blends specialist, ensemble, analog and regional probabilities. Future issues also learn from already settled Muse rows. The 2025 trial outcomes never update packaged weights.
- The empirical Bayes update estimates likelihood ratios by prior risk band, observation class and lead. The latest eligible reading 60–90 minutes before issue counts once. Missing evidence has a neutral likelihood ratio. Successive planning estimates replace superseded log evidence and weather odds for the same nominal NOAA target. Revisions stop when its window starts. The first forecast remains immutable for scoring. Planning windows can differ slightly from actual issue times.
- A separate ridge model estimates typical peak customers on the log scale conditional on an event. Peak mean absolute error was 922 customers on the new dates. Separate logistic fits estimate the chance of four consecutive readings below 250 within 1, 3, 6, 12, 24 and 48 hours from the first reported crossing in the window. The curve is constrained to increase or stay level. A reporting gap censors follow-up at the first missing reading. At each cutoff, unresolved cases with insufficient follow-up are excluded. Six-hour recovery Brier was 0.16241 on 472 evaluable events. This is a partial recovery measure. It cannot predict complete customer restoration.
- The error report tags misses and false alarms, large peak errors, recovery surprises, gaps, limited support, unusual analogs, and ≥5 m/s gust differences against HRRR analysis at the forecast valid time. The analysis is a model-based diagnostic. Bias flags use signed probability minus event frequency above 5 percentage points in magnitude across ≥40 verified windows per state, regime and lead. Flags can overlap. No causal attribution is inferred.

## Data audit

Reprocessing the annual ORNL files yielded 4,470,589 valid 2024 readings and 4,511,801 in 2025. The original 49,560-window sample had 24,522 empty, 14,764 sparse and 10,274 scorable windows. Among sparse windows 504 recorded a crossing. The new sample had 7,112 empty and 4,312 sparse, including 189 sparse crossings. Both methods retain the original 18-of-24 rule. A missing report is never replaced with zero. Coverage selection can bias all results. More complete telemetry remains a priority.

Impact percentages use the latest available reference year no later than the event year. The annual 2024 ORNL file provides total_customers for 406 pilot counties with unspecified measurement method. Where absent, the older 2022 modeled MCC reference is used if available. The Fall 2025 customer file requires Globus access and is not bundled. The importer preserves collected, modeled and mixed labels. Counts affect descriptive shares only. They never enter the occurrence target or the training features. Older shares are approximate and totals smaller than the peak suppress the share.

### Sources and methods

- ORNL EAGLE-I annual outage archive and MCC data, https://doi.org/10.6084/m9.figshare.24237376.v4
- Denman et al., Fall 2025 customer metadata and import source, https://doi.org/10.13139/ORNLNCCS/3022751
- Bhusal et al., Hazard-Specific County-Level Power Outage Prediction, https://impact.ornl.gov/en/publications/hazard-specific-county-level-power-outage-prediction/ . The 8.6.3 implementation is an independent design.
- NOAA HRRR and GEFS archives, https://registry.opendata.aws/noaa-hrrr-pds/ and https://registry.opendata.aws/noaa-gefs/
- Historical runs follow the inherited six-hour nominal publication allowance. Precise availability of each archived product and observation at issuance is unverified. Historical EAGLE-I coverage differs from prospective MassOutage coverage. Refer to the prior release notes for the frozen ensemble and its assumptions.
