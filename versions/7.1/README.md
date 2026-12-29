# Omniscope 7.1

Open **Area report** to draw or import a boundary and build a dossier. See [AREA.md](AREA.md) for instructions, assumptions and upgrade notes.

Extract the complete ZIP. On Windows open **Start-Omniscope.cmd** with Python 3.10 or later installed. On macOS or Linux run `python3 launch.py`. Keep the launcher window open. No production site or scheduled task has been changed.

## Planning in 7.0

Open **Planning** in the top navigation or **Engineering & business** under Map layers. Choose **Exercise** for the fictional Gallatin walkthrough or **Public + local** to use dated public records and your own files.

- **Civil engineering** includes a condition atlas, site feasibility screening, runoff traces and catchments, a capital budget comparison and historical land-use change.
- **Business development** compares locations, maps county demand pressure, tracks project phases and permits, profiles risks and models demand scenarios.

Start with [PLANNING.md](PLANNING.md) for instructions, data coverage, scoring assumptions, file formats and upgrade notes. The included records cover selected areas. Additional public layers need a network connection. Engineering and financial decisions require independent review.

## Disaster recovery in 6.9

Select **Recovery** in the top navigation or **Disaster recovery** in Map layers. Choose **Exercise** for an offline walkthrough of all five tools near Gallatin. The exercise uses fictional sites, observations, imagery and counts. Choose **Archive** for actual dated reports, or **Current desk** to add local field files and request online layers. Start in Sumner County, TN, or type a US county name or five-digit FIPS code.

See [RECOVERY.md](RECOVERY.md) for the workflow, data format, analysis limits and VM upgrade. The packaged history ends December 28, 2026. No local agency feed credentials or live deployment are included. Read the timestamps before interpreting a report. The scenario calculator uses adjustable assumptions. It has no validated predictive accuracy.

## Carried forward from 6.8

Open **Map layers → Infrastructure → Data centers**. Green circles mean Functioning, amber squares mean Under Construction and purple diamonds mean Proposed. Select a cluster to browse all its records. The ring shows the status mix. Turn off **Include inferred operation** to require a reported status with the default three groups. Optional hollow markers indicate Unverified records.

Open **Intelligence → Infrastructure & utilities → Data centers** for the full directory. Search by name, place, owner or operator. Try **Sumner County**. The county describes the US reference point and can be approximate. Use **Map results** to limit the overlay to matching records. Use **Clear results filter** in the sidebar to restore the initial selection.

Map groups have switches, counts and a search box. Both the sidebar and Intelligence group outages, infrastructure, weather and water, natural disasters, military and tensions, public safety and other subjects. History hides present-day overlays.

**Military & tensions** keeps structured incident points or explicit documented event locations. A single supported event phrase in a headline or article URL may supply an approximate city, regional or country center. A news coordinate alone cannot place a military event. Ambiguous reports stay searchable in Intelligence with their original source information. Inferred centers can be wrong. Check the linked article. Regional Foresight excludes inferred areas and unverified military news coordinates. The bundled simulation was regenerated under this rule.

### Facility coverage and updates

The bundled inventory contains 22,988 listings including separate phases and possible duplicates. Worldwide coverage is incomplete. Only explicit owners appear as owners. An operator or listed organization may have a different role.

| Selection | Mapped records | Interpretation |
| --- | ---: | --- |
| Functioning | 4,662 | 1,663 reported operating or partially operating, plus 2,999 inferred from networks listed in the archive |
| Under Construction | 376 | Includes site work and commissioning |
| Proposed | 1,113 | Includes announcements, plans and permits |
| Unverified, initially hidden | 6,912 | No reliable stage, including some completed structures without evidence of operation |

Another 9,925 records are directory only. Operating status does not measure current uptime. An address or project locator may stand for an entire campus. City-only matches use named places from the bundled gazetteers and indicate the general area. Explicitly canceled or paused records are excluded.

The facility data is a snapshot independent of the 15-minute event refresh. Rebuilding the public portion requires Python 3.10+, Node 18+ and network access. Run `python tools/facilities.py` from the release root to reproduce the pinned sources. For a later release supply an Atlas release directory with `--release` and a Global Data Center Map commit with `--revision`. Update credit dates, review source terms and stage mappings, and test before deploying the entire assets/facilities folder. Run `node tools/test-68.cjs` to check facility records and military location handling.

- [Data Center Atlas](https://kiankyars.github.io/datacenter-atlas/) by Kian Kyars, 9 December 2026. Adapted fields, status groups and cross-listings. Atlas material is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Third-party terms apply. Includes © OpenStreetMap contributors and Overture Maps Foundation and Meta material. See the [notices](site/assets/facilities/Atlas-attribution.txt), [terms](site/assets/facilities/Atlas-terms.txt) and [CDLA](site/assets/facilities/CDLA.txt).
- [Data centers © Ringmast4r — Global-Data-Center-Map](https://github.com/Ringmast4r/Global-Data-Center-Map), 11 December 2026 snapshot. Adapted with additional city matching. Keep the [license](site/assets/facilities/Global-map-license.txt) and visible attribution with the data.
- Omniscope archive, U.S. Census boundaries and SimpleMaps city data. See [asset credits](site/assets/credits.txt).

## Features carried forward from 6.7

- **Foresight → Future Timeline → Counties** opens the selected state. Choose **Sumner County, TN** for a shortcut. Select a county on the heatmap, in the list or from the menu. Compare 1, 6, 24 and 72 hours for flood and road-impact reports. County mode also works in Emerging Events Radar and Forecast Scorecard.
- The bundled December 28 simulation covers 3,222 selectable counties and equivalents. It provides experimental report estimates for 1,790. Gray areas have insufficient history. A county’s sample size and the comparison with statewide results appear in its panel. Read FORESIGHT.md for scoring, limits and the optional county crime import.
- **Intelligence** has wrapping titles and variable-height tiles. Choose a report to inspect its source, relevant measurements, time window, caveats and original fields. Use Copy report or Download TXT. Satellite heat, incident reports and mapped fire perimeters have different meanings. A crime label can be an automated classification of news coverage.
- Zoom in to pass from globe to map. Zoom back out to return to the globe without resetting the geographic center. Wheel, trackpad, pinch, keyboard and toolbar controls share this behavior.
- The supplied eye logo is used in the header, loader and favicon. Browser preferences and bookmarks fall back to the earlier keys on the same origin. Existing VM paths, integration identifiers, deployment targets and database variables remain compatible.

## Updating an existing installation

Back up the private state databases first. Keep current production data, history, Foresight ledger and configuration. Update the interface, assets and tools together. Run the existing forecast cycle with the upgraded tools before publishing the refreshed site. The new county file and forecast index must be from the same issue. Use the packaged snapshot for testing only. Keep private databases, tools and credentials outside the static site.

## Earlier features

See [Guide-6.6.md](Guide-6.6.md) for the crime pilot, service monitoring, bulletin locations and VM upgrade.

## From 6.5

1. Open **Intelligence**. Choose international military actions and tensions, crime, protests and civil unrest, or needs review. Each has an archive view, saved map sources and the latest GDELT request. The options in the globe sidebar let you toggle each collection independently. Details show the classification reason and original source fields.
2. Open **Foresight → Learning**. Choose Road disruption or Flooding, a region and a forecast horizon. Check data readiness, observed results and model changes. The baseline remains active until the system has enough prospective evidence.
3. Read **Guide-6.5.md** for the upgrade procedure, classification boundaries and test results. Keep the supplied folders together. The VM classifier and browser use the same rules file.

## Start with Foresight

- **Foresight** opens the Future Timeline. Select a state, a window and a forecast type. The radar looks for signals before a matching report. Global Risk Index covers nine domains. Scenario Explorer tests assumptions. Forecast Scorecard keeps historical replay and prospective results separate.

The bundled Foresight issue is an **archived simulation**. For a one-time update use Update-History.cmd. For repeated 15-minute updates run Run-Foresight.cmd separately while the launcher stays open. The local cycle requests public history feeds. Fresh global inputs require the existing Omniscope data pipeline. Read FORESIGHT.md for the test results, VM integration and coverage limits. Never use experimental estimates for safety decisions.

## Start on Windows

1. Extract the entire ZIP. Keep the folder structure intact.
2. Install Python 3.10 or later if needed. No pip packages are required to run Omniscope.
3. Double-click **Start-Omniscope.cmd**. Keep the terminal open. Chrome or Edge with hardware acceleration is recommended.
4. If the browser does not open automatically, use the loopback URL printed in the terminal. Close the terminal or press Ctrl+C to stop.

On macOS or Linux, run `python3 launch.py` from the extracted folder. To use a different browser, add `--no-browser` and open the printed URL. Use the server rather than opening index.html directly. The launcher serves only site/ on this computer. It retrieves the named public feeds in feeds.js using standard Python HTTPS requests. Failed local requests fall back to direct browser retrieval.

## First tour
 
Start with **Analysis** next to History in the left panel. Open a connected group and choose **Replay**. Try **Watch areas** to draw a boundary or save a radius around Gallatin or Dexter. See ANALYSIS.md for examples, thresholds, coverage limits and verification.

Open **History** to replay the additional 42,042 dated observations, compare periods and export matches. See HISTORY.md for sources and the 15-minute VM integration hook.

- Select **Archive** to explore the included December 28 snapshot. Its records span multiple dates. Allow time for the catalog to finish loading. Try **7D** or **Intelligence** for broader coverage.
- Switch between **Clusters**, **Points** and **Density**. Select a numbered cluster to inspect the underlying reports. Use **Zoom to area** for a closer look.
- Switch on **Wind field** for NOAA model winds. Timestamp and model height appear in the layer panel. Switch it off to rotate Earth automatically. Drag or zoom to pause rotation.
- Click **Solar** to cycle through lighting options. Press **F** to hide the side panels. The globe uses a WebGL 2 shader. The fallback uses the original Canvas renderer and has no solar lighting. To force fallback, append `?canvas` to the launch URL.
- Open **2D Map** and **Vector atlas** to view Natural Earth geometry with MapLibre GL JS. Choose **Density** for a deck.gl heatmap. Switch to **Streets** for detailed roads. Search Gallatin or Sumner County using the magnifier.
- Open **WebGL 2 · Status** or **Canvas · Status** below the globe to inspect snapshot health and retry modules. **Live feeds → Sources** lists each public provider's state and retrieval times. Live reports are separate from the archive. Source availability and update delays vary.
- Read site/README.txt for radar, controls and data interpretation. Use official sources for emergency information.

## What ships

The site includes JavaScript, CSS, vendored libraries, artwork, references and a public Omniscope snapshot obtained from the site named in the original source. The Drive ZIP lacked site/data. The shipped snapshot loaded 174,189 catalog records, 56,117 camera locations and 1,366 distinct orbital elements during testing. Location counts do not imply working camera streams. Each split archive was verified against its published SHA-256. Duplicate stream payloads were omitted because this snapshot already incorporates them in events-recent. The settings file starts with an empty custom area list. Built-in location shortcuts are retained.

The snapshot includes supplemental layers and dated news. These are static until a new data folder is supplied. Aircraft, vessels and satellite elements are archived. Orbital positions are estimates and become less reliable as elements age. The history recorder is separate from the live website. No deployment service is included. The wind layer uses NOAA GFS analysis for 06:00 UTC on December 28, 2026. To replace it separately, install the optional Python eccodes package and run `python tools/wind.py YYYYMMDD HH` with an available NOAA cycle (00, 06, 12 or 18). Reload the page after updating.

The six large U.S. transportation inventories are fetched on demand from the existing public Omniscope origin when absent locally. Radar, street and aerial tiles, live providers, camera streams and these remote inventories require network access. No inventory is silently substituted when its integrity check fails. The catalog can use substantial browser memory, particularly when all layers are enabled. Limit layers on mobile devices.

## Deployment and integration

Serve the contents of **site/** as static files, preserving names and directories. Only that folder belongs on a static host. The local Python feed relay runs only with the launcher. Static deployments use direct agency requests, which may be restricted by individual providers. The 2D vector atlas and globe textures are bundled locally.

The **integration/** folder preserves the original VM build scripts, including an updated news URL deduplicator. They are reference material for the existing Omniscope installation. They depend on external collectors, private VM paths, national inventory files and deployment helpers absent from the Drive ZIP. The legacy refresh.sh can deploy to existing Cloudflare projects. Do not use it to start this release. No deployment was performed. To bring in a complete fresh snapshot from your own pipeline, replace site/data as a coherent unit after backing it up. Keep the existing manifest and byte-block formats.

Third-party notices are in site/assets/credits.txt and site/vendor/. Check data and imagery redistribution terms before publishing.
