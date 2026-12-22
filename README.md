# APEX Suspension Lab

[Launch the interactive lab](https://apex-suspension-lab.pages.dev/)

Explore motorcycle suspension, steering geometry and tire grip in a WebGL 2 browser. Open `dist/index.html` after building for a standalone offline copy. Three.js generates the motorcycles, rider and terrain. Assets and fonts are bundled. The road scenes use two public domain (CC0) panoramas from [Poly Haven](https://polyhaven.com/). The pictures of the tests are screenshots of the app and illustrate a test without showing your results.

![The Ride screen: a red naked sport motorcycle in a dark studio, with cards for the fork and shock travel, labels that open each part and the ride controls below](assets/ride.webp)

## In-app user guide

The four main screens are **Ride**, **Tests**, **Lessons** and **Bench**. Choose the question mark in the top bar for a first experiment on braking and weight transfer. Select a section in the sidebar or use the section menu on a small screen. The guide covers parts and their settings, camera and overlays, every test, replay, lessons, Bench, A/B comparisons, saved setups and telemetry. Opening the guide holds the current frame. Close it with **×** or **Escape** to continue.

The guide works offline. Its footer shows the package version, Git commit and commit date, with links to [the official repository](https://github.com/teodoryantcheff/apex-suspension-lab) and [teodoryantcheff](https://github.com/teodoryantcheff), the app author. Only opening external links requires a connection. Vite reads the revision at build or dev server startup. Builds from source archives without Git history show the version alone.

## Change a part and test it

1. **Ride** shows the live motorcycle. Select a label, such as **Front fork**, to move in on that part and open its settings. On a phone, the parts are listed below the picture.
2. Change a setting and press **Run**. Each part suggests a test that shows it well, and you can choose another one beside **Run**. To browse all tests as pictures, open **Tests**.
3. The result card explains what changed and lists the runs **Before** and **Now**. The chart draws both, with buttons for events such as **Peak dive**.
4. Move a slider in the card to run the test again. **Change something else** opens another part. **Compare** puts both setups side by side.

## Guided experiments

Open **Lessons** and select **Countersteering**. Choose **Opposite input** to pause when the bars point briefly away from the requested turn. Switch between 15° and 35° at the same instant, then select **Settle into the turn** to see how the front wheel comes back around. Drag either graph to move through the run. The orange line follows the bike on screen and the dashed line shows the other setting.

The ten experiments cover countersteering, trail braking, rebound packing, bottoming, chain pull and squat, rear grip recovery, tire compliance, rider position, bumps at lean and steering wobble. Each uses its own preset. Exiting restores your original ride, including an active A/B comparison.

## Slow-motion demonstrations

Choose a test under **Tests**. Countersteering and Steering impulse start in front view at 0.1×. **Steering ×10** magnifies the wheel, bars and hand movement up to a 25° display limit. Click it for true scale. The readouts and graphs always use the simulated angles. Choose **Opposite lock** or **Peak wobble** to freeze the largest deflection.

Wheelie and Stoppie start in side view at 0.5×. They use stronger rider shifts and a later lift intervention than live riding. **Peak lift** jumps to the highest clearance between the unloaded tire and road. Lift depends on geometry, power and grip. If the tire stays planted, **No lift · Min load** jumps to the lowest wheel load instead. Emergency braking and Motocross jump also have shortcuts for peak dive and landing. A manually selected playback speed takes precedence.

## Build and run

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run build
```

For development, use `npm run dev` and open the URL printed by Vite.

## Edit, undo and share

- Without a comparison, a test compares the setup on the bike with the one from the last ride. **Use as before** beside the chart makes the current setup the new reference.
- Change a setting in the result card or in Bench while a test is on screen and it runs again when you let go. The view stays at the same moment. Throttle, brakes, lean and other inputs that the test scripts switch back to live riding instead.
- The line below the settings of a part and in Bench names the last change. Use the arrows beside it or Ctrl+Z and Ctrl+Shift+Z to undo and redo, including **Reset**, a change of bike, a loaded setup or a closed comparison.
- The current setups and test are kept in this browser and restored on your next visit.
- In **Setups**, **Copy link** creates an address containing the active setup, or both sides of a comparison. The settings follow the `#` sign and are not sent to the server. Links copied from an offline page open the public site. **Export saved** and **Import** move saved setups between browsers as a JSON file.

## Compare your own setups

1. Select **Enduro**, open **Bench** and click **Compare**. The current setup becomes B and A starts as a copy. After a test with a change, A is the setup from before.
2. Choose **Edit B**, open **Rear shock** and increase rebound damping. Drag the force curve or use the sliders. Low and high speed refer to suspension movement, independent of road speed.
3. Choose **Washboard** beside **Run** and play at 0.2×. In **Split**, watch how far the shock extends before the next ridge. Switch to **Ghost** to see how closely the bikes follow each other.
4. Open the full charts to compare travel, wheel load and grip. **Diagnosis** lists the events of A and B separately. Select one or scrub the plots to inspect a particular frame. Step through the recording in 10 ms increments.
5. Use **Setups** to save the active configuration in this browser. Close the comparison with the setup you want to keep.

## Controls

- **Ride** sets entry speed, throttle, brakes, lean target and surface. Speed changes as you ride. A coasting bike slows down through air drag.
- **Bench** lists every group of settings with its main value. **Rider inputs** also holds the entry speed for a steady experiment without drag and adjusts steering trim. **Road surface** sets the bump height.
- Under **Steering & stability**, tune the steering damper and frame stiffness. Manual bar torque removes the lean controller above walking speed. Positive torque turns the bars right. Double-click to zero the input. **Simulate loss of control** disables lift intervention and enables first-impact estimates.
- **Front fork** and **Rear shock** control the spring, preload, progression and separate compression and rebound damping for each end. Compare static and rider sag, calibrate preload, and adjust fork air gap or rear linkage and shock stroke. Experiment with shim stiffness, seal friction, oil temperature and viscosity, gas pressure and end stops. **Linkage** also exposes the upper eye offset and front sprocket height.
- The tire groups include pressure, temperature and compound. **Drivetrain** sets gear, power and engine braking. **Body position** sets rider position and drag area. **Chassis** and **Mass & balance** adjust dimensions, masses, ride height, steering and swingarm geometry.
- Drag to orbit and scroll or pinch to zoom. **Rider** shows the articulated rider. The sun menu switches between **Studio**, **Engineering** and **Real world**: a dark studio, a drawing grid and an evening track or field that follows the road surface. **Cutaway** exposes suspension internals. It opens with the damping and internals settings, and stands beside each bike in a comparison. Choose **Fork** or **Shock** on the animated section to see displacement, oil flow, pressure, valve opening and temperature. **Contact** cycles through the front tire, rear tire and whole bike. **Dimensions** draws wheelbase, seat height, rake and trail on the bike.
- The **Front fork** and **Rear shock** cards show the direction of movement (**Compression**, **Rebound** or **Steady**), the share of wheel travel in use, dive, squat or rise from rider sag, and the travel left before the end stop. They report **Bottomed out** at the stop and keep its time during a replay. The bar marks sag, the deepest point so far and the last tenth of travel. A scale beside each wheel shows the same travel on the bike.
- Each screen, part, test and lesson turns on the overlays that explain it. **Overlays** adds or removes them and **Automatic** returns to that choice. Labels move aside for panels and menus. **Chain & swingarm** marks the pivot, the swingarm and the direction of the chain. In **Overlays**, green arrows show vertical load, orange shows longitudinal force and blue shows cornering force. Friction circles show how braking or drive shares grip with cornering, and how much of the grip is used. The rim marks the modeled limit.
- Playback ranges from 0.02× to 2×. Live mode keeps the last 12 seconds. Pause, step or scrub the chart, then resume. Select **Ride** at the top to leave a result, or **Live ride** in Bench. A and B share ride inputs and the same bike class, with independently adjustable setups.

## Experiments

Each run reports its outcome, such as stopping distance, exit speed or time off the ground. **All results** in the card and **Result** in the full charts show every figure, with A and B or the previous run side by side. The text in the card is built from these figures. A bike that is still moving when Emergency braking ends shows its remaining speed instead of a distance.

Run 15 scenarios with any of seven bike classes. Choose Supersport, Naked sport, Enduro, Motocross, Adventure, Cruiser or Sport touring. The bump test uses the ride inputs and a minimum starting speed fallback when nearly stationary. The other scenarios use scripted inputs and starting speeds.

- **Emergency braking** starts at 200 km/h. Watch fork dive, rear load, rake and trail in Side view.
- **Trail braking** starts at 140 km/h. Inspect the front contact patch as brake pressure falls and lean builds. Compare dry and wet asphalt.
- **Corner exit** shows rear slip and chain pull as the bike stands up. **Mid-corner bump** and **Track curbs** test contact at lean.
- **Rock garden**, **Washboard** and **Motocross jump** show repeated impacts, wheel lift, free flight and landing.
- **Wheelie** and **Stoppie** combine rider movement with drive or braking. Whether a wheel lifts depends on the setup and surface.
- **Countersteering** and **Steering impulse** show turn initiation and steering vibration. **Chassis** in the full charts plots steering torque, frame twist, lean and pitch. The Dampers tab compares pressure, temperature and flow.
- **Rear grip recovery** and **Front grip loss** explicitly enable loss of control. Their outcomes depend on the surface and setup.

## Model and limits

The simulation integrates chassis heave and pitch, two unsprung masses, wheel spin, longitudinal and lateral velocity, yaw, chassis roll, steering-head rotation, frame twist and the rider’s torso. Steering torque includes wheel gyroscopic effects and aligning torque at the front contact. A balance controller helps track requested lean in assisted mode. It advances in 2 ms steps with finer subdivisions for stiff setups. Recordings sample both bikes at 100 Hz. Suspension travel includes sag and is measured from full extension. Spring rates are effective wheel rates in N/mm. The fork air spring, moving rear shock mounts, cam and rocker, shaft speed and hydraulic losses influence the forces at each hub. A reduced hydraulic model estimates valve opening, seal friction, oil heating, cavitation, damping fade and gas compression. Air drag grows with the square of speed. It acts slightly above the center of mass and falls by up to 22 percent in a full tuck. The drag areas are estimates, still air is assumed and lift is ignored. Thrust stays level within each gear and fades out around the rev limit. **Top speed in gear** shows where full throttle balances drag on level ground. Brake discs and calipers have separate thermal masses, with heat transfer between them. The animation uses disc temperature to control brake glow.

Each tire has a compliant contact that can unload completely. Slip, camber, surface, temperature and pressure affect the combined force limit. The visual contact patches, tire deformation, anti-squat, gear limits and thermal behavior are approximations. The road is sampled as a height profile. Wheel spin is slowed visually during steady live riding.

The presets and 3D models are original illustrations. The default lift aid trims brake or drive torque near tip-over. Optional low-side and high-side transitions use slip, grip recovery and lean thresholds, followed by a simplified fall and skid. Rollover stops at the tipping point. Rider separation is a visual approximation. The model omits secondary collisions and injuries. These models have not been calibrated against instrumented motorcycles. Use the lab for qualitative comparisons. Real suspension settings and tire pressures require bike-specific data.

## Verification

```sh
npm test
npx playwright install chromium
npm run test:browser
npm run test:workflow
npm run test:layout
# Requires an installed copy of Google Chrome
npm run test:chrome
```

The Node tests cover mechanics, air drag, top speed, scenario results, thermal behavior, setup links and files, loss of control, playback and both configurations of every lesson. The browser test builds the standalone page and runs it with networking disabled. Set `CHROMIUM_PATH` to use an existing Chromium executable. The workflow test checks automatic repeats, undo, restored sessions, A and B diagnosis, links and files. It builds in a temporary folder and can run beside the other tests. Its parts also run separately, for example `node tests/workflow.mjs sharing`. The others are `editing`, `comparing`, `live`, `states` and `reviewed`. To use a graphics card instead of software rendering, set `CHROMIUM_ARGS`, for example to `--enable-gpu --use-angle=vulkan`. The layout test opens every screen in five window sizes, with menus, the cutaway and all overlays, and fails if anything covers a reading. It also builds in a temporary folder. Name window sizes or screens to check only those, as in `npm run test:layout -- phone compare`. The Chrome test drags the paused bike with the mouse, checks the four motion demonstrations and confirms that switching visual scale preserves the steering readout.

## Cloudflare Pages

The public site is a direct upload from `dist/`. Pushing to GitHub does not redeploy the site. With Cloudflare Pages access configured for Wrangler and the Cloudflare CLI, publish and check the production build with the following commands.

```sh
npm run build
npx wrangler pages deploy dist --project-name apex-suspension-lab --branch main --profile personal
cf --profile personal pages deployments list --project-name apex-suspension-lab --env production --per-page 1
curl -fsSL https://apex-suspension-lab.pages.dev/ | cmp - dist/index.html
```

## Dependencies

The rendered app uses Three.js, Lucide, Instrument Sans and Orbitron. The panoramas are [Zwartkops Straight Sunset](https://polyhaven.com/a/zwartkops_straight_sunset) and [Dirt Bike Track 01](https://polyhaven.com/a/dirt_bike_track_01) from Poly Haven. The notices are included in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) and in the standalone HTML.
