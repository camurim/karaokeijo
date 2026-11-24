import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { setupDesktopApiBridge } from './config/api'
import { setupHttpAuthInterceptors } from './config/httpClient'
import { AuthProvider } from './contexts/AuthContext'

setupDesktopApiBridge()
setupHttpAuthInterceptors()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)
