import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { installPress } from './ui/press'
import { ThemeProvider } from './ui/theme'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './ui/theme.css'
import './ui/base.css'

// 누르는 동안 살짝 들어갔다 튀어 오르는 손 반응(전역 한 번)
installPress()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
)
