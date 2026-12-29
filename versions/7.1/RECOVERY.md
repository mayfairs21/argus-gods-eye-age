# Omniscope 6.9 | Disaster recovery

Start Omniscope as described in README.md. Choose **Recovery** in the top bar, the mobile menu, or **Disaster recovery** in the map sidebar. The workspace uses its own map. Use **Globe** to leave.

## First five minutes

1. **Archive** opens on Sumner County, TN. Select a flash-flood report. Change its screening radius and inspect community centers. Zoom out or choose the storm track menu for the archived cyclone. Select **Clear** to remove the screening boundary. The home button centers the county.
2. Choose **Exercise**. A fictional flood near Gallatin touches simulated roads and buildings. Expand the population breakdown. In this exercise you should see about 1,141 estimated residents, 70 buildings and 15 road features. These numbers have no real-world meaning.
3. In **Restoration**, compare the four services. Move the seven-day slider several hours back and then return to Latest. Open each service's observations for source and time. **Cascading risk** uses the same selected time.
4. Open **Assistance**. Filter by facility type, click a pin or select a directory row. The S, C, D and A markers stand for shelter, cooling center, distribution site and public assistance. Gray crosses indicate sites explicitly marked Closed. Check current availability independently.
5. Open **Compare**, fit images, move the slider, and choose **Scan view**. Change the sensitivity or flag a candidate. An exclamation mark identifies an inspection request. **Export** downloads a situation JSON with coordinates, exposure results, service evidence and scenario values. Switch back to Archive or Current desk to exit training.

## Working with actual reports

**Archive** shows 30 days of dated Omniscope observations through the History publication time. The supplied issue ends on December 28, 2026 and has one power snapshot. NWS flood bulletins can be expired. The first screen includes storm reports and bulletin areas. Neither is a measured flood boundary. Storm tracks connect sequential NASA EONET fixes and skip jumps across the antimeridian.

**Current desk** combines those dated inputs with an optional published agency file, browser records and on-demand requests. A current clock does not guarantee a current observation. Request data again to refresh an online source. Reload after the VM publishes a new archive. Choose the county for service analysis explicitly. Moving the map does not reassign the service history to another county.

- **NOAA flood** queries experimental modeled inundation for the map view. Check the model time and coverage at the source. The displayed retrieval time describes the request. Model gaps and zero results cannot establish safe conditions.
- **Census tracts** loads intersecting 2020 Census polygons with resident counts. **Buildings + roads** queries OpenStreetMap ways via Overpass for a neighborhood. Zoom in to roughly 4 km across. Zoom in further if the request fails. Only closed building ways and selected road classes are included. Neither an OSM way nor a Census place center guarantees a complete inventory.
- **FEMA shelters** and **FEMA centers** query US open shelter and disaster recovery center listings. Choose Fit all resources to browse beyond the current map. Check each location with its provider. Add cooling centers and distribution points through **Add site on map**, the field file or Import. A local site timestamp records entry time.
- Requests go directly from the browser to the providers named in site/assets/credits.txt. Network access, CORS, rate limits, changing schemas and service availability can affect results. These queries disclose the requested geographic area to the provider. An ArcGIS count mismatch rejects the response. Each successful request replaces that source's previous set. Errors retain the earlier timestamped set. Query results live only in this page session.
- A regional IODA disruption and a storm narrative mentioning roads appear as context when matched. They do not establish county service state. The automatic county power history requires the existing MassOutage-compatible input. The other service rows use local reports. No water or telecom customer dataset is bundled.

## Analysis boundaries

The green outline marks the selected screen. Click a hazard in the list or use Assess area from its popup. Tracks and point reports have an adjustable distance buffer. Flood polygons in view can be combined. Orange marks identify intersecting assets. Display switches do not change the analytical inputs. Use one inventory per area to avoid counting the same building or road more than once. Counts represent whole intersecting features, including boundary touches. They do not measure destroyed structures or blocked road length.

Population is the sum of each area's population multiplied by the fraction of its area intersected. The estimate assumes uniform density. The interface reports spatial coverage and withholds the total for overlapping population inputs greater than one square meter. Population inputs and footprints can refer to different years. Community labels use US Census place reference points and the bundled world city gazetteer. A settlement can be partly affected even if its center lies outside the boundary.

**Restoration** evaluates the newest report at or before the chosen hour. Reports older than six hours become stale. A skipped county in a later power scan is unknown. Zero observed customers out is a normal reading. Only an explicit restored report with confirmation establishes recovery. Equal-time disagreement is a conflict. Inspect the original observations to resolve it. The six-hour limit is an application default, independent of the VM refresh rate.

**Cascading risk** estimates whether any currently disrupted service could still be affected in 24 hours. A scenario assumes a baseline persistence of 25% per service and a 15% loss of recovery chance per additional affected service. These editable values are illustrative. For n disrupted services and inputs b and d, the model uses p = 1 − (1 − b)(1 − d)^(n − 1) and 1 − (1 − p)^n for at least one persistence. It assumes conditional independence after adjusting for dependency. Unknown services are excluded. It cannot infer actual dependency links or distinguish unrelated disruptions.

A separate local comparison looks at the same reported disrupted service set in once-daily snapshots 2–30 days earlier. An outcome is positive if any matching service is reported affected 24 hours later. A negative requires normal or confirmed restored reports for all of them. Other outcomes remain unknown. At least 10 known outcomes and 80% coverage are required to show a frequency. Multiple daily windows can belong to one event. This comparison cannot distinguish continuous outages from reoccurrence. No scenario estimate has been calibrated for emergency decisions.

**Compare** uses NASA GIBS VIIRS true-color imagery at regional scale. Change the two dates to bracket the incident. Daily coverage may be obscured or absent. Zooming past level 9 enlarges existing satellite pixels. For site-level work, open Current desk, frame the exact bounds on the map and load two aligned, north-up Web Mercator PNG, JPEG or WebP images with matching dimensions. The map bounds at loading define their footprint. Check alignment before using the result. The tool does not read GeoTIFF coordinates or align images automatically. A 12 × 8 grid measures mean absolute RGB change in 480 × 320 samples. Cells need 90% opaque coverage. Clouds, sensor differences, illumination, black fill, vegetation and misregistration can trigger flags. Use manual inspection. Imagery stays in memory and is excluded from exports.

## Agency data and local storage

Choose **Current desk → Restoration → Log report** for individual entries. **Import** reads a GeoJSON FeatureCollection with an optional reports array. Importing a file adds records to this browser's origin. Use **Export → Download local field GeoJSON** for a transferable backup. Identical serialized records are ignored on reimport. The larger situation export is for review and cannot be reimported as field evidence. Use the help dialog to clear local records after backing up. No browser records are automatically sent to the VM. Keep personal and sensitive information out of public layers.

For ongoing published files, have the existing VM build write the complete public series to site/recovery/field.json before publishing. Retain prior reports in that file to show trends. Empty files use {"type":"FeatureCollection","features":[],"reports":[]}. Use UTF-8 and WGS84 longitude, latitude. Timestamps are UTC epoch seconds or ISO 8601 strings with an explicit zone. Future records remain hidden until due.

| Feature kind | Geometry | Additional fields |
| --- | --- | --- |
| flood, warning | Polygon or MultiPolygon | time |
| track | LineString or MultiLineString | time |
| report, flag | Point | time |
| shelter, cooling, distribution, assistance | Point | time, optional status and note |
| road | LineString or MultiLineString | Optional time |
| building | Polygon or MultiPolygon | Optional time |
| population | Polygon or MultiPolygon | people as a nonnegative number |

Each feature needs properties.kind, name and source. An HTTPS url, note and status are optional. A service report needs county as a five-character US FIPS string, service as Power, Water, Internet or Transportation, time, source and status. Allowed statuses are out, partial, normal, restored and unknown. For restored, confirmed must be the Boolean true. Optional affected and total are numeric counts in consistent units.

The following example uses an unknown status and a fictional source to illustrate the format.

```json
{
  "type": "FeatureCollection",
  "features": [],
  "reports": [
    {
      "county": "47165",
      "service": "Water",
      "time": "2026-12-28T15:00:00Z",
      "source": "Example only",
      "status": "unknown"
    }
  ]
}
```

## Upgrade and verification

Back up the VM state and existing site. Preserve production data, history, Foresight ledgers and configuration. Update the interface, assets, recovery directory and tools together. The existing tools/cycle.py now runs tools/recovery.py after recording history. Pass the staged data directory through integration/record-cycle.sh as before. Publish the whole staged site only after a successful build. Keep private state, scripts and credentials off the static host. The recovery builder reads public history parts and leaves field.json untouched. If the place boundary asset changes, regenerate the derived recovery/places.bin in a fresh staging directory.

To rebuild the recovery view from existing history, run `python tools/recovery.py`. Run `python tools/check.py` and `node tools/test-69.cjs` for archive, schema, spatial, time, scenario, pixel and feed parser checks. Node 18+ is needed only for the tests. Provider tests use controlled responses. The package has not been deployed or tested against your production services.
