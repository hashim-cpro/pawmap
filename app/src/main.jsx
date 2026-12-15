import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { registerSW } from 'virtual:pwa-register'
import './lib/i18n'
import './styles/app.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import { AuthProvider } from './lib/auth'
import { router } from './app/routes'
import { flush } from './lib/outbox'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
})

registerSW({ immediate: true })

// Remember who invited this person (credited once they help an animal).
const invite = new URLSearchParams(window.location.search).get('invite')
if (invite && /^[0-9a-f-]{36}$/i.test(invite)) localStorage.setItem('pm-invite', invite)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)

flush()
