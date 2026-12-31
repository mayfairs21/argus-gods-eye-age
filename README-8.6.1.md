# Omniscope 8.6.1 · Foresight Engine 2.0 pilot

The mainline 8.6.0 application now includes a research pilot for weather-informed community outage forecasts in 254 Texas counties, 64 Louisiana parishes and 95 Tennessee counties.

## Start

On Windows, extract the full ZIP to a new directory. Double-click **Start-Omniscope.cmd** with Python 3.9 or later installed. Keep the console open. To upgrade mainline 8.6.0, stop it, extract the patch over the existing program root, accept replacements and restart. Refresh cached pages with Ctrl+F5. The patch requires 8.6.0. The desktop app reads the packaged issues without installing modeling libraries.

Open **Foresight → Future timeline** or **Infrastructure → Outage forecast**. Sumner County is selected initially. Select a state, county or parish, then use the timeline, map or ranked list. The previous Foresight dashboards remain under **Other forecasts**. The main map still opens with data layers off.

- **Omniscope probability** shows a research estimate for the six-hour window ending at the selected horizon. The event is 250 or more reported customers without power at any reading. Ongoing outages count. Each horizon is a separate window, with gaps between some samples.
- **NOAA gust** displays numerical model guidance. HRRR supplies the first five horizons. GFS supplies 54, 60, 66 and 72 hours. Actual weather valid times appear on the map. Later gusts are context only.
- **Reported outages** uses MassOutage readings within one hour of the displayed collection time. The packaged county observations predate the new research issue and may all be unavailable on this layer. Historical replays instead show EAGLE-I readings after the selected issue. Select the Francine, Helene or December 2024 replay to compare outcomes.
- **Forecast scorecard** shows held-out results and a separate prospective ledger summary. The downloadable compressed CSV contains every held-out estimate. A blank outcome means insufficient data.
- **Community exposure** lists county population and bridge inventory. These figures cannot identify affected residents, blocked roads, service interruptions or restoration times. Review official warnings and local agency information for decisions.

The first research issue was generated at 06:15 CST on December 31, 2026 using NOAA's 06 UTC run. It includes 2,065 probability estimates. The live source checks and forecast issue times are separate. The ZIP preserves this issue for inspection. New issues and verification require a running Muse job, described in muse/SETUP.md. No hosted installation was changed.

## Evaluation

The outcome series came from the ORNL 2024 EAGLE-I file. The pilot extracted 4,470,589 quarter-hour records for the target states. Seven counties had no readings in that file. A scored window requires 18 of 24 distinct quarter-hour readings, regardless of the outcome. An absent reading could indicate no outage or a reporting gap. The coverage rule selects more frequently reporting counties and can favor periods of disruption. Interpret probabilities as conditional on this coverage.

The historical schedule sampled 00 UTC cycles at six-day intervals, adding storm case dates and leaving gaps at split boundaries. January supplied fixed county reference features. We fitted logistic regression and gradient-boosted trees on February–April, selected the lower Brier score on May–June, recalibrated its log odds on July–August, and held out September–December. HRRR inputs used a six-hour allowance from model initialization to nominal issue. The original archive publication timestamps could not be independently reconstructed. Features use only data from earlier periods and the specified forecast run. Current NWS and NWPS material is hidden in replay.

| Held-out measure | Result |
| --- | ---: |
| County windows issued | 49,560 |
| Scored / insufficient coverage | 10,274 / 39,286 |
| Areas with a scorable window | 371 of 413 |
| Positive windows | 1,505 |
| Model / historical Brier | 0.11440 / 0.11522 |
| Relative skill vs. history | +0.72% |
| Hits / misses / false alarms at 20% | 1,161 / 344 / 3,196 |
| Median lead among hits | 23.25 h |
| Model / persistence Brier on 7,053 paired windows | 0.10668 / 0.13597 |

These are sampled county windows. They include multiple windows from individual storms. In the two held-out cycles starting September 10 and September 26, relative skill against county history was +15.22% and +15.41%. Those cycles include all three states. No causal attribution to a hurricane is implied.

**Research only.** Texas and the 48-hour horizon fell below historical performance. The 6-hour model trailed persistence on paired samples. Several probability bands overestimated observed frequency. The software has no automatic promotion path. Require stronger, consistently calibrated results on fresh storms, routine dates and local reporting conditions before production use. Preserve the prospective ledger when changing versions. Historical EAGLE-I and operational MassOutage differ in coverage. No prospective results were available at packaging.

The outage threshold and 20% review flag are pilot design choices. They have no official alert status. This release focuses on the county outage pilot. It does not train new independent severe weather, flood, transportation or humanitarian models.

## Sources

- ORNL, Tansakul and colleagues, EAGLE-I 2014–2025, version 4, 2024 CSV, file 53581661. https://doi.org/10.6084/m9.figshare.24237376.v4
- EAGLE-I collection and missingness. https://doi.org/10.1038/s41597-024-03095-5
- NOAA HRRR and GFS on AWS, accessed December 31, 2026. https://registry.opendata.aws/noaa-hrrr-pds/ and https://registry.opendata.aws/noaa-gfs-bdp-pds/
- NOAA National Water Prediction Service and NWS warnings. https://water.noaa.gov/about/api and https://api.weather.gov/alerts/active
- U.S. Census Bureau, Vintage 2024 county estimates. https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/counties/totals/co-est2024-alldata.csv
- Bridge inventory from the existing Omniscope U.S. transport snapshot. Inventory counts do not indicate road conditions. County outlines use the packaged atlas.
- MassOutage and ORNL ODIN from the existing Muse pipeline. ODIN incident counts may overlap utility reporting. The app does not treat shared upstream sources as independent confirmations.
