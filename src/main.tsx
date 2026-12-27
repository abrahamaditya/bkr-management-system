import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { SessionProvider } from './auth/session'
import './index.css'
import { Crash } from './components/Crash'
import { Notice } from './components/Notice'
import { watchDevice } from './lib/device'
import { openSupabase } from './lib/supabase'
import { text } from './text/id'

watchDevice()
const client = openSupabase()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash>
      <BrowserRouter>
        {client ? (
          <SessionProvider client={client}>
            <App />
          </SessionProvider>
        ) : (
          <Notice title={text.login.noDatabaseTitle} body={text.login.noDatabaseBody} />
        )}
      </BrowserRouter>
    </Crash>
  </StrictMode>,
)
