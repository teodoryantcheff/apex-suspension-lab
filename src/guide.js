import { scenarios } from './runs.js'
import './guide.css'

const repo = 'https://github.com/teodoryantcheff/apex-suspension-lab'
const { version, commit, date } = __APP_INFO__

const chapters = [
  ['Overview', 'motorbike', `
    <h2>What happens when you brake?</h2>
    <p>APEX lets you slow down a motorcycle’s response, see where the load goes and measure how much grip each tire has left. Try a guided lesson or change one setting and run two bikes through the same event.</p>
    <h3>Your first experiment</h3>
    <ol>
      <li>Close this guide and choose <b>Supersport</b> in the top bar. Pick <b>Emergency braking</b> beside <b>Run</b>, then press <b>Run</b>.</li>
      <li>Select <b>Peak dive</b> to pause when the fork is most compressed. Check the front travel label and the front share of <b>Weight distribution</b>.</li>
      <li>Open <b>View details</b> and drag the travel chart back to the start. As you move forward, watch the rear tire load fall while the front fork compresses.</li>
    </ol>
    <p>Choose <b>Live ride</b> to take control again. On a phone, scroll past the bike and telemetry to find the controls.</p>
    <p class="caveat"><b>Model limits</b> · Use these experiments to compare trends. Tire forces, hydraulics, rider motion and crashes are approximations. The presets haven’t been calibrated against real motorcycles. Use bike-specific data for real settings.</p>`],
  ['Ride', 'sliders-horizontal', `
    <h2>Control the bike</h2>
    <p>Choose a bike class in the top bar. Changing class replaces your current tuning. <b>Reset</b> restores the selected preset and the default view. Use the undo arrow above <b>Run</b> to bring a replaced setup back.</p>
    <h3>Rider inputs</h3>
    <p>Set <b>Entry speed</b> in km/h. Throttle, the two brakes and air drag change speed as you ride. Move <b>Lean angle</b> left or right to request a turn. The balance aid steers to reach that angle.</p>
    <p>Change <b>Road surface</b> and watch grip reserve at the same lean. Under <b>More ride settings</b>, hold entry speed to isolate a change without drag, trim the steering or set the height for Bump test. Textured road changes the appearance.</p>
    <h3>Steering &amp; stability</h3>
    <p>Try different steering damper and frame stiffness values in Steering impulse. To steer directly above walking speed, enable <b>Manual bar torque</b>. This replaces lean and trim assistance. Positive torque turns the bars right. Double-click the slider to release it.</p>
    <p><b>Simulate loss of control</b> disables lift intervention and allows simplified falls. Reset after an impact to try again.</p>`],
  ['Setup', 'settings-2', `
    <h2>Tune the suspension</h2>
    <p>Select <b>Front fork</b> or <b>Rear shock</b>. Run <b>Bump test</b>, then change one setting. The test repeats when you let go. Check how far the wheel moves and how quickly it settles.</p>
    <h3>Spring and sag</h3>
    <p>Spring rate sets the force needed per millimeter of wheel travel. Progression adds resistance deeper in the stroke. Sag is the travel already used at rest. Compare the bike alone (free sag) with the rider aboard (rider sag).</p>
    <p>Choose a target percentage and press <b>Set preload for target sag</b>. Check the resulting sag and remaining travel before changing damping.</p>
    <h3>Damping</h3>
    <p>Drag the force curve or use the sliders. Compression damping resists inward motion. Rebound damping slows extension. Low and high speed refer to how fast the damper moves, even when road speed stays constant.</p>
    <h3>Internals and linkage</h3>
    <p>Adjust oil temperature or viscosity, seal friction, shims, gas pressure and end stops. Use <b>Cutaway</b> to see the response. A smaller fork air gap adds resistance near full compression. At the rear, change linkage ratio or shock stroke and check usable wheel travel.</p>`],
  ['Tires', 'disc-3', `
    <h2>Explore traction and rider position</h2>
    <h3>Compound and tire settings</h3>
    <p>Pick a compound, then set radius, pressure and temperature separately for each tire. Check hot pressure and grip factor. Use the focus button by the zoom controls to inspect each contact patch.</p>
    <p>Try <b>Trail braking</b> with two starting temperatures. Open <b>View details → Grip</b> and compare front grip demand as lean builds.</p>
    <h3>Drivetrain</h3>
    <p>Select a gear and adjust power for <b>Corner exit</b>. Check the top speed in that gear, where full throttle balances air drag. Increase engine braking to see how closing the throttle slows the rear wheel.</p>
    <h3>Body position</h3>
    <p>Shift forward or back, tuck down or lean off to one side. Watch the rider move and check front load and center of mass height. Try the same braking input with the rider farther back.</p>
    <p><b>Drag area</b> sets how strongly the air slows the bike. Tucking reduces it. Try <b>Emergency braking</b> with a small and a large value and compare the stopping distance.</p>`],
  ['Geometry', 'drafting-compass', `
    <h2>Change the chassis</h2>
    <p>Choose <b>Side</b> and enable <b>Rake &amp; trail</b> in Overlays. Adjust wheelbase, seat height or steering dimensions and watch the construction lines.</p>
    <h3>Steering geometry</h3>
    <p>Rake is the steering axis angle from vertical. Trail is the distance on the ground between that axis and the front contact point. Rake, fork offset and front tire radius determine trail. Moving the trail slider adjusts offset.</p>
    <p>Run <b>Emergency braking</b> and jump to <b>Peak dive</b>. Compare the live rake, trail and seat height with the start of the run as the bike pitches forward.</p>
    <h3>Weight and rear suspension</h3>
    <p>Change masses, front weight bias or center of mass height. Enable <b>Weight &amp; balance</b> to see where the load starts. Adjust the swingarm pivot and angle, then run <b>Corner exit</b> to see how the rear responds to drive.</p>`],
  ['Views & overlays', 'layers', `
    <h2>Inspect the motion</h2>
    <p>Drag to orbit. Scroll, pinch or use <b>− / +</b> to zoom. Pick <b>Side</b> for pitch or <b>Front</b> and <b>Rear</b> for lean. The focus button cycles through front tire, rear tire and full bike. Expand the view for more room and press Escape or the same button to return.</p>
    <h3>Scene and cutaway</h3>
    <p>The sun menu switches between <b>Studio</b>, <b>Engineering</b> and <b>Real world</b>. Toggle <b>Rider</b> to see body movement. Open <b>Cutaway</b> and choose <b>Fork</b> or <b>Shock</b> to follow displacement, oil flow, pressure, valve opening and temperature.</p>
    <h3>Read the overlays</h3>
    <p><b>Suspension travel</b> measures wheel movement from full extension, including sag. Turn on contact patches, lean angle or path and heading to follow a turn.</p>
    <p><b>Force vectors</b> show vertical load in green, drive or braking in orange and cornering in blue.</p>
    <p><b>Friction circles</b> show how forces share grip. Up means drive, down means braking and sideways means cornering. At the rim the tire has used its available grip.</p>`],
  ['Scenarios & replay', 'flag', `
    <h2>Run a repeatable test</h2>
    <p>Choose a scenario, then press <b>Run</b> to record and play the test. Bump test uses your inputs, starting at 30 km/h if entry speed is below 5 km/h. Other tests script the inputs and entry speed.</p>
    <h3>Pause and replay</h3>
    <p>Drag the timeline or step 10 ms at a time. Live riding keeps the last 12 seconds. Select a playback speed from 0.02× to 2× to override automatic slow motion. Choose <b>Live ride</b> to leave replay.</p>
    <h3>Read the outcome</h3>
    <p>The strip below the bike names the main result, such as stopping distance or exit speed. Select it to see every result for the run, with setup B or the previous run beside it.</p>
    <h3>Change and compare</h3>
    <p>Edit a setup, tire or geometry setting during a scenario. It runs again when you let go and stays at the same moment. <b>View details</b> shows the previous run as dashed lines. The line above <b>Run</b> names the last change, with arrows to undo and redo. Moving an input that the scenario scripts, such as the brakes, returns to live riding.</p>
    <h3>Jump to an event</h3>
    <p>In Countersteering or Steering impulse, select <b>Opposite lock</b> or <b>Peak wobble</b>. Toggle <b>Steering ×10</b> for true scale. Magnification caps the displayed angle at 25°. Readouts and graphs always use the simulated angle.</p>
    <p>Wheelie and Stoppie use stronger rider shifts and later lift intervention. <b>Peak lift</b> finds maximum clearance or the minimum load if the wheel stays down. Try <b>Peak dive</b> under braking or <b>Landing</b> after a jump. Close Cutaway and tire inspection to see these shortcuts.</p>
    <h3>Scenario directory</h3>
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
  ['Compare & save', 'columns-2', `
    <h2>Test one change at a time</h2>
    <p><b>Compare</b> copies A into B and selects B for editing. Both bikes share the bike class and ride inputs. Use <b>Edit A</b> and <b>Edit B</b> to change their setups independently. The copy button overwrites the other side with the active setup.</p>
    <h3>Try slower rebound</h3>
    <ol>
      <li>Select <b>Enduro</b>, enable <b>Compare</b> and open <b>Setup → Rear shock</b> on B. Increase rebound damping.</li>
      <li>Run <b>Washboard</b> at 0.2×. Use <b>Split</b> for side-by-side views or <b>Ghost</b> to superimpose the bikes.</li>
      <li>Open <b>View details</b>. Check rear travel between ridges. If the shock cannot extend in time, each hit starts deeper in the stroke. This is called packing.</li>
    </ol>
    <h3>Keep a setup</h3>
    <p>Open <b>Setups</b>, name the active configuration and press <b>Save</b>. Save B before turning off Compare, which keeps only A. <b>Load</b> restores a setup in this browser. Exit comparison to load another bike class. Use <b>Delete</b> then <b>Confirm</b> to remove a save. Your current setups also return when you reopen the page in this browser.</p>
    <h3>Share a setup</h3>
    <p>In <b>Setups</b>, choose <b>Copy link</b> to share the current setup or both sides of a comparison. The link holds the settings themselves, so nothing is uploaded. Use <b>Export saved</b> and <b>Import</b> to move your saved setups to another browser.</p>`],
  ['Telemetry', 'activity', `
    <h2>Read the results</h2>
    <p>The strip below the bike follows the active setup. <b>Weight distribution</b> splits vertical tire load between front and rear. <b>Grip reserve</b> estimates how much grip remains. <b>Slip</b> means demand exceeds available grip. <b>Lift</b> means the wheel carries almost no load.</p>
    <h3>View details</h3>
    <p><b>Result</b> lists the outcomes of a scenario. Green marks an improvement and orange a loss. Results without a color depend on what you want from the bike.</p>
    <p>Drag a plot or select an event under <b>Diagnosis</b> to pause at that frame. Use the arrows to step through the recording and check <b>Readout at cursor</b> for exact sample values.</p>
    <p><b>Ride</b> shows travel, travel velocity and tire load. A flat peak at the travel limit suggests bottoming. A drop to zero load means contact was lost.</p>
    <p><b>Grip</b> shows demand, slip angle, acceleration and temperature. At 100% demand the tire has no reserve left.</p>
    <p><b>Chassis</b> shows steering, torque, frame twist, roll, speed and pitch. <b>Dampers</b> shows pressure, flow and oil temperature. Choose <b>All</b> to see every channel.</p>
    <p>Compare A and B at the same cursor position. <b>Diagnosis</b> lists each setup’s events separately. With one bike, adjust a setting during a scenario to see the previous run as dashed lines.</p>`],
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
