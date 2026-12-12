import { Navigate, Outlet } from 'react-router';
import { useAuth } from '../auth/AuthContext';

/** Layout route: renders its children only for a logged-in user. */
export function RequireAuth() {
  const { user } = useAuth();
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}
