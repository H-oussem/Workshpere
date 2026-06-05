import { Outlet } from 'react-router-dom';

function SettingsView() {
  return (
    <div className="flex flex-1 flex-col">
      <Outlet />
    </div>
  );
}

export default SettingsView;
