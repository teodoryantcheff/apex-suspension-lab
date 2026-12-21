import { lessons, checkpoints } from './lessons.js'
import { compute } from './compute.js'
import { preset } from './physics.js'
import './classroom.css'
const pad = (n) => String(n).padStart(2, '0')
export function catalog() {
  return (
    '<p>Choose an experiment. Your current ride and setups will be restored when you leave.</p><div id="catalog">' +
    lessons
      .map(
        (lesson, i) =>
          `<button data-lesson="${i}"><span>${pad(i + 1)}</span><div><strong>${lesson.title}</strong><small>${lesson.question}</small></div></button>`,
      )
      .join('') +
    '</div>'
  )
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
 <svg viewBox="0 0 300 67" preserveAspectRatio="none" aria-label="${title} in ${unit}">
 <path stroke="#d4d8df" d="M0 ${y(0)}h300"/><polyline fill="none" stroke="#969da9" stroke-width="1.5" stroke-dasharray="4 3" points="${path(other)}"/>
 <polyline fill="none" stroke="#f5500c" stroke-width="2" points="${path(current)}"/>
 <g stroke="#1b2029"><path d="M0 0V67"/><circle fill="white" r="3" stroke-width="2"/></g></svg></div>`
}
export function showLesson(host, experiment, active, { seek, select, leave, start }) {
  const { lesson, tracks, index } = experiment
  const frames = tracks[active],
    steps = checkpoints(lesson, frames),
    last = frames.length - 1
  host.innerHTML = `
 <div class="ls-top"><button class="ls-index">Lessons &nbsp; / &nbsp; ${pad(index + 1)} of ${lessons.length}</button><button class="ls-exit">Exit lesson</button></div>
 <div class="ls-body">
 <h2>${lesson.title}</h2><p>${lesson.question}</p>
 <nav>${lesson.choices.map(([name], i) => `<button aria-pressed="${i === active}">${name}</button>`).join('')}</nav>
 <div class="ls-plots">${lesson.metrics.map((m) => plot(m, frames, tracks[1 - active])).join('')}</div>
 <div class="ls-key"><span>Displayed</span><span>${lesson.choices[1 - active][0]}</span></div>
 <h4>Jump to a moment</h4>
 <div class="ls-steps">${steps.map((s) => `<button><small>${(s.index / 100).toFixed(2)} s</small>${s.title}</button>`).join('')}</div>
 <p class="ls-note"></p>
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
      circle: el.querySelector('circle'),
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
      circle,
      line,
      output,
      metric: [, unit, read],
    } of graphs) {
      const val = read(frames[pos])
      output.textContent = val.toFixed(unit === '°' || unit === 'g' ? 2 : 1) + ' ' + unit
      indicator.setAttribute('transform', 'translate(' + (pos / last) * 300 + ' 0)')
      circle.setAttribute('cy', line.points.getItem(pos).y)
    }
  }
}
