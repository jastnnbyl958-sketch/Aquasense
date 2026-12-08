import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Box,
  Check,
  Cpu,
  Droplets,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Smartphone,
  Square,
  Terminal,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSimulation } from '../../context/SimulationContext';
import { formatSimTime, getStripNetworkSummary } from '../../simulation/engine';
import {
  AquaSenseLogo,
  DualTelemetryChart,
  StatusIndicator,
} from '../ui/SharedUI';
import { SensorDiagnosticsView } from '../views/SensorDiagnosticsView';

type LaptopTabId = 'telemetry' | 'diagnostics' | 'logs';

export function LaptopMonitor({ fullWidth = false }: { fullWidth?: boolean }) {
  const {
    state,
    facility,
    setDeviceMode,
    setWorkspaceView,
    setActiveZone,
    triggerScenario,
    togglePause,
    stopScenario,
    resetSimulation,
    toggleValve,
    setLeakRate,
    setDurationMinutes,
    setPumpPower,
    toggleAutoShutoff,
    dismissNotification,
    clearNotifications,
    acknowledgeAlert,
  } = useSimulation();
  const { user, auditLogs } = useAuth();
  const [laptopTab, setLaptopTab] = useState<LaptopTabId>('telemetry');
  const stripSummary = getStripNetworkSummary(state);

  const activePush = state.notifications.find((n) => !n.dismissed) ?? null;
  const unreadAlertCount =
    state.alerts.filter((a) => a.status === 'Active').length +
    state.notifications.filter((n) => !n.dismissed).length;
  const isOffline = state.esp32.connectivity === 'hardware_failure';
  const isLowSignal = state.esp32.connectivity === 'low_signal';

  const branchPipes = facility.pipes.filter(
    (p) => p.type === 'secondary_branch' && p.hasValve,
  );

  const pressures = state.telemetrySeries.map((pt) => pt.pressureBar);
  const flows = state.telemetrySeries.map((pt) => pt.flowLpm);
  const labels = state.telemetrySeries.map((pt) => pt.label);

  return (
    <aside
      data-testid="laptop-monitor"
      aria-label="AQUASENSE Laptop Workstation"
      className={`relative flex flex-col items-center justify-center shrink-0 min-w-0 ${
        fullWidth
          ? 'w-full h-full p-2'
          : 'w-[500px] xl:w-[590px] 2xl:w-[640px] h-full p-3'
      }`}
    >
      {/* Brushed Aluminum Laptop Lid Frame */}
      <div
        className="w-full h-full flex flex-col rounded-t-3xl rounded-b-xl p-1.5 sm:p-2 shadow-[0_24px_65px_rgba(0,0,0,0.65)] min-h-0"
        style={{
          backgroundImage:
            'linear-gradient(155deg, var(--aqua-chassis-from), var(--aqua-chassis-via), var(--aqua-chassis-to))',
        }}
      >
        {/* Black Glass Screen Bezel + Webcam Notch */}
        <div className="relative flex-1 min-h-0 rounded-2xl bg-[#04080F] p-1.5 sm:p-2 flex flex-col overflow-hidden">
          <div className="hidden sm:flex items-center justify-center pb-1">
            <div className="px-4 py-0.5 rounded-full bg-[#090F1A] border border-[#1E2E42] flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1C3852]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
            </div>
          </div>

          {/* Inner Display Panel */}
          <div className="flex-1 min-h-0 rounded-xl bg-[var(--aqua-bg-primary)] border border-[var(--aqua-border)] flex flex-col overflow-hidden">
            {/* Workstation OS Bar */}
            <header className="px-3 py-2 bg-[var(--aqua-bg-secondary)] border-b border-[var(--aqua-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <AquaSenseLogo className="w-6 h-6 shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-display font-bold text-[var(--aqua-text-primary)] truncate">
                      AQUASENSE Studio
                    </span>
                    <span className="text-[10px] font-mono text-[var(--aqua-cyan)]">
                      {formatSimTime(state.elapsedSeconds)}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-[var(--aqua-text-secondary)] truncate">
                    {facility.shortName} · Zone {state.activeZoneId}
                    {user ? ` · ${user.username}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <StatusIndicator status={state.aiDiagnosis.classification} />
                {isOffline ? (
                  <WifiOff className="w-3.5 h-3.5 text-[var(--aqua-red)]" />
                ) : isLowSignal ? (
                  <Wifi className="w-3.5 h-3.5 text-[var(--aqua-amber)]" />
                ) : (
                  <Wifi className="w-3.5 h-3.5 text-[var(--aqua-green)]" />
                )}
                <button
                  type="button"
                  data-testid="laptop-switch-phone"
                  onClick={() => setDeviceMode('phone')}
                  title="Switch to Smartphone Interface"
                  aria-label="Switch to Smartphone interface"
                  className="px-2 py-1 rounded-lg bg-[var(--aqua-panel)] border border-[var(--aqua-border)] text-[var(--aqua-cyan)] hover:border-[var(--aqua-cyan)] text-[10px] font-semibold flex items-center gap-1"
                >
                  <Smartphone className="w-3 h-3" />
                  <span className="hidden sm:inline">Phone</span>
                </button>
              </div>
            </header>

            {/* Sub-Nav Tabs + Simulation Transport */}
            <div className="px-3 py-1.5 bg-[var(--aqua-bg-secondary)]/70 border-b border-[var(--aqua-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div
                role="tablist"
                aria-label="Laptop Console Sections"
                className="flex items-center gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={laptopTab === 'telemetry'}
                  data-testid="laptop-tab-telemetry"
                  onClick={() => setLaptopTab('telemetry')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors ${
                    laptopTab === 'telemetry'
                      ? 'bg-[var(--aqua-panel)] text-[var(--aqua-cyan)] border border-[var(--aqua-cyan)]/45'
                      : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Operations</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={laptopTab === 'diagnostics'}
                  data-testid="laptop-tab-diagnostics"
                  onClick={() => setLaptopTab('diagnostics')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors ${
                    laptopTab === 'diagnostics'
                      ? 'bg-[var(--aqua-panel)] text-[var(--aqua-cyan)] border border-[var(--aqua-cyan)]/45'
                      : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>ESP32 &amp; AI</span>
                  {state.esp32.connectivity !== 'optimal' && (
                    <span className="w-2 h-2 rounded-full bg-[var(--aqua-amber)]" />
                  )}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={laptopTab === 'logs'}
                  data-testid="laptop-tab-logs"
                  onClick={() => setLaptopTab('logs')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors ${
                    laptopTab === 'logs'
                      ? 'bg-[var(--aqua-panel)] text-[var(--aqua-cyan)] border border-[var(--aqua-cyan)]/45'
                      : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Alerts</span>
                  {unreadAlertCount > 0 && (
                    <span className="px-1.5 rounded-full bg-[var(--aqua-red)] text-[#07111F] text-[9px] font-mono font-bold">
                      {unreadAlertCount}
                    </span>
                  )}
                </button>
              </div>

              {/* Compact Play/Pause/Stop/Reset */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={togglePause}
                  aria-label={state.isPaused || !state.isRunning ? 'Start simulation' : 'Pause simulation'}
                  className="px-2 py-1 rounded-lg bg-[var(--aqua-cyan)]/15 border border-[var(--aqua-cyan)]/45 text-[var(--aqua-cyan)] text-[11px] font-semibold flex items-center gap-1"
                >
                  {state.isPaused || !state.isRunning ? (
                    <Play className="w-3 h-3" />
                  ) : (
                    <Pause className="w-3 h-3" />
                  )}
                  <span>{state.isPaused || !state.isRunning ? 'Start' : 'Pause'}</span>
                </button>
                <button
                  type="button"
                  onClick={stopScenario}
                  aria-label="Stop pump simulation"
                  className="p-1.5 rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] text-[var(--aqua-text-primary)] hover:border-[var(--aqua-amber)]"
                >
                  <Square className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={resetSimulation}
                  aria-label="Reset simulation baseline"
                  className="p-1.5 rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] text-[var(--aqua-text-primary)] hover:border-[var(--aqua-green)]"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Active Push Toast */}
            {activePush && (
              <div
                role="alert"
                className={`mx-3 mt-2 rounded-xl border px-3 py-1.5 flex items-center justify-between gap-2 text-xs shrink-0 ${
                  activePush.severity === 'critical'
                    ? 'bg-[var(--aqua-red)]/15 border-[var(--aqua-red)]'
                    : activePush.severity === 'warning'
                      ? 'bg-[var(--aqua-amber)]/15 border-[var(--aqua-amber)]'
                      : 'bg-[var(--aqua-cyan)]/12 border-[var(--aqua-cyan)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setLaptopTab(
                      activePush.title === 'Low Signal' ||
                        activePush.title === 'Hardware Failure'
                        ? 'diagnostics'
                        : 'logs',
                    )
                  }
                  className="flex items-start gap-2 min-w-0 text-left flex-1"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--aqua-amber)]" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold leading-tight">
                      {activePush.title}
                    </div>
                    <div className="font-mono text-[10px] opacity-90 truncate">
                      {activePush.detail}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => dismissNotification(activePush.id)}
                  aria-label="Dismiss notification"
                  className="p-0.5 text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Main Scrollable Workstation Viewport */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
              {laptopTab === 'telemetry' && (
                <div data-testid="laptop-pane-telemetry" className="space-y-3">
                  {/* Top 4 KPI Readout Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="rounded-xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5">
                      <div className="flex items-center justify-between text-[10px] text-[var(--aqua-text-secondary)]">
                        <span>Pressure</span>
                        <Gauge className="w-3.5 h-3.5 text-[var(--aqua-cyan)]" />
                      </div>
                      <div className="mt-1 text-base font-mono font-bold tabular-nums text-[var(--aqua-text-primary)]">
                        {isOffline ? '--' : state.systemPressureBar}{' '}
                        <span className="text-[10px] font-normal text-[var(--aqua-text-secondary)]">
                          bar
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5">
                      <div className="flex items-center justify-between text-[10px] text-[var(--aqua-text-secondary)]">
                        <span>Flow</span>
                        <Activity className="w-3.5 h-3.5 text-[var(--aqua-blue)]" />
                      </div>
                      <div className="mt-1 text-base font-mono font-bold tabular-nums text-[var(--aqua-text-primary)]">
                        {isOffline ? '--' : state.systemFlowLpm}{' '}
                        <span className="text-[10px] font-normal text-[var(--aqua-text-secondary)]">
                          L/m
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5">
                      <div className="flex items-center justify-between text-[10px] text-[var(--aqua-text-secondary)]">
                        <span>Tank</span>
                        <Droplets className="w-3.5 h-3.5 text-[var(--aqua-green)]" />
                      </div>
                      <div className="mt-1 text-base font-mono font-bold tabular-nums text-[var(--aqua-green)]">
                        {isOffline ? '--' : `${state.tankLevelPct}%`}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5">
                      <div className="flex items-center justify-between text-[10px] text-[var(--aqua-text-secondary)]">
                        <span>Loss</span>
                        <AlertTriangle className="w-3.5 h-3.5 text-[var(--aqua-red)]" />
                      </div>
                      <div
                        className={`mt-1 text-base font-mono font-bold tabular-nums ${
                          state.estimatedWaterLossLiters > 0
                            ? 'text-[var(--aqua-red)]'
                            : 'text-[var(--aqua-text-primary)]'
                        }`}
                      >
                        {state.estimatedWaterLossLiters}{' '}
                        <span className="text-[10px] font-normal text-[var(--aqua-text-secondary)]">
                          L
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Synchronized Dual-Axis Telemetry Chart */}
                  <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--aqua-text-secondary)]">
                        Synchronized Hydraulic Telemetry
                      </span>
                      <div className="flex items-center gap-3 text-[10px] font-mono">
                        <span className="flex items-center gap-1 text-[var(--aqua-cyan)]">
                          <span className="w-2 h-2 rounded-full bg-[var(--aqua-cyan)]" />
                          Pressure
                        </span>
                        <span className="flex items-center gap-1 text-[var(--aqua-blue)]">
                          <span className="w-2 h-2 rounded-full bg-[var(--aqua-blue)]" />
                          Flow
                        </span>
                      </div>
                    </div>
                    <DualTelemetryChart
                      pressures={pressures}
                      flows={flows}
                      labels={labels}
                      maxFlow={facility.baselineFlowLpm * 1.8}
                    />
                  </div>

                  {/* External Strip Network Quick Summary Bar */}
                  <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-semibold text-[var(--aqua-text-primary)]">
                        External Strip Net:
                      </span>
                      <span className="font-mono text-[var(--aqua-cyan)]">
                        {stripSummary.monitoredPipeCount} pipes ({stripSummary.totalSimulatedLengthMeters}m sim)
                      </span>
                      <span className="text-[10px] font-mono text-[var(--aqua-text-secondary)]">
                        · {stripSummary.healthyCount} OK / {stripSummary.leakCount} Leak / {stripSummary.faultCount} Fault
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLaptopTab('diagnostics')}
                        className="px-2 py-1 rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] text-[10px] font-semibold text-[var(--aqua-text-primary)] hover:border-[var(--aqua-cyan)]"
                      >
                        Strip Monitor
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceView('sensor_explorer')}
                        className="px-2 py-1 rounded-lg bg-[var(--aqua-cyan)]/15 border border-[var(--aqua-cyan)]/50 text-[10px] font-semibold text-[var(--aqua-cyan)] flex items-center gap-1 hover:bg-[var(--aqua-cyan)]/25"
                      >
                        <Box className="w-3 h-3" />
                        <span>Sensor Tech 3D</span>
                      </button>
                    </div>
                  </div>

                  {/* Two-Column Controls: Scenario + Sliders | Zone Valves + Auto-Shutoff */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--aqua-text-secondary)]">
                          Scenario &amp; Zone
                        </span>
                        <select
                          aria-label="Select target zone"
                          value={state.activeZoneId}
                          onChange={(e) => setActiveZone(e.target.value)}
                          className="rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2 py-0.5 text-[11px] font-mono text-[var(--aqua-cyan)]"
                        >
                          {facility.sensors.map((s) => (
                            <option key={s.id} value={s.zoneId}>
                              {s.zoneId} ({s.id})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            ['normal', 'Normal'],
                            ['leak', 'Water Leak'],
                            ['strip_damage', 'Sensor Strip Damage'],
                            ['degradation', 'Degraded'],
                            ['pressure_anomaly', 'Pressure'],
                            ['multi_event', 'Multi-Event'],
                          ] as const
                        ).map(([id, label]) => {
                          const isActive =
                            state.scenario === id ||
                            (id === 'strip_damage' &&
                              state.scenario === 'disconnection');
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => triggerScenario(id)}
                              className={`min-h-[34px] rounded-lg border text-[11px] font-semibold px-2 transition-colors ${
                                isActive
                                  ? 'bg-[var(--aqua-cyan)]/18 border-[var(--aqua-cyan)] text-[var(--aqua-cyan)]'
                                  : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-primary)]'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Sliders */}
                      <div className="space-y-2 pt-1 border-t border-[var(--aqua-border)]">
                        <div>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[var(--aqua-text-secondary)]">
                              Pump Drive
                            </span>
                            <span className="font-mono font-bold text-[var(--aqua-green)]">
                              {state.pumpPowerPct}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={60}
                            max={140}
                            step={5}
                            value={state.pumpPowerPct}
                            onChange={(e) => setPumpPower(Number(e.target.value))}
                            className="w-full accent-[var(--aqua-green)]"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[var(--aqua-text-secondary)]">
                              Leak Rate
                            </span>
                            <span className="font-mono font-bold text-[var(--aqua-cyan)]">
                              {state.leakRateLpm.toFixed(1)} L/m
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={8}
                            step={0.5}
                            value={state.leakRateLpm}
                            onChange={(e) => setLeakRate(Number(e.target.value))}
                            className="w-full accent-[var(--aqua-cyan)]"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[var(--aqua-text-secondary)]">
                              Duration
                            </span>
                            <span className="font-mono font-bold text-[var(--aqua-cyan)]">
                              {state.scenarioDurationMinutes.toFixed(1)} m
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={30}
                            step={0.5}
                            value={state.scenarioDurationMinutes}
                            onChange={(e) =>
                              setDurationMinutes(Number(e.target.value))
                            }
                            className="w-full accent-[var(--aqua-cyan)]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--aqua-text-secondary)]">
                          Isolation &amp; Valve Matrix
                        </span>
                      </div>

                      <button
                        type="button"
                        data-testid="laptop-auto-shutoff-toggle"
                        onClick={toggleAutoShutoff}
                        className={`w-full min-h-[38px] rounded-xl border px-3 flex items-center justify-between text-xs font-semibold transition-colors ${
                          state.autoShutoffEnabled
                            ? 'bg-[var(--aqua-green)]/16 border-[var(--aqua-green)] text-[var(--aqua-green)]'
                            : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-secondary)]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4" />
                          <span>Auto-Shutoff Protection</span>
                        </span>
                        <span className="font-mono font-bold">
                          {state.autoShutoffEnabled ? 'ARMED' : 'OFF'}
                        </span>
                      </button>

                      <div className="space-y-1.5">
                        {branchPipes.map((p) => {
                          const rt = state.pipes[p.id];
                          const open = rt?.valveOpen !== false;
                          return (
                            <div
                              key={p.id}
                              className="flex items-center justify-between gap-2 rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2.5 py-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-mono font-bold text-[var(--aqua-text-primary)]">
                                  {p.zoneId}
                                </div>
                                <div className="text-[10px] font-mono text-[var(--aqua-text-secondary)]">
                                  {rt?.flowLpm ?? 0} L/m · {rt?.pressureBar ?? 0} bar
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleValve(p.id)}
                                className={`min-h-[30px] px-2.5 rounded-lg border text-[10px] font-mono font-bold ${
                                  open
                                    ? 'bg-[var(--aqua-green)]/15 border-[var(--aqua-green)]/45 text-[var(--aqua-green)]'
                                    : 'bg-[var(--aqua-red)]/15 border-[var(--aqua-red)]/45 text-[var(--aqua-red)]'
                                }`}
                              >
                                {open ? 'OPEN' : 'CLOSED'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {laptopTab === 'diagnostics' && (
                <div
                  data-testid="laptop-pane-diagnostics"
                  className="grid grid-cols-1 xl:grid-cols-12 gap-3"
                >
                  <div className="xl:col-span-7">
                    <SensorDiagnosticsView />
                  </div>
                  <div className="xl:col-span-5 space-y-2.5">
                    <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--aqua-text-secondary)]">
                          AI Rule Classifier Pipeline
                        </span>
                        <StatusIndicator status={state.aiDiagnosis.classification} />
                      </div>
                      <div className="rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] p-2.5 text-xs space-y-1">
                        <div className="font-semibold text-[var(--aqua-text-primary)]">
                          {state.aiDiagnosis.detectedAnomaly}
                        </div>
                        <div className="text-[11px] text-[var(--aqua-text-secondary)]">
                          {state.aiDiagnosis.ruleExplanation}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--aqua-cyan)] pt-1">
                          Action: {state.aiDiagnosis.recommendedAction}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        {state.aiDiagnosis.pipelineStages.map((stg) => (
                          <div
                            key={stg.stage}
                            className="rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2.5 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold text-[var(--aqua-text-primary)]">
                                {stg.stage}
                              </div>
                              <div className="text-[10px] font-mono text-[var(--aqua-text-secondary)] truncate">
                                {stg.detail}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                stg.status === 'Normal'
                                  ? 'text-[var(--aqua-green)] bg-[var(--aqua-green)]/12'
                                  : stg.status === 'Fault'
                                    ? 'text-[var(--aqua-red)] bg-[var(--aqua-red)]/12'
                                    : stg.status === 'Flagged'
                                      ? 'text-[var(--aqua-amber)] bg-[var(--aqua-amber)]/12'
                                      : 'text-[var(--aqua-text-secondary)] bg-[var(--aqua-panel)]'
                              }`}
                            >
                              {stg.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {laptopTab === 'logs' && (
                <div data-testid="laptop-pane-logs" className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--aqua-text-secondary)]">
                      Active Alerts &amp; Event Stream
                    </span>
                    {state.notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={clearNotifications}
                        className="text-[11px] font-mono text-[var(--aqua-cyan)] hover:underline"
                      >
                        Clear Push Queue
                      </button>
                    )}
                  </div>

                  {state.alerts.length === 0 && state.notifications.length === 0 ? (
                    <div className="rounded-xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-4 text-center text-xs text-[var(--aqua-text-secondary)]">
                      No active faults or ESP32 connectivity alerts.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {state.alerts.map((alt) => (
                        <div
                          key={alt.id}
                          className="rounded-xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <StatusIndicator
                                status={alt.severity}
                                label={alt.category}
                              />
                              <span className="text-[10px] font-mono text-[var(--aqua-text-secondary)]">
                                {alt.zoneId} · {alt.timestamp}
                              </span>
                            </div>
                            <div className="mt-1 text-xs text-[var(--aqua-text-primary)]">
                              {alt.description}
                            </div>
                          </div>
                          {alt.status === 'Active' ? (
                            <button
                              type="button"
                              onClick={() => acknowledgeAlert(alt.id)}
                              className="px-2 py-1 rounded-md bg-[var(--aqua-surface)] border border-[var(--aqua-border)] text-[10px] font-mono text-[var(--aqua-green)] shrink-0"
                            >
                              Ack
                            </button>
                          ) : (
                            <Check className="w-4 h-4 text-[var(--aqua-green)] shrink-0" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Event History Timeline */}
                  <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--aqua-text-secondary)]">
                      <Terminal className="w-3.5 h-3.5 text-[var(--aqua-cyan)]" />
                      <span>Simulation Timeline</span>
                    </div>
                    <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
                      {state.history.slice(0, 14).map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between gap-2 text-[11px] font-mono py-1 border-b border-[var(--aqua-border)]/60 last:border-0"
                        >
                          <span className="text-[var(--aqua-text-primary)] truncate">
                            {ev.message}
                          </span>
                          <span className="text-[10px] text-[var(--aqua-text-secondary)] shrink-0">
                            {ev.timestamp}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {auditLogs.length > 0 && (
                    <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--aqua-text-secondary)]">
                        Authenticated Access Audit
                      </div>
                      <div className="space-y-1 max-h-28 overflow-y-auto">
                        {auditLogs.slice(0, 6).map((a) => (
                          <div
                            key={a.id}
                            className="flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--aqua-text-secondary)]"
                          >
                            <span className="truncate">
                              [{a.username}] {a.action} — {a.detail}
                            </span>
                            <span className="shrink-0">
                              {new Date(a.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Machined Aluminum Laptop Hinge Clutch & Keyboard Deck Lip */}
        <div
          aria-hidden="true"
          className="hidden sm:flex flex-col items-center pt-1.5 pb-1 gap-1"
        >
          <div className="w-3/4 h-1.5 rounded-full bg-[#090F1A] border border-white/15" />
          <div className="w-[96%] h-4 rounded-b-lg bg-gradient-to-b from-black/25 to-black/45 border-t border-white/15 flex items-center justify-center">
            <div className="w-24 h-2 rounded-sm bg-black/35 border border-white/10" />
          </div>
        </div>
      </div>
    </aside>
  );
}
