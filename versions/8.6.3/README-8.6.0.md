# Omniscope 8.6.0

Built from the mainline Omniscope 8.1.2 release on December 31, 2026.

## Start on Windows

Extract the full ZIP into a new folder, then double-click **Start-Omniscope.cmd** with Python 3.9 or newer installed. Keep the console open while using the app. Opening the HTML directly skips the local data server.

For an existing mainline 8.1.2 installation, stop the server and extract the patch into the folder containing Start-Omniscope.cmd. Allow matching files to be replaced. Delete the obsolete data/coverage-airports.json file if present. The patch removes all references to that file from the catalog and manifest. Restart and refresh the browser. The patch needs the original 8.1.2 assets and datasets.

## Changes

- Camera controls lead directly into Visualization and the layer finder. Intelligence in the top bar includes Data streams and Analysis.
- The map starts with all data layers off. Report highlights, latest reports, and the timeline remain available. Time, area, and severity filters still apply. Map switches control what is drawn.
- Infrastructure includes power, internet and phone outages, and Satellites & Footprints. River gauges in Waterways & Hydrology combines the nationwide station inventory with the former live water observations and marine alerts. The existing USGS live measurement feeds cover Tennessee. Gauge observations remains available separately for the larger atlas snapshot.
- Airport Weather has been removed. The Gallatin panel uses the NWS point forecast.
- Street tiles now reach zoom 19 where mapped. Globe, 2D, Area Report, Recovery, Planning and Pulse use online OpenStreetMap at close range. At zoom 17 and above the standard map views switch from imagery to streets. Imagery comparison retains its selected scenes. Tiles require connectivity and are requested only for the viewport. Coverage depends on the contributor data and service availability.

## Natural disasters → Hurricane

Switch on Hurricane to see current NOAA positions, forecast points and tracks, cones, the advisory wind field, past tracks, coastal watches and warnings, and 2-day and 7-day development outlooks. Select a point for details, official links and nearby cameras. Storm products opens the product list and can focus the map. Choose one additional NOAA product, then View map for a 2D overlay. Products include past positions, wind swaths and radii, wind arrival times, inundation, tidal masks, wind probabilities and peak surge. Use the NOAA legend to interpret colors.

This is current guidance for the Atlantic and eastern and central North Pacific. It is independent of the report timeline and hidden in historical replay. While enabled, the app checks about every 10 minutes when visible. The check time is distinct from the advisory issue time. Empty and unavailable feeds have separate statuses. An empty overlay can indicate missing product coverage or an unsupported scale. Consult official warnings before making safety decisions. Hazards can extend well beyond the forecast cone.

- https://www.nhc.noaa.gov/CurrentStorms.json
- https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather_summary/MapServer
- https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_PeakStormSurge/MapServer
- https://www.nhc.noaa.gov/
- https://www.openstreetmap.org/copyright
- https://operations.osmfoundation.org/policies/tiles/

## Hosting

Merge the patch into a complete mainline staging tree before publishing. Keep existing private configuration and scheduled jobs. The optional Muse atlas refresh now includes muse/hurricane.py and writes atlas/hurricane.json. The web client tries NOAA directly and can use this snapshot for failed core requests for up to 45 minutes. The desktop launcher uses a fixed list of NOAA sources. Supplemental map images load directly from NOAA. Exclude the retired METAR product from any independent collectors that regenerate the coverage catalog. For heavier public traffic configure a suitable street tile provider in cartography.js, recovery-map.js and desk.js.

## Release checks

Local checks covered syntax, startup state and grouping, report visibility, river gauge switching, street tile coordinates, archive integrity, and simulated empty, active and unavailable NOAA responses. No test storm data is shipped. Full visual rendering and active-storm delivery from the live network were not verified.
