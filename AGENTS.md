# APEX Suspension Lab

This is an offline-capable Three.js application. Use Node.js 22.12 or newer and install with `npm ci`. Start Vite with `npm run dev`. Keep the single-file build free of runtime network dependencies.

## Changes and checks

- Keep the equations in `src/physics.js`, `src/chassis.js` and `src/suspension.js`. Distances are usually millimeters, speed is m/s, lean and rake are degrees, steering and pitch are radians. The UI uses km/h for entry speed.
- Define experiments in `src/runs.js`. Playback uses 100 Hz samples. Use recorded frames for event selection so A/B runs and lessons stay synchronized. Preserve the underlying telemetry when exaggerating visuals. Label magnification and allow true-scale inspection.
- `src/compute.js` records runs in inlined workers, with a main-thread fallback. Keep `record()` and its imports free of DOM access. Ignore results of a run that a newer edit, live riding or a lesson has replaced.
- Setting names, slider limits and saved or shared formats live in `src/setup.js`. Give each new preset setting an entry there. Treat stored data, links and imported files as untrusted and read them through `restore()`.
- Keep the WebGL canvas above the stage for pointer hit testing. The SVG overlay must pass clicks through. Check orbit in desktop Chrome as well as narrow layouts. Use `npm run test:chrome` with Google Chrome installed.
- Run `npm test` and `npm run build`. For broader offline workflows run `npx playwright install chromium` and `npm run test:browser`. `npm run test:workflow` covers editing, undo and sharing in a temporary build. The other browser tests rebuild the same output, so run those serially. Software WebGL can be slow.
- Update the user guide and README when controls change. Describe approximations and avoid presenting the simulated settings as calibrated motorcycle data.

## Publishing

- Keep credentials, account identifiers, dependencies and generated output out of source control. Confirm the intended Cloudflare profile before publishing. Use `--profile personal` with both `cf` and Wrangler and leave other profiles unchanged. The two tools sign in separately. Renew an expired login with `cf auth create personal` or `npx wrangler auth create personal`, which the account owner approves in a browser.
- Production is a direct upload to [apex-suspension-lab.pages.dev](https://apex-suspension-lab.pages.dev/). Use the Pages commands in the README to upload only `dist/` when requested. `cf` supports project management and deployment checks but cannot upload Pages files. Use Wrangler for the asset upload. Verify production status and compare the public HTML with the build.
- The public GitHub repository is `teodoryantcheff/apex-suspension-lab`. Push only the requested branch. Keep the local seed branch private and use the GitHub noreply address for public commits.
