Omniscope 8.6.2 — Extract and double-click Start-Omniscope.cmd. Open Foresight for Chaos & predictability and Coverage & tests. See README-8.6.2.md.

Earlier release notes
Omniscope 8.6.1 — Extract this folder and double-click Start-Omniscope.cmd. Open Foresight for the 3-state research pilot. See README-8.6.1.md.

Omniscope | Version 7.4 — Start with README-7.4.txt. Earlier module notes follow.

Open Area report to draw or import a study boundary. See AREA.md in the release root.
Open Planning for Civil engineering and Business development. Choose Exercise for an offline fictional example or Public + local for selected U.S. market profiles, bridge inspections, projects and user data. Click the question mark for help. Export local edits to keep a portable copy. See PLANNING.md in the release root for field names and assumptions. Scores and forecasts support preliminary comparisons only.

Open Recovery. The first view uses the archived Sumner County, Tennessee area. Choose Exercise to try all five tools with fictional data. Current desk accepts local agency files and online area queries. Look for RECOVERY.md in the distribution root for the data format and upgrade instructions.

Open Map layers, Infrastructure, Data centers. Select status filters and open a marker or cluster. Search the Data center directory for a name, county or organization. Project phases can share a campus. The directory is a dated snapshot with incomplete coverage. Network listings indicate inferred operation. Attribution and terms are under Map key & sources.

Use the layer search and group headings to find outages, weather, natural disasters and other topics. Military reports without a supported event location remain in Intelligence. News areas are approximate.

Open Foresight, choose Counties, then a state and county. Choose Sumner County, TN to jump directly there. Timelines, Emerging Events Radar and Forecast Scorecard have county views. A gray county lacks enough history. The included forecasts are historical simulations.

Zoom in to switch from globe to map. Zoom out to return to the globe. Mouse wheel, trackpad, pinching and the plus and minus controls use the same transition. Open a report for available source details, UTC and Gallatin time, location precision, copy and text download.

Open Intelligence for separate military, crime, civil unrest and review categories. Open Foresight and select Learning to compare the three weather-report models.

Open Crime outlook, Outage monitor and Health bulletins in the layers panel. Open Foresight for regional report forecasts, convergence signals, global pressure indicators, hypothetical scenarios and verification. The bundled simulation is archived. See FORESIGHT.md in the release for the update process and limits.

Open Analysis beside History to inspect possible connections, compare report volumes and manage saved watch areas. The watch list uses enabled map feeds while this page is active. History is updated by the separate recorder. See ANALYSIS.md and HISTORY.md in the release.

Use the WebGL 2 or Canvas status button below the globe for snapshot health and retries. The Sources panel reports live provider health. Solar uses the timeline time to approximate the sunlight direction. Click Solar to cycle through Day and Night. Rotate and Wind field are separate animation modes. Wind uses a dated NOAA GFS grid. The animation illustrates model direction with scaled speeds. It does not follow the radar or event clock.

Clusters count reports with coordinates among the selected feed layers. Click a number for records and zoom. Points shows the classic map. Density uses a deck.gl heatmap on the 2D Vector atlas and approximate weighted cluster shading elsewhere. Colors show relative concentration only. Satellites and supplementary overlays do not contribute to these counts. The vector atlas is a bundled overview. Select Streets or US aerial for local detail.


Drag down to move the image down in 2D and 3D. Turn on Reverse vertical dragging in Display settings for the opposite direction. This preference is saved in the current browser. Horizontal dragging and wheel zoom are unchanged.

Live is the default for new visitors. The Intel feed switches between automatically updated public reports and the original Omniscope archive. The map starts over North America. Pick 7D for a wider view or View all events to search the current collection. Latest-only feeds do not reconstruct past observations. The timeline uses report times within the downloaded set. Archived aircraft, ships, signals, and orbit calculations remain separate from the live feeds.

Open Live feeds for Gallatin, Space weather, Coast, Bulletins and Sources. The Sources panel shows 32 independently fetched products, their polling intervals and local on/off controls. Retrieval time is separate from observation time. A successful response may contain zero results. Failed requests back off automatically. Refreshing stops when the page is hidden. For U.S. forecasts at another location, center the map and select U.S. map forecast in Gallatin.

NASA GIBS layers are available in the 2D map selector. VIIRS and Aqua show the previous UTC day. GOES shows a frame requested about two hours behind the clock, updated in ten-minute steps. Gaps are possible. Return to Night, Streets or US aerial for close detail. Tide data, other coastal products and map-center forecasts load on demand. Observations may be delayed, preliminary or unavailable.

A weather pin can be a polygon reference, first matching NWS zone or county reference point. See the full list of affected areas in the details. NASA storm trails connect reported observations, not forecasts. Wildland fire timestamps use the latest incident record update. Live priority values only control the Omniscope display. Use official services for emergency alerts. Do not rely on the map for navigation or medical decisions.

The new products use direct public agency endpoints without embedded keys. Source controls and saved events stay in browser storage. Exports include the integration code and reference points. Live downloads require internet access. See assets/credits.txt and feeds.js for provenance.

Intelligence

The Intelligence tab opens the data catalog. Choose All original categories or a named collection. Search across report text and source fields, export the results as JSON or map the matching records with coordinates. Results returns to your filtered list. Exit returns to the previous live or archive mode. A layer map includes all report dates. Overlapping markers can share a dot at small scales. Click any individual record to inspect its original fields.

U.S. transportation inventories cover all states collectively. Use the state filter and search, open any result for its source fields or export the full selection. The records reflect their source editions. Some sites are closed, private or outside the 50 states. Records without usable coordinates remain searchable.

The public safety section separates active public bulletins, agency releases, links and delayed FEMA historical records. Check the issuing agency before taking action. Provider errors and cached results appear in Snapshot source checks. Road conditions by state links to the FHWA directories.

The website loads split data files from data/ and national inventories from data/us/. Serve over HTTP or HTTPS with the complete folder tree. For local installation see README.md in the release. National inventories can load on demand from the existing public Omniscope site.

Points mode samples records at global scale. Counts cover records in the selected window, including records beyond the visible hemisphere. The satellite count is the size of the element catalog. Source reports, warnings and severity are as supplied, not independently verified. Country fields can indicate registry rather than position. Highlights alternate categories and prioritize severity within each. Activity bars use a logarithmic scale. Saved items and preferences stay in this browser. See assets/credits.txt for attributions.

Detailed maps, boundaries and radar

Zoom in on the globe to enter a tiled 2D map. Scroll over a location, double-click, pinch or use the zoom buttons. Search by city, state, county or latitude and longitude. The Boundaries panel includes shortcuts to the United States, Sumner County and Gallatin. Return to 3D Globe for an overview. Reset returns to the initial globe.

Night and Streets use the Esri World Street Map service through zoom 19. US aerial uses USGS imagery over the United States, with detail varying by location. It uses street tiles at wider scales. Aerial tiles stop at level 17 and are magnified past that point. Street and aerial requests go directly to the map provider. The included boundaries are generalized 2025 Census outlines for reference and are not parcel or survey data. State, county and place layers appear at progressively closer scales. Basemaps may contain additional labels or boundaries.

Outside History, weather radar runs independently of the event clock and checks for updates every five minutes when visible. U.S. radar displays Iowa Environmental Mesonet NEXRAD observations. Choose 2, 6, 24 or 72 hours, sampled every 5, 10, 30 or 60 minutes respectively. Forecast displays simulated reflectivity at 15-minute intervals from the NOAA HRRR model over the contiguous U.S. Full run ends at model hour 18. Totals shows MRMS estimates for rolling 1, 24, 48 or 72 hour periods with hourly steps. Global uses RainViewer history where available.

Select the radar timestamp to change opacity or playback speed and retry missing tiles. Gray or blank areas may indicate missing data. Returning to 3D turns off radar. Forecasts and estimates have uncertainty. Verify severe weather directly with the National Weather Service.

UTC displays include Central Time in Gallatin, Tennessee via America/Chicago. The UTC and local clocks use 24-hour time. CST and CDT automatically follow the selected timestamp. The original source records and exports retain their original values.

Detailed background tiles and radar require internet access. The ZIP includes no cached third-party tiles. Keep attribution visible. Review the provider terms before public or commercial use. The RainViewer API is for personal and educational use. See assets/credits.txt.

7.2: Cameras/Radio page — Camera/Radio toggle at top. Radio: Radio Browser search (70,826 stations), featured BBC/KEXP/WNYC/SWR3/SomaFM/NOAA play in-page; Broadcastify/LiveATC/OpenMHz/KiwiSDR/WebSDR link out per their terms.
