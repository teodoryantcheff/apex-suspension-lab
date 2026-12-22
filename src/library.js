import * as setups from './setup.js'

const $ = (s) => document.querySelector(s)
const key = 'apex.lab.v1'
const publicPage = 'https://apex-suspension-lab.pages.dev/'
const same = (x, y) => x.name === y.name && !setups.changedKeys(x, y).length

// Saved setups, files and links. The browser keeps them on this device.
export function showLibrary(host, { a, b, edit, scenario }, onLoad) {
  let saves = []
  try {
    saves = setups.readSaves(JSON.parse(localStorage.getItem(key) || '[]'))
  } catch {}
  host.innerHTML = `<p>Save the current ${b ? (edit ? 'B' : 'A') : ''} configuration in this browser.</p>
    <form id="save"><input aria-label="Setup name" maxlength="42" required placeholder="Setup name"><button>Save</button></form>
    <div class="share">
      <button id="copyLink">Copy link to ${b ? 'A and B' : 'current setup'}</button>
      <button id="exportSetups">Export saved</button><button id="importSetups">Import</button>
      <input id="importFile" type="file" accept=".json,application/json" hidden>
    </div>
    <p id="storageNote" role="status"></p><div id="saved"></div>`
  const say = (text) => ($('#storageNote').textContent = text)
  function save() {
    let stored = true
    try {
      localStorage.setItem(key, JSON.stringify(saves))
    } catch {
      stored = false
      say('Browser storage is unavailable. Export your setups to keep them.')
    }
    list()
    return stored
  }
  $('#copyLink').onclick = async () => {
    // A local copy cannot be opened from a link, so point to the public page.
    const page = location.protocol === 'file:' ? publicPage : location.href.split('#')[0]
    const url = page + '#s=' + setups.encodeLink({ a, b, edit, scenario })
    try {
      await navigator.clipboard.writeText(url)
      say('Link copied. It contains the settings and selected scenario.')
    } catch {
      if (!$('#storageNote')) return
      $('#storageNote').innerHTML = 'Copy this link:<input id="shareLink" readonly aria-label="Setup link">'
      $('#shareLink').value = url
      $('#shareLink').select()
    }
  }
  $('#exportSetups').onclick = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([setups.exportFile(saves)], { type: 'application/json' }))
    link.download = 'apex-setups.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  }
  $('#importSetups').onclick = () => $('#importFile').click()
  $('#importFile').onchange = async (e) => {
    const [file] = e.target.files
    if (!file) return
    const found = setups.importFile(await file.text().catch(() => ''))
    if (!$('#importFile')) return
    e.target.value = ''
    if (!found) return say('That file is not an APEX setup export.')
    const added = found.filter(
      (item) => !saves.some((old) => old.name === item.name && same(old.setup, item.setup)),
    )
    saves.unshift(...added)
    if (save())
      say(added.length ? `Imported ${added.length} setup${added.length > 1 ? 's' : ''}.` : 'No new setups in that file.')
  }
  function list() {
    $('#exportSetups').disabled = !saves.length
    $('#saved').replaceChildren()
    saves.forEach(({ name, setup }, i) => {
      const row = document.createElement('div')
      row.innerHTML =
        '<div><strong></strong><small></small></div><button>Load</button><button>Delete</button>'
      row.querySelector('strong').textContent = name
      row.querySelector('small').textContent = setup.name + ' · ' + setup.fk + ' / ' + setup.rk + ' N/mm'
      const [load, del] = row.querySelectorAll('button')
      load.disabled = !!b && setup.name !== a.name
      if (load.disabled) load.title = 'Exit comparison first to switch motorcycles'
      load.onclick = () => onLoad(name, { ...setup })
      del.onclick = () => {
        if (del.textContent === 'Delete') {
          del.textContent = 'Confirm'
          return
        }
        saves.splice(i, 1)
        save()
      }
      $('#saved').append(row)
    })
  }
  $('#save').onsubmit = (e) => {
    e.preventDefault()
    const input = $('#save input')
    if (!input.value.trim()) return
    saves.unshift({ name: input.value.trim(), setup: { ...(edit ? b : a) } })
    input.value = ''
    save()
  }
  list()
}
