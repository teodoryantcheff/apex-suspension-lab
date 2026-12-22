import './gauges.css'
import { ends, shiftText, stopText, travelPast, travelState } from './travel.js'

// The suspension cards: travel used, direction, dive or squat, and what is left
// before the end stop. The layout reserves their place on every screen.
const ARROW = 'M12 4v16m-6-6 6 6 6-6'
function card(end) {
  const el = document.createElement('div')
  el.className = 'sg'
  el.dataset.end = end
  el.setAttribute('role', 'group')
  el.setAttribute('aria-label', ends[end].name)
  el.innerHTML = `<p><b>${ends[end].name}<i class="sg-side"></i></b><span class="sg-mode"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ARROW}"/></svg><span></span></span></p>
<div class="sg-main"><strong></strong><small>%<span> used</span></small><span></span></div>
<div class="sg-bar" aria-hidden="true"><i></i><em title="Sag"></em><u></u></div>
<div class="sg-foot"><span></span><span><b></b><i> out</i></span></div>`
  const $ = (selector) => el.querySelector(selector)
  const shift = $('.sg-foot > span'),
    stop = $('.sg-foot b')
  const parts = { side: $('.sg-side'), mode: $('.sg-mode span'), used: $('strong'), travel: $('.sg-main > span'), shift, stop }
  const text = (key, value) => parts[key].textContent !== value && (parts[key].textContent = value)
  return {
    el,
    // `past` is what travelPast() found up to this frame.
    update(s, past, side = '') {
      text('side', side)
      const now = travelState(s, end)
      const down = !!s.crash
      const bottomed = !down && past.hit >= 0
      el.dataset.mode = down ? 'Steady' : now.mode
      el.dataset.stop = down ? 'down' : now.stop
      el.classList.toggle('sg-hit', bottomed)
      text('mode', down ? 'Fallen' : now.mode)
      text('used', down ? '–' : String(Math.round(now.used * 100)))
      text('travel', down ? '' : `${Math.round(now.travel)} of ${Math.round(now.limit)} mm`)
      text('shift', down ? 'No reading after a fall' : shiftText(end, now.shift))
      // A stop is touched for a few hundredths of a second. Remember it.
      text('stop', down ? '' : bottomed && !now.stop ? `Bottomed ${(past.hit / 100).toFixed(2)} s` : now.stop === 'bottom' ? 'Bottomed' : stopText(now))
      el.style.setProperty('--used', down ? 0 : now.used)
      el.style.setProperty('--rest', now.rest)
      el.style.setProperty('--peak', Math.min(1, past.peak / now.limit))
    },
  }
}

// Fills `host` with one or both ends. `side` names the setup when there are two. `frames` and `index` give the peak so far.
const hosts = new WeakMap()
export function gauges(host, s, { frames, index, live, show = ['f', 'r'], side }) {
  let cards = hosts.get(host)
  if (!cards) {
    cards = { f: card('f'), r: card('r') }
    host.append(cards.f.el, cards.r.el)
    hosts.set(host, cards)
  }
  for (const end of ['f', 'r']) {
    cards[end].el.hidden = !show.includes(end)
    if (!show.includes(end)) continue
    const past = travelPast(frames, index, end, live)
    // The clock of a live ride has no start to count from.
    cards[end].update(s, live && past.hit >= 0 ? { ...past, hit: s[end].bottom ? past.hit : -1 } : past, side)
  }
}
