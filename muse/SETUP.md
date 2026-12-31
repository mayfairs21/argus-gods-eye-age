# Muse refresh and Cloudflare publishing

Use a new staging copy of the release on the existing VM. Keep the original Muse collectors, translation jobs, schedules, history and secrets outside the public directory. Sync the existing public data directories into staging before this companion runs. It reads data/power-outages.json in the existing MassOutage event format. Keep atlas/archive, atlas/eagle and the last good snapshots between runs.

The desktop viewer needs no extra packages. For the backend use Python 3.11+ and a virtual environment. From the extracted root on Linux run

    python3 -m venv ../omni-env
    ../omni-env/bin/python -m pip install -r muse/requirements.txt
    ../omni-env/bin/python muse/refresh.py
    ../omni-env/bin/python muse/validate.py
    node muse/check-ui.cjs

The optional Node check exercises paging and outage formatting. Supply EIA_API_KEY only through the Muse service environment or secret manager. ATLAS_CACHE defaults to ~/.omniscope-81 and must remain private. API credentials are not required for the bundled snapshots. Never put credentials in client-config.json, Cloudflare static assets, query logs or this ZIP.

Append refresh.py to the existing 15-minute job after its source snapshot is complete. Use a single writer. Example cron command with replaceable paths

    */15 * * * * cd /srv/omniscope && flock -n /tmp/omni81.lock /srv/omni-env/bin/python muse/refresh.py >> /var/log/omni81.log 2>&1

Each run checks age, retries transient network errors, updates atlas/sources.json and retains previously successful files on fetch failure. Check the state of each source even if the process exits successfully. Use --force for a deliberate full refresh. The inventory checks every 28 days, grid every hour with an EIA key or daily from bulk without one, water and county feeds every 15 minutes. Avoid overlapping publication with a refresh. Re-run validation before promoting a snapshot. The annual forms update through the monthly discovery process. Review changed source schemas before adoption.

To rebuild the inventory manually, run inventory.py with the downloaded EIA-860M workbook, EIA-860 ZIP, EIA-861 ZIP and one or more distinct EIA-923 annual/YTD ZIPs in that order. Keep only one revision per generation year. Files and hashes are in atlas/plants.json. Static Census and Natural Earth releases are reviewed manually at publication. Run geography.py with the Census county ZIP, Natural Earth rivers, North American rivers and lakes GeoJSON files in order. Run roads.py with the Sumner County TIGER roads ZIP. Each script writes into atlas. Rerun refresh.py to rebuild its file list.

To add authorized historical EAGLE-I data, run refresh.py --eagle /private/path/file.csv. Input headers are fips_code, customers_out and run_start_time. Convert documented timestamps to ISO 8601 UTC first. Use one CSV per nonoverlapping date range as a supplied day replaces that day's replay. Run separately from collection. EAGLE-I never enters now.json.

## Deployment

Run the following from staging with a fresh output path outside the application

    ../omni-env/bin/python muse/publish.py /srv/omniscope-public-810

Publish only that output through the existing Cloudflare Pages process. Preserve paths, binary bytes and MIME types. No server-side dependencies, credentials or new Cloudflare functions are needed. The public client queries agency GIS servers directly. Retain outbound HTTPS access to atlas/services.json origins and existing tile providers if you enforce a content security policy. A strict cross-origin policy or upstream failure can prevent a layer loading. The desktop launcher can relay the named services. Configure timely revalidation of HTML, JavaScript and atlas snapshots. Keep historical archives separate. For long-term deployments offload older archives when approaching your hosting plan's file limits. Test the staged site and revert to the prior deployment if needed.

## 8.6.1 • Foresight Engine 2.0

Use the complete mainline release in a private staging directory. Update the existing Python 3.11+ environment with the updated requirements. Leave the desktop launcher on its standard-library setup. The following commands run from the release root.

    ../omni-env/bin/python -m pip install -r muse/requirements.txt
    export OMNI_WAREHOUSE="$HOME/.omniscope-861"
    export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
    ../omni-env/bin/python muse/check861.py
    ../omni-env/bin/python muse/refresh.py --foresight-only

The full refresh.py cycle now calls the pilot after updating the atlas. Run the normal Muse cycle every 15 minutes, after fresh county data reaches data/power-outages.json. Keep the warehouse and forecast cache on persistent storage outside the public tree. Avoid concurrent jobs. Use OMNI_FORESIGHT=0 to skip this module on the normal cycle. Use the default atlas under this release root for this pilot. The standalone flag reads the existing atlas and does not refresh its inputs.

Each issue uses the NOAA HRRR run initialized six hours before the start of the current 6-hour UTC block. A complete set of five gust grids is required. The job accepts the first successful refresh within the opening hour of that block, recording actual issue time and model initialization. It retries at the next scheduled run if data are missing. Missing supplemental GFS fields remain unknown. After a missed window the previous dated issue remains available. Monitor logs and timestamps. Missing or stale upstream inputs never count as confirmed zero outages.

The private SQLite warehouse stores timestamped snapshots, source observations, immutable issues, probabilities, baselines and delayed outcomes. The first run can import the packaged issue. Keep the database across deployments and back it up with SQLite's backup facility. Verification uses observations strictly after the start and through the end of each target window, counts each quarter-hour at most once, and allows six more hours for late reporting. Sparse windows are locked as unknown. The current issue and prospective summary publish atomically per file under foresight/. Only publish the public staging output from muse/publish.py. Set short cache lifetimes on pilot-latest.json and pilot-context.json.

The monitoring context calculates change per hour, acceleration and deviation from a prior 30-day median around the same time of day when enough readings exist. The nearby count uses county centers within roughly 80 km and a recent reading at or above 250. ODIN records are cross-checks only. Forecast weather, warnings, river information and reported outages are separate evidence streams. NWS and NWPS records may be absent. The risk model uses the weather grid, neighboring gusts, lead and frozen January 2024 county features only.

### Reproduce the research fit

The shipped JSON model weights are sufficient for inference. To retrain, use a separate copy of the application and place the original ORNL 2024 CSV in a private directory. This downloads the scheduled HRRR subsets and GFS replay frames, then regenerates weights, scorecard, test ledger and replay issues. It does not rewrite the live ledger. Use a new model version and warehouse namespace before deploying a different fit.

    ../omni-env/bin/python muse/hrrr861.py "$OMNI_WAREHOUSE/hrrr"
    ../omni-env/bin/python muse/model861.py "$OMNI_WAREHOUSE" /private/eaglei_outages_2024.csv

The training script checks that portable inference matches the fitted estimator. The HRRR gust proxy takes the maximum at nine points around a county center at offsets of zero or three grid cells per axis. It is not a whole-county maximum or the maximum over time. GFS uses the closest quarter-degree grid cell. County history uses training occurrence rates shrunk toward the pooled frequency with weight 20. Historical persistence uses a reading one hour before issue when available. Each test cycle is evaluated separately, including overlapping storm windows. Public calibration bins show the observed event frequency for each forecast band, not individual confidence intervals.


## 8.6.2 ensemble extension

Stage this release with the existing 8.6.1 warehouse path, single writer, atlas collector and 15-minute refresh schedule. Preserve private configuration and back up the warehouse before upgrading. The previous pilot instructions still apply. Install muse/requirements.txt in the backend environment. No new desktop dependencies. Allow outbound requests to noaa-gefs-pds.s3.amazonaws.com. Never serve the private warehouse or muse directory.

The normal pilot cycle also requests 40 perturbed gust fields plus 10 P01 wetness fields and the HRRR hour-one field. The collector caches compact data in the warehouse. It will skip an incomplete ensemble and keep the original forecast path available. A snapshot must match the forecast run and issue time to render. Inspect the refresh log when ensemble guidance is absent. The first eligible forward issue is the next new forecast cycle. The retrospective package does not backfill live ensemble records.

The additive SQLite tables ensemble862 and shadow862 preserve matching issues and probabilities. Prospective scoring joins the same verified county windows. Publish the new JS, CSS and complete foresight folder together with the remaining public app via muse/publish.py. Keep .bin bytes intact. Revalidate pilot-context.json, pilot-latest.json and chaos-latest.bin together when deploying.

Run the offline checks in the untouched extracted release before connecting the warehouse.

    python muse/check861.py
    python muse/check862.py

For an optional archival rebuild, use a separate unmodified release copy and a fresh private directory. Place the two original ORNL CSVs there as eagle24.csv and eagle25.csv. The following commands download the forecast subsets, refit only the diagnostic models and rewrite the packaged historical results. Leave muse/weights861.json unchanged. Use a new cache when changing input files.

    python muse/archive862.py /private/replay862
    python muse/audit862.py /private/replay862
    python muse/check862.py

## 8.6.3 · Adaptive challenger

Use the 8.6.2 environment and existing private warehouse. Back up the database and stage the mainline release before deployment. The patch does not include a database. Retain one writer. The desktop installation remains separate. For the Muse service, run these commands from the release root after installing the existing backend requirements.

    export OMNI_WAREHOUSE="$HOME/.omniscope-861"
    export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
    python muse/check861.py
    python muse/check862.py
    python muse/check863.py

The existing 15-minute job for muse/refresh.py calls the adaptive module. The first eligible new issue requires a matching live 8.6.2 ensemble. Weather inputs use the same public bucket as HRRR gusts and add reflectivity and temperature. The optional regime fetch has a 90-second foreground limit. Incomplete fields fall back to the ensemble prior. Watch logs for missing data. Dated reconstructions cannot enter forward testing.

The new SQLite tables are issues863, forecast863, belief863 and analysis863. The first two preserve each initial estimate. The third is a short-lived store of nominal target revisions. The last stores available HRRR analysis matches. Later updates consume settled losses for future weights. The observation evidence table, specialist fits and conditional models remain frozen until an explicit offline rebuild. The rolling public audit uses the prior 30 days of issue dates, refreshes after delayed matching, and attempts one outstanding analysis grid per refresh. The original database retains older forecasts. Peak verification uses the same late-report allowance. Recovery validation is historical only. Rows missing a gust check are flagged.

Use muse/publish.py to stage the public application and revalidate foresight/pilot-latest.json, chaos-latest.bin, adaptive-latest.bin, adaptive-live.json, adaptive-live.csv.gz and pilot-context.json together. Avoid CDN transformations of compressed binaries. Keep the Muse files and warehouse private. No deployment is made by extracting the archive.

### Optional Fall 2025 customer import

Obtain the county customer CSV via the Globus link at https://doi.ccs.ornl.gov/dataset/5c71bfd2-a69e-5098-b252-94bd129b238e . Use a private staging copy. The importer recognizes County_FIPS or fips_code, Customers or total_customers, and Customer_Type or type. Labels are collected, modeled and mixed. A measured label maps to collected. Check headers against the supplied file before use. The importer rejects unknown types, duplicate pilot counties and nonpositive totals.

    python muse/report863.py /private/county-customers.csv 2025
    python muse/check863.py

The report rebuilds from packaged examples. Verify the customer vintage and type in the ledger, then publish the updated adaptive-customers.json and adaptive-ledger.csv.gz together. Changing customer totals does not change probability inputs. The bundled muse/totals2024.json records each distinct FIPS and total_customers pair for the three states from the 2024 ORNL file. There is one positive total per reporting county. The method of measurement is unspecified.

### Research reproduction

Rebuild the challenger from the included compact examples using `python muse/report863.py`. Use a new staging copy for experiments. To reconstruct the examples from original public inputs, use a fresh private directory containing Figshare v4 files 53581661.csv and 62164877.csv, renamed to those file IDs, plus MCC.csv (42547708). Annual file checksums are enforced. The procedure needs several GB of space and network access to NOAA. Check the collection logs and rerun incomplete steps before fitting.

    python muse/weather863.py /private/replay863 forecast
    python muse/weather863.py /private/replay863 analysis
    python muse/weather863.py /private/replay863 extra
    python muse/history863.py /private/replay863
    python muse/report863.py /private/replay863/MCC.csv 2022
    python muse/live863.py /private/replay863
    python muse/check863.py

The final live863.py command regenerates the dated packaged reconstruction and resets the public forward summary. Run only in an offline release copy with the original pilot and ensemble snapshots. The new seven-cycle test should remain fixed for reproduction. Use independent future storm blocks to evaluate changes suggested by this release.
