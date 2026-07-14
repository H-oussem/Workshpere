import { Navigate, Outlet } from 'react-router-dom';
import ActiveCallOverlay from '../calls/ActiveCallOverlay';
import CallAudioSink from '../calls/CallAudioSink';
import CallConnectionFailedBanner from '../calls/CallConnectionFailedBanner';
import CallStartErrorBanner from '../calls/CallStartErrorBanner';
import CallMinimizedPill from '../calls/CallMinimizedPill';
import CallPermissionCard from '../calls/CallPermissionCard';
import IncomingCallModal from '../calls/IncomingCallModal';
import useAuthStore from '../../store/authStore';

function ProtectedRoute() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  const hasActiveWorkspace = useAuthStore((state) => state.hasActiveWorkspace);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-warm-canvas">
        <span className="font-display text-2xl text-accent-warm">CentraSpace.</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!hasActiveWorkspace) {
    return <Navigate to="/choose-workspace" replace />;
  }

  return (
    <>
      <IncomingCallModal />
      <CallAudioSink />
      <ActiveCallOverlay />
      <CallMinimizedPill />
      <CallConnectionFailedBanner />
      <CallStartErrorBanner />
      <CallPermissionCard />
      <Outlet />
    </>
  );
}

export default ProtectedRoute;
