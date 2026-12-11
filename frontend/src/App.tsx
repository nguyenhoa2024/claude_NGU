import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { AppLayout } from './components/Layout';
import { Spinner } from './components/ui';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Accounts from './pages/Accounts';
import Trash from './pages/Trash';
import Devices from './pages/Devices';
import DeviceGroups from './pages/DeviceGroups';
import LiveScreen from './pages/LiveScreen';
import UsersPage from './pages/Users';
import Roles from './pages/Roles';
import Logs from './pages/Logs';
import SettingsPage from './pages/Settings';
import Packages from './pages/Packages';
import Activator from './pages/Activator';
import Profile from './pages/Profile';

function Protected({ children, perm }: { children: JSX.Element; perm?: string }) {
  const { user, loading, can } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="min-h-screen grid place-items-center"><Spinner /></div>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (perm && !can(perm)) return <Navigate to="/dashboard" replace />;
  return <AppLayout>{children}</AppLayout>;
}

export default function App() {
  const { user, loading } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={loading ? <div className="min-h-screen grid place-items-center"><Spinner /></div> : user ? <Navigate to="/dashboard" replace /> : <Login />} />
      <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
      <Route path="/accounts" element={<Protected perm="accounts.view"><Accounts /></Protected>} />
      <Route path="/trash" element={<Protected perm="accounts.restore"><Trash /></Protected>} />
      <Route path="/devices" element={<Protected perm="devices.view"><Devices /></Protected>} />
      <Route path="/my-devices" element={<Protected perm="devices.view"><Devices /></Protected>} />
      <Route path="/device-groups" element={<Protected perm="devices.view"><DeviceGroups /></Protected>} />
      <Route path="/live-screen" element={<Protected perm="live_screen.view"><LiveScreen /></Protected>} />
      <Route path="/users" element={<Protected perm="users.view"><UsersPage /></Protected>} />
      <Route path="/roles" element={<Protected perm="roles.view"><Roles /></Protected>} />
      <Route path="/logs" element={<Protected perm="logs.view_activity"><Logs /></Protected>} />
      <Route path="/settings" element={<Protected perm="settings.view"><SettingsPage /></Protected>} />
      <Route path="/packages" element={<Protected perm="packages.view"><Packages /></Protected>} />
      <Route path="/activator" element={<Protected perm="licenses.view"><Activator /></Protected>} />
      <Route path="/profile" element={<Protected><Profile /></Protected>} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
