# Area Intelligence Report · Omniscope 7.1

Launch the full site and select **Area report**. From the globe the initial study is Sumner County, TN. From a zoomed flat map, start drawing at the current view. **Use county** selects the entire county. The search box also takes latitude, longitude. Click **Draw area**, mark both sides of a corridor or the perimeter of a property and click **Finish report**. Drag to pan, scroll to zoom, Backspace to undo and Escape to cancel. Existing watch areas, selected Recovery footprints and Planning site buffers can open in Area report.

Select Industrial site, Disaster recovery or Highway corridor for different priority checks. **Try exercise** uses isolated, fictional Gallatin-area records. Change the report name above the dossier. Export GeoJSON to reopen a boundary, JSON to retain the evidence and calculations, or use Print / PDF to expand records for printing. Opening JSON recomputes the boundary with the current data. Files can contain private field records.

## Evidence and limitations

The report combines dated selected public records, published field files and saved local Planning and Recovery records on this origin. Reload after changes. Optional online queries send a bounding rectangle to providers and may fail or require smaller boundaries. Online basemaps reveal the view. New selections clear online results. Coverage varies by location. Layer requests open in other tools are not shared automatically. See PLANNING.md, RECOVERY.md and FORESIGHT.md for file formats and models.

Points on edges and touching lines count. Polygon overlap requires shared area. County shapes are simplified. GeoJSON accepts one Polygon or MultiPolygon in longitude, latitude order within ±85° and under 180° longitude span without a date line crossing. Measurements are approximate. Population assumes uniform density within covered polygons. Land change uses the earliest and latest intersecting surveys and only shared coverage. Listings, reports and infrastructure records can overlap or duplicate assets. County context, including unlocated projects, is separate. County forecasts model report occurrence. Bundled simulations are historical. Unknowns require independent verification before safety, construction or investment decisions.

## Deployment

Keep current production datasets, private state and local configuration. Publish the updated static interface alongside existing data, including all area files. No new backend or credentials are required. Run node tools/test-71.cjs for offline checks using the bundled snapshot and a simulated DOM. Live providers and browser printing require separate verification.
