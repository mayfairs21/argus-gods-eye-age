# Omniscope 8.1.0 | National Waterways & Energy Atlas

## Windows startup

Extract the entire ZIP into a new folder. Double-click **Start-Omniscope.cmd** with Python 3.9 or newer installed. The script runs launch.py, selects an available loopback port and opens the globe in your default browser. Keep the console open. Press Ctrl+C to stop. The Python launcher uses only the standard library. Do not open index.html as a file.

The supplied 8.0.0 archive contained the deployed website only. This release restores the requested launcher and supplies an independent companion for Muse. Keep existing Muse jobs, settings and archive storage. No production settings have been changed.

## Using the map

- Use **Find a layer** to look up Waterways or Energy. The two groups follow Infrastructure. Click the map key for colors, source links, zoom thresholds and snapshot health. The global search box also opens both directories.
- Auto streets switches from the overview to street tiles at zoom 12. Night and Streets also support named roads. At deep zoom the viewer enlarges the last reliable native tiles and draws additional U.S. Census road labels. Sumner County includes 4,348 named TIGER segments for use without tiles. Other areas depend on provider coverage and connectivity. Specialty imagery remains selectable. UI text sizes were reduced one CSS pixel in shared application styles, retaining an 8 px floor and unmodified vendor styles.
- **Waterways & Hydrology** shows generalized rivers and lakes at national scale. Zoom to 10 for larger 3DHP features, 12 for named reaches and 14 for fine detail. Click a feature to inspect its source, flow and HUC12 connections. Use the nearby gauge list as context only. Observations, forecast stages, assessment cycles and regulatory flood polygons have different meanings. A blank result is not evidence of safety.
- Type a partial name for the bundled directory. **Search USGS** requests an exact official name and all matching reaches. Large rivers may take time. For a watershed, select a connected HUC to continue tracing. Public requests reveal the search term, selected coordinates or map extent to providers.
- **Energy & Power** groups plant filters, balancing authorities and outages. Filter by state, unit status and fuel. MW is existing nameplate capacity. Historical net production in MWh is charted by month with a table. Hover over bars for exact values. A blank value is unavailable. No plant failure, electrical dependency or service territory is inferred from proximity. Individual generator status and year fields are in each plant profile.
- Select **County outage areas** at zoom 5 or closer. Open County outage history for missing FIPS, older dates and replay. Reports are whole-county observations. Missing reports do not imply restoration. The shipped history includes two dated Omniscope scans. No historical EAGLE-I files are included.
- **Area report** accepts counties, drawn areas and GeoJSON. Energy and station matching runs automatically on real study areas. Select **Measure public water & flood layers** to query the nine public layers, then wait for completion before exporting JSON or printing. A neighborhood is a practical starting size. An extensive area can take substantial time and browser memory. The geometry calculation is preliminary screening. The area of mapped flood hazard is not a predicted inundation extent. The exercise mode stays separate.

See SOURCE-MANIFEST.md, VALIDATION.md and muse/SETUP.md for data coverage, limitations and hosting. Earlier module notes in README.txt are historical.
