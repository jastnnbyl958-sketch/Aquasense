import React from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Bell,
  Check,
  Cpu,
  Droplets,
  Gauge,
  Laptop,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Square,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useSimulation } from '../../context/SimulationContext';
import { formatSimTime } from '../../simulation/engine';
import { PhoneTabId } from '../../simulation/types';
import { AquaSenseLogo, MiniSparkline, StatusIndicator } from '../ui/SharedUI';
import { SensorDiagnosticsView } from '../views/SensorDiagnosticsView';

export function SmartphoneMonitor({ fullWidth = false }: { fullWidth?: boolean }) {
  const {
    state,
    facility,
    phoneTab,
    setPhoneTab,
    setDeviceMode,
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
    setEsp32Connectivity,
    dismissNotification,
    clearNotifications,
    acknowledgeAlert,
  } = useSimulation();

  const activePush = state.notifications.find((n) => !n.dismissed) ?? null;
  const unreadAlertCount =
    state.alerts.filter((a) => a.status === 'Active').length +
    state.notifications.filter((n) => !n.dismissed).length;

  const isOffline = state.esp32.connectivity === 'hardware_failure';
  const isLowSignal = state.esp32.connectivity === 'low_signal';

  const pressureSeries = state.telemetrySeries.map((p) => p.pressureBar);
  const flowSeries = state.telemetrySeries.map((p) => p.flowLpm);

  const branchPipes = facility.pipes.filter(
    (p) => p.type === 'secondary_branch' && p.hasValve,
  );

  const tabs: {
    id: PhoneTabId;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'live',
      label: 'Live',
      icon: <Activity className="w-4 h-4" />,
    },
    {
      id: 'sensors',
      label: 'Sensors',
      icon: <Cpu className="w-4 h-4" />,
      badge: state.esp32.connectivity !== 'optimal' ? 1 : undefined,
    },
    {
      id: 'simulate',
      label: 'Simulate',
      icon: <Sliders className="w-4 h-4" />,
    },
    {
      id: 'alerts',
      label: 'Alerts',
      icon: <Bell className="w-4 h-4" />,
      badge: unreadAlertCount > 0 ? unreadAlertCount : undefined,
    },
  ];

  return (
    <aside
      data-testid="smartphone-monitor"
      aria-label="AQUASENSE Smartphone Monitor"
      className={`relative flex items-center justify-center shrink-0 ${
        fullWidth ? 'w-full h-full p-2' : 'w-[376px] xl:w-[396px] h-full p-3'
      }`}
    >
      {/* Titanium Smartphone Outer Chassis */}
      <div
        className="relative w-full h-full max-h-[850px] max-w-[390px] rounded-[42px] p-[3px] shadow-[0_24px_60px_rgba(0,0,0,0.65)] flex flex-col"
        style={{
          backgroundImage:
            'linear-gradient(to bottom, var(--aqua-chassis-from), var(--aqua-chassis-via), var(--aqua-chassis-to))',
        }}
      >
        {/* Side Hardware Buttons */}
        <div
          aria-hidden="true"
          className="hidden sm:block absolute -left-[5px] top-28 w-[3px] h-9 rounded-l bg-[var(--aqua-border)]"
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute -left-[5px] top-40 w-[3px] h-9 rounded-l bg-[var(--aqua-border)]"
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute -right-[5px] top-32 w-[3px] h-14 rounded-r bg-[var(--aqua-border)]"
        />

        {/* Inner Glass Bezel */}
        <div className="relative w-full h-full rounded-[39px] bg-[#050910] p-2 flex flex-col overflow-hidden">
          {/* Screen Surface */}
          <div className="relative w-full h-full rounded-[32px] bg-[var(--aqua-bg-primary)] border border-[var(--aqua-border)] flex flex-col overflow-hidden">
            {/* Top Status Bar + Dynamic Island */}
            <header className="relative z-20 px-5 pt-2.5 pb-2 bg-[var(--aqua-bg-primary)] border-b border-[var(--aqua-border)] flex items-center justify-between">
              <span className="text-[11px] font-mono font-semibold text-[var(--aqua-text-primary)] tabular-nums">
                {formatSimTime(state.elapsedSeconds)}
              </span>

              {/* Dynamic Island */}
              <div
                aria-hidden="true"
                className="w-24 h-5 rounded-full bg-[#02050A] border border-[#1E2E42] flex items-center justify-between px-2.5"
              >
                <span className="w-2 h-2 rounded-full bg-[#0F243B] border border-[#234366]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#133A4B]" />
              </div>

              {/* Wi-Fi Signal + Battery */}
              <div className="flex items-center gap-2 text-[var(--aqua-text-primary)]">
                {isOffline ? (
                  <WifiOff
                    data-testid="phone-signal-offline"
                    className="w-3.5 h-3.5 text-[var(--aqua-red)]"
                    aria-label="ESP32 Offline"
                  />
                ) : isLowSignal ? (
                  <Wifi
                    data-testid="phone-signal-low"
                    className="w-3.5 h-3.5 text-[var(--aqua-amber)]"
                    aria-label="ESP32 Low Signal"
                  />
                ) : (
                  <Wifi
                    data-testid="phone-signal-ok"
                    className="w-3.5 h-3.5 text-[var(--aqua-green)]"
                    aria-label="ESP32 Optimal Signal"
                  />
                )}
                <BatteryCharging className="w-4 h-4 text-[var(--aqua-cyan)]" />
              </div>
            </header>

            {/* Real-Time Push Notification Banner Overlay */}
            {activePush && (
              <div
                data-testid="smartphone-push-banner"
                role="alert"
                className={`mx-2.5 mt-2 rounded-2xl border px-3 py-2 flex items-start justify-between gap-2 shadow-lg transition-all ${
                  activePush.severity === 'critical'
                    ? 'bg-[var(--aqua-red)]/18 border-[var(--aqua-red)] text-[var(--aqua-text-primary)]'
                    : activePush.severity === 'warning'
                      ? 'bg-[var(--aqua-amber)]/18 border-[var(--aqua-amber)] text-[var(--aqua-text-primary)]'
                      : 'bg-[var(--aqua-cyan)]/16 border-[var(--aqua-cyan)] text-[var(--aqua-text-primary)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setPhoneTab(
                      activePush.title === 'Low Signal' ||
                        activePush.title === 'Hardware Failure'
                        ? 'sensors'
                        : 'alerts',
                    )
                  }
                  className="flex items-start gap-2 text-left min-w-0 flex-1"
                >
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      activePush.severity === 'critical'
                        ? 'text-[var(--aqua-red)]'
                        : activePush.severity === 'warning'
                          ? 'text-[var(--aqua-amber)]'
                          : 'text-[var(--aqua-cyan)]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold tracking-wide">
                        {activePush.title}
                      </span>
                      <span className="text-[9px] font-mono text-[var(--aqua-text-secondary)]">
                        {activePush.timestamp}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-[var(--aqua-text-primary)] opacity-90 truncate">
                      {activePush.detail}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => dismissNotification(activePush.id)}
                  aria-label="Dismiss notification"
                  className="p-1 rounded-md text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* App Header inside Phone */}
            <div className="px-3.5 pt-2.5 pb-2 flex items-center justify-between gap-2 border-b border-[var(--aqua-border)]">
              <div className="flex items-center gap-2 min-w-0">
                <AquaSenseLogo className="w-6 h-6 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-display font-bold text-[var(--aqua-text-primary)] tracking-tight truncate">
                    AQUASENSE
                  </div>
                  <div className="text-[10px] font-mono text-[var(--aqua-text-secondary)] truncate">
                    {facility.shortName} · {state.activeZoneId}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <StatusIndicator status={state.aiDiagnosis.classification} />
                <button
                  type="button"
                  data-testid="phone-switch-laptop"
                  onClick={() => setDeviceMode('laptop')}
                  title="Switch to Laptop Workstation"
                  aria-label="Switch to Laptop interface"
                  className="p-1.5 rounded-lg bg-[var(--aqua-panel)] border border-[var(--aqua-border)] text-[var(--aqua-cyan)] hover:border-[var(--aqua-cyan)]"
                >
                  <Laptop className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Scrollable Smartphone Viewport Content */}
            <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5">
              {phoneTab === 'live' && (
                <div data-testid="phone-tab-live" className="space-y-2.5">
                  {/* Live 2x2 Telemetry Readouts */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5">
                      <div className="flex items-center justify-between text-[10px] text-[var(--aqua-text-secondary)]">
                        <span>Pressure</span>
                        <Gauge className="w-3.5 h-3.5 text-[var(--aqua-cyan)]" />
                      </div>
                      <div className="mt-1 flex items-baseline gap-1">
                        <span className="text-lg font-mono font-bold tabular-nums text-[var(--aqua-text-primary)]">
                          {isOffline ? '--' : state.systemPressureBar}
                        </span>
                        <span className="text-[10px] font-mono text-[var(--aqua-text-secondary)]">
                          bar
                        </span>
                      </div>
                      <MiniSparkline
                        values={pressureSeries}
                        color="var(--aqua-cyan)"
                        minY={0.5}
                        maxY={6.0}
                      />
                    </div>

                    <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5">
                      <div className="flex items-center justify-between text-[10px] text-[var(--aqua-text-secondary)]">
                        <span>Flow Rate</span>
                        <Activity className="w-3.5 h-3.5 text-[var(--aqua-blue)]" />
                      </div>
                      <div className="mt-1 flex items-baseline gap-1">
                        <span className="text-lg font-mono font-bold tabular-nums text-[var(--aqua-text-primary)]">
                          {isOffline ? '--' : state.systemFlowLpm}
                        </span>
                        <span className="text-[10px] font-mono text-[var(--aqua-text-secondary)]">
                          L/min
                        </span>
                      </div>
                      <MiniSparkline
                        values={flowSeries}
                        color="var(--aqua-blue)"
                        minY={0}
                        maxY={Math.max(25, facility.baselineFlowLpm * 1.6)}
                      />
                    </div>

                    <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5">
                      <div className="flex items-center justify-between text-[10px] text-[var(--aqua-text-secondary)]">
                        <span>Tank Level</span>
                        <Droplets className="w-3.5 h-3.5 text-[var(--aqua-green)]" />
                      </div>
                      <div className="mt-1 flex items-baseline gap-1.5">
                        <span className="text-lg font-mono font-bold tabular-nums text-[var(--aqua-green)]">
                          {isOffline ? '--' : `${state.tankLevelPct}%`}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--aqua-surface)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--aqua-green)] transition-all"
                          style={{
                            width: `${isOffline ? 0 : Math.min(100, state.tankLevelPct)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5">
                      <div className="flex items-center justify-between text-[10px] text-[var(--aqua-text-secondary)]">
                        <span>Water Loss</span>
                        <AlertTriangle
                          className={`w-3.5 h-3.5 ${
                            state.estimatedWaterLossLiters > 0
                              ? 'text-[var(--aqua-red)]'
                              : 'text-[var(--aqua-text-secondary)]'
                          }`}
                        />
                      </div>
                      <div className="mt-1 flex items-baseline gap-1">
                        <span
                          className={`text-lg font-mono font-bold tabular-nums ${
                            state.estimatedWaterLossLiters > 0
                              ? 'text-[var(--aqua-red)]'
                              : 'text-[var(--aqua-text-primary)]'
                          }`}
                        >
                          {state.estimatedWaterLossLiters}
                        </span>
                        <span className="text-[10px] font-mono text-[var(--aqua-text-secondary)]">
                          L
                        </span>
                      </div>
                      <div className="mt-1.5 text-[10px] font-mono text-[var(--aqua-text-secondary)] truncate">
                        {state.aiDiagnosis.detectedAnomaly}
                      </div>
                    </div>
                  </div>

                  {/* Pump & Simulation Transport Controls + Auto-Shutoff */}
                  <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[10px] text-[var(--aqua-text-secondary)]">
                      <span className="uppercase tracking-wider font-semibold">
                        Pump &amp; Sim Loop ({state.pumpPowerPct}%)
                      </span>
                      <span className="font-mono text-[var(--aqua-cyan)]">
                        {!state.isRunning
                          ? 'STOPPED'
                          : state.isPaused
                            ? 'PAUSED'
                            : 'RUNNING'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        data-testid="sim-play-pause"
                        onClick={togglePause}
                        className="min-h-[38px] rounded-xl bg-[var(--aqua-cyan)]/15 border border-[var(--aqua-cyan)]/45 text-[var(--aqua-cyan)] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--aqua-cyan)]/25"
                      >
                        {state.isPaused || !state.isRunning ? (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            <span>Start</span>
                          </>
                        ) : (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            <span>Pause</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        data-testid="sim-stop"
                        onClick={stopScenario}
                        className="min-h-[38px] rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] text-[var(--aqua-text-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 hover:border-[var(--aqua-amber)]"
                      >
                        <Square className="w-3 h-3" />
                        <span>Stop</span>
                      </button>
                      <button
                        type="button"
                        data-testid="sim-reset"
                        onClick={resetSimulation}
                        className="min-h-[38px] rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] text-[var(--aqua-text-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 hover:border-[var(--aqua-green)]"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      data-testid="phone-auto-shutoff-toggle"
                      onClick={toggleAutoShutoff}
                      className={`w-full min-h-[34px] rounded-xl border px-2.5 flex items-center justify-between text-[11px] font-semibold transition-colors ${
                        state.autoShutoffEnabled
                          ? 'bg-[var(--aqua-green)]/16 border-[var(--aqua-green)] text-[var(--aqua-green)]'
                          : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-secondary)]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Auto-Shutoff Leak Guard</span>
                      </span>
                      <span className="font-mono font-bold">
                        {state.autoShutoffEnabled ? 'ARMED' : 'OFF'}
                      </span>
                    </button>
                  </div>

                  {/* Quick Valve Shutoff Panel */}
                  <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5 space-y-2">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--aqua-text-secondary)]">
                      Zone Isolation Valves
                    </div>
                    <div className="space-y-1.5">
                      {branchPipes.map((p) => {
                        const rt = state.pipes[p.id];
                        const open = rt?.valveOpen !== false;
                        return (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2.5 py-1.5"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-mono font-semibold text-[var(--aqua-text-primary)]">
                                {p.zoneId}
                              </div>
                              <div className="text-[10px] font-mono text-[var(--aqua-text-secondary)]">
                                {rt?.flowLpm ?? 0} L/min
                              </div>
                            </div>
                            <button
                              type="button"
                              data-testid={`valve-toggle-${p.zoneId}`}
                              onClick={() => toggleValve(p.id)}
                              className={`min-h-[32px] px-3 rounded-lg border text-[11px] font-mono font-bold transition-colors ${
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
              )}

              {phoneTab === 'sensors' && <SensorDiagnosticsView />}

              {phoneTab === 'simulate' && (
                <div data-testid="phone-tab-simulate" className="space-y-2.5">
                  {/* Target Zone Selector */}
                  <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-2">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--aqua-text-secondary)]">
                      Target Zone
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {facility.sensors.map((s) => {
                        const active = state.activeZoneId === s.zoneId;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setActiveZone(s.zoneId)}
                            className={`min-h-[36px] rounded-xl border text-xs font-mono font-bold transition-colors ${
                              active
                                ? 'bg-[var(--aqua-cyan)]/18 border-[var(--aqua-cyan)] text-[var(--aqua-cyan)]'
                                : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                            }`}
                          >
                            {s.zoneId}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Fault & Scenario Triggers */}
                  <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-2">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--aqua-text-secondary)]">
                      Inject Fault Scenario
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        data-testid="scenario-btn-normal"
                        onClick={() => triggerScenario('normal')}
                        className={`min-h-[38px] rounded-xl border px-2 text-xs font-semibold ${
                          state.scenario === 'normal'
                            ? 'bg-[var(--aqua-green)]/18 border-[var(--aqua-green)] text-[var(--aqua-green)]'
                            : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-primary)]'
                        }`}
                      >
                        Normal Baseline
                      </button>
                      <button
                        type="button"
                        data-testid="scenario-btn-leak"
                        onClick={() => triggerScenario('leak')}
                        className={`min-h-[38px] rounded-xl border px-2 text-xs font-semibold ${
                          state.scenario === 'leak'
                            ? 'bg-[var(--aqua-red)]/20 border-[var(--aqua-red)] text-[var(--aqua-red)]'
                            : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-primary)]'
                        }`}
                      >
                        Water Leak
                      </button>
                      <button
                        type="button"
                        data-testid="scenario-btn-disconnection"
                        onClick={() => triggerScenario('strip_damage')}
                        className={`min-h-[38px] rounded-xl border px-2 text-xs font-semibold ${
                          state.scenario === 'disconnection' ||
                          state.scenario === 'strip_damage'
                            ? 'bg-[var(--aqua-amber)]/20 border-[var(--aqua-amber)] text-[var(--aqua-amber)]'
                            : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-primary)]'
                        }`}
                      >
                        Sensor Strip Damage
                      </button>
                      <button
                        type="button"
                        data-testid="scenario-btn-degradation"
                        onClick={() => triggerScenario('degradation')}
                        className={`min-h-[38px] rounded-xl border px-2 text-xs font-semibold ${
                          state.scenario === 'degradation'
                            ? 'bg-[var(--aqua-amber)]/20 border-[var(--aqua-amber)] text-[var(--aqua-amber)]'
                            : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-primary)]'
                        }`}
                      >
                        Strip Degraded
                      </button>
                      <button
                        type="button"
                        data-testid="scenario-btn-pressure"
                        onClick={() => triggerScenario('pressure_anomaly')}
                        className={`min-h-[38px] rounded-xl border px-2 text-xs font-semibold ${
                          state.scenario === 'pressure_anomaly'
                            ? 'bg-[var(--aqua-amber)]/20 border-[var(--aqua-amber)] text-[var(--aqua-amber)]'
                            : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-primary)]'
                        }`}
                      >
                        Pressure Spike
                      </button>
                      <button
                        type="button"
                        data-testid="scenario-btn-multi"
                        onClick={() => triggerScenario('multi_event')}
                        className={`min-h-[38px] rounded-xl border px-2 text-xs font-semibold ${
                          state.scenario === 'multi_event'
                            ? 'bg-[var(--aqua-blue)]/20 border-[var(--aqua-blue)] text-[var(--aqua-blue)]'
                            : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-primary)]'
                        }`}
                      >
                        Multi-Event
                      </button>
                    </div>
                  </div>

                  {/* ESP32 Link Quick Faults */}
                  <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-2">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--aqua-text-secondary)]">
                      ESP32 Link Faults
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEsp32Connectivity('low_signal')}
                        className="min-h-[36px] rounded-xl bg-[var(--aqua-amber)]/12 border border-[var(--aqua-amber)]/40 text-[var(--aqua-amber)] text-xs font-semibold"
                      >
                        Trigger Low Signal
                      </button>
                      <button
                        type="button"
                        onClick={() => setEsp32Connectivity('hardware_failure')}
                        className="min-h-[36px] rounded-xl bg-[var(--aqua-red)]/12 border border-[var(--aqua-red)]/40 text-[var(--aqua-red)] text-xs font-semibold"
                      >
                        Trigger HW Failure
                      </button>
                    </div>
                  </div>

                  {/* Pump Drive, Leak Rate & Duration Sliders */}
                  <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[var(--aqua-text-secondary)]">Pump Drive</span>
                        <span className="font-mono font-bold text-[var(--aqua-green)] tabular-nums">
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
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[var(--aqua-text-secondary)]">Leak Rate</span>
                        <span className="font-mono font-bold text-[var(--aqua-cyan)] tabular-nums">
                          {state.leakRateLpm.toFixed(1)} L/min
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
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[var(--aqua-text-secondary)]">Elapsed Duration</span>
                        <span className="font-mono font-bold text-[var(--aqua-cyan)] tabular-nums">
                          {state.scenarioDurationMinutes.toFixed(1)} min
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
              )}

              {phoneTab === 'alerts' && (
                <div data-testid="phone-tab-alerts" className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[var(--aqua-text-secondary)] uppercase tracking-wider">
                      Live Alert Log
                    </span>
                    {state.notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={clearNotifications}
                        className="text-[10px] font-mono text-[var(--aqua-cyan)] hover:underline"
                      >
                        Clear Push
                      </button>
                    )}
                  </div>

                  {state.notifications.length === 0 &&
                  state.alerts.length === 0 ? (
                    <div className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-5 text-center text-xs text-[var(--aqua-text-secondary)]">
                      No active faults or ESP32 alerts.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {state.notifications.map((ntf) => (
                        <div
                          key={ntf.id}
                          className={`rounded-xl border p-2.5 flex items-start justify-between gap-2 ${
                            ntf.severity === 'critical'
                              ? 'bg-[var(--aqua-red)]/12 border-[var(--aqua-red)]/45'
                              : ntf.severity === 'warning'
                                ? 'bg-[var(--aqua-amber)]/12 border-[var(--aqua-amber)]/45'
                                : 'bg-[var(--aqua-cyan)]/10 border-[var(--aqua-cyan)]/40'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <StatusIndicator
                                status={ntf.severity}
                                label={ntf.title}
                              />
                              <span className="text-[10px] font-mono text-[var(--aqua-text-secondary)]">
                                {ntf.timestamp}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] font-mono text-[var(--aqua-text-primary)]">
                              {ntf.detail}
                            </div>
                          </div>
                          {!ntf.dismissed && (
                            <button
                              type="button"
                              onClick={() => dismissNotification(ntf.id)}
                              className="p-1 text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]"
                              aria-label="Dismiss alert"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}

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
                                {alt.zoneId}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] text-[var(--aqua-text-primary)] opacity-90">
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
                            <Check className="w-3.5 h-3.5 text-[var(--aqua-green)] shrink-0 mt-1" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Smartphone Bottom Tab Bar */}
            <nav
              aria-label="Smartphone navigation"
              className="border-t border-[var(--aqua-border)] bg-[var(--aqua-bg-secondary)] px-2 pt-1.5 pb-1 grid grid-cols-4 gap-1"
            >
              {tabs.map((t) => {
                const active = phoneTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`phone-tab-btn-${t.id}`}
                    onClick={() => setPhoneTab(t.id)}
                    className={`relative min-h-[44px] rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                      active
                        ? 'text-[var(--aqua-cyan)] bg-[var(--aqua-panel)]'
                        : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                    {t.badge !== undefined && (
                      <span className="absolute top-1.5 right-3 min-w-[15px] h-[15px] px-1 rounded-full bg-[var(--aqua-red)] text-[#07111F] text-[9px] font-mono font-bold flex items-center justify-center">
                        {t.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Home Gesture Indicator */}
            <div className="bg-[var(--aqua-bg-secondary)] pb-2 pt-1 flex justify-center">
              <div className="w-28 h-1 rounded-full bg-[var(--aqua-border)]" />
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
