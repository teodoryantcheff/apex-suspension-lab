import { scenarios } from './runs.js'
import './guide.css'

const repo = 'https://github.com/teodoryantcheff/apex-suspension-lab'
const { version, commit, date } = __APP_INFO__

const chapters = [
  ['Overview', 'motorbike', `
    <h2>What happens when you brake?</h2>
    <p>APEX lets you slow down a motorcycle’s response, see where the load goes and measure how much grip each tire has left. Change one part, repeat the same test and compare it with the run before.</p>
    <h3>Your first experiment</h3>
    <ol>
      <li>Close this guide. On <b>Ride</b>, select <b>Choose a test</b>, pick <b>Emergency braking</b> and press <b>Run</b>.</li>
      <li>Select <b>Peak dive</b> below the bike to pause when the fork is most compressed. The <b>Front fork</b> card shows how much of its travel is used and how far the fork dived. The rings beside the tires show how much grip each one has left.</li>
      <li>Select <b>Change a setting</b> in the result card. Raise the fork’s spring rate and press <b>Run</b>. The card explains what changed and lists both runs.</li>
    </ol>
    <h3>Where things are</h3>
    <p><b>Ride</b> is the live motorcycle and its parts. <b>Tests</b> holds 15 repeatable experiments. <b>Lessons</b> explains one question at a time. <b>Bench</b> has every setting, chart and measurement in one place.</p>
    <p class="caveat"><b>Model limits</b> · Use these experiments to compare trends. Tire forces, hydraulics, rider motion and crashes are approximations. The presets haven’t been calibrated against real motorcycles. Use bike-specific data for real settings.</p>`],
  ['Ride', 'sliders-horizontal', `
    <h2>Control the bike</h2>
    <p>Choose a bike class at the top left. Changing class replaces your current tuning. Undo in Bench, or Ctrl+Z, brings a replaced setup back.</p>
    <h3>Rider inputs</h3>
    <p>Set <b>Entry speed</b> in km/h. Throttle, the two brakes and air drag change speed as you ride. Move <b>Lean angle</b> left or right to request a turn. The balance aid steers to reach that angle. Change <b>Road surface</b> and watch grip reserve at the same lean.</p>
    <h3>Open a part</h3>
    <p>Select a label beside the bike to move in on that part. On a phone, use the row of parts below the picture. Choose <b>Whole bike</b> or press Escape to return.</p>
    <p>Each part suggests a test beside <b>Run</b> that shows it well. Pick another one if you like.</p>
    <h3>More inputs in Bench</h3>
    <p><b>Bench → Rider inputs</b> also has steering trim and <b>Hold entry speed</b>, which isolates a change without drag. <b>Road surface</b> sets the height for Bump test.</p>
    <p>Under <b>Steering &amp; stability</b>, try different steering damper and frame stiffness values in Steering impulse. To steer directly above walking speed, enable <b>Manual bar torque</b>. This replaces lean and trim assistance. Positive torque turns the bars right. Double-click the slider to release it.</p>
    <p><b>Simulate loss of control</b> disables lift intervention and allows simplified falls. Reset after an impact to try again.</p>`],
  ['Suspension', 'settings-2', `
    <h2>Tune the suspension</h2>
    <p>Open <b>Front fork</b> or <b>Rear shock</b>, on Ride or in Bench. Choose <b>Bump test</b>, change one setting and press <b>Run</b>. Check how far the wheel moves and how quickly it settles.</p>
    <h3>Spring and sag</h3>
    <p>Spring rate sets the force needed per millimeter of wheel travel. Progression adds resistance deeper in the stroke. Sag is the travel already used at rest. Compare the bike alone (free sag) with the rider aboard (rider sag).</p>
    <p>Choose a target percentage and press <b>Set preload for target sag</b>. Check the resulting sag and remaining travel before changing damping.</p>
    <h3>Damping</h3>
    <p>Drag the force curve or use the sliders. Compression damping resists inward motion. Rebound damping slows extension. Low and high speed refer to how fast the damper moves, even when road speed stays constant.</p>
    <h3>Internals and linkage</h3>
    <p>Adjust oil temperature or viscosity, seal friction, shims, gas pressure and end stops. Use <b>Cutaway</b> to see the response. A smaller fork air gap adds resistance near full compression. At the rear, change linkage ratio or shock stroke and check usable wheel travel.</p>`],
  ['Tires & rider', 'disc-3', `
    <h2>Explore traction and rider position</h2>
    <h3>Compound and tire settings</h3>
    <p>Open a tire and pick a compound. Set radius, pressure and temperature separately for each end. Check hot pressure and grip factor. Use the <b>Contact</b> button with the view controls to inspect each contact patch.</p>
    <p>Try <b>Trail braking</b> with two starting temperatures. Choose <b>Grip</b> above the chart and compare front grip as lean builds.</p>
    <h3>Drivetrain</h3>
    <p>Select a gear and adjust power for <b>Corner exit</b>. Check the top speed in that gear, where full throttle balances air drag. Increase engine braking to see how closing the throttle slows the rear wheel.</p>
    <h3>Body position</h3>
    <p>Open <b>Rider</b>. Shift forward or back, tuck down or lean off to one side. Watch the rider move and check the front load. Try the same braking test with the rider farther back.</p>
    <p><b>Drag area</b> sets how strongly the air slows the bike. Tucking reduces it. Try <b>Emergency braking</b> with a small and a large value and compare the stopping distance.</p>`],
  ['Geometry', 'drafting-compass', `
    <h2>Change the chassis</h2>
    <p>Open <b>Geometry</b> beside the bike, or <b>Chassis</b> in Bench. <b>Dimensions</b> draws wheelbase, seat height, rake and trail over the bike. Adjust a dimension and watch its line move.</p>
    <h3>Steering geometry</h3>
    <p>Rake is the steering axis angle from vertical. Trail is the distance on the ground between that axis and the front contact point. Rake, fork offset and front tire radius determine trail. Moving the trail slider adjusts offset.</p>
    <p>Run <b>Emergency braking</b> and jump to <b>Peak dive</b>. The drawing follows the moving bike, so compare its rake, trail and seat height with the settings as the bike pitches forward.</p>
    <h3>Weight and rear suspension</h3>
    <p>Change masses, front weight bias or center of mass height. Enable <b>Weight &amp; balance</b> in Overlays to see where the load starts. Adjust the swingarm pivot and angle, then run <b>Corner exit</b> to see how the rear responds to drive.</p>`],
  ['Views & overlays', 'layers', `
    <h2>Inspect the motion</h2>
    <p>Drag to orbit. Scroll or pinch to zoom, or use the buttons in the <b>Scene</b> menu. Pick <b>Side</b> for pitch or <b>Front</b> and <b>Rear</b> for lean. <b>Contact</b> cycles through front tire, rear tire and full bike. Expand the view for more room and press Escape to return.</p>
    <h3>Scene and cutaway</h3>
    <p>The sun button switches between <b>Studio</b>, <b>Engineering</b> and <b>Real world</b>. The real world follows the road surface: an evening track, an overcast one in the wet, or a dirt field. <b>Textured road</b> changes the appearance only. Toggle <b>Rider</b> to see body movement. Open <b>Cutaway</b> and choose <b>Fork</b> or <b>Shock</b> to follow displacement, oil flow, pressure, valve opening and temperature. It opens by itself on the settings that change the inside of a damper. In <b>Compare</b>, each bike stands beside its own damper.</p>
    <h3>Read the overlays</h3>
    <p>Each screen, part, test and lesson turns on the overlays that explain it. Open <b>Overlays</b> to choose others. Your choice stays until you select <b>Automatic</b>.</p>
    <h3>Suspension cards</h3>
    <p>The <b>Front fork</b> and <b>Rear shock</b> cards read wheel travel from full extension, so sag is included.</p>
    <p><b>Compression</b> means the wheel is moving up toward the bike and <b>Rebound</b> means it is extending. <b>Steady</b> is slower than 10 mm/s.</p>
    <p>The large figure is the share of travel in use, with millimeters beside it. On the bar, white marks sag, amber marks the deepest point so far and the red end is the last tenth before the stop.</p>
    <p><b>Dive</b>, <b>Squat</b> and <b>Rise</b> measure the change from rider sag. The last line shows the travel left. It turns to <b>Bottomed out</b> at the end stop and then keeps the time. <b>Topped out</b> means the suspension is fully extended. The scale beside each wheel shows the same travel on the bike.</p>
    <h3>Forces and grip</h3>
    <p><b>Force vectors</b> show vertical load in green, drive or braking in orange and cornering in blue.</p>
    <p><b>Friction circles</b> show how forces share grip. Up means drive, down means braking and sideways means cornering. At the rim the tire has used its available grip. The figure below is the share in use. The rings in a test show the opposite, the grip that is left.</p>
    <p><b>Chain &amp; swingarm</b> marks the swingarm pivot and the direction the chain pulls. It opens with <b>Drivetrain</b> and <b>Linkage</b>.</p>`],
  ['Tests & results', 'flag', `
    <h2>Run a repeatable test</h2>
    <p>Open <b>Tests</b>, pick a picture and press <b>Run</b>. Filter by braking, cornering, bumps, wheel lift or stability. Bump test uses your inputs, starting at 30 km/h if entry speed is below 5 km/h. Other tests script the inputs and entry speed.</p>
    <h3>Read the outcome</h3>
    <p>The card names what changed and lists the main results. <b>Before</b> is the setup you started from and <b>Now</b> is the one on the bike. <b>All results</b> shows the rest. A small mark on each slider shows its earlier value.</p>
    <h3>Change and repeat</h3>
    <p>Move a slider in the card and the test runs again when you let go. It stays at the same moment. <b>Change something else</b> opens a part, where <b>Run</b> repeats the test. <b>Use as before</b> makes the current setup the new reference. Undo and redo sit below the settings of a part and in Bench. Ctrl+Z works everywhere.</p>
    <h3>Pause and replay</h3>
    <p>Drag on the chart or use the arrow keys. The step buttons move 10 ms at a time. The solid orange line is the current run and the dashed line is the one before. Choose travel, load, grip, chassis or dampers above the chart. In the travel chart, the dashed red line marks <b>Full travel</b>. Select a playback speed from 0.02× to 2× to override automatic slow motion.</p>
    <p>Live riding keeps the last 12 seconds. Select <b>Ride</b> at the top to leave a result, or <b>Live ride</b> in Bench.</p>
    <h3>Jump to an event</h3>
    <p>The buttons beside the playback controls pause at events such as <b>Peak dive</b>, <b>Turn-in</b> or <b>Landing</b>. In Countersteering and Steering impulse, toggle <b>Steering ×10</b> for true scale. Magnification caps the displayed angle at 25°. Readouts and graphs always use the simulated angle.</p>
    <p>Wheelie and Stoppie use stronger rider shifts and later lift intervention. <b>Peak lift</b> finds maximum clearance or the minimum load if the wheel stays down.</p>
    <h3>All tests</h3>
    ${Object.values(scenarios).map(([label, speed, , note]) =>
      `<p><b>${label} · ${speed ? speed + ' km/h' : 'Ride inputs'}</b><br>${note}</p>`
    ).join('')}`],
  ['Lessons', 'graduation-cap', `
    <h2>Follow a guided experiment</h2>
    <p>Open <b>Lessons</b> and choose a question. Each lesson supplies its own bike and two configurations, so you can explore without changing your ride.</p>
    <h3>Try Countersteering</h3>
    <ol>
      <li>Choose <b>Opposite input</b> under <b>Jump to a moment</b>. The bars briefly point left as the bike begins a right turn.</li>
      <li>Switch between <b>15° turn</b> and <b>35° turn</b>. Both pause at the same instant. Orange follows the displayed bike and the dashed line shows the other setting.</li>
      <li>Drag either chart forward or choose <b>Settle into the turn</b>. Look for when the steering angle changes sign.</li>
    </ol>
    <p>Use <b>Replay</b> to watch again or <b>Next lesson</b> to continue. <b>Exit lesson</b> restores the original ride, including any A/B comparison.</p>`],
  ['Bench', 'gauge', `
    <h2>Every setting in one place</h2>
    <p>The list on the left shows each group with its main value. Select one to edit it on the right. The bike, the chart and the live measurements stay in view.</p>
    <p>Choose a test above the chart and press <b>Run</b>. After that, an edit repeats the test when you let go. Moving an input that the test scripts, such as the brakes, returns to live riding.</p>
    <p>One recording shows the front and rear together. With a reference run, choose the end to compare beside the chart tabs. <b>Preset</b> restores one group. The reset button beside undo restores the whole bike and the default view.</p>`],
  ['Compare & save', 'columns-2', `
    <h2>Test one change at a time</h2>
    <p><b>Compare</b> keeps the current setup as B. After a test with a change, A is the setup from before. Otherwise A starts as a copy. Both bikes share the bike class and ride inputs.</p>
    <p>The left side lists what differs. <b>Edit A</b> and <b>Edit B</b> open that setup in Bench. <b>Copy B to A</b> makes both the same. Close the comparison with the setup you want to keep. Undo restores the other one.</p>
    <h3>Try slower rebound</h3>
    <ol>
      <li>Select <b>Enduro</b>, open <b>Bench</b> and press <b>Compare</b>. Choose <b>Edit B</b>, open <b>Rear shock</b> and increase rebound damping.</li>
      <li>Run <b>Washboard</b> at 0.2×. Use <b>Split</b> for side-by-side views or <b>Ghost</b> to superimpose the bikes.</li>
      <li>Check rear travel between ridges in the chart. If the shock cannot extend in time, each hit starts deeper in the stroke. This is called packing.</li>
    </ol>
    <h3>Keep a setup</h3>
    <p>Open <b>Setups</b>, name the active configuration and press <b>Save</b>. <b>Load</b> restores a setup in this browser. Exit comparison to load another bike class. Use <b>Delete</b> then <b>Confirm</b> to remove a save. Your current setups also return when you reopen the page in this browser.</p>
    <h3>Share a setup</h3>
    <p>In <b>Setups</b>, choose <b>Copy link</b> to share the current setup or both sides of a comparison. The link holds the settings themselves, so nothing is uploaded. Use <b>Export saved</b> and <b>Import</b> to move your saved setups to another browser.</p>`],
  ['Telemetry', 'activity', `
    <h2>Read every channel</h2>
    <p>The chart button above the recording opens the full telemetry. <b>Load front / rear</b> splits vertical tire load. <b>Grip reserve</b> estimates how much grip remains. <b>Slip</b> means demand exceeds available grip. <b>Lift</b> means the wheel carries almost no load.</p>
    <p><b>Result</b> lists the outcomes of a test. Green marks an improvement. Amber marks a loss and is labeled <b>worse</b>. Results without a color depend on what you want from the bike.</p>
    <p>Drag a plot or select an event under <b>Diagnosis</b> to pause at that frame. Use the arrows to step through the recording and check <b>Readout at cursor</b> for exact sample values.</p>
    <p><b>Ride</b> shows travel, travel velocity and tire load. A flat peak at the travel limit suggests bottoming. A drop to zero load means contact was lost.</p>
    <p><b>Grip</b> shows demand, slip angle, acceleration and temperature. At 100% demand the tire has no reserve left.</p>
    <p><b>Chassis</b> shows steering, torque, frame twist, roll, speed and pitch. <b>Dampers</b> shows pressure, flow and oil temperature. Choose <b>All</b> to see every channel.</p>
    <p>Compare A and B at the same cursor position. <b>Diagnosis</b> lists each setup’s events separately. With one bike, dashed lines show the run before.</p>`],
]

export function showGuide(host) {
  host.innerHTML = `
    <div id="userGuide">
      <nav aria-label="Guide sections">${chapters.map(([name, icon]) =>
        `<button><i data-lucide="${icon}"></i>${name}</button>`
      ).join('')}</nav>
      <select aria-label="Guide section">${chapters.map(([name]) => `<option>${name}</option>`).join('')}</select>
      <article tabindex="0" aria-live="polite"></article>
      <footer>
        <span><b>v${version}</b> · ${commit
          ? `Commit <a href="${repo}/commit/${commit}" target="_blank" rel="noopener">${commit.slice(0, 7)}</a> · <time title="Commit date" datetime="${date}">${date}</time>`
          : 'Git revision unavailable'}</span>
        <span>By <a href="https://github.com/teodoryantcheff" target="_blank" rel="noopener">teodoryantcheff</a> ·
          <a href="${repo}" target="_blank" rel="noopener">GitHub <i data-lucide="arrow-up-right"></i></a></span>
      </footer>
    </div>`
  const buttons = host.querySelectorAll('nav button')
  const select = host.querySelector('select')
  const article = host.querySelector('article')
  function display(index) {
    buttons.forEach((button, i) => button.setAttribute('aria-current', i === index))
    select.selectedIndex = index
    article.innerHTML = chapters[index][2]
    article.scrollTop = 0
  }
  buttons.forEach((button, i) => button.onclick = () => display(i))
  select.onchange = () => display(select.selectedIndex)
  display(0)
}
