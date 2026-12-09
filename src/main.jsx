import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import App from './App.jsx'
import './styles.css'

document.documentElement.dataset.theme = localStorage.getItem('tabiyui-theme')
  || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

createRoot(document.getElementById('root')).render(<App />)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js')
}
