import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/tiny5/latin-400.css'
import '@fontsource/tiny5/latin-ext-400.css'
import '@fontsource/vt323/latin-400.css'
import '@fontsource/vt323/latin-ext-400.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
