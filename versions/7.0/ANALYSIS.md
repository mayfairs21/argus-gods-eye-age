# Analysis in Omniscope 6.0

Open **Analysis** beside History in the layers panel. On small screens use the menu. The recorded analysis runs in your browser when you open each tab. It uses the most recently loaded history index and caches it for up to 15 minutes. Reload the page after running the recorder to pick up updates immediately.

## Trace a connection

Open **Connections** and select a group. Expand **Inspect pairs** to see the storm report, the other observation, distance or polygon match and the signed time offset. Open a record for its source fields. Choose **Map group** or **Replay** to draw dashed connections. A connector appears once both records are visible. For an alert the line ends at its map marker. The spatial test uses its polygon. Click the pair count to return to the evidence. Export JSON includes every record in that result and all links, even when the list spans multiple pages. Individual records can occur in more than one group.

The included snapshot produced 905 candidate pairs across 79 groups. The leading marine zone ANZ536 has 28 distinct observations and 111 links. Multiple reports can match the same county outage reading. These are reasons to inspect records together. They do not establish cause or independent corroboration.

- Anchors are local storm reports from the last 48 hours before the recording timestamp. Grouping uses the reported county or marine zone and region code, falling back to the place or report ID.
- All pairs must be within three hours of each other. Outage and lightning observations must also be within 60 km. A weather alert must have an intersecting point inside its reported polygon or on the boundary and must not have expired before the storm report. Alert issue time can be later than the storm report.
- The alert snapshot contains alerts active when collected. County coordinates represent areas. Outage times are collection times. GOES flashes use the end of the scan. The supplied recorder only adds new outage and lightning observations when those input files are supplied. See HISTORY.md.

## Interpret an anomaly

Select **Anomalies**. The last bar is the selected UTC day. The 14 bars before it show the baseline. Select a row for the exact counts and every report on the flagged day. The included snapshot produced 76 flags. A flag indicates unusually high report volume. It is neither a forecast nor an assessment of danger.

For each of the 15 most recent completed UTC days, the scanner requires the day and its 14 predecessors to be covered by the source queries. A covered day with no reports in a region counts as zero. Gaps disqualify the comparison. Coverage means the collection window was queried successfully. Providers can still have delays, corrections or missing events.

Storm report groups use two-letter uppercase state, territory or marine sector codes. Missing and malformed codes stay available in History. Earthquakes are grouped into fixed 5° latitude and longitude cells. Cell borders can split clusters. The evaluated daily count must be at least five and exceed both twice the baseline mean and the mean plus three times the largest of the population standard deviation, square root of the mean, or one. These thresholds are heuristics. Multiple regions and dates are scanned without a formal significance test.

## Monitor a location

Choose **Watch areas**, select **Gallatin, TN** or **Dexter, MO**, choose a radius in kilometers and save the circle. Or choose **Draw polygon**, click at least three vertices on the map and select **Save area**. Avoid crossing edges, the poles and the international date line. You can export your areas as GeoJSON. Turf.js handles geometry intersections, circle outlines and polygon validation. Point-to-circle tests use great-circle distance. The circle used for polygon overlap is a 96-sided approximation.

The live watch list checks enabled map feeds as they update. It includes the most recent 24 hours and excludes expired alerts. Refresh an open list to see new matches. Overlapping areas count independently. Priority is Omniscope's internal score. Missing feeds or a reference point outside your boundary may hide a relevant report. Check **Live feeds → Sources** for availability. The live map applies the area to the primary report layers. Optional archive overlays remain separate. Select **Clear area** to leave that filter.

Saved areas and review status are local to this browser and site address. Clearing browser data removes them. There is no background alert service, push delivery or cross-device sync. Use official warnings for emergencies.

History and both analysis tabs can filter by saved geometry, including paused areas. Live priority and feed settings only affect the live watch list. In Connections both observations must match the geometry. In History the chart shows counts before text and area filters. The compare, export, map and playback actions apply the filters.

## Verification

Run python tools/check.py to verify the archive, history index and block checksums. If Node.js 18 or newer is available, run node tools/test-patterns.cjs to test geometric and time boundaries, coverage exclusions, unique IDs and the recorded scan totals. Node is optional for development. No npm install is required.
