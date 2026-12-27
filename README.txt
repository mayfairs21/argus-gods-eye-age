ARGUS God’s Eye (AGE) | Version 3.1

Drag down to move the image down in 2D and 3D. Turn on Reverse vertical dragging in Display settings for the opposite direction. This preference is saved in the current browser. Horizontal dragging and wheel zoom are unchanged.

Live is the default for new visitors. The Intel feed switches between automatically updated public reports and the original ARGUS archive. The map starts over North America. Pick 7D for a wider view or View all events to search the current collection. Latest-only feeds do not reconstruct past observations. The timeline uses report times within the downloaded set. Archived aircraft, ships, signals, and orbit calculations remain separate from the live feeds.

Open Live feeds for Gallatin, Space weather, Coast, Bulletins and Sources. The Sources panel shows 32 independently fetched products, their polling intervals and local on/off controls. Retrieval time is separate from observation time. A successful response may contain zero results. Failed requests back off automatically. Refreshing stops when the page is hidden. For U.S. forecasts at another location, center the map and select U.S. map forecast in Gallatin.

NASA GIBS layers are available in the 2D map selector. VIIRS and Aqua show the previous UTC day. GOES shows a frame requested about two hours behind the clock, updated in ten-minute steps. Gaps are possible. Return to Night, Streets or US aerial for close detail. Tide data, other coastal products and map-center forecasts load on demand. Observations may be delayed, preliminary or unavailable.

A weather pin can be a polygon reference, first matching NWS zone or county reference point. See the full list of affected areas in the details. NASA storm trails connect reported observations, not forecasts. Wildland fire timestamps use the latest incident record update. Live priority values only control the ARGUS display. Use official services for emergency alerts. Do not rely on the map for navigation or medical decisions.

The new products use direct public agency endpoints without embedded keys. Source controls and saved events stay in browser storage. Exports include the integration code and reference points. Live downloads require internet access. See assets/credits.txt and feeds.js for provenance.

Intelligence and Data layers

The Intelligence tab and Data layers button open the same catalog. Choose All original categories or a named collection. Search across report text and source fields, export the results as JSON or map the matching records with coordinates. Results returns to your filtered list. Exit returns to the previous live or archive mode. A layer map includes all report dates. Overlapping markers can share a dot at small scales. Click any individual record to inspect its original fields.

The December 27, 2026 Drive export lists 69,152 records in its summary and marks both event lists as truncated. The included data supports 45,979 map records across 49 categories. These include 12 additional FAA locations for shared restriction IDs, 56 additional NWS points and 47 Sentinel-2 scene footprints. The Archive coverage table distinguishes source counts from available records. Cameras and the orbit catalog remain separate.

Thirteen additional sources are available on demand. Use Refresh for a new request. A retrieval time describes when AGE checked the provider. Reporting dates and coverage differ by product. The original 32 automatic sources retain their independent controls. No new account keys are embedded. Many services allow free access under their own terms and retain rights to underlying content.

TDOT notices are archived. Closure search includes partial lane, shoulder and road blocks. SmartWay provides the official current view. Nashville call feeds are independent dispatch summaries without exact coordinates. Old Hickory shows forecast inflow, in thousands of cubic feet per second. FCC license records cannot verify service availability. TVA, EPA RadNet and OFAC references are dated snapshots, stored in assets/agency.json. Active British demand uses Elexon. Never compare radiation values in different units directly.

Ship reports are regional, and PortWatch counts are delayed. Shadow fleet labels are unverified collector flags. OFAC vessel joins require an exact IMO and use archived coordinates. Verify current listings with Treasury. FBI public notices reference offices or reported areas. No verified face matches were supplied. No facial recognition is performed. GDELT event coding, community messages and trending links can be inaccurate. Check original sources.

Archive and installation

Serve this folder with a static web server. To preview locally, use python -m http.server 8000 from the extracted folder, then open http://localhost:8000. The page loads JSON over HTTP and will not work as a file:// URL.

For a new Cloudflare Pages preview, use the full ZIP with index.html at the root. Test under a separate project before changing an existing deployment. The bundled archive is read-only. The surrounding backend, API key management and AI services are not included. The UTC clock shows current time. The replay clock uses the later of the streams and stats timestamps.

For an existing ARGUS export process, keep a separate copy of this theme outside the generated pages/ folder. After the original build_pages.py completes, copy the theme files into a staging folder and copy the newly generated pages/data/ into staging/data/. Deploy the staging folder. The original builder recreates pages/ on each run. Avoid placing your only theme copy there. Review the new JSON before sharing any deployment. No scripts in this download change your existing hosting or schedules.

Map points are sampled at global scale. Counts cover records in the selected window, including records beyond the visible hemisphere. The satellite count is the size of the element catalog. Source reports, warnings and severity are as supplied, not independently verified. Country fields can indicate registry rather than position. Highlights alternate categories and prioritize severity within each. Activity bars use a logarithmic scale. Saved items and preferences stay in this browser. See assets/credits.txt for attributions.

Detailed maps, boundaries and radar

Zoom in on the globe to enter a tiled 2D map. Scroll over a location, double-click, pinch or use the zoom buttons. Search by city, state, county or latitude and longitude. The Boundaries panel includes shortcuts to the United States, Sumner County and Gallatin. Return to 3D Globe for an overview. Reset returns to the initial globe.

Night and Streets use worldwide OpenStreetMap tiles through zoom 19. US aerial uses USGS imagery over the United States, with detail varying by location. It uses street tiles at wider scales. Aerial tiles stop at level 17 and are magnified past that point. Street and aerial requests go directly to the map provider. The included boundaries are generalized 2025 Census outlines for reference and are not parcel or survey data. State, county and place layers appear at progressively closer scales. Basemaps may contain additional labels or boundaries.

Weather radar runs independently of the event clock and checks for updates every five minutes when visible. U.S. radar displays Iowa Environmental Mesonet NEXRAD observations. Choose 2, 6, 24 or 72 hours, sampled every 5, 10, 30 or 60 minutes respectively. Forecast displays simulated reflectivity at 15-minute intervals from the NOAA HRRR model over the contiguous U.S. Full run ends at model hour 18. Totals shows MRMS estimates for rolling 1, 24, 48 or 72 hour periods with hourly steps. Global uses RainViewer history where available.

Select the radar timestamp to change opacity or playback speed and retry missing tiles. Gray or blank areas may indicate missing data. Returning to 3D turns off radar. Forecasts and estimates have uncertainty. Verify severe weather directly with the National Weather Service.

UTC displays include Central Time in Gallatin, Tennessee via America/Chicago. The UTC and local clocks use 24-hour time. CST and CDT automatically follow the selected timestamp. The original source records and exports retain their original values.

Detailed background tiles and radar require internet access. The ZIP includes no cached third-party tiles. Keep attribution visible. Review the provider terms before public or commercial use. For a custom compatible XYZ provider, set window.ARGUS_MAP_TILES to its HTTPS base ending in a slash and update attribution. The RainViewer API is for personal and educational use. See assets/credits.txt.
