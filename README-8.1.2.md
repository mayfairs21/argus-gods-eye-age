# Omniscope 8.1.2

## Install

- Full ZIP — extract into a new folder, then double-click Start-Omniscope.cmd on Windows with Python 3.9 or later. Keep the console open. Opening the HTML directly limits data access.
- Patch ZIP — stop 8.1.1, extract over the existing 8.1.1 root, allow replacement of matching files, then restart. The patch leaves the data, atlas and Muse folders intact. It requires the existing installation.
- Cloudflare and Muse — merge the patch into the complete 8.1.1 site before redeploying, or use the full site. Keep your existing data routes and jobs. Never deploy the patch by itself. Refresh the browser using Ctrl+F5. Both built-in exports now include the camera scripts, comparison CSV and fallback assets.

## Cameras and Intel feed

Open Layers. Cameras is pinned above the scrolling groups. Turn it on to show pink dots on the globe or map. Browse opens the camera catalog. The US webcam directory remains in Transportation. History replay hides the current camera switch. Exit replay to restore it.

Open a mapped event to see the closest camera links even when the switch is off. Next camera cycles through the shortlist when there is more than one view. Show on map enables the layer outside history. Camera operators control uptime and embedding. If an image fails, try Next camera or Open source. No imagery is stored in this package.

The intelligence panel initially shows a dated sample of up to 1,862 reports from the 30 December 2026 snapshot while the full archive and live feeds load independently. Highlights and Latest apply time windows and layer filters. When starting in Live, the app switches to current reports when a map source supplies an eligible observation from the last 24 hours. Choosing Archive manually keeps it selected. Retry live requests a refresh subject to the existing source cooldown. The status control shows module and live source health.

If the camera snapshot is slow or missing, the packaged backup supplies the 8.1.1 inventory including 234 supplemental stations. A successful primary load replaces that fallback. The USGS public metadata refresh can change totals. The dated fallback files remain fixed across Muse updates. Replace them in a future release to change the backup date.
