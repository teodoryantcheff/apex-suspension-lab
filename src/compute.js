import { record } from './playback.js'
import RunWorker from './worker.js?worker&inline'

// Integrate runs away from the page so playback and input stay responsive. Two
// workers cover both sides of a comparison. The worker source is bundled into
// the page. Browsers that refuse to start one record on the main thread instead.
const waiting = []
let workers = null

function local({ job, resolve, reject }) {
  try {
    resolve(record(job.settings, job.course, job.duration))
  } catch (error) {
    reject(error)
  }
}
function disable() {
  const unfinished = [...workers.flatMap((worker) => worker.task ?? []), ...waiting.splice(0)]
  for (const worker of workers) worker.terminate()
  workers = []
  for (const task of unfinished) {
    if (task.wanted()) local(task)
    else task.resolve(null)
  }
}
// Jobs wait here rather than inside a worker so that outdated ones can be dropped.
function next(worker) {
  worker.task = null
  while (waiting.length) {
    const task = waiting.shift()
    if (!task.wanted()) {
      task.resolve(null)
      continue
    }
    worker.task = task
    worker.postMessage(task.job)
    return
  }
}
function start() {
  workers = []
  try {
    for (let i = 0; i < 2; i++) {
      const worker = new RunWorker()
      worker.onmessage = ({ data }) => {
        const { task } = worker
        if (data.error) task.reject(new Error(data.error))
        else task.resolve(data.track)
        next(worker)
      }
      worker.onerror = (event) => {
        event.preventDefault()
        if (workers.length) disable()
      }
      workers.push(worker)
    }
  } catch {
    disable()
  }
}
// Resolves to one recording per job. Jobs nobody is waiting for resolve to null.
export function compute(jobs, wanted = () => true) {
  if (!workers) start()
  const tracks = jobs.map(
    (job) =>
      new Promise((resolve, reject) => {
        const task = { job, wanted, resolve, reject }
        if (workers.length) waiting.push(task)
        else local(task)
      }),
  )
  for (const worker of workers) if (!worker.task) next(worker)
  return Promise.all(tracks)
}
