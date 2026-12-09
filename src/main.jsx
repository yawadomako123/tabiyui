import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import App from './App.jsx'
import './styles.css'

document.documentElement.dataset.theme = localStorage.getItem('tabiyui-theme')
  || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

// Keep the app exactly the size of the visible screen. When the phone keyboard opens, the app shrinks to sit
// above it (instead of the browser sliding the whole page up), so the message box stays in view and nothing jumps.
const vv = window.visualViewport
if (vv) {
  const fit = () => {
    document.documentElement.style.setProperty('--app-h', `${Math.round(vv.height)}px`)
    if (window.scrollY || window.scrollX) window.scrollTo(0, 0)
  }
  vv.addEventListener('resize', fit)
  vv.addEventListener('scroll', fit)
  fit()
}

createRoot(document.getElementById('root')).render(<App />)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js')
}
