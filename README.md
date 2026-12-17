# trail-compass
[Open trail-compass](https://geoandri.github.io/trail-compass/)

A browser-based trail-running route planner. Place waypoints on a map to follow nearby mapped trails, estimate distance, ascent and descent, and import or export a GPX file.

## Plan a run

1. Click the map to add your start and destination. Add intermediate points or drag a point to guide the route.
2. Check the distance and estimated uphill and downhill totals. Use **Reverse route** to swap directions or **Add return leg** to retrace the same trail.
3. Choose **Save route** to keep a copy in this browser, or **Export GPX** to download the routed track with available elevation samples.

## Import a GPX file

Choose **Import GPX** and select a file containing a track or route. The app reads the file in your browser and zooms to its path. You can save, reverse, add a return leg to, or export the imported route. To plan a new path from the imported start and finish, switch to **Draw** and edit the points.

## Map and routing services

Map tiles and trail routing require an internet connection. Waypoint coordinates are sent to [BRouter](https://brouter.de/) for hiking directions. Map layers use [OpenStreetMap](https://www.openstreetmap.org/copyright) and [OpenTopoMap](https://opentopomap.org/about). Saved routes are kept in browser local storage.
