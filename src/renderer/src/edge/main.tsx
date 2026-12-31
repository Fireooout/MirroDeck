import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { EdgeHandleApp } from './EdgeHandleApp'

createRoot(document.getElementById('edge-root')!).render(
  <StrictMode>
    <EdgeHandleApp />
  </StrictMode>
)
