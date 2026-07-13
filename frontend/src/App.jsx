import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/layout/ProtectedRoute';
import AdminRouteGuard from './components/layout/AdminRouteGuard';
import WorkspaceLayout from './components/layout/WorkspaceLayout';
import ChatWorkspace from './pages/ChatWorkspace';
import CompanyCalendar from './pages/CompanyCalendar';
import Dashboard from './pages/Dashboard';
import EmployeeDirectory from './pages/EmployeeDirectory';
import LoginPanel from './pages/LoginPanel';
import LandingPage from './pages/LandingPage';
import SignupPage from './pages/SignupPage';
import ChooseWorkspacePage from './pages/ChooseWorkspacePage';
import AcceptInvitePage from './pages/AcceptInvitePage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import ProjectsLayout from './components/projects/ProjectsLayout';
import ProjectDetail from './pages/ProjectDetail';
import ProjectGrid from './pages/ProjectGrid';
import SettingsView from './pages/SettingsView';
import SettingsMembers from './pages/settings/SettingsMembers';
import SettingsNotifications from './pages/settings/SettingsNotifications';
import SettingsProfile from './pages/settings/SettingsProfile';
import SettingsWorkspace from './pages/settings/SettingsWorkspace';
import useAuthStore from './store/authStore';
import useWorkspaceStore from './store/workspaceStore';
import useCallsStore from './store/callsStore';
import useMessagesStore from './store/messagesStore';
import useNotificationsStore from './store/notificationsStore';
import useSocketStore from './store/socketStore';
import { bindCallHandlers } from './services/socket.service';

function App() {
  const checkAuth = useAuthStore((state) => state.checkAuth);
  const refreshAuth = useAuthStore((state) => state.refreshAuth);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const hasActiveWorkspace = useAuthStore((state) => state.hasActiveWorkspace);
  const user = useAuthStore((state) => state.user);
  const initGlobalSocket = useMessagesStore((state) => state.initGlobalSocket);
  const retryGlobalSocket = useMessagesStore((state) => state.retryGlobalSocket);
  const fetchChannels = useMessagesStore((state) => state.fetchChannels);
  const resetSession = useMessagesStore((state) => state.resetSession);
  const rejoinActiveChannel = useMessagesStore((state) => state.rejoinActiveChannel);
  const prevUserIdRef = useRef(null);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    const syncSession = () => {
      if (document.visibilityState !== 'visible') return;
      refreshAuth();
      if (!useAuthStore.getState().hasActiveWorkspace) return;
      useCallsStore.getState().reconcileStaleCallState();
      if (useSocketStore.getState().status !== 'connected') {
        retryGlobalSocket();
      }
      rejoinActiveChannel();
    };

    document.addEventListener('visibilitychange', syncSession);
    window.addEventListener('focus', syncSession);
    return () => {
      document.removeEventListener('visibilitychange', syncSession);
      window.removeEventListener('focus', syncSession);
    };
  }, [refreshAuth, rejoinActiveChannel, retryGlobalSocket]);

  useEffect(() => {
    // hasActiveWorkspace gates this: a just-logged-in session with 2+
    // memberships sits on /choose-workspace with no activeWorkspaceId yet,
    // and every one of these calls is workspace-scoped — firing them early
    // hits the backend with an undefined workspace id.
    if (!isAuthenticated || !user?.id || !hasActiveWorkspace) {
      prevUserIdRef.current = null;
      return;
    }

    const prevUserId = prevUserIdRef.current;
    if (prevUserId != null && Number(prevUserId) !== Number(user.id)) {
      resetSession();
    }
    prevUserIdRef.current = user.id;

    initGlobalSocket();
    useCallsStore.getState().initCallSocket(bindCallHandlers);
    fetchChannels();
    if (prevUserId != null && Number(prevUserId) !== Number(user.id)) {
      useNotificationsStore.getState().clearNotifications();
    }
    useNotificationsStore.getState().fetchNotifications();
    useWorkspaceStore.getState().fetchWorkspace();
  }, [isAuthenticated, hasActiveWorkspace, user?.id, initGlobalSocket, fetchChannels, resetSession]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPanel />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/choose-workspace" element={<ChooseWorkspacePage />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/" element={<LandingPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<WorkspaceLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/messages" element={<ChatWorkspace />} />
            <Route path="/projects" element={<ProjectsLayout />}>
              <Route index element={<ProjectGrid />} />
              <Route path=":projectId" element={<ProjectDetail />} />
            </Route>
            <Route path="/calendar" element={<CompanyCalendar />} />
            <Route path="/directory" element={<EmployeeDirectory />} />
            <Route path="/settings" element={<SettingsView />}>
              <Route index element={<Navigate to="/settings/profile" replace />} />
              <Route path="profile" element={<SettingsProfile />} />
              <Route path="notifications" element={<SettingsNotifications />} />
              <Route element={<AdminRouteGuard />}>
                <Route path="workspace" element={<SettingsWorkspace />} />
                <Route path="members" element={<SettingsMembers />} />
              </Route>
            </Route>
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
