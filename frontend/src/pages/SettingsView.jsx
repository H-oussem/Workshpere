import { Outlet } from 'react-router-dom';

function SettingsView() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <Outlet />
    </div>
  );
}

export default SettingsView;
