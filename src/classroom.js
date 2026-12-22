import { lessons, checkpoints } from './lessons.js'
import { compute } from './compute.js'
import { preset } from './physics.js'
import './classroom.css'
const pictures = import.meta.glob('../assets/tests/*.webp', { eager: true, import: 'default' })
// What each lesson teaches, by course.
const takeaways = {
  counter: 'Why the bars first turn away from the bend',
  trail: 'How braking dive shortens the trail',
  wash: 'Why slow rebound uses up the stroke',
  jump: 'How a fork copes when its stroke runs out',
  exit: 'How the swingarm pivot changes squat',
  slide: 'Why sudden rear grip can upset the bike',
  bump: 'How tire pressure shapes the first hit',
  panic: 'How the rider moves load between the tires',
  corner: 'Why a bump feels different when leaned over',
  wobble: 'How damping calms a kick at the bars',
}
export function catalog() {
  return `<div class="lp">
  <h2>What do you want to understand?</h2>
  <p>Each lesson builds on the ones before it, so start at 1. Your ride and setups come back when you leave.</p>
  <div id="catalog">${lessons
    .map(
      (lesson, i) => `<button type="button" data-lesson="${i}">
    <img src="${pictures[`../assets/tests/${lesson.course}.webp`]}" alt="" />
    <span><strong><i>${i + 1}</i>${lesson.title}</strong><small>${takeaways[lesson.course] || lesson.question}</small></span>
  </button>`,
    )
    .join('')}</div>
  </div>`
}
export async function experiment(index, wanted) {
  const lesson = lessons[index]
  const setups = lesson.choices.map(([, changes]) => ({ ...preset(lesson.bike || 'Supersport'), ...changes }))
  const tracks = await compute(setups.map((settings) => ({ settings, course: lesson.course, duration: 0 })), wanted)
  return { lesson, setups, tracks, index }
}
function plot(metric, frames, reference) {
  const [title, unit, read] = metric
  const current = frames.map(read),
    other = reference.map(read)
  const lo = Math.min(0, ...current, ...other),
    hi = Math.max(0, ...current, ...other)
  const y = (v) => 59 - ((v - lo) * 52) / (hi - lo || 1)
  const path = (series) =>
    series.map((v, i) => `${((300 * i) / (series.length - 1)).toFixed(1)},${y(v).toFixed(2)}`).join(' ')
  return `<div class="ls-plot">
 <label>${title}<b></b></label>
 <svg viewBox="0 0 300 67" preserveAspectRatio="none" role="img" aria-label="${title} in ${unit}">
 <path class="ls-zero" d="M0 ${y(0)}h300"/><polyline class="ls-other" points="${path(other)}"/>
 <polyline class="ls-now" points="${path(current)}"/>
 <g><path d="M0 0V67"/><path class="ls-dot"/><path class="ls-dot"/></g></svg></div>`
}
export function showLesson(host, experiment, active, { seek, select, leave, start }) {
  const { lesson, tracks, index } = experiment
  const frames = tracks[active],
    steps = checkpoints(lesson, frames),
    last = frames.length - 1
  host.innerHTML = `
 <div class="ls-top"><button class="ls-index">‹ All lessons</button><span>${index + 1} of ${lessons.length}</span><button class="ls-exit">Exit lesson</button></div>
 <div class="ls-body">
 <h2>${lesson.title}</h2><p class="ls-question">${lesson.question}</p>
 <nav aria-label="Setup on screen">${lesson.choices.map(([name], i) => `<button aria-pressed="${i === active}">${name}</button>`).join('')}</nav>
 <h4>Jump to a moment</h4>
 <div class="ls-steps">${steps.map((s) => `<button><small>${(s.index / 100).toFixed(2)} s</small>${s.title}</button>`).join('')}</div>
 <div class="ls-plots">${lesson.metrics.map((m) => plot(m, frames, tracks[1 - active])).join('')}</div>
 <div class="ls-key"><span>${lesson.choices[active][0]}, on screen</span><span>${lesson.choices[1 - active][0]}</span></div>
 <p class="ls-note" aria-live="polite"></p>
 </div><div class="ls-bottom"><button class="ls-replay">Replay</button><button class="ls-next">${index + 1 === lessons.length ? 'Finish lessons' : 'Next lesson →'}</button></div>`
  const $ = (sel) => host.querySelector(sel)
  $('.ls-exit').onclick = leave
  $('.ls-index').onclick = () => document.querySelector('#lessons').click()
  $('.ls-next').onclick = () => (index + 1 === lessons.length ? leave() : start(index + 1))
  $('.ls-replay').onclick = () => select(active, true)
  host.querySelectorAll('nav button').forEach(
    (el, i) =>
      (el.onclick = () => {
        if (i !== active) select(i, false)
      }),
  )
  const jumps = host.querySelectorAll('.ls-steps button')
  jumps.forEach((el, i) => (el.onclick = () => seek(steps[i].index)))
  const graphs = [...host.querySelectorAll('.ls-plot')].map((el, i) => {
    const svg = el.querySelector('svg')
    const scrub = (e) => {
      const box = svg.getBoundingClientRect()
      seek(((e.clientX - box.left) / box.width) * last)
    }
    svg.onpointerdown = (e) => {
      svg.setPointerCapture(e.pointerId)
      scrub(e)
    }
    svg.onpointermove = (e) => {
      if (svg.hasPointerCapture(e.pointerId)) scrub(e)
    }
    return {
      indicator: el.querySelector('g'),
      dots: el.querySelectorAll('.ls-dot'),
      line: el.querySelectorAll('polyline')[1],
      output: el.querySelector('b'),
      metric: lesson.metrics[i],
    }
  })
  let previous = -1
  return (pos) => {
    const activeStep = Math.max(
      0,
      steps.findLastIndex((s) => s.index <= pos),
    )
    if (activeStep !== previous) {
      previous = activeStep
      jumps.forEach((el, i) => el.setAttribute('aria-current', i === activeStep))
      $('.ls-note').textContent = steps[activeStep].body
    }
    for (const {
      indicator,
      dots,
      line,
      output,
      metric: [, unit, read],
    } of graphs) {
      const val = read(frames[pos])
      output.textContent = val.toFixed(unit === '°' || unit === 'g' ? 2 : 1) + ' ' + unit
      indicator.setAttribute('transform', 'translate(' + (pos / last) * 300 + ' 0)')
      // Zero-length strokes stay round although the plot is stretched.
      for (const dot of dots) dot.setAttribute('d', 'M0 ' + line.points.getItem(pos).y + 'h0')
    }
  }
}
