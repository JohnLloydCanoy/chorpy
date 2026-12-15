import { useAuthContext } from '../context/AuthContext';
import { isGuardianRole } from '../utils/roleUtils';

export function useAuth() {
  const context = useAuthContext();
  return {
    ...context,
    isParent: isGuardianRole(context.profile?.role),
    isChild: context.profile?.role === 'child',
    isAuthenticated: !!context.session,
  };
}
