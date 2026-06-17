import { Navigate, Outlet } from 'react-router-dom';
import useAuthStore from '../../store/authStore';

function AdminRouteGuard() {
  const user = useAuthStore((state) => state.user);

  if (user?.role !== 'ADMIN') {
    return <Navigate to="/settings/profile" replace />;
  }

  return <Outlet />;
}

export default AdminRouteGuard;
