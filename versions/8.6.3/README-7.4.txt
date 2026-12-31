OMNISCOPE 7.4   /   Operator guide

START ON WINDOWS
Extract the entire ZIP. Double-click Start-Omniscope.cmd. It runs launch.py using Python 3 and opens the globe in your default browser. Keep the console open. Press Ctrl+C to stop. If Python is unavailable, install Python 3 first. Start-Windows.cmd is a compatibility shortcut to the same launcher.

You can also run python launch.py from the extracted folder, or python3 launch.py on macOS or Linux. If your browser does not open, visit the address printed in the console. The launcher serves only the site folder on this computer at 127.0.0.1, preferring port 8840.

SATELLITES
The globe starts with Satellites & Footprints enabled. Check Map layers if you have turned it off. The catalog is a December 28, 2026 snapshot recovered from Omniscope 7.1. Satellite positions are time-based estimates. Select the satellite catalog to check the date. Update site/data/tle.json with fresh orbital elements for current tracking. The bundled backup at assets/orbits.gz handles missing data routes. Preserve any newer VM catalog when deploying.

DIPLOMAT
Select Diplomat on the globe or in the mobile menu. Official releases appear first. Choose Weather bulletins or All collections to include WMO-listed feeds. Open Coverage to inspect each connector, the QCRI directory and the country roster. See site/DIPLOMAT.txt for translation options, collector setup and sources.

Select Pulse in the top navigation or mobile menu for the incident dashboard. Explorer takes you back to the globe.

For Cloudflare, publish the contents of site/ to your existing web root. Keep the VM's data/ directory, routes and scheduled exports. The archive includes reference data. Live exports and external services require their existing connections.

FIRST LOOK
Open Pulse. Select an incident to inspect sources, or click a county to center it. Filter by Selected county to narrow the list. Use World for international events. Select a county by full name and state or five-digit FIPS. Area report opens its boundary. Drag to pan, scroll to zoom. Latest uses the newest record day. Select a UTC date, move the clock or play in 15-minute steps. Timestamps use UTC and the time rail also shows Gallatin time.

Use Data guide > Load fictional exercise on an empty local dataset. The exercise contains a made-up flood, outage and service observations for Sumner County. In Recovery check that 80,000 served after 60,000 at impact against 85,000 baseline gives 80% restoration. Remove the exercise in Data guide before entering real observations. Import data merges JSON in this browser profile. Export JSON in Recovery or Changes backs up local inputs only. No browser edits are sent to the VM. Browser quotas apply. Clearing site storage removes local inputs.

PULSE
At startup and every 15 minutes the dashboard looks for data/events-recent.json, events-geo.json, streams.json, stats.json and optional pulse.json under data/. Missing optional routes are expected in an archive-only installation. Existing segmented JSON exports use the 7.2 snapshot reader. Use sample.json for the optional pulse.json format. Publish authorized transcripts only. An event needs UTC Unix seconds ts, numeric lat and lon at the event, category, title or transcript, and preferably id, source, url, precision and origin. Use origin to identify the underlying provider across relays. Set authorized to true for approved broadcasts. Never substitute station coordinates for incident coordinates. Set prediction true for model output and verified true only after upstream verification. These flags are publisher assertions. There is no automated fact check.

Rule-based matching uses event type and English terms. Exact repeats are removed. Same-type candidates must fall within 18 km and three hours of the first report. Weather and flood indicators can join service, road and power signals within 12 km and 90 minutes. Coarse state and country points are isolated. Predictions are kept separate. A link is a review candidate and can be wrong. Scoring counts distinct reported origins after normalization. It cannot detect all syndication. Age is relative to the selected clock. Geographic precision comes from the source, otherwise it is marked unknown. Point assignment can misrepresent multi-county alerts. Sparse coverage is not evidence of safety.

REPLAY
Archive days are irregular. The dashboard replays eligible observations since midnight UTC, including river observations. The archive lacks complete past system snapshots. The reference geography, bridge inventory and selected QuickFacts profiles are static. Linked Explorer and Area Report operate separately. Retrospective Foresight scores use the selected state's archived road or flood six-hour windows. Outcomes remain hidden until window close. Times are event times, not guaranteed first receipt times. This is not an operational warning audit. Dates outside model coverage can show earlier model results with their own dates.

COUNTY WORK
Use Changes or Recovery > Add observation, or import JSON with a metrics array. Each row needs fips as a five-digit string, ts as UTC epoch seconds and source as text. Use numeric nonnegative values. Omit unknown fields. Matching local FIPS and time replaces an imported row. Use complete comparable snapshots, consistent definitions and equal permit reporting periods.
  population, unserved (residents lacking healthcare access), customers (tracked accounts), services (public service sites)
  developed, forest (hectares), permits, jobs, firms, damaged (structures)
  power, water (accounts or connections served), roads (open segments), housing (habitable homes), aid (available slots), needs (households requiring help)
Recovery compares the latest available row to the selected baseline. Select an intermediate observation at impact for recovery percentages. Values can exceed 100% or fall below 0%. Bars are bounded. Aid availability and household needs have different units.

Digital twin is a uniform exposure estimate. Use the sliders to vary the assumed fraction and duration. It cannot model hydraulic flow, network dependencies or real facility performance. Bridge and market coverage is selective. Analyst uses English keyword rules for the listed questions. Industrial rankings screen selected market profiles only, including 13 Tennessee counties. The health ranking requires reported underserved populations. Review underlying records in Area report. For imagery use aligned, same-size, same-extent scenes. The tool compares mean absolute RGB channel differences at up to 1,200 pixels on the long edge. A highlighted pixel does not identify the cause. Check against dated land and economic metrics. Images remain local.

OPTIONAL VM COLLECTOR
Run python3 tools/collect.py site --inbox /path/to/approved-inputs after each VM export, with Python 3.11 or newer. Use an actual staging directory containing the exports. The script writes pulse-history/index.json and dated gzip arrays. Preserve prior files and publish the directory with the site. Use a single writer. Only place approved publishable inputs in staging. Check rights and remove sensitive content before publishing. Jobs in the inbox are reprocessed each run, so move completed jobs out. The collector does not tune or scrape stations.
  *.xml   Trusted public CAP Actual alerts or updates with circle or polygon geometry. A representative point is used. Cancellations and expiry are not resolved. Treat entries as dated observations.
  *.job.json   One approved broadcast record per file. Include id, source, authorized true, lat, lon, ts and transcript. Alternatively replace transcript with audio containing a local filename in the inbox. This requires an installed Whisper CLI, base model and FFmpeg. Test transcripts before publication. The collector does not upload audio.
Run node tools/check.cjs from the release folder for the Pulse checks. No npm install is needed.
