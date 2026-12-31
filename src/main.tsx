import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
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

// Halamannya tetap dibagi di App. Router ini dipakai karena bisa menahan perpindahan halaman selama isian form belum disimpan.
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <Crash whole>
        {client ? (
          <SessionProvider client={client}>
            <App />
          </SessionProvider>
        ) : (
          <Notice title={text.login.noDatabaseTitle} body={text.login.noDatabaseBody} />
        )}
      </Crash>
    ),
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
