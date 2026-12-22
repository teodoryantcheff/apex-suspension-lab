# APEX Suspension Lab

This is an offline-capable Three.js application. Use Node.js 22.12 or newer and install with `npm ci`. Start Vite with `npm run dev`. Keep the single-file build free of runtime network dependencies.

## Code map

Read this before opening files. `src/main.js` (1,600 lines, divided by `// ----` headings) connects everything. The other modules are small and start with a comment that states their job.

- **Simulation, no DOM**: `physics.js` (bike presets, tires, brakes, `Dynamics` integrator, `sag()`), `chassis.js` (rigid body, steering, falls), `suspension.js` (linkage, hydraulics, gas springs, `rearLimit()`), `runs.js` (15 tests: scripted inputs and terrain), `playback.js` (`record()`, `Player`, frames), `compute.js` and `worker.js` (recording off the page).
- **Reading a recording, no DOM**: `travel.js` (travel used, mode, dive or squat, end stops), `results.js` (outcome figures), `moments.js` (events), `verdict.js` (sentences and headlines), `motion.js` (display magnification).
- **Settings**: `setup.js` (names, limits, saved formats), `parts.js` (parts, tabs, sections and each part's numbers), `tuning.js` (sliders).
- **3D picture**: `view.js` (renderer, cameras, `setInset()`), `cameras.js`, `model.js` (bike), `rider.js`, `materials.js`, `studio.js`, `scenery.js`, `road.js`.
- **Over the picture**: `focus.js` (which overlays each screen, part and test shows), `overlay.js` (SVG labels, rulers, vectors), `labels.js` (finds free room for a label), `gauges.js` (suspension cards), `internals.js` (damper cutaway).
- **Panels and pages**: `timeline.js` (chart with playhead), `report.js` (result card, A/B table), `telemetry.js` (full charts dialog), `gallery.js` (Tests page), `classroom.js` (lesson panel), `lessons.js` (lesson content), `library.js` (setups), `guide.js` (user guide).

`document.body.dataset.screen` is `ride`, `part`, `tests`, `result`, `lessons`, `lesson`, `bench` or `compare`. `show()` in `main.js` changes it and moves shared elements between the panels. CSS lays out each screen with `[data-screen='…']`. All markup is in `index.html`. Colors are tokens in `theme.css`. Below 860 px, or below 500 px of height, the phone layout puts the picture on top and panels scroll under it. Below 800 px of height some panels are more compact.

## Keep readings readable

- Nothing may cover a reading. Panels, menus, the cutaway and the suspension cards have reserved places. Never float a new box over the picture. Put it in `#hud` or a reserved slot, add it to `panels` in `main.js` so labels avoid it, and account for its size in `insets()` so the camera frames the bike in the space left.
- Draw SVG labels with `place(id, x, y, width, height)` from `labels.js`. Fixed drawings call `place.keep(box)`.
- Overlays turn on by themselves. Set what a screen, part or test needs in `focus.js`, or in `parts.js` and `lessons.js` for a tab or a lesson. `chosen` in `main.js` holds what the rider picked in the menu and wins until **Automatic**.
- `parts.js` also names the test that each part or tab suggests beside **Run**. A test the rider picked or ran stays until they return to **Ride**.
- Both ends report travel used, mode, dive or squat from rider sag, and the end stop. Take these from `travel.js`. Do not calculate them again elsewhere.
- Run `npm run test:layout` after a layout change. It opens every screen at five window sizes and lists each covered reading. Add new readings, panels and screens to it. Also look at screenshots, since a bike hidden by a panel does not fail the test.

## Changes and checks

- Keep the equations in `src/physics.js`, `src/chassis.js` and `src/suspension.js`. Distances are usually millimeters, speed is m/s, lean and rake are degrees, steering and pitch are radians. The UI uses km/h for entry speed.
- Define experiments in `src/runs.js`. Playback uses 100 Hz samples. Use recorded frames for event selection so A/B runs and lessons stay synchronized. Preserve the underlying telemetry when exaggerating visuals. Label magnification and allow true-scale inspection.
- `src/compute.js` records runs in inlined workers, with a main-thread fallback. Keep `record()` and its imports free of DOM access. Ignore results of a run that a newer edit, live riding or a lesson has replaced.
- Setting names, slider limits and saved or shared formats live in `src/setup.js`. Give each new preset setting an entry there. Treat stored data, links and imported files as untrusted and read them through `restore()`.
- Keep the WebGL canvas above the stage for pointer hit testing. The SVG overlay must pass clicks through. Check orbit in desktop Chrome as well as narrow layouts. Use `npm run test:chrome` with Google Chrome installed.
- Run `npm test` and `npm run build`. For broader offline workflows run `npx playwright install chromium` and `npm run test:browser`. `npm run test:workflow` covers editing, undo and sharing in a temporary build. `npm run test:layout` also uses a temporary build, so both can run beside the others. `test:browser` and `test:chrome` rebuild `dist/`, so run those two serially. Software WebGL is slow. With a graphics card, set `CHROMIUM_PATH` to Google Chrome and `CHROMIUM_ARGS="--enable-gpu --use-angle=gl --ignore-gpu-blocklist"`.
- Update the user guide and README when controls change. Describe approximations and avoid presenting the simulated settings as calibrated motorcycle data.

## Publishing

- Keep credentials, account identifiers, dependencies and generated output out of source control. Confirm the intended Cloudflare profile before publishing. Use `--profile personal` with both `cf` and Wrangler and leave other profiles unchanged. The two tools sign in separately. Renew an expired login with `cf auth create personal` or `npx wrangler auth create personal`, which the account owner approves in a browser.
- Production is a direct upload to [apex-suspension-lab.pages.dev](https://apex-suspension-lab.pages.dev/). Use the Pages commands in the README to upload only `dist/` when requested. `cf` supports project management and deployment checks but cannot upload Pages files. Use Wrangler for the asset upload. Verify production status and compare the public HTML with the build.
- The public GitHub repository is `teodoryantcheff/apex-suspension-lab`. Push only the requested branch. Keep the local seed branch private and use the GitHub noreply address for public commits.
