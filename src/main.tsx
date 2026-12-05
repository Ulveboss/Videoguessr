import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts are bundled with the site, so no requests go to third-party font servers.
import '@fontsource-variable/anybody/wdth.css'
import '@fontsource-variable/atkinson-hyperlegible-next'
import './styles.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
