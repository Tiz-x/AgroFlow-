import { useNavigate } from 'react-router-dom';
import { authService } from '../services/authService';

export function useAuthGate() {
  const navigate = useNavigate();
  const isGuest = !authService.isSessionValid();

  function requireAuth(action: () => void) {
    if (!isGuest) {
      action();
      return;
    }
    navigate('/login?guest=1');
  }

  return { requireAuth, isGuest };
}