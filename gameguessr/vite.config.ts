import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// The game only talks to its own origin and loads pictures from IGDB's image CDN.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "img-src 'self' https://images.igdb.com data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

/** Adds the Content-Security-Policy to the built index.html. Skipped in dev, where Vite needs inline scripts. */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'gameguessr-csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        injectTo: 'head-prepend',
      },
    ],
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), contentSecurityPolicy()],
})
