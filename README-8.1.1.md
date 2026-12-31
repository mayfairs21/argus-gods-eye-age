# Omniscope 8.1.1 | Cameras near events

Extract the full archive into a new folder and double-click Start-Omniscope.cmd with Python 3.9 or newer. Keep the console open. For hosted installations deploy the updated root files together. The existing 8.1.0 atlas instructions still apply.

## Find a view

Hover over a located event for a short camera preview. Select a report on the map or globe for up to five image sources within 50 straight-line miles. If none qualify, the report offers up to three farther options within 150 miles. Select a camera for its image and source. Back returns to the event. Search farther opens the existing distance-sorted catalog. The camera layer can remain off.

Distances use the marker or approximate area reference, including county bounding-box centers in outage history. They do not establish line of sight or an incident address. Images can be old, offline or pointed away. Historical reports link to present-day camera sources. Unlocated reports have no distance ranking.

## Camera inventory

Transportation → US webcam directory is also available in Cameras. Search by name, state or operator, then filter by type or comparison status. The source guide lists 178 additional research resources. Download comparison exports camera-audit.csv with every input row.

The December 30, 2026 discovery snapshot has 2,966 distinct source keys. Of these, 930 USGS identifiers matched 8.1.0. All 57,519 existing records are preserved. The application merges 234 geolocated additions into the camera layer at load, bringing the offline inventory to 57,753. Of those additions, 214 have a reported observation and a configured snapshot URL. The other 20 show station links until observation data arrives. The remaining 26 USGS records await location confirmation. All 260 can be found through the directory.

The app checks https://api.waterdata.usgs.gov/nims/v0/cameras on camera inventory load. It uses the local launcher proxy or a direct hosted request and falls back to the packaged snapshot on network failure. Only explicitly public USGS records matching catalog IDs can join the overlay. Snapshot images are requested from USGS on demand. The original data blocks and collector health remain unchanged so normal Muse snapshot replacements can continue.

The remaining 1,776 directory records include 782 listings, 310 networks and 684 place collections. They link to publishers. Provider IDs and URLs identify entries, not necessarily unique devices. Name and locality alone cannot resolve syndicated views. No stream playback or reuse permission is implied. The audit records build-time matches. Online availability can change.
