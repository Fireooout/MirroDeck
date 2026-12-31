import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/globals.css'
import { FloatingDockApp } from './FloatingDockApp'

createRoot(document.getElementById('dock-root')!).render(
  <StrictMode>
    <FloatingDockApp />
  </StrictMode>
)
