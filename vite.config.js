import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Removes the runtime Google-Fonts "@import" lines that every component injects
// inside its own <style> tag. On iOS Safari those @imports block the styles of
// that <style> until the font CSS is downloaded, so the page looks unstyled for
// a few seconds. The fonts are now loaded once from <head> in index.html.
function stripRuntimeFontImports() {
  return {
    name: 'strip-runtime-font-imports',
    enforce: 'pre',
    transform(code, id) {
      const file = id.replace(/\\/g, '/').split('?')[0]
      if (!/\/src\/.+\.jsx?$/.test(file)) return null
      if (!code.includes('fonts.googleapis.com')) return null
      const out = code.replace(
        /^[ \t]*@import\s+url\((['"]?)https:\/\/fonts\.googleapis\.com[^)]*\)\s*;?[ \t]*\r?\n?/gm,
        ''
      )
      return out === code ? null : { code: out, map: null }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [stripRuntimeFontImports(), react()],
})