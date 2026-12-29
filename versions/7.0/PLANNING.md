# Omniscope 7.0 | Planning

Extract the entire distribution. Start **Start-Omniscope.cmd** on Windows or run `python3 launch.py` on macOS or Linux. Use Python 3.10 or later. Choose **Planning** on the globe or open **planning.html** through the running server. The desktop launcher serves only the site folder.

## Try the ten views

Choose **Exercise**. All observations in this mode are fictional. Its records stay in memory and remain separate from public and local records. Refresh to reset the exercise.

1. In **Condition atlas**, select a crossing. Check the inspection and log a maintenance action. Turn individual map layers on and off.
2. In **Feasibility**, choose **Central parcel**. Review the soil, flood, wetland, grade and road findings. The circle is a search radius around the pin. Imported zones and restrictions can intersect this circle even if the center falls outside.
3. Select **Trace runoff**. Click a different outlet or a review location. Yellow shows the contributing area, cyan shows accumulated flow and the highlighted route follows the slope. Change the rainfall or runoff fraction to compare volumes.
4. In **Capital plan**, change the budget or criterion weights. The four fictional proposals initially compete for $3.5 million. Open a proposal to edit it.
5. In **Change**, compare 2010, 2020 and 2025. Switch between the original land use, changes and the later survey. The change map uses the destination class.
6. Select **Business development**. **Site selection** uses the same candidate pins as Feasibility. Expand criterion scores and try weighting utilities more heavily. The list compares all saved sites. The map focuses on the selected county.
7. In **Opportunity**, click a shaded county. Compare population growth and employer locations per 1,000 people with the demand index. Unshaded counties lack the required profile.
8. In **Pipeline**, choose a project. Update its stage, permit and source. The observation date must be on or after its previous date. A previous observation remains in the timeline. Filter by phase or sector.
9. In **Risk profiles**, inspect how much of each score is supported by observations. Edit a site's ratings to test a different exposure scenario.
10. In **Forecast**, change the horizon and annual demand adjustment. Enter an updated local indicator with its measurement period. Use **Export → Results JSON** to inspect the figures outside Omniscope.

## Work with real records

Switch to **Public + local**. Start in Sumner County, Tennessee (47165), or enter a county name with state or a five-digit county FIPS code. The home control recenters the county. **Fit data** frames the relevant sites, surveys, elevation grid or market comparison. A grid and the land surveys have their own geographic extents. Changing the selected county does not clip them.

| Included data | Coverage and interpretation |
| --- | --- |
| [TDOT inventory](https://mytdot.tn.gov/wp-content/uploads/tdot-docs/tdot/structures/inventory-and-appraisal/sumner.pdf) | 42 selected bridges and culverts from the June 10, 2026 Sumner County inventory. Inspection dates vary. The sample omits other structures. |
| [City of Gallatin](https://www.gallatintn.gov/1722/Developments-in-Gallatin) | 20 selected commercial, industrial and residential listings from the July 22, 2026 update. The date describes the listing. The directory omits map pins where coordinates have not been verified. |
| Existing facility archive | 1,013 geolocated U.S. data center listings classified as proposed or under construction and matched to a county polygon. Location precision varies. A campus can have several phases. Check source dates and terms. |
| [Census QuickFacts](https://www.census.gov/quickfacts/) | 13 Tennessee and 8 Missouri counties centered on the Gallatin and southeast Missouri regions. Each record includes a county source link. References mix census counts, estimates, survey periods and employer statistics. |
| Recovery archive | Dated county flood reports and power scan coverage through the packaged snapshot. A missing power report stays unknown. Several storm reports can refer to one incident. |

The selection of offline records is regional. County boundaries, search and the field format allow work elsewhere in the U.S. The pipeline is a dated directory plus a local project log. Permit histories and changes after the source date require updates or imports. No nationwide permit feed, parcel zoning service or real-time site availability is implied.

Use **Pin a site** on Feasibility, Site selection or Risk profiles. Click the map and verify the suggested county, radius, coordinates and source before saving. Enter known ratings and leave unverified values blank. Choose **Streets** or **US aerial** for context when online. For multiple study areas, save each area's data before replacing a layer.

### Optional online layers

Zoom to the area before loading a layer. Direct browser requests reveal the view or point to the provider. Use local files for sensitive studies. The question mark links to source credits. Coverage, permissions, browser access and service availability vary. The included tests use simulated responses for the remote adapters.

- **Bridges** requests National Bridge Inventory points. **Roads + IRI** requests FHWA HPMS 2024 segments with available traffic, roughness and work years. A mapped segment can lack a measurement. TDOT and national inventory identifiers may differ for the same structure. Review possible duplicates before counting assets.
- **Flood zones** uses FEMA National Flood Hazard Layer polygons. A Zone X polygon also appears on the map. The high-risk flag uses the special hazard field or an A/V zone prefix. **Wetlands** uses the USFWS inventory. Neither layer constitutes a parcel determination.
- **Site soil** requests the USDA Soil Data Access map unit at the selected point. The panel uses the closest loaded soil point inside the radius. **Elevation** samples Mapzen Terrarium tiles into a grid of at most 96 by 96 cells. Zoom in for smaller areas. Image detail and grid spacing can exceed the effective source resolution.
- The four ArcGIS requests check record counts, page in batches of 500 and reject duplicates, incomplete counts and requests above 10,000 records. Zoom to a county for bridges and a neighborhood for roads or polygons. A successful request replaces that online layer, including an empty result. Soil samples accumulate by point. Failures retain the prior layer. Published and local records remain separate.
- **Change → Compare NASA satellite scenes** opens a date-controlled VIIRS swipe. The image dates are in UTC. This is a regional visual check. Cloud, season, illumination, different coverage and resolution can create apparent change. Survey polygons supply the measured transition areas.

## What each result measures

**Infrastructure.** National bridge ratings take priority when reported as G, F or P. Otherwise the lowest available numeric deck, superstructure, substructure or culvert rating determines the band. Scores 7–9 are good, 5–6 fair and 0–4 poor. Check the component fields for incomplete inspections. TDOT inspection dates use U.S. date order. National service dates may use MMYY. Road color reflects only International Roughness Index in inches per mile, with good below 95, fair from 95 through 170 and poor above 170. Missing ratings stay gray. Neither score measures present-day load capacity or safe passage.

**Feasibility.** A 48-sided geodesic buffer tests intersections. The nearest loaded road is measured from the pin up to 5 km away. This is straight-line distance. Confirm legal access, route capacity, parcel geometry, utilities, soil investigations, applicable ordinances and environmental determinations. Absence of a mapped constraint cannot establish clearance.

**Stormwater.** The eight-neighbor algorithm directs each cell to the steepest positive drop per horizontal meter. It counts contributing cells in descending elevation order, including the selected cell. Cell area uses row and column spacing near the grid center. The runoff volume in cubic meters equals contributing square meters × rainfall in meters × runoff fraction. Interior sinks and concentrations are ranked by contributing cells with nearby candidates grouped. Up to eight are shown. Out-of-grid terrain, drains, culverts, infiltration dynamics, time, flow depth and hydraulic capacity are unmodeled. Flats can stop a path. The resulting screen cannot establish a design flood or drainage boundary.

**Capital.** Demand earns 100 times the fraction of maximum listed demand. Cost earns 100 times one minus the fraction of maximum listed cost. Need and resilience use supplied 0–100 values. A weighted average ranks the proposals. The planner accepts affordable projects in descending score order and skips any exceeding the balance. It does not search every funding combination. Results depend on the comparison set.

**Change.** The app intersects all loaded polygons of the two selected years. It rejects same-year overlaps over one square meter and reports hectares within shared coverage. New development and erosion count changes into those exact classes. Erosion needs an independently classified survey. Unmapped land and areas outside the overlap are excluded.

**Site selection.** The county labor participation and household broadband percentages enter directly. Median income reaches 100 points at $120,000. Daily vehicles reach 100 at 30,000. Access falls from 100 at the road to zero at 1 km. Site ratings override proximity and traffic defaults. Zoning and utilities come from your own suitability assessment. A zero weight excludes the criterion. Missing inputs are omitted and the remaining weights renormalized. Compare sites with similar coverage. These thresholds are editable model assumptions in plan-core.js.

**Opportunity.** The spending proxy is population times median household income divided by employer establishments. The index divides by the median proxy among loaded counties in that state, multiplies by 100, then applies three years of compounded recent population growth. Two peers are required. A high index suggests a market worth researching. It cannot establish unmet demand for a particular product. Income, population and employer counts have different units and dates. The proxy is not measured consumer spending.

**Risk.** Higher scores mean higher exposure. The score averages known flood, outage, labor and supply-delay factors. A special flood hazard intersection supplies 100 if the site has no explicit rating. Absence of that flag leaves flood exposure unknown. Labor defaults to 100 minus participation, a weak proxy for workforce availability. Outage and delay ratings require supplied evidence. Historical reports appear separately to avoid converting a single scan into a probability.

**Forecast.** Population compounds at 70% of the 2020–25 annualized growth rate over 5.25 years plus 30% of the 2010–20 rate over ten years. Demand starts at 100 in 2025, scales with population and compounds the selected annual adjustment. For the first two years a separate multiplier adds one tenth of the annual employment change or user indicator, capped at ±2 percentage points. An unavailable signal contributes no adjustment. The low and high scenarios vary the annual demand assumption by ±2 points. These are illustrative scenarios with no measured forecasting accuracy. The range is a sensitivity test. Obtain qualified review before making engineering, safety or investment decisions.

## Field data and backups

Use **Export → Local edits** for a portable backup. **Full data** also includes published records and online layers. **Results JSON** captures a report for the selected county, all candidate sites, the filtered pipeline, parameters, selected runoff trace when available and active survey analysis. Results and exercise files cannot be imported into public data. Local records use browser storage for this origin. Private browsing, a different port, quota limits and clearing site data can affect persistence. Export large files before closing the page. File downloads can contain sensitive site coordinates.

**Import** accepts UTF-8 JSON. Provide one or more of the arrays below. The blank template is `site/planning/field.json`. Each row needs a string `id`, `name` and `source`. Use stable IDs unique within each array. An HTTPS `url` is optional. Use numbers for measurements, null or omission for unknown values, and WGS84 longitude followed by latitude. Supply full rows for updates. Local rows override online rows, which override published records by ID. A local match prompts before replacement. The question mark menu can clear local edits after backup.

| Array | Fields |
| --- | --- |
| assets | Set kind to bridge, road, flood, wetland, zoning, restriction or soil. Supply a GeoJSON geometry object. For points, lon and lat also work. Optional history is an array of objects with date, action and optional source. |
| sites | Five-digit county string, lon, lat and radius in meters greater than zero through 10,000. Optional traffic in vehicles/day. Optional utilities, zoning and access rate suitability from 0–100. The fields floodRisk, outageRisk, laborRisk and delayRisk rate exposure from 0–100. |
| capital | county, cost in USD greater than zero, demand in people served, resilience and need from 0–100. Coordinates optional as a pair. |
| projects | county, category, status and date in YYYY-MM-DD form. Optional permit, notes, lon and lat, and history of dated statuses with source and permit. |
| markets | id is the county FIPS string. Supply p10 and p20 for 2010 and 2020 populations, pop for July 2025, income for household median dollars and firms for 2023 employer establishments. Optional jobs, labor and broadband percentages, permits for 2025, signal for 2022–23 employment percent change, pulse for a newer percent change and indicator for its description. Jobs is a count. Income, participation and broadband use 2020–24 estimates. |
| land | integer year, use and Polygon or MultiPolygon geometry. Recognized display classes include Developed, Open, Erosion and Water. Other consistent names are compared too. |
| grids | bounds as [west,south,east,north] along the outer edges. z is a rectangular array of elevation meters, north row first and west cell first. Use 3–512 rows and columns, evenly spaced in latitude and longitude with no missing values. |

Bridge points accept deck, super, sub, culvert, inspect, built, rehab and condition. Soil points accept group and drain. Road LineString or MultiLineString records accept iri and traffic. Other asset kinds require Polygon or MultiPolygon. Supply a boolean sfha on flood zones when known.

Project categories are Commercial, Industrial, Residential, Mixed and Other. Status values are Announced, Pending, Preliminary, Approved, Permitted, Construction, Complete, Paused and Canceled.

The following example illustrates the format with fictional values. Replace them before importing real work.

```json
{
  "sites": [
    {
      "id": "candidate-001",
      "name": "Example parcel",
      "county": "47165",
      "lon": -86.45,
      "lat": 36.39,
      "radius": 200,
      "utilities": 75,
      "zoning": null,
      "source": "Example only"
    }
  ]
}
```

## Hosting and verification

Back up the current deployment and preserve fresher production data, history, facilities, Foresight and Recovery files. Stage the new site together with its updated shared scripts and the planning directory. Keep existing VM collection schedules. Planning reads its reference files on launch. An operator can publish validated non-sensitive records to `site/planning/field.json`. The entire site folder is public when hosted. Do not publish private field files. Local edits never automatically update other browsers. No deployment or network collection job runs during installation.

Run `node tools/test-70.cjs` with Node 18+ to check calculations, import and edit behavior, sample coverage and simulated service responses. Run `python tools/check.py` to check the bundled archives. The offline tests use a minimal browser model. Verify actual browser access to each online service and check authoritative record dates before operational use. See `site/assets/credits.txt` for service endpoints and data attribution.
