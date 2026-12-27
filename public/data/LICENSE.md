# OpenStreetMap-derived data

© OpenStreetMap contributors. This database is made available under the Open Database License (ODbL) 1.0:
https://opendatacommons.org/licenses/odbl/1-0/
https://www.openstreetmap.org/copyright

Source extract: https://api.openstreetmap.org/api/0.6/map?bbox=114.931,4.881,114.946,4.900
Retrieved 27 December 2026.

The distributed derived database is bsb.json. The import script in scripts/import-osm.py transforms the OSM XML into metric projected coordinates (0.70 scale), removes unrelated tags and editor metadata, retains major traversable ways, filters visible footprints within the bounds, constructs a navigable graph and derives available closed water rings. Road widths, building heights where absent, fictional service stop names, and aesthetics are gameplay approximations. Buildings and road data are not surveys; do not use this game for real-world navigation.

The original OSM data can be retrieved using the source URL. No proprietary imagery or third-party map tiles are used.

Additional shoreline sources (retrieved 27 December 2026, ODbL): https://api.openstreetmap.org/api/0.6/relation/7441150/full and https://api.openstreetmap.org/api/0.6/relation/8755112/full. Closed relation rings are clipped to the local game boundary.
