import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authService } from '../services/authService'
import { switchMode } from '../services/modeService'
import { useToast } from '../context/ToastContext'

export function useSellerEntry() {
  const navigate = useNavigate()
  const { addToast } = useToast()
  const [askSwitch, setAskSwitch] = useState(false)
  const [switching, setSwitching] = useState(false)

  function goSell() {
    if (!authService.isSessionValid()) {
      navigate('/register?role=farmer')
      return
    }
    const role = authService.getUser()?.role
    if (role === 'farmer') navigate('/farmer/dashboard')
    else if (role === 'seller') navigate('/seller/dashboard')
    else setAskSwitch(true)
  }

  async function confirmSwitch() {
    if (switching) return
    setSwitching(true)
    try {
      await switchMode('farmer')
      setAskSwitch(false)
      navigate('/farmer/dashboard')
    } catch (e: any) {
      addToast(e.message || 'Could not switch accounts', 'error')
    } finally {
      setSwitching(false)
    }
  }

  return { goSell, askSwitch, confirmSwitch, cancelSwitch: () => setAskSwitch(false) }
}