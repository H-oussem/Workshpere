import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/layout/ProtectedRoute';
import AdminRouteGuard from './components/layout/AdminRouteGuard';
import WorkspaceLayout from './components/layout/WorkspaceLayout';
import ChatWorkspace from './pages/ChatWorkspace';
import CompanyCalendar from './pages/CompanyCalendar';
import Dashboard from './pages/Dashboard';
import EmployeeDirectory from './pages/EmployeeDirectory';
import LoginPanel from './pages/LoginPanel';
import ProjectDetail from './pages/ProjectDetail';
import ProjectGrid from './pages/ProjectGrid';
import SettingsView from './pages/SettingsView';
import SettingsMembers from './pages/settings/SettingsMembers';
import SettingsNotifications from './pages/settings/SettingsNotifications';
import SettingsProfile from './pages/settings/SettingsProfile';
import SettingsWorkspace from './pages/settings/SettingsWorkspace';
import useAuthStore from './store/authStore';

function App() {
  const checkAuth = useAuthStore((state) => state.checkAuth);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPanel />} />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<WorkspaceLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/messages" element={<ChatWorkspace />} />
            <Route path="/projects" element={<ProjectGrid />} />
            <Route path="/projects/:projectId" element={<ProjectDetail />} />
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
