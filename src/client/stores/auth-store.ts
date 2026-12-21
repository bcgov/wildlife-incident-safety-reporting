import { create } from 'zustand'
import { devtools } from 'zustand/middleware'
import { config } from '@/lib/config'
import { keycloak } from '@/lib/keycloak'

const SITEMINDER_BACKED_IDPS = [
  'idir',
  'bceidbasic',
  'bceidbusiness',
  'bceidboth',
]

const MIN_TOKEN_VALIDITY_SECONDS = 5

type AuthStatus =
  'initializing' | 'authenticated' | 'unauthenticated' | 'failed'

type AuthState = {
  status: AuthStatus
  setStatus: (status: AuthStatus) => void
  login: (redirectUri?: string) => void
  logout: () => void
  getToken: () => Promise<string | undefined>
  handleTokenExpired: () => Promise<void>
}

export const useAuthStore = create<AuthState>()(
  devtools(
    (set, get) => ({
      status: 'initializing',

      setStatus: (status) => set({ status }),

      login: (redirectUri) => {
        keycloak.login({
          redirectUri: redirectUri ?? window.location.origin,
        })
      },

      logout: () => {
        const idp = keycloak.tokenParsed?.identity_provider
        if (typeof idp !== 'string' || !SITEMINDER_BACKED_IDPS.includes(idp)) {
          keycloak.logout({ redirectUri: window.location.origin })
          return
        }
        // SiteMinder cookie isn't cleared by keycloak.logout() for these IDPs.
        const keycloakLogout =
          `${config.keycloakUrl}/realms/${config.keycloakRealm}` +
          `/protocol/openid-connect/logout` +
          `?post_logout_redirect_uri=${encodeURIComponent(window.location.origin)}` +
          `&client_id=${encodeURIComponent(config.keycloakClientId)}` +
          (keycloak.idToken
            ? `&id_token_hint=${encodeURIComponent(keycloak.idToken)}`
            : '')
        window.location.href =
          `${config.siteminderLogoutUrl}?retnow=1` +
          `&returl=${encodeURIComponent(keycloakLogout)}`
      },

      getToken: async () => {
        if (!keycloak.refreshToken) return keycloak.token
        try {
          await keycloak.updateToken(MIN_TOKEN_VALIDITY_SECONDS)
        } catch (error) {
          // keycloak-js drops the refresh token only when Keycloak rejects it, so one still held means a transient failure
          if (keycloak.refreshToken && keycloak.isTokenExpired()) {
            throw new Error(
              'Could not refresh your session. Check your connection and try again.',
              { cause: error },
            )
          }
        }
        return keycloak.token
      },

      handleTokenExpired: async () => {
        try {
          await keycloak.updateToken(MIN_TOKEN_VALIDITY_SECONDS)
        } catch {
          if (!keycloak.refreshToken) get().login()
        }
      },
    }),
    { name: 'auth-store' },
  ),
)
