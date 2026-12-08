import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { LucideProvider } from 'lucide-react'
import { App } from './App'
import { Settings } from './settings/Settings'
import { startColorizer } from './code/colorize'
import { watchDragRegions } from './drag'
import './style.css'

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    {/* Lucide line icons, thin like Rex's, the same stroke at every size. */}
    <LucideProvider size={16} strokeWidth={1.5} absoluteStrokeWidth>
      {/* The Settings window loads the same page with ?settings. */}
      {new URLSearchParams(location.search).has('settings') ? <Settings /> : <App />}
    </LucideProvider>
  </StrictMode>,
)
watchDragRegions()
startColorizer()
