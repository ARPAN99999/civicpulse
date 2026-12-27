import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { FullPageLoader } from '../ui/States.jsx';

export function ProtectedRoute({ children }) {
  const { user, initializing } = useAuth();
  const location = useLocation();

  if (initializing) return <FullPageLoader label="Restoring your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

export function GuestRoute({ children }) {
  const { user, initializing } = useAuth();
  const location = useLocation();

  if (initializing) return <FullPageLoader label="Checking your session…" />;
  if (user) {
    const target = location.state?.from
      ? `${location.state.from.pathname}${location.state.from.search || ''}`
      : '/app';
    return <Navigate to={target} replace />;
  }
  return children;
}

export function RoleRoute({ roles, children }) {
  const { user, initializing } = useAuth();
  if (initializing) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to="/app" replace />;
  return children;
}
