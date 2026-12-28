# OpenStreetMap-derived data

© OpenStreetMap contributors. This database is made available under the Open Database License (ODbL) 1.0:
https://opendatacommons.org/licenses/odbl/1-0/
https://www.openstreetmap.org/copyright

Source extract: https://api.openstreetmap.org/api/0.6/map?bbox=114.931,4.881,114.946,4.900
Retrieved 27 December 2026.

The distributed derived database is bsb.json. The import script in scripts/import-osm.py transforms the OSM XML into metric projected coordinates (0.70 scale), removes unrelated tags and editor metadata, retains major traversable ways, filters visible footprints within the bounds, constructs a navigable graph and derives available closed water rings. Road widths, building heights where absent, fictional service stop names, and aesthetics are gameplay approximations. Buildings and road data are not surveys; do not use this game for real-world navigation.

The original OSM data can be retrieved using the source URL. No proprietary imagery or third-party map tiles are used.

Additional shoreline sources (retrieved 27 December 2026, ODbL): https://api.openstreetmap.org/api/0.6/relation/7441150/full and https://api.openstreetmap.org/api/0.6/relation/8755112/full. Closed relation rings are clipped to the local game boundary.

## Passenger corridors (28 December 2026)

Additional © OpenStreetMap contributors data, under the same ODbL 1.0 terms. The extension selects directed road segments connecting the original downtown graph to the public terminal approach (node 1695425223, way 376623567) and the road beside Pasar Gadong (node 4971623317, way 958724712). It includes selected nearby building outlines including the outer ring of terminal relation 9391566 and market way 87026845. The pickup markers, waiting places, signs, heights and lane widths are fictional gameplay features, not designated transport stands.

OSM map API inputs in processing order

- https://api.openstreetmap.org/api/0.6/map?bbox=114.905,4.892,114.924,4.912
- https://api.openstreetmap.org/api/0.6/map?bbox=114.924,4.892,114.946,4.912
- https://api.openstreetmap.org/api/0.6/map?bbox=114.912,4.912,114.944,4.926
- https://api.openstreetmap.org/api/0.6/map?bbox=114.919,4.926,114.944,4.948

Use the downtown database from commit 4a031e6 as the base and the XML extracts above as the four inputs to scripts/extend-pickups.py. Live OSM extracts may differ from this snapshot. The distributed bsb.json contains the resulting database, with editor metadata discarded.
