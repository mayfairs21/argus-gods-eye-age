# Historical playback in Omniscope 6.0

Choose History in the navigation bar or layer panel. Select an inclusive UTC date range, a layer and an optional keyword. Click a bar for a single day. The bars and total count precede keyword and watch area filtering. Compare periods uses the immediately preceding equal-length UTC range. JSON exports all matches. Play window starts at the left edge. Map results opens at the end. The end of the current day is limited to available history. A trailing hour, six hours or day shows only recent reports at the playback cursor. The small step controls move one hour at a time. Exit replay returns to your previous live or archive view.

Historical mode uses the report timeline for listed records, solar lighting and recorded storm tracks. The tracks connect actual EONET observations. No movement is inferred between observations. Turn on Weather radar for the U.S. NEXRAD image at or immediately before the cursor, rounded down to five minutes. The NASA GIBS selectors use the chosen UTC day or 10-minute interval. Imagery is requested online, with gaps possible. Daily imagery can include later hours of the same day. Forecasts, the static wind field, satellite orbits and unrelated snapshot overlays are excluded during historical replay. Normal Live and Archive modes retain their original controls.

## Time and provenance

The original Omniscope snapshot remains available separately under Archive. The recorded collection is an additional time series. The two collections can overlap and their totals must not be added. It is an event-time reconstruction with the latest available revision, not a record of everything that was known at an earlier moment. Source records can be provisional or corrected. A day without data is not a quiet day.

- USGS earthquake catalog, rolling month, event origin times. Other seismic event types are excluded.
- National Weather Service local storm reports via Iowa Environmental Mesonet. Intervals from Nov 28 through Dec 28 at 17:00 UTC were requested in blocks of at most two days. Exact duplicate reports at shared boundaries were merged. The recorder divides responses that reach 10,000 rows.
- NWS active alerts, by issue time. The seed includes those active at retrieval. Missing polygons may use a zone or county reference point.
- USGS Tennessee stream gauge heights, using the last available measurement for each series. Some inactive stations have very old dates.
- NASA EONET open events and storm tracks. Each reported point is a separate observation. Long-running events include scattered older dates.
- MassOutage county totals from the Omniscope power snapshot. Times reflect the count snapshot, not the start of an outage.
- NOAA GOES GLM lightning from the Omniscope snapshot. Time is the end of the satellite granule identified in the record, not a precise flash time.

## Refresh and VM integration

Serving the site does not write data. Use Update-History.cmd on Windows or run `python3 tools/record.py` from the release folder to gather public data. This first restores the bundled history into a private SQLite database under state/. Future runs merge observations by stable ID, preserving old versions in the private revisions table. The browser reads verified, gzip-compressed blocks by UTC date and layer from site/history. Never publish state/. Back up that directory and the deployed history together. Previous data is kept on source errors. Check history/index.json for the most recent source health. A partial cycle exits nonzero even if successful sources were saved. No automatic pruning is performed.

For the 15-minute Muse VM pipeline, keep this release in a persistent directory and call `bash /path/to/release/integration/record-cycle.sh "$root/redesigned/site" "$stage/data"` after preparing staged data and before moving it or publishing. The first argument is the upgraded site root with its history seed and assets. The second is the directory containing power-outages.json and lightning.json. Both input files use the supplied Omniscope schemas. Keep the recorder under the existing build lock. Set AGE_HISTORY_STATE to a persistent SQLite file outside the public site if release folders change. Publish history alongside data. The hook performs no deployment or scheduling. A failed feed may need a retry. Schedule frequency should respect provider availability. No changes were made to your VM or Cloudflare.

Run `python3 tools/check.py` on a release to verify its bundled snapshot and history. Use `python3 tools/record.py --publish-only` to regenerate history from the local database. Serve the .gz files as binary gzip archives without applying an extra Content-Encoding header. The browser verifies each block before displaying it when served over HTTPS or localhost.
