import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { execFileSync } from 'node:child_process'
import pkg from './package.json' with { type: 'json' }

function revision() {
  try {
    const [commit, date] = execFileSync('git', ['log', '-1', '--format=%H %cs'], {
      cwd: import.meta.dirname,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim().split(' ')
    return { commit, date }
  } catch {
    // Source archives can still build without Git history.
    return {}
  }
}

const notices = readFileSync(new URL('./THIRD_PARTY_NOTICES.txt', import.meta.url), 'utf8')
export default defineConfig({
  define: { __APP_INFO__: JSON.stringify({ version: pkg.version, ...revision() }) },
  plugins: [
    viteSingleFile(),
    {
      name: 'bundle-dependency-notices',
      transformIndexHtml(html) {
        return html.replace('</body>', () => `<pre hidden id="third-party-notices">${notices
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')}</pre></body>`)
      },
    },
  ],
  build: { chunkSizeWarningLimit: 1100 },
})
