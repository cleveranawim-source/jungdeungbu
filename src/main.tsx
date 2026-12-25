import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { ThemeProvider } from './ui/theme'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './ui/theme.css'
import './ui/base.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
)
