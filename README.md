# Dirt-first Offroad Map

An installable web app (PWA) for iPhone and iPad: dirt-first, vehicle-aware trail routing for Arizona, the Southern California desert, the Colorado River corridor and southern Nevada.

## Features
- One continuous map: shaded terrain or USGS satellite, land ownership (BLM, Forest Service, State Trust, tribal, military, private), OHV open areas.
- Rig (truck/Jeep, side-by-side, dirt bike) and build (stock, lifted, built): routes use only segments that are legal for the rig and not harder than the build.
- A-to-B with a dirt slider, loop mode by hours, elevation profile, difficulty mix, permit notes by state.
- **Live GPS**: location dot with heading, follow mode, navigation along a planned route (distance left, time left, off-route warning and reroute), track recording with GPX export.
- **Offline**: "Download this area" saves trails, land, terrain and optional satellite; the app opens and routes with no signal. Anything you view is also cached automatically.
- Saved routes and tracks stay on the device.

## Host it (pick one)
The app is static files; any HTTPS host works. GitHub Pages is free:
1. Create an empty GitHub repository (for example `offroad-map`) and push this folder to its `main` branch.
2. In the repository: **Settings › Pages › Build and deployment › Source: GitHub Actions**. The included workflow (`.github/workflows/pages.yml`) publishes on every push.
3. The site appears at `https://<your-username>.github.io/offroad-map/`.

Netlify or Cloudflare Pages: drag this folder into a new site (the `_headers` file sets cache rules).

## Install on iPhone or iPad
Open the site in **Safari**, tap **Share**, then **Add to Home Screen**. Open it from the home screen icon and allow location when asked. Download the areas you'll ride while you have signal.

Limits of a web app on iOS: GPS runs only while the app is open on screen (it keeps the screen awake during navigation and recording); storage can be cleared by iOS if the device runs very low on space. A native app (see below) removes both limits.

## Going native later (App Store)
Wrap this folder with Capacitor (`npx cap init`, `npx cap add ios`) and add the `@capacitor/geolocation` and background-geolocation plugins for screen-off tracking. Requires a Mac with Xcode and an Apple Developer account.

## Data
- BLM Ground Transportation Linear Features and Surface Management Agency (gis.blm.gov)
- USFS Motor Vehicle Use Maps (apps.fs.usda.gov EDW)
- OpenStreetMap © OpenStreetMap contributors, ODbL (via Overpass and openstreetmap.fr extracts)
- USGS 3DEP elevation; USGS National Map imagery (public domain)
- US Census TIGERweb state boundaries

Difficulty is estimated (BLM use class, OSM track grade/smoothness, steepest 150 m from elevation), not scouted. Legality follows agency data with these rules: non-designated tracks on California BLM and all National Forest land are closed; on Arizona/Nevada BLM they're "not verified"; tribal, military, NPS and wildlife refuge land is closed; Arizona State Trust land needs a recreational permit to camp or stage; mapped OHV open areas are open. Not for navigation where accuracy matters; check closures and permits before riding.

## Rebuilding data
Scripts live in the build workspace (`scripts/xr_build2.py split|blocks|index`).
