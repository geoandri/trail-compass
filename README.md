# trail-compass

A browser-based trail-running route planner. Place waypoints on a map to follow nearby mapped trails, estimate distance and elevation gain, and export the track as a GPX file.

## Run locally

Open `index.html` in a browser. No build step or API key is required. To serve the app locally, run `python3 -m http.server 8000` from the project directory and open [localhost](http://localhost:8000).

## Plan a run

1. Click the map to add your start and destination. Add intermediate points or drag a point to guide the route.
2. Check the distance and estimated elevation gain. Use **Reverse route** to swap directions or **Add return leg** to retrace the same trail.
3. Choose **Save route** to keep a copy in this browser, or **Export GPX** to download the routed track with available elevation samples.

## Map and routing services

Map tiles and trail routing require an internet connection. Waypoint coordinates are sent to [BRouter](https://brouter.de/) for hiking directions. Map layers use [OpenStreetMap](https://www.openstreetmap.org/copyright) and [OpenTopoMap](https://opentopomap.org/about). Saved routes are kept in browser local storage.
