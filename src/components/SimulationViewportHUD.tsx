import React from 'react';
import {
  Activity,
  Building2,
  Camera,
  Cpu,
  Laptop,
  Layers,
  LogOut,
  Palette,
  Smartphone,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';
import { FACILITY_LIST } from '../simulation/facilities';
import {
  CameraPreset,
  ThemeId,
  VisualMode,
  WallMode,
} from '../simulation/types';
import { THEME_LIST } from './themes/themes';
import { AquaSenseLogo, StatusIndicator } from './ui/SharedUI';

export function SimulationViewportHUD() {
  const { user, logout } = useAuth();
  const {
    state,
    facility,
    themeId,
    setThemeId,
    deviceMode,
    setDeviceMode,
    workspaceView,
    setWorkspaceView,
    visualMode,
    setVisualMode,
    wallMode,
    setWallMode,
    floorFilter,
    setFloorFilter,
    cameraPreset,
    triggerCameraPreset,
    selectFacility,
    selectedObject,
    selectTwinObject,
    toggleValve,
    triggerScenario,
  } = useSimulation();

  const layers: { id: VisualMode; label: string }[] = [
    { id: 'all', label: 'Full Twin' },
    { id: 'pipes_strip', label: 'Sensor Strip Mode' },
    { id: 'wiring_esp32', label: 'Wiring & ESP32' },
  ];

  const wallModes: { id: WallMode; label: string }[] = [
    { id: 'cutaway', label: 'Cutaway' },
    { id: 'transparent', label: 'X-Ray' },
    { id: 'hidden', label: 'Hide' },
  ];

  const cameras: { id: CameraPreset; label: string }[] = [
    { id: 'isometric', label: 'Iso' },
    { id: 'strip', label: 'Strip' },
    { id: 'esp32', label: 'ESP32' },
    { id: 'pump', label: 'Pump' },
    { id: 'tank', label: 'Tank' },
    { id: 'top', label: 'Top' },
  ];

  const selectedPipeId =
    selectedObject?.kind === 'pipe'
      ? selectedObject.id
      : (selectedObject?.meta?.pipeId as string | undefined);
  const selectedPipeState = selectedPipeId
    ? state.pipes[selectedPipeId]
    : undefined;
  const selectedSensorState =
    selectedObject?.kind === 'sensor'
      ? state.sensors[selectedObject.id]
      : selectedObject?.kind === 'strip' && selectedObject.meta?.sensorId
        ? state.sensors[String(selectedObject.meta.sensorId)]
        : undefined;

  return (
    <>
      {/* Top Bar: Facility Switcher + Device Toggle + Theme Selector + Auth Logout */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-[var(--aqua-bg-secondary)]/95 border border-[var(--aqua-border)] rounded-xl px-2 py-1.5 shadow-lg max-w-full">
          <div className="flex items-center gap-2 pr-2 border-r border-[var(--aqua-border)]">
            <AquaSenseLogo className="w-5 h-5 sm:w-6 sm:h-6" />
            <span className="text-xs font-display font-bold tracking-tight text-[var(--aqua-text-primary)]">
              AQUASENSE
            </span>
          </div>

          <div
            role="group"
            aria-label="Facility selection"
            className="flex items-center gap-1 overflow-x-auto"
          >
            {FACILITY_LIST.map((f) => {
              const active = facility.id === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`facility-btn-${f.id}`}
                  onClick={() => selectFacility(f.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[var(--aqua-cyan)] text-[#07111F]'
                      : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)] hover:bg-[var(--aqua-panel)]'
                  }`}
                >
                  {f.shortName}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Workspace view switcher"
            className="flex items-center gap-1 pl-1.5 border-l border-[var(--aqua-border)]"
          >
            <button
              type="button"
              data-testid="workspace-tab-digital_twin"
              onClick={() => setWorkspaceView('digital_twin')}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                workspaceView === 'digital_twin'
                  ? 'bg-[var(--aqua-panel)] border border-[var(--aqua-cyan)]/60 text-[var(--aqua-cyan)]'
                  : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
              }`}
            >
              3D Twin
            </button>
            <button
              type="button"
              data-testid="workspace-tab-sensor_explorer"
              onClick={() => setWorkspaceView('sensor_explorer')}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap flex items-center gap-1 transition-colors ${
                workspaceView === 'sensor_explorer'
                  ? 'bg-[var(--aqua-cyan)] text-[#07111F]'
                  : 'text-[var(--aqua-cyan)] bg-[var(--aqua-cyan)]/12 border border-[var(--aqua-cyan)]/35 hover:bg-[var(--aqua-cyan)]/22'
              }`}
            >
              <Activity className="w-3 h-3" />
              <span>Sensor Tech</span>
            </button>
          </div>
        </div>

        {/* Right Cluster: Theme Picker, Phone/Laptop Toggle, ESP32 Badge, User Logout */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-[var(--aqua-bg-secondary)]/95 border border-[var(--aqua-border)] rounded-xl px-2 py-1.5 shadow-lg">
          {/* Theme Switcher */}
          <label className="flex items-center gap-1 text-[11px] text-[var(--aqua-text-secondary)] pr-1.5 border-r border-[var(--aqua-border)]">
            <Palette className="w-3.5 h-3.5 text-[var(--aqua-cyan)] shrink-0" />
            <select
              data-testid="theme-selector"
              aria-label="Select visual theme"
              value={themeId}
              onChange={(e) => setThemeId(e.target.value as ThemeId)}
              className="bg-transparent text-[11px] font-semibold text-[var(--aqua-text-primary)] focus:outline-none cursor-pointer"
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

          {/* Device Control Mode Toggle: Phone <-> Laptop */}
          <div
            role="group"
            aria-label="Control interface device mode"
            className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)]"
          >
            <button
              type="button"
              data-testid="device-toggle-phone"
              onClick={() => setDeviceMode('phone')}
              aria-pressed={deviceMode === 'phone'}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                deviceMode === 'phone'
                  ? 'bg-[var(--aqua-cyan)] text-[#07111F]'
                  : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
              }`}
            >
              <Smartphone className="w-3 h-3" />
              <span>Phone</span>
            </button>
            <button
              type="button"
              data-testid="device-toggle-laptop"
              onClick={() => setDeviceMode('laptop')}
              aria-pressed={deviceMode === 'laptop'}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                deviceMode === 'laptop'
                  ? 'bg-[var(--aqua-cyan)] text-[#07111F]'
                  : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
              }`}
            >
              <Laptop className="w-3 h-3" />
              <span>Laptop</span>
            </button>
          </div>

          <div className="hidden xl:flex items-center gap-1.5 pl-1 border-l border-[var(--aqua-border)]">
            <StatusIndicator status={state.aiDiagnosis.classification} />
            <Cpu className="w-3.5 h-3.5 text-[var(--aqua-cyan)]" />
            <StatusIndicator status={state.esp32.connectivity} />
          </div>

          {user && (
            <button
              type="button"
              data-testid="logout-btn"
              onClick={() => void logout()}
              title={`Sign out (${user.username})`}
              aria-label={`Sign out ${user.username}`}
              className="px-2 py-1 rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-red)] hover:border-[var(--aqua-red)]/50 text-[11px] font-mono flex items-center gap-1"
            >
              <LogOut className="w-3 h-3" />
              <span className="hidden sm:inline">{user.username}</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Controls: Layers, Walls, Floors, Camera Focus */}
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-end justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 bg-[var(--aqua-bg-secondary)]/95 border border-[var(--aqua-border)] rounded-xl p-1.5 shadow-lg max-w-full overflow-x-auto">
          {/* Layer Focus */}
          <div className="flex items-center gap-1 pr-2 border-r border-[var(--aqua-border)]">
            <Layers className="w-3.5 h-3.5 text-[var(--aqua-cyan)] ml-1 mr-0.5 shrink-0" />
            {layers.map((l) => (
              <button
                key={l.id}
                type="button"
                data-testid={`layer-btn-${l.id}`}
                onClick={() => setVisualMode(l.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  visualMode === l.id
                    ? 'bg-[var(--aqua-panel)] border border-[var(--aqua-cyan)]/60 text-[var(--aqua-cyan)]'
                    : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          {/* Walls */}
          <div className="flex items-center gap-1 pr-2 border-r border-[var(--aqua-border)]">
            <Building2 className="w-3.5 h-3.5 text-[var(--aqua-text-secondary)] ml-1 mr-0.5 shrink-0" />
            {wallModes.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setWallMode(w.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  wallMode === w.id
                    ? 'bg-[var(--aqua-panel)] border border-[var(--aqua-blue)]/60 text-[var(--aqua-text-primary)]'
                    : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>

          {/* Floor Isolation */}
          {facility.floors > 1 && (
            <div className="flex items-center gap-1 pr-2 border-r border-[var(--aqua-border)]">
              <button
                type="button"
                onClick={() => setFloorFilter('all')}
                className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold whitespace-nowrap ${
                  floorFilter === 'all'
                    ? 'bg-[var(--aqua-panel)] text-[var(--aqua-cyan)]'
                    : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                }`}
              >
                All
              </button>
              {Array.from({ length: facility.floors }, (_, i) => i + 1).map(
                (f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFloorFilter(f)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold whitespace-nowrap ${
                      floorFilter === f
                        ? 'bg-[var(--aqua-panel)] text-[var(--aqua-cyan)]'
                        : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                    }`}
                  >
                    F{f}
                  </button>
                ),
              )}
            </div>
          )}

          {/* Camera Focus Presets */}
          <div className="flex items-center gap-1">
            <Camera className="w-3.5 h-3.5 text-[var(--aqua-green)] ml-1 mr-0.5 shrink-0" />
            {cameras.map((c) => (
              <button
                key={c.id}
                type="button"
                data-testid={`cam-btn-${c.id}`}
                onClick={() => triggerCameraPreset(c.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  cameraPreset === c.id
                    ? 'bg-[var(--aqua-green)]/18 border border-[var(--aqua-green)]/50 text-[var(--aqua-green)]'
                    : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Selected 3D Component Micro-Inspector */}
        {selectedObject && (
          <div
            data-testid="selected-object-card"
            className="pointer-events-auto w-64 bg-[var(--aqua-bg-secondary)]/95 border border-[var(--aqua-cyan)]/45 rounded-xl p-2.5 shadow-xl space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase text-[var(--aqua-cyan)]">
                  {selectedObject.kind.replace('_', ' ')} · {selectedObject.zoneId}
                </div>
                <div className="text-xs font-semibold text-[var(--aqua-text-primary)] truncate">
                  {selectedObject.title}
                </div>
              </div>
              <button
                type="button"
                onClick={() => selectTwinObject(null)}
                aria-label="Close inspector"
                className="p-1 text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {selectedPipeState && (
              <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                <div className="rounded bg-[var(--aqua-panel)] px-2 py-1">
                  <span className="text-[var(--aqua-text-secondary)]">P: </span>
                  <span className="text-[var(--aqua-text-primary)]">
                    {selectedPipeState.pressureBar} bar
                  </span>
                </div>
                <div className="rounded bg-[var(--aqua-panel)] px-2 py-1">
                  <span className="text-[var(--aqua-text-secondary)]">Q: </span>
                  <span className="text-[var(--aqua-text-primary)]">
                    {selectedPipeState.flowLpm} L/m
                  </span>
                </div>
              </div>
            )}

            {selectedSensorState && (
              <div className="flex items-center justify-between text-[11px] font-mono">
                <StatusIndicator status={selectedSensorState.status} />
                <span className="text-[var(--aqua-text-secondary)]">
                  Ref {selectedSensorState.referenceResponsePct}%
                </span>
              </div>
            )}

            {selectedObject.kind === 'esp32' && (
              <div className="flex items-center justify-between text-[11px] font-mono">
                <StatusIndicator status={state.esp32.connectivity} />
                <span className="text-[var(--aqua-text-primary)]">
                  {state.esp32.rssiDbm} dBm
                </span>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => selectTwinObject(selectedObject, true)}
                className="flex-1 py-1 rounded-lg bg-[var(--aqua-panel)] border border-[var(--aqua-border)] text-[11px] font-semibold text-[var(--aqua-cyan)] hover:border-[var(--aqua-cyan)]"
              >
                Zoom
              </button>
              {selectedPipeId && selectedPipeState && (
                <button
                  type="button"
                  onClick={() => toggleValve(selectedPipeId)}
                  className="flex-1 py-1 rounded-lg bg-[var(--aqua-panel)] border border-[var(--aqua-border)] text-[11px] font-semibold text-[var(--aqua-amber)] hover:border-[var(--aqua-amber)]"
                >
                  {selectedPipeState.valveOpen ? 'Close Valve' : 'Open Valve'}
                </button>
              )}
              {(selectedObject.kind === 'strip' ||
                selectedObject.kind === 'sensor') && (
                <button
                  type="button"
                  onClick={() =>
                    triggerScenario('leak', { zoneId: selectedObject.zoneId })
                  }
                  className="flex-1 py-1 rounded-lg bg-[var(--aqua-red)]/15 border border-[var(--aqua-red)]/45 text-[11px] font-semibold text-[var(--aqua-red)]"
                >
                  Test Leak
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
