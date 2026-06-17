import { Outlet } from 'react-router-dom';
import SettingsNav from '../components/settings/SettingsNav';

function SettingsView() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <SettingsNav />
      <Outlet />
    </div>
  );
}

export default SettingsView;
