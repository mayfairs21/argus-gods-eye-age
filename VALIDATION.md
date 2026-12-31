# Omniscope 8.1.0 validation | December 30, 2026

Source archive Omniscope-8.0.0.zip matched the Google Drive MD5 b22a732197e0258056f0ef67760caa9a. All 750 original files are present, including the existing data blocks, archives and module pages. A static publishing rehearsal produced 955 files, the largest 8,388,608 bytes. No Cloudflare or Muse production deployment was performed.

## Tests performed

- Ran launch.py on loopback and opened the served application in headless Chromium on Linux. Globe mode initialized with 15,721 satellite records. Tested the globe-to-map transition, return, plant selection, source links in profiles, layer toggles, map pin, directory, state/status/fuel filters, named street rendering at zoom 17 in Gallatin, county picking, missing county state, regional electricity and gauge status. The Windows command file was inspected but not executed on Windows.
- The local relay returned 23 successful feed responses in one timed run. Two space-weather requests returned HTTP 502 during that run. External imagery failed in the test browser. The Sumner fallback rendered labels including W Broadway, E Main St and N Water Ave. Direct street tile and Census road requests succeeded. Full remote uptime and every legacy feature have not been verified.
- Imported a rectangle from −86.415, 36.30 to −86.39, 36.33 as a GeoJSON polygon. The report matched Gallatin EIA 3403 once, with 1,918.4 MW existing nameplate, comprising 1,255.2 coal and 663.2 gas. Nine public geometry queries completed. Results included 81 flowlines (13.039 km), four waterbodies, two HUC12 units, 27 wetlands, 3.74 km of navigation network and 189.437 ha in mapped special flood hazard zones. These are software test results for this rectangle only.
- USGS live named reach checks included Cumberland River 2LBBVJ (TN), Sacramento River 2HM93 (CA), Colorado River 6V6KH (TX), Chena River B1MMN (AK), Moanalua Stream D6RGE (HI) and Mississippi River 3AN5Q near the TN–AR border. This is a representative sample, not a complete survey of every jurisdiction.
- The inventory check reconciled all 40,417 imported unit records to 19,155 unique facilities, including 1,668 with multiple categories. Verified existing, proposed, under-construction, canceled/postponed and retired entries. Capacity sums and every calculated annual factor were checked. The mock paging test returned 1,203 records on three pages. Remote GIS services can still impose availability or coverage constraints.
- Verified 411 distinct reporting FIPS matched the Census index. Tested duplicates, older reports, absent reports, zero, invalid denominators, percentages and staleness. The two archived scans share 334 FIPS. Historical replay import was tested separately with two synthetic rows. No synthetic observations are in the build.

## Production cross-check

Independently reread the original 2025 EIA-923 workbook using openpyxl. All 12 monthly aggregations and published annual totals agreed within 0.01 MWh for each facility below. Unit availability was not inferred. The annual factor divides reported annual MWh by compatible 2025 nameplate MW times 8,760 hours. Records with reported changes, retirements, new units or missing months are excluded from the estimate.

| Facility | Plant ID | 2025 net MWh | Estimated factor |
|---|---:|---:|---:|
| Copper, TX | 9 | 27,839.999 | 3.66% |
| Lemon Creek, AK | 64 | 454 | 0.08% |
| Kahe, HI | 765 | 2,809,367 | 52.60% |
| Gallatin, TN | 3403 | 4,324,100.009 | Withheld |
| Diablo Canyon, CA | 6099 | 17,558,394 | 86.28% |
| Sequoyah, TN | 6152 | 13,059,930 | 61.08% |

See the source manifest for partial coverage and the Muse setup guide for credential-dependent refreshes. Large and complex polygon jobs can be slow. Verify provider records and effective maps before relying on the results for operational or engineering decisions.
