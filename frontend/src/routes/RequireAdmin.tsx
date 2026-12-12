import { Navigate, Outlet } from 'react-router';
import { useAuth } from '../auth/AuthContext';

/** Layout route: logged-out visitors go to /login; non-admins see "Not authorised". */
export function RequireAdmin() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') {
    return (
      <section className="mx-auto max-w-md rounded-lg border border-amber-200 bg-amber-50 p-6 text-center">
        <h1 className="text-xl font-semibold text-amber-900">Not authorised</h1>
        <p className="mt-2 text-amber-800">This page is only available to event organisers.</p>
      </section>
    );
  }
  return <Outlet />;
}
