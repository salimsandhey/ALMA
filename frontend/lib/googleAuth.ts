import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import { saveToken } from './storage'
import { useAuthStore } from '../stores/authStore'
import { api, API_BASE_URL } from './api'

type NavigateFn = (user: any) => void

export async function signInWithGoogle(navigateAfterAuth: NavigateFn): Promise<void> {
  if (!API_BASE_URL) {
    throw new Error('API URL is not configured.')
  }

  const redirectUrl = Linking.createURL('auth/google-callback')
  const result = await WebBrowser.openAuthSessionAsync(
    `${API_BASE_URL}/api/auth/google`,
    redirectUrl
  )

  if (result.type !== 'success' || !result.url) {
    return
  }

  const { queryParams } = Linking.parse(result.url)
  const token = queryParams?.token
  if (typeof token !== 'string') {
    throw new Error('Google sign-in did not return a valid token.')
  }

  const { data: me } = await api.get('/api/users/me', {
    headers: { Authorization: `Bearer ${token}` },
  })
  await saveToken(token)
  useAuthStore.getState().setAuth(token, me)

  const today = new Date().toISOString().split('T')[0]
  useAuthStore.getState().setGreetingDone(me.lastGreetingDate === today)

  navigateAfterAuth(me)
}
