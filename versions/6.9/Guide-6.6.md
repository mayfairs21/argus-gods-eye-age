# Omniscope 6.6

December 28, 2026 • Upgrade from Omniscope 6.5 Adaptive

Extract the complete folder. On Windows launch **Start-Omniscope.cmd**. On macOS or Linux run `python3 launch.py`. Python 3.10+ is sufficient. The bundled data is a dated preview. No installation step changes the hosted site.

## Explore

- **Crime outlook → U.S. states** opens Tennessee first. Choose violent or property crime, a year and a jurisdiction. The map colors represent historical rates per 100,000 residents. The right panel shows estimated counts, agency reporting share, 2025 offense detail, a forecast and historical tests. Export the U.S. series directly as CSV.
- **Crime outlook → Police agencies** opens annual Gallatin totals and a monthly Little Rock replay. Optional local inputs appear here too. **Crime** on the globe remains a filter for reports. International military actions and tensions retain the separate 6.5 rules.
- **Outage monitor** in the layers panel has searchable Internet and Phone tabs. Select **Locate** to see a report's coverage area. The independent switches display open, located records at their snapshot time. Counts are mapped reports over all reports. Overlapping circles can share a location. Select **Details** for source fields. Recovery and monitoring are separate statuses.
- **Health bulletins** lists every retained bulletin. Choose **Without a point** to review unplaced items. The disease switch draws rings at named area centers. Older catalog health records are corrected as they load. Media reports and forecasts remain separate.
- **Data streams** is in the layers panel and **Live feeds**. Pick a topic, then a source. Search the selected provider and page through the full returned collection. Reload reads the latest VM export. The open panel reloads every 15 minutes. Source times and snapshot collection times can differ.
- The Stories viewer and its navigation were removed. History, Analysis, watch areas and Foresight remain available. No old browser storage was erased.

## Crime coverage and scientific limits

The state file contains 815 annual records over 2010–2025 from [CrimeTally's state pages](https://www.crimetally.com/state-crime-rates), which compile [FBI estimates](https://cde.ucr.cjis.gov/). The CSV has one additional missing-year row for North Dakota in 2022. Agencies reporting is the share of agencies contributing data. The FBI estimates adjust for nonreporting. Changes in coverage, practices and definitions affect comparisons. Consult each linked source for its flagged years. North Dakota and Florida have limited 2025 data. Both are excluded from forecasts. State estimates, agency reports, news and arrests are different measures and must never be added together.

The December 2026 annual study estimates 2027 counts from complete data through 2025. It stays dated until a new annual dataset is incorporated. It cannot continuously learn from static data. [Gallatin PD](https://www.crimetally.com/agency/tn/gallatin-police-department) uses 2015–2025 complete years. The [Little Rock police series](https://www.littlerock.gov/media/22998/part-i-offenses-by-month.pdf) uses monthly counts from 2014–2024 and a January 2025 replay. Subcategories overlap their totals. No partial 2026 totals were annualized.

Every historical trial used only earlier values, with a two-year lead for the annual study. This uses a single historical data release, so later revisions may be present. The annual model blends the last observation with a three-year average. Monthly series blend the prior seasonal value with a smoother using the last six months and the same month in the previous two years. Only errors that would be known at each forecast origin update the weights. Weights move slowly away from equal shares as evidence accumulates. Counts are rounded. The range adds and subtracts the empirical 80th percentile of earlier absolute misses, with a lower bound of zero. It has no guaranteed coverage.

Each eligible state or district has 12 two-year historical tests. Mean absolute error was lower than the simple baseline for 21 of 49 violent crime series and 9 of 49 property crime series. The model has no demonstrated general advantage. Gallatin has only seven comparisons per category. These estimates support broad research and planning. They cannot identify offenders, victims or precise locations. Never use them to rank individuals or direct enforcement.

### Optional monthly learning

Set private environment variables on the VM. No API key belongs in the public folder.

- `FBI_CDE_API_KEY` enables daily cached requests for Gallatin PD, ORI TN0830100, via the [FBI Crime Data Explorer](https://cde.ucr.cjis.gov/). The connector expects single-agency offenses and matching positive participation. It was fixture-tested without a live key.
- `AGE_CRIME_CSV` can point to a private UTF-8 file of complete monthly agency totals across the U.S. Use exactly the header `ori,month,category,count`. ORI must be a nine-character agency code, month uses YYYY-MM, count is a nonnegative integer. Accepted categories are V, P, BUR, ROB, MVT, LAR and ASS. The submitted totals are published. Supply aggregate records only. Never include personal data.
- At least 48 consecutive months are required. Duplicates, partial calendar months and gaps cannot be treated as zero. The next full month's forecast is withheld when the latest data would require more than four steps. The first estimate per source, agency, category and target is frozen in `AGE_CRIME_STATE` (default `state/crime.sqlite3`). The first subsequent reported value is recorded for scoring and later revisions do not overwrite it. Forecast confidence remains experimental. Updates occur when new monthly data arrives.

## Locations and service coverage

The health resolver uses names in bulletin titles, ignores publisher location and incidental summary mentions, and removes artificial offsets. It handles aliases, longer names and many U.S. state references. It is a conservative English-language dictionary. It can miss an unfamiliar location or mistake a contextual reference for the affected area. Centers are approximate. Global, ambiguous and multiple-place advisories stay unpinned when identified. The archived set has 43 records, 26 with area centers and 17 unplaced. A country marker never counts as local illness. The Health index accepts verified locality inputs or supplied case and environmental channels. The former broad bulletin channel was retired.

[IODA](https://ioda.inetintel.cc.gatech.edu/) supplies the existing backend country and regional connectivity signals. The preview contains 236 records, including 197 flagged ongoing at capture. Countries and their regions can overlap. Traffic drops do not prove an outage or indicate the number affected. Local updates need a fresh VM events export for this source.

The phone monitor combines [NWS active alerts](https://api.weather.gov/alerts/active?status=actual) screened for telephone or 911 disruption with recent [Twilio incidents](https://status.twilio.com/api). A county point requires a single unambiguous SAME county code. Text matching may miss or misinterpret a notice. Expired notices drop off the map. Twilio route centers are based on the named country and apply only to that provider. The sample has nine voice incidents from 50 provider records and no qualifying NWS notice. This is partial service coverage. For emergency instructions use the issuing authority. No notice does not imply working service.

## Data streams

The 25 configured entries are individual endpoints or instruments, not 25 independent networks. The [Ably article](https://ably.com/blog/10-realtime-data-sources-you-wont-believe-are-free) and [Bytewax directory](https://github.com/bytewax/awesome-public-real-time-datasets) are catalogs. The app requests providers directly. Endpoint URLs are recorded in tools/streams.json or in the keyed adapter definitions in tools/streams.py.

| Source | What the preview and refresh provide |
|---|---|
| Transport for London | 11 archived Underground line statuses. Bus and Tube JSON requested on refresh. Powered by TfL Open Data. |
| MTA and MBTA | Feed timestamps verified for NYC subway, Long Island Rail Road, Metro-North and Boston. The VM loads GTFS-RT JSON notices. No partial article text is packaged. |
| CTtransit, Helsinki HSL, Citi Bike | Connecticut service notices, a five-second Helsinki vehicle sample via outbound TLS MQTT on port 8883 and New York bike and dock counts. Awaiting end-to-end collection. |
| Coinranking, CoinPaprika, Coinbase and Binance | Archived BTC and selected ETH values, with observation time where provided. Coincheck BTC/JPY awaits collection. For research only. Prices use different units and clocks. |
| Hacker News and OpenF1 | Recent community submissions via Algolia and session times for the latest meeting. Five archived sessions are included. |
| GeoCables, EMSC and Québec ER data | Cable incident notices, earthquake observations and stretcher occupancy. Adapters await successful refreshes. GeoCables attribution under CC BY 4.0. Québec data from MSSS via Boussole Santé. |
| ENCLAI / AlertX | Optional public WHO-region signals, kept separate from official health bulletins. For noncommercial use only, set AGE_ENCLAI_NC=1 when appropriate. Attribute ENCLAI and originating authorities and retain CC BY-NC-SA 4.0 for the adapted data. [Terms](https://enclai.net/developers) |
| OpenWeather, WeatherAPI and ExchangeRatesAPI | Optional private OPENWEATHER_API_KEY, WEATHERAPI_KEY and EXCHANGERATES_API_KEY. Weather is configured for Gallatin. Currency requests have a one-day cooldown. No keys were included or used. |

Existing NOAA weather, buoy observations, AirNow, England flood alerts, USGS, GDELT, OpenSky and Finnish AIS coverage were retained. No duplicate incident scoring is performed. This is a selection of relevant public sources. It excludes paid feeds, restricted services, sources lacking a verified usable data interface such as PredictIt, and unrelated software, testing and betting products. Provider terms, quotas, access and redistribution permissions vary. Check them before public deployment.

Feed failures preserve available earlier results and display their status. The 15-minute cycle is a polling interval. Upstream delays and availability can be longer. Archived results, header checks and uncollected sources are labeled separately.

## VM upgrade and verification

1. Preserve the 6.5 directory. Stop the prior refresh job and back up private SQLite state consistently. Keep the release folders together and keep the state directory outside the published site.
2. Keep AGE_HISTORY_STATE and AGE_FORESIGHT_STATE pointed at the existing private databases. Configure AGE_CRIME_STATE for persistent monthly verification. Replace the VM disease builder with integration/build_disease.py in the path used by the existing collector. Keep the bundled copy under integration as well. The VM feed builder's existing working root is ~/workspace/argus.
3. Use integration/record-cycle.sh as shown in FORESIGHT.md under the existing scheduler lock, after preparing the static data directory and before publication. Local alternatives are Update-History.cmd once or Run-Foresight.cmd continuously. Only the VM collectors can regenerate global source snapshots.
4. Inspect the timestamps and statuses. Publish the complete site directory together, including foresight, assets, history, scripts and data. Clear cached HTML and scripts together. The update process itself does not deploy. Keep private files and credentials out of Cloudflare Pages.
5. Verify locally with Python 3.10+ and optionally Node 18+. The tests exercise bundled data, synthetic edge cases and rendered markup. They do not certify provider uptime.

```sh
python tools/check.py
python tools/test-66.py
python tools/test-streams.py
python tools/test-foresight.py
python tools/test-learning.py
python tools/test-routing.py
node tools/test-monitor.cjs
node tools/test-six.cjs
node tools/test-map-routing.cjs
node tools/test-patterns.cjs
```
