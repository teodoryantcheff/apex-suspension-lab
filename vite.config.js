import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const notices = readFileSync(new URL('./THIRD_PARTY_NOTICES.txt', import.meta.url), 'utf8')
export default defineConfig({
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
