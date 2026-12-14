import axios from 'axios'

export const API_BASE = import.meta.env.VITE_API_URL ?? ''

const client = axios.create({
  baseURL: `${API_BASE}/api/v1`,
  headers: { 'Content-Type': 'application/json' },
})

// ── Helpers to read/write the auth store from localStorage ──────────────────
// We read directly from localStorage instead of importing the store to avoid
// circular dependency (store → client → store).

function getAuthState(): { accessToken: string | null; refreshToken: string | null } | null {
  const raw = localStorage.getItem('auth-storage')
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { state: { accessToken: string | null; refreshToken: string | null } }
    return parsed.state
  } catch {
    return null
  }
}

function patchStoredTokens(accessToken: string, refreshToken: string) {
  const raw = localStorage.getItem('auth-storage')
  if (!raw) return
  try {
    const parsed = JSON.parse(raw)
    parsed.state.accessToken = accessToken
    parsed.state.refreshToken = refreshToken
    localStorage.setItem('auth-storage', JSON.stringify(parsed))
  } catch {
    // ignore — next request will re-auth
  }
}

// ── Request interceptor: attach Bearer token ─────────────────────────────────

client.interceptors.request.use((config) => {
  const state = getAuthState()
  if (state?.accessToken) {
    config.headers.Authorization = `Bearer ${state.accessToken}`
  }
  return config
})

// ── Refresco único y compartido ─────────────────────────────────────────────
//
// El token de refresco es de un solo uso: el servidor lo revoca al canjearlo.
// Cada pantalla lanza varias peticiones a la vez, así que al vencer el acceso
// llegan varios 401 juntos. Si cada uno canjeaba por su cuenta, el primero se
// llevaba el token y los demás presentaban uno ya revocado: el servidor los
// rechazaba, se borraba la sesión y la página se recargaba, perdiendo lo que
// el usuario estuviera escribiendo. Pasaba cada 15 minutos.
//
// Ahora el primer 401 arranca el refresco y los demás esperan ese mismo.

let refrescoEnCurso: Promise<string> | null = null

function refrescarSesion(): Promise<string> {
  if (refrescoEnCurso) return refrescoEnCurso

  const promesa = (async () => {
    const state = getAuthState()
    if (!state?.refreshToken) throw new Error('No hay token de refresco')
    // Axios pelado: que el refresco no pase por este mismo interceptor.
    const { data } = await axios.post(`${API_BASE}/api/v1/auth/refresh`, {
      refreshToken: state.refreshToken,
    })
    patchStoredTokens(data.accessToken, data.refreshToken)
    return data.accessToken as string
  })()

  refrescoEnCurso = promesa
  promesa.finally(() => { if (refrescoEnCurso === promesa) refrescoEnCurso = null })
         .catch(() => { /* lo maneja quien espera la promesa */ })
  return promesa
}

// ── Response interceptor: refresh token on 401 ──────────────────────────────

client.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config as typeof err.config & { _retry?: boolean }
    const url: string = original?.url ?? ''

    // Entrar o refrescar son las dos rutas donde un 401 es la respuesta
    // esperada, no una sesión vencida: una contraseña equivocada no debe
    // borrar la sesión ni recargar la página.
    const esRutaDeSesion = url.includes('/auth/login') || url.includes('/auth/refresh')

    if (err.response?.status === 401 && !original._retry && !esRutaDeSesion) {
      original._retry = true
      try {
        const accessToken = await refrescarSesion()
        original.headers.Authorization = `Bearer ${accessToken}`
        return client(original)
      } catch {
        // El refresco tampoco sirve: la sesión se acabó de verdad.
        localStorage.removeItem('auth-storage')
        window.location.reload()
      }
    }

    return Promise.reject(err)
  }
)

export default client
