// Each lesson runs the same deterministic experiment twice. An orange trace
// follows the visible bike. Its grey reference uses the other setup.
const deg = 180 / Math.PI
const travel = ['Rear travel', 'mm', (s) => s.r.travel]
const fork = ['Front travel', 'mm', (s) => s.f.travel]
const steering = ['Steering', '°', (s) => s.steer * deg]
const roll = ['Lean', '°', (s) => s.lean]
const load = ['Front load', 'N', (s) => s.f.normal]
const angular = ['Bar speed', '°/s', (s) => s.steerRate * deg]
const slip = ['Rear slip', '%', (s) => 100 * s.r.slip]
const peak =
  (fn, from = 0, to = Infinity) =>
  (frames) => {
    let best = 0,
      score = -Infinity
    frames.forEach((s, i) => {
      if (s.time >= from && s.time <= to && fn(s) > score) {
        best = i
        score = fn(s)
      }
    })
    return best / 100
  }
export const lessons = [
  {
    title: 'Countersteering',
    course: 'counter',
    camera: 'Front',
    layers: ['Lean angle', 'Force vectors'],
    focus: 'fork',
    speed: 0.1,
    question: 'Which way does the front wheel turn first?',
    choices: [
      ['15° turn', { turnTarget: 15 }],
      ['35° turn', { turnTarget: 35 }],
    ],
    metrics: [steering, roll],
    steps: [
      [
        0.19,
        'Approach',
        'The bike is upright. Positive angles point right. Watch the orange steering trace as the rider requests a right turn.',
      ],
      [
        peak((s) => -s.steer, 0.25, 0.6),
        'Opposite input',
        'The bars briefly turn left. The contact forces and wheel gyros start the bike rolling right.',
      ],
      [
        1.65,
        'Settle into the turn',
        'The bars turn into the bend as lean settles. Switch targets and compare how much opposite steering each turn needs.',
      ],
    ],
  },
  {
    title: 'Trail braking',
    course: 'trail',
    camera: 'Side',
    layers: ['Suspension', 'Rake & trail'],
    focus: 'fork',
    speed: 0.5,
    question: 'How does fork dive change steering geometry?',
    choices: [
      ['Soft fork', { fk: 14 }],
      ['Firm fork', { fk: 24 }],
    ],
    metrics: [fork, ['Trail', 'mm', (s) => s.trail]],
    steps: [
      [
        0.04,
        'Approach',
        'The vertical and inclined guides meet the road at different points. The distance from the steering axis intercept to the contact point is trail.',
      ],
      [
        peak((s) => s.f.travel, 0, 1.3),
        'Brake dive',
        'The front carries more load. As the fork compresses, the chassis pitches forward and the steering axis steepens. Compare the minimum trail.',
      ],
      [
        3.45,
        'Brake release',
        'The rider trades braking demand for cornering. Follow trail as the fork extends and the bike settles at lean.',
      ],
    ],
  },
  {
    title: 'Rebound packing',
    course: 'wash',
    bike: 'Enduro',
    camera: 'Side',
    layers: ['Suspension'],
    focus: 'shock',
    speed: 0.25,
    question: 'Can the shock recover before the next ridge?',
    choices: [
      ['Fast return', { rb: 30, rhb: 18 }],
      ['Slow return', { rb: 115, rhb: 116 }],
    ],
    metrics: [travel, ['Rear load', 'N', (s) => s.r.normal]],
    steps: [
      [
        0.4,
        'First ridge',
        'Watch the rear tire. The first rise compresses the suspension and stores energy in the spring.',
      ],
      [
        1.45,
        'Repeated hits',
        'Compare the low points between peaks. Higher troughs mean the shock has less travel left for the next hit.',
      ],
      [
        3.5,
        'Recovery',
        'The ridges end. Compare how quickly each setup returns to its loaded position and check the load trace for gaps in contact.',
      ],
    ],
  },
  {
    title: 'Bottoming out',
    course: 'jump',
    bike: 'Motocross',
    camera: 'Side',
    layers: ['Suspension', 'Force vectors'],
    focus: 'fork',
    speed: 0.25,
    question: 'What happens when the fork runs out of travel?',
    choices: [
      ['Soft landing setup', { fk: 4.5, fc: 18, fhi: 10, oil: 190 }],
      ['More support', { fk: 11, fc: 65, fhi: 65, oil: 85 }],
    ],
    metrics: [fork, ['Body acceleration', 'g', (s) => s.verticalG]],
    steps: [
      [
        0.57,
        'Launch',
        'The ramp pushes the wheels upward. Watch how much stroke each fork uses before takeoff.',
      ],
      [
        0.86,
        'Flight',
        'With the wheels unloaded the springs extend. The load arrows disappear when contact is lost.',
      ],
      [
        peak((s) => s.f.travel, 0.93),
        'Touchdown',
        'Compare the travel peak with the fork limit and the spike in body acceleration. The final part of the stroke includes the air spring and bump stop.',
      ],
    ],
  },
  {
    title: 'Chain pull and squat',
    course: 'exit',
    camera: 'Chain side',
    layers: ['Chain & swingarm', 'Suspension'],
    focus: 'shock',
    speed: 0.5,
    question: 'How does swingarm geometry affect acceleration?',
    choices: [
      ['Low pivot', { pivot: 380 }],
      ['High pivot', { pivot: 490 }],
    ],
    metrics: [travel, ['Chain tension', 'N', (s) => s.chain]],
    steps: [
      [
        0.25,
        'Coasting',
        'The bike starts banked over. Look at the loaded rear position before the rider adds power.',
      ],
      [
        1.8,
        'Drive',
        'Load moves rearward. Chain pull and the tire force acting through the swingarm can oppose compression.',
      ],
      [
        3.35,
        'Compare squat',
        'Switch pivot heights. Compare rear travel with the same throttle ramp. The shock responds to both geometry and load transfer.',
      ],
    ],
  },
  {
    title: 'Rear grip recovery',
    course: 'slide',
    camera: 'Rear',
    layers: ['Force vectors'],
    focus: 'rear',
    speed: 0.25,
    question: 'Why can restoring rear grip upset the chassis?',
    choices: [
      ['Gradual release', { release: 0.85 }],
      ['Abrupt release', { release: 0.05 }],
    ],
    metrics: [slip, ['Rear slip angle', '°', (s) => s.r.angle * deg]],
    steps: [
      [
        1.55,
        'Steady corner',
        'The rear contact patch supports the turn. Watch the wheel speed and lateral slip as drive rises.',
      ],
      [
        2.32,
        'Rear breakaway',
        'Drive competes with cornering for available grip. A spinning rear wheel can step sideways.',
      ],
      [
        2.65,
        'Grip returns',
        'When the rear regains side force while misaligned, it can roll the bike sharply upright. Compare release rates. Crash flags are model estimates.',
      ],
    ],
  },
  {
    title: 'Tire compliance',
    course: 'bump',
    camera: 'Front tire',
    layers: ['Tire contact patches', 'Force vectors'],
    focus: 'front',
    speed: 0.1,
    question: 'How does tire pressure change the first impact?',
    choices: [
      ['Lower pressure', { fbar: 1.75, speed: 45 }],
      ['Higher pressure', { fbar: 2.75, speed: 45 }],
    ],
    metrics: [['Deflection', 'mm', (s) => Math.max(0, s.f.deflection)], load],
    steps: [
      [
        0,
        'Loaded tire',
        'This close-up shows the flattened contact region. Compare the static deflection under the same load.',
      ],
      [
        peak((s) => s.f.deflection, 0, 0.2),
        'First impact',
        'The tire deforms before the sprung mass has time to move. The model links pressure to vertical stiffness.',
      ],
      [
        0.26,
        'After the bump',
        'Look for a zero in the load trace. Changing stiffness can change both peak force and the time the wheel stays in contact.',
      ],
    ],
  },
  {
    title: 'Rider position',
    course: 'panic',
    camera: 'Side',
    rider: true,
    layers: ['Suspension', 'Weight & balance', 'Force vectors'],
    focus: 'cg',
    speed: 0.5,
    question: 'What changes when the rider moves forward?',
    choices: [
      ['Sit back', { shift: -145 }],
      ['Move forward', { shift: 145 }],
    ],
    metrics: [load, ['Rear load', 'N', (s) => s.r.normal]],
    steps: [
      [
        0,
        'Static balance',
        'The highlighted center of mass includes the rider. Compare the initial load carried by each tire.',
      ],
      [
        0.62,
        'Braking',
        'Deceleration transfers load toward the front tire. Look at the rear load before and after the rider moves.',
      ],
      [
        peak((s) => -s.r.normal, 0.7, 3),
        'Rear lift margin',
        'A low rear load leaves little capacity for braking at that tire. Zero means it has lifted. Compare the two curves.',
      ],
    ],
  },
  {
    title: 'Bumps at lean',
    course: 'corner',
    camera: 'Front',
    layers: ['Suspension', 'Lean angle', 'Force vectors'],
    focus: 'front',
    speed: 0.2,
    question: 'What changes when the same bump arrives mid-turn?',
    choices: [
      ['Upright', { cornerLean: 0 }],
      ['42° lean', { cornerLean: 42 }],
    ],
    metrics: [fork, ['Front demand', '%', (s) => 100 * s.f.use]],
    steps: [
      [
        0.6,
        'Approach',
        'When leaned over, the suspension axis tilts with the bike. The road still pushes upward while the tires supply cornering force.',
      ],
      [
        peak((s) => s.f.travel, 0.92, 1.1),
        'Front impact',
        'Compare the fork travel peak with the upright pass. The same vertical step acts through a different suspension angle.',
      ],
      [
        1.12,
        'Regain contact',
        'As the bike rebounds, look at the Front demand chart. More than 100% exceeds the modeled friction limit.',
      ],
    ],
  },
  {
    title: 'Steering wobble',
    course: 'wobble',
    camera: 'Front',
    layers: ['Force vectors'],
    focus: 'fork',
    speed: 0.1,
    question: 'How quickly can the steering head settle?',
    choices: [
      ['Light damping', { damper: 0 }],
      ['Heavy damping', { damper: 13 }],
    ],
    metrics: [steering, angular],
    steps: [
      [
        0.17,
        'Straight running',
        'Both passes start at the same speed. A brief pulse of torque at the bars will disturb the front end.',
      ],
      [
        peak((s) => Math.abs(s.steer), 0.21, 0.38),
        'Steering kick',
        'The pulse ends after 60 ms. Trail, tire forces and the steering assembly now determine how the bars return.',
      ],
      [
        0.68,
        'Ring-down',
        'Compare the oscillations after the pulse. A damper resists steering velocity. Large sustained swings are sometimes called a tank slapper.',
      ],
    ],
  },
]
export function checkpoints(lesson, frames) {
  return lesson.steps.map(([time, title, body]) => ({
    index: Math.min(frames.length - 1, Math.round((typeof time === 'function' ? time(frames) : time) * 100)),
    title,
    body,
  }))
}
