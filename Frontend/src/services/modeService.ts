import { authService } from './authService'
import { apiFetch } from './marketService'
import { BASE_URL } from './apiConfig'

// Stopgap until the farmer profile form exists and we can use
// Farmer.onboardingCompleted from the database instead.
const FARMER_INTRO_KEY = 'agf_farmer_intro_seen'

export async function switchMode(mode: 'buyer' | 'farmer') {
  const res = await apiFetch(`${BASE_URL}/auth/switch-mode`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authService.getToken()}`,
    },
    body: JSON.stringify({ mode }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? 'Could not switch mode')

  // Show the 3 intro slides only the first time this browser becomes a farmer
  const showIntro = mode === 'farmer' && !localStorage.getItem(FARMER_INTRO_KEY)
  authService.updateSession(data.token, data.user, { showWelcome: showIntro })
  if (showIntro) localStorage.setItem(FARMER_INTRO_KEY, '1')
}