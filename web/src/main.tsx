import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { startColorizer } from './code/colorize'
import { watchDragRegions } from './drag'
import './style.css'

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
watchDragRegions()
startColorizer()
