import { record } from './playback.js'

self.onmessage = ({ data: { settings, course, duration } }) => {
  try {
    self.postMessage({ track: record(settings, course, duration) })
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
