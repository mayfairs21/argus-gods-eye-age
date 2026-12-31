# Omniscope 8.6.2 • Chaos & Predictability
Mainline upgrade from 8.6.1. The 413-county Foresight 2.0 power pilot covers Texas, Louisiana and Tennessee. All experimental forecasts remain in research mode. Follow official agencies for warnings.

## Open the release
Extract the full archive to a new folder. For the patch, overlay its contents onto a copy of the mainline 8.6.1 folder and replace matching files. Keep your live Muse data and private warehouse separate. Run Start-Omniscope.cmd on Windows with Python installed, or run python3 launch.py. No additional desktop packages are required.

Open Foresight → Chaos & predictability. Pick a replay, state and county. Click either map to select the same location on both. Inspect +6, +12, +24, +36 or +48 h. The risk map shows an experimental average. The adjacent map switches among spread, its growth rate, first wide spread, county verification coverage and blindspot count. The Future timeline tab retains the original forecast and NOAA wind guidance through +72 h. The shipped Dec 31 issue has a retrospective ensemble reconstruction. The app identifies later genuine Muse issues separately.

## Matched evaluation

Skill is 100 × (1 − ensemble Brier / 8.6.1 Brier). Positive values favor the ensemble. ECE is expected calibration error in percentage points using the same eight probability bands. Lower Brier and ECE are better.

| Sample | Verified / offered | 8.6.1 Brier | Ensemble | Skill | ECE old → new |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original Sep–Dec 2024 | 10,274 / 49,560 | 0.11440 | 0.11435 | +0.04% | 7.40 → 7.58 |
| New 2025 events | 2,853 / 10,325 | 0.16319 | 0.16171 | +0.91% | 9.42 → 8.84 |
| Texas 2025 | 1,904 / 6,350 | 0.15284 | 0.15137 | +0.96% | 9.09 → 8.55 |
| All states +48 h 2025 | 593 / 2,065 | 0.16865 | 0.16713 | +0.90% | 8.47 → 8.27 |
| Texas +48 h 2025 | 366 / 1,270 | 0.14832 | 0.14573 | +1.75% | 10.83 → 10.72 |

The 2024 results informed the design. The independent 2025 test covers March 14, April 2 and 4, and July 3 and 5 at 00 UTC. These dates represent three selected event groups. All fitted parameters and analog outcomes come from 2024 before September. No random row splitting. Repeated windows within storms are correlated. These are historical replays with a nominal six-hour forecast publication allowance. Exact archival delivery times cannot be reconstructed.

The ensemble lost 0.09% in Texas at +48 h in 2024 and 0.07% overall in the July 2025 group. At a 20% alert threshold in 2025, it reduced misses from 165 to 153 and increased false alarms from 991 to 998. The separate analog estimator scored 0.14862 in 2025 versus 0.16319 for the original. It deserves forward testing. Regional calibration worsened Texas overall in both samples. No candidate has earned production promotion.

Coverage & tests includes a downloadable 59,885-row paired CSV, calibration bands, event groups and state and lead breakdowns. Windows with no readings (24,522 in 2024 and 4,329 in 2025) and windows with 1–17 readings (14,764 and 3,143) stay unscored. A negative outcome requires at least 18 of 24 readings and no reported threshold crossing. Missing reports can be systematic. Scores apply to the observed subset. The target is ≥250 customers reported out at any reading in a six-hour window. It includes existing outages and cannot identify their cause.

## Methods and limits

- For each lead, take eight NOAA GEFS 0.25° surface gust forecasts, perturbed members P01–P08. Sample at county centers by bilinear interpolation. Add each member's departure from the eight-member mean to the HRRR gust proxy, floor at zero, and recompute neighboring gusts and the frozen tree prediction. Preserve member identity across locations and leads. This is wind sensitivity anchored to HRRR. No independent track, rainfall or soil perturbations, REFS, IFS or AIFS are included.
- Report the mean, median, 10th and 90th percentiles, highest member and fraction within five percentage points of the median. This range describes simulation spread only. Shared errors can make all members agree and still be wrong.
- With width W in probability units, display log((W_now + 0.01)/(W_previous + 0.01)) divided by elapsed hours. This diagnostic is inspired by divergence, without estimating a Lyapunov exponent. The first sampled width ≥15 points is a display convention. No crossing does not guarantee reliability. The first lead has no prior rate.
- Historical analogs use standardized local and regional gusts, the forecast tendency from HRRR hour 1 to 6, and frozen January 2024 outage history. Match within lead to up to 25 verified February–June windows, at most three per initialization. The rate of positive outcomes is the analog estimate. Novelty compares nearest distance with the 95th percentile of training distances excluding the same cycle. Analogs share inputs with the model and are not independent observations.
- Separate regularized logistic models fit main effects and pairwise wind, rain and soil interactions on February–June 2024. Wetness is GEFS P01 0–10 cm soil moisture and preceding six-hour precipitation. Missing fields suppress both weather diagnostics. Interactions hurt in 2024 and helped in 2025. No reliable tipping point has been established. Regional log-odds offsets use July–August with shrinkage and Texas splits at 100°W and 96°W.
- Blindspot indicators cover absent or stale observations, missing wetness, novelty, few analogs, disagreement ≥15 points, a wide band and fewer than ten verified windows or under 10% verification. Coverage uses the complete indicated retrospective sample and never enters predictions. Replays inspect readings 60–90 minutes before nominal issue. Current snapshots flag observations over an hour old and issues over seven hours old.

## Data and reproduction
ORNL EAGLE-I version 4, 2024 and 2025 files 53581661 and 62164877, https://doi.org/10.6084/m9.figshare.24237376.v4
NOAA GEFS https://registry.opendata.aws/noaa-gefs/
NOAA HRRR https://registry.opendata.aws/noaa-hrrr-pds/
NOAA GFS https://registry.opendata.aws/noaa-gfs-bdp-pds/

See muse/SETUP.md for private collection, verification and reproducibility. The public snapshots contain compact model results. The large source archives remain external.
