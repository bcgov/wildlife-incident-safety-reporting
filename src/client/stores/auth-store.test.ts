import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from './auth-store'

interface TokenPair {
  token?: string
  refreshToken?: string
}

const keycloak = vi.hoisted(() => {
  const tokens: TokenPair = {}
  return Object.assign(tokens, {
    updateToken: vi.fn<(minValidity: number) => Promise<boolean>>(),
    isTokenExpired: vi.fn<() => boolean>(),
    login: vi.fn<(options: { redirectUri: string }) => Promise<void>>(),
  })
})

vi.mock('@/lib/keycloak', () => ({ keycloak }))
vi.mock('@/lib/config', () => ({ config: {} }))

function rejectSession() {
  keycloak.updateToken.mockImplementation(async () => {
    keycloak.token = undefined
    keycloak.refreshToken = undefined
    throw new Error('Server responded with an invalid status.')
  })
}

function dropNetwork() {
  keycloak.updateToken.mockRejectedValue(new TypeError('Failed to fetch'))
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('window', { location: { origin: 'https://wisr.example.com' } })
  keycloak.token = 'current'
  keycloak.refreshToken = 'refresh'
})

describe('getToken', () => {
  it('returns the token as is when there is no refresh token', async () => {
    keycloak.token = undefined
    keycloak.refreshToken = undefined

    await expect(useAuthStore.getState().getToken()).resolves.toBeUndefined()
    expect(keycloak.updateToken).not.toHaveBeenCalled()
  })

  it('reads the token after the refresh', async () => {
    keycloak.updateToken.mockImplementation(async () => {
      keycloak.token = 'refreshed'
      return true
    })

    await expect(useAuthStore.getState().getToken()).resolves.toBe('refreshed')
  })

  it('keeps using a token that is still valid when the refresh fails', async () => {
    dropNetwork()
    keycloak.isTokenExpired.mockReturnValue(false)

    await expect(useAuthStore.getState().getToken()).resolves.toBe('current')
  })

  it('fails the request instead of sending an expired token when the refresh fails', async () => {
    dropNetwork()
    keycloak.isTokenExpired.mockReturnValue(true)

    await expect(useAuthStore.getState().getToken()).rejects.toThrow(
      'Could not refresh your session',
    )
    expect(keycloak.login).not.toHaveBeenCalled()
  })

  it('returns no token once the session has ended', async () => {
    rejectSession()

    await expect(useAuthStore.getState().getToken()).resolves.toBeUndefined()
  })
})

describe('handleTokenExpired', () => {
  it('does not redirect after a successful refresh', async () => {
    keycloak.updateToken.mockResolvedValue(true)

    await useAuthStore.getState().handleTokenExpired()
    expect(keycloak.login).not.toHaveBeenCalled()
  })

  it('does not redirect on a network failure', async () => {
    dropNetwork()

    await useAuthStore.getState().handleTokenExpired()
    expect(keycloak.login).not.toHaveBeenCalled()
  })

  it('redirects to login once the session has ended', async () => {
    rejectSession()

    await useAuthStore.getState().handleTokenExpired()
    expect(keycloak.login).toHaveBeenCalledWith({
      redirectUri: 'https://wisr.example.com',
    })
  })
})
