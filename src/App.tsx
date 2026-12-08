import React, { useEffect, useState } from 'react';
import { Activity, Box, Laptop, LogOut, Palette, Smartphone } from 'lucide-react';
import { LoginScreen } from './components/auth/LoginScreen';
import { SensorTechnologyExplorer } from './components/explorer/SensorTechnologyExplorer';
import { LaptopMonitor } from './components/laptop/LaptopMonitor';
import { SimulationViewportHUD } from './components/SimulationViewportHUD';
import { SmartphoneMonitor } from './components/smartphone/SmartphoneMonitor';
import { THEMES, THEME_LIST } from './components/themes/themes';
import { DigitalTwinCanvas } from './components/three/DigitalTwinCanvas';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SimulationProvider, useSimulation } from './context/SimulationContext';
import { ThemeId } from './simulation/types';

function SimulationWorkspace() {
  const { user, logout } = useAuth();
  const {
    state,
    themeId,
    setThemeId,
    deviceMode,
    setDeviceMode,
    workspaceView,
    setWorkspaceView,
  } = useSimulation();
  const [mobilePane, setMobilePane] = useState<'3d' | 'control'>('3d');

  const activeAlertCount =
    state.alerts.filter((a) => a.status === 'Active').length +
    state.notifications.filter((n) => !n.dismissed).length;

  const theme = THEMES[themeId];

  useEffect(() => {
    const rootEl = document.documentElement;
    Object.entries(theme.css).forEach(([k, v]) => {
      rootEl.style.setProperty(k, v);
    });
    if (theme.isLight) {
      rootEl.classList.remove('dark');
    } else {
      rootEl.classList.add('dark');
    }
  }, [theme]);

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <div
      data-testid="authenticated-workspace"
      data-theme={themeId}
      data-device-mode={deviceMode}
      className="h-screen w-screen overflow-hidden flex flex-col lg:flex-row"
      style={{
        backgroundColor: 'var(--aqua-bg-primary)',
        color: 'var(--aqua-text-primary)',
      }}
    >
      {/* 3D Interactive Simulation Viewport / Sensor Technology Explorer */}
      <main
        className={`relative flex-1 min-w-0 min-h-0 lg:h-full ${
          mobilePane === '3d' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {workspaceView === 'sensor_explorer' ? (
          <SensorTechnologyExplorer
            onBackToTwin={() => setWorkspaceView('digital_twin')}
          />
        ) : (
          <>
            <DigitalTwinCanvas />
            <SimulationViewportHUD />
          </>
        )}
      </main>

      {/* Side Control Device (Smartphone OR Laptop Workstation) */}
      <div
        className={`min-h-0 min-w-0 lg:h-full shrink-0 border-l border-[var(--aqua-border)] flex-col items-center justify-center ${
          mobilePane === 'control'
            ? 'flex flex-1 lg:flex-none'
            : 'hidden lg:flex'
        }`}
        style={{ backgroundColor: 'var(--aqua-surface)' }}
      >
        {/* Mobile-only quick bar inside Control view for switching Phone <-> Laptop, Theme & Logout */}
        {mobilePane === 'control' && (
          <div className="lg:hidden w-full px-3 pt-2 pb-1 flex items-center justify-between gap-2 border-b border-[var(--aqua-border)] bg-[var(--aqua-bg-secondary)] shrink-0">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)]">
              <button
                type="button"
                data-testid="mobile-device-phone"
                onClick={() => setDeviceMode('phone')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 ${
                  deviceMode === 'phone'
                    ? 'bg-[var(--aqua-cyan)] text-[#07111F]'
                    : 'text-[var(--aqua-text-secondary)]'
                }`}
              >
                <Smartphone className="w-3 h-3" />
                <span>Phone</span>
              </button>
              <button
                type="button"
                data-testid="mobile-device-laptop"
                onClick={() => setDeviceMode('laptop')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 ${
                  deviceMode === 'laptop'
                    ? 'bg-[var(--aqua-cyan)] text-[#07111F]'
                    : 'text-[var(--aqua-text-secondary)]'
                }`}
              >
                <Laptop className="w-3 h-3" />
                <span>Laptop</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <label className="flex items-center gap-1 text-[11px] text-[var(--aqua-text-secondary)]">
                <Palette className="w-3.5 h-3.5 text-[var(--aqua-cyan)]" />
                <select
                  aria-label="Mobile theme selector"
                  value={themeId}
                  onChange={(e) => setThemeId(e.target.value as ThemeId)}
                  className="bg-transparent text-[11px] font-semibold text-[var(--aqua-text-primary)] focus:outline-none"
                >
                  {THEME_LIST.map((t) => (
                    <option
                      key={t.id}
                      value={t.id}
                      style={{
                        backgroundColor: 'var(--aqua-bg-secondary)',
                        color: 'var(--aqua-text-primary)',
                      }}
                    >
                      {t.shortName}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                className="p-1.5 rounded-lg bg-[var(--aqua-panel)] border border-[var(--aqua-border)] text-[var(--aqua-text-secondary)]"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
          {deviceMode === 'laptop' ? (
            <LaptopMonitor fullWidth={mobilePane === 'control'} />
          ) : (
            <SmartphoneMonitor fullWidth={mobilePane === 'control'} />
          )}
        </div>
      </div>

      {/* Mobile/Tablet Bottom Switcher (3D Twin <-> Sensor Tech <-> Control Device) */}
      <div className="lg:hidden shrink-0 bg-[var(--aqua-bg-secondary)] border-t border-[var(--aqua-border)] px-2.5 py-2 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          data-testid="mobile-pane-3d"
          onClick={() => {
            setWorkspaceView('digital_twin');
            setMobilePane('3d');
          }}
          className={`min-h-[44px] rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 ${
            mobilePane === '3d' && workspaceView === 'digital_twin'
              ? 'bg-[var(--aqua-cyan)]/15 border-[var(--aqua-cyan)] text-[var(--aqua-cyan)]'
              : 'bg-[var(--aqua-panel)] border-[var(--aqua-border)] text-[var(--aqua-text-secondary)]'
          }`}
        >
          <Box className="w-4 h-4 shrink-0" />
          <span>3D Twin</span>
        </button>
        <button
          type="button"
          data-testid="mobile-pane-explorer"
          onClick={() => {
            setWorkspaceView('sensor_explorer');
            setMobilePane('3d');
          }}
          className={`min-h-[44px] rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 ${
            mobilePane === '3d' && workspaceView === 'sensor_explorer'
              ? 'bg-[var(--aqua-cyan)]/15 border-[var(--aqua-cyan)] text-[var(--aqua-cyan)]'
              : 'bg-[var(--aqua-panel)] border-[var(--aqua-border)] text-[var(--aqua-text-secondary)]'
          }`}
        >
          <Activity className="w-4 h-4 shrink-0" />
          <span>Sensor Tech</span>
        </button>
        <button
          type="button"
          data-testid="mobile-pane-control"
          onClick={() => setMobilePane('control')}
          className={`relative min-h-[44px] rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 ${
            mobilePane === 'control'
              ? 'bg-[var(--aqua-cyan)]/15 border-[var(--aqua-cyan)] text-[var(--aqua-cyan)]'
              : 'bg-[var(--aqua-panel)] border-[var(--aqua-border)] text-[var(--aqua-text-secondary)]'
          }`}
        >
          {deviceMode === 'laptop' ? (
            <Laptop className="w-4 h-4 shrink-0" />
          ) : (
            <Smartphone className="w-4 h-4 shrink-0" />
          )}
          <span>{deviceMode === 'laptop' ? 'Laptop UI' : 'Phone UI'}</span>
          {activeAlertCount > 0 && (
            <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--aqua-red)] text-[#07111F] text-[9px] font-mono font-bold flex items-center justify-center">
              {activeAlertCount}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SimulationProvider>
        <SimulationWorkspace />
      </SimulationProvider>
    </AuthProvider>
  );
}
