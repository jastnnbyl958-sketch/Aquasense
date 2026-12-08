import React from 'react';
import {
  Activity,
  Cpu,
  Crosshair,
  Droplets,
  Gauge,
  Radio,
  ShieldAlert,
  Unplug,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useSimulation } from '../../context/SimulationContext';
import { Esp32ConnectivityState } from '../../simulation/types';
import { StatusIndicator } from '../ui/SharedUI';
import { SensorStripMonitoringPanel } from './SensorStripMonitoringPanel';

export function SensorDiagnosticsView() {
  const {
    state,
    facility,
    setEsp32Connectivity,
    toggleAutoMonitor,
    triggerScenario,
    triggerCameraPreset,
    selectTwinObject,
    runDiagnostics,
  } = useSimulation();

  const { esp32 } = state;

  const espButtons: {
    id: Esp32ConnectivityState;
    label: string;
    activeClass: string;
  }[] = [
    {
      id: 'optimal',
      label: 'Optimal',
      activeClass:
        'bg-[var(--aqua-green)]/20 border-[var(--aqua-green)] text-[var(--aqua-green)]',
    },
    {
      id: 'low_signal',
      label: 'Low Signal',
      activeClass:
        'bg-[var(--aqua-amber)]/20 border-[var(--aqua-amber)] text-[var(--aqua-amber)]',
    },
    {
      id: 'hardware_failure',
      label: 'HW Failure',
      activeClass:
        'bg-[var(--aqua-red)]/20 border-[var(--aqua-red)] text-[var(--aqua-red)]',
    },
  ];

  const activeEspAlert =
    esp32.connectivity === 'low_signal'
      ? {
          title: 'Low Signal',
          tone: 'border-[var(--aqua-amber)]/60 bg-[var(--aqua-amber)]/14 text-[var(--aqua-amber)]',
          meta: `${esp32.rssiDbm} dBm · ${esp32.packetLossPct}% loss · ${esp32.latencyMs} ms`,
        }
      : esp32.connectivity === 'hardware_failure'
        ? {
            title: 'Hardware Failure',
            tone: 'border-[var(--aqua-red)]/60 bg-[var(--aqua-red)]/14 text-[var(--aqua-red)]',
            meta: 'Node offline · 0.00V rail · Bus timeout',
          }
        : null;

  return (
    <div
      data-testid="sensor-diagnostics-view"
      className="space-y-3 pb-2"
    >
      {/* ESP32 Real-Time Connectivity Monitor */}
      <section className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="w-4 h-4 text-[var(--aqua-cyan)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--aqua-text-primary)] truncate">
              ESP32 Connectivity
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <StatusIndicator status={esp32.connectivity} />
            <button
              type="button"
              onClick={() => triggerCameraPreset('esp32')}
              title="Focus ESP32 in 3D"
              aria-label="Focus ESP32 in 3D"
              className="p-1.5 rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] text-[var(--aqua-cyan)] hover:border-[var(--aqua-cyan)] transition-colors"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Real-time Alert Status Strip inside SensorDiagnosticsView */}
        {activeEspAlert && (
          <div
            data-testid="esp32-live-alert-card"
            className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 ${activeEspAlert.tone}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {esp32.connectivity === 'hardware_failure' ? (
                <WifiOff className="w-4 h-4 shrink-0" />
              ) : (
                <Wifi className="w-4 h-4 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-[11px] font-bold tracking-wide uppercase">
                  {activeEspAlert.title}
                </div>
                <div className="text-[10px] font-mono opacity-90 truncate">
                  {activeEspAlert.meta}
                </div>
              </div>
            </div>
            <ShieldAlert className="w-4 h-4 shrink-0" />
          </div>
        )}

        {/* 4 Telemetry Metrics */}
        <div className="grid grid-cols-4 gap-1.5">
          <div className="rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2 py-1.5">
            <div className="text-[9px] text-[var(--aqua-text-secondary)] uppercase">RSSI</div>
            <div
              className={`text-xs font-mono font-bold tabular-nums ${
                esp32.connectivity === 'hardware_failure'
                  ? 'text-[var(--aqua-red)]'
                  : esp32.connectivity === 'low_signal'
                    ? 'text-[var(--aqua-amber)]'
                    : 'text-[var(--aqua-green)]'
              }`}
            >
              {esp32.rssiDbm}
              <span className="text-[9px] font-normal ml-0.5">dBm</span>
            </div>
          </div>
          <div className="rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2 py-1.5">
            <div className="text-[9px] text-[var(--aqua-text-secondary)] uppercase">Loss</div>
            <div className="text-xs font-mono font-bold tabular-nums text-[var(--aqua-text-primary)]">
              {esp32.packetLossPct}%
            </div>
          </div>
          <div className="rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2 py-1.5">
            <div className="text-[9px] text-[var(--aqua-text-secondary)] uppercase">Ping</div>
            <div className="text-xs font-mono font-bold tabular-nums text-[var(--aqua-text-primary)]">
              {esp32.connectivity === 'hardware_failure'
                ? 'ERR'
                : `${esp32.latencyMs}ms`}
            </div>
          </div>
          <div className="rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2 py-1.5">
            <div className="text-[9px] text-[var(--aqua-text-secondary)] uppercase">Rail</div>
            <div className="text-xs font-mono font-bold tabular-nums text-[var(--aqua-cyan)]">
              {esp32.voltageV.toFixed(2)}V
            </div>
          </div>
        </div>

        {/* Connectivity Fault Controls + Real-Time Monitor Switch */}
        <div className="grid grid-cols-3 gap-1.5">
          {espButtons.map((btn) => {
            const active = esp32.connectivity === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                data-testid={`esp32-mode-${btn.id}`}
                onClick={() => setEsp32Connectivity(btn.id)}
                className={`min-h-[36px] px-2 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? btn.activeClass
                    : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-[var(--aqua-border)]">
          <button
            type="button"
            onClick={toggleAutoMonitor}
            className="flex items-center gap-1.5 text-[11px] font-mono text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]"
          >
            <Radio
              className={`w-3.5 h-3.5 ${esp32.autoMonitor ? 'text-[var(--aqua-green)]' : 'text-[var(--aqua-text-secondary)]'}`}
            />
            <span>Auto-Alert: {esp32.autoMonitor ? 'ON' : 'OFF'}</span>
          </button>
          <button
            type="button"
            onClick={runDiagnostics}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--aqua-surface)] border border-[var(--aqua-border)] text-[10px] font-mono text-[var(--aqua-cyan)] hover:border-[var(--aqua-cyan)]"
          >
            <Zap className="w-3 h-3" />
            <span>Ping Test</span>
          </button>
        </div>
      </section>

      {/* Wired Hydraulic & Tank Sensors */}
      <section className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[var(--aqua-text-secondary)] uppercase tracking-wider">
            Wired Telemetry Bus
          </span>
          <span className="text-[10px] font-mono text-[var(--aqua-cyan)]">
            3 Channels
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() =>
              selectTwinObject(
                {
                  kind: 'pressure_sensor',
                  id: 'P-01',
                  title: 'Inline Pressure Sensor (P-01)',
                  zoneId: 'MAIN',
                  focusPoint: facility.pressureSensorPosition,
                },
                true,
              )
            }
            className="rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] hover:border-[var(--aqua-amber)] p-2 text-left transition-colors"
          >
            <div className="flex items-center justify-between text-[var(--aqua-amber)]">
              <Gauge className="w-3.5 h-3.5" />
              <span className="text-[9px] font-mono">P-01</span>
            </div>
            <div className="mt-1 text-xs font-mono font-bold tabular-nums text-[var(--aqua-text-primary)]">
              {esp32.connectivity === 'hardware_failure'
                ? '--'
                : `${state.systemPressureBar}`}
              <span className="text-[9px] font-normal text-[var(--aqua-text-secondary)] ml-0.5">
                bar
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              selectTwinObject(
                {
                  kind: 'flow_sensor',
                  id: 'F-01',
                  title: 'Turbine Flow Sensor (F-01)',
                  zoneId: 'MAIN',
                  focusPoint: facility.flowSensorPosition,
                },
                true,
              )
            }
            className="rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] hover:border-[var(--aqua-blue)] p-2 text-left transition-colors"
          >
            <div className="flex items-center justify-between text-[var(--aqua-blue)]">
              <Activity className="w-3.5 h-3.5" />
              <span className="text-[9px] font-mono">F-01</span>
            </div>
            <div className="mt-1 text-xs font-mono font-bold tabular-nums text-[var(--aqua-text-primary)]">
              {esp32.connectivity === 'hardware_failure'
                ? '--'
                : `${state.systemFlowLpm}`}
              <span className="text-[9px] font-normal text-[var(--aqua-text-secondary)] ml-0.5">
                L/m
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => triggerCameraPreset('tank')}
            className="rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] hover:border-[var(--aqua-cyan)] p-2 text-left transition-colors"
          >
            <div className="flex items-center justify-between text-[var(--aqua-cyan)]">
              <Droplets className="w-3.5 h-3.5" />
              <span className="text-[9px] font-mono">T-01</span>
            </div>
            <div className="mt-1 text-xs font-mono font-bold tabular-nums text-[var(--aqua-text-primary)]">
              {esp32.connectivity === 'hardware_failure'
                ? '--'
                : `${state.tankLevelPct}%`}
            </div>
          </button>
        </div>
      </section>

      {/* Sensor Strip Monitoring Network Summary */}
      <SensorStripMonitoringPanel compact />

      {/* Dual-Track Flexible Sensing Strips */}
      <section className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[var(--aqua-text-secondary)] uppercase tracking-wider">
            Pipe Sensing Strips
          </span>
          <button
            type="button"
            onClick={() => triggerCameraPreset('strip')}
            className="text-[10px] font-mono text-[var(--aqua-cyan)] hover:underline"
          >
            Focus Strip 3D
          </button>
        </div>

        <div className="space-y-2">
          {facility.sensors.map((s) => {
            const rt = state.sensors[s.id];
            const offline = esp32.connectivity === 'hardware_failure';
            const displayStatus = offline ? 'UNKNOWN' : rt.status;
            return (
              <div
                key={s.id}
                className="rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-mono font-bold text-[var(--aqua-text-primary)]">
                        {s.id}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--aqua-cyan)]">
                        {s.zoneId}
                      </span>
                    </div>
                  </div>
                  <StatusIndicator status={displayStatus} />
                </div>

                {/* Dual-track indicators */}
                <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                  <div className="rounded bg-[var(--aqua-panel)] px-1.5 py-1">
                    <div className="text-[var(--aqua-text-secondary)] text-[9px]">Water</div>
                    <div
                      className={
                        offline
                          ? 'text-[var(--aqua-text-secondary)]'
                          : rt.waterDetected
                            ? 'text-[var(--aqua-red)] font-bold'
                            : 'text-[var(--aqua-cyan)]'
                      }
                    >
                      {offline ? 'N/A' : rt.waterDetected ? 'WET' : 'DRY'}
                    </div>
                  </div>
                  <div className="rounded bg-[var(--aqua-panel)] px-1.5 py-1">
                    <div className="text-[var(--aqua-text-secondary)] text-[9px]">Health</div>
                    <div
                      className={
                        offline
                          ? 'text-[var(--aqua-text-secondary)]'
                          : rt.continuityOk
                            ? 'text-[var(--aqua-green)]'
                            : 'text-[var(--aqua-amber)] font-bold'
                      }
                    >
                      {offline ? 'N/A' : rt.continuityOk ? 'CONT' : 'OPEN'}
                    </div>
                  </div>
                  <div className="rounded bg-[var(--aqua-panel)] px-1.5 py-1">
                    <div className="text-[var(--aqua-text-secondary)] text-[9px]">Ref</div>
                    <div className="text-[var(--aqua-text-primary)] tabular-nums">
                      {offline ? '--' : `${rt.referenceResponsePct}%`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      triggerScenario('leak', { zoneId: s.zoneId })
                    }
                    className="flex-1 py-1 rounded-md bg-[var(--aqua-red)]/12 border border-[var(--aqua-red)]/40 text-[var(--aqua-red)] text-[10px] font-semibold hover:bg-[var(--aqua-red)]/20"
                  >
                    Leak
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerScenario('strip_damage', { zoneId: s.zoneId })
                    }
                    className="flex-1 py-1 rounded-md bg-[var(--aqua-amber)]/12 border border-[var(--aqua-amber)]/40 text-[var(--aqua-amber)] text-[10px] font-semibold flex items-center justify-center gap-1 hover:bg-[var(--aqua-amber)]/20"
                  >
                    <Unplug className="w-3 h-3" />
                    <span>Damage</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      selectTwinObject(
                        {
                          kind: 'strip',
                          id: `STRIP-${s.zoneId}`,
                          title: `Strip ${s.id} (${s.zoneId})`,
                          zoneId: s.zoneId,
                          floor: s.floor,
                          focusPoint: s.position,
                          meta: { pipeId: s.pipeId, sensorId: s.id },
                        },
                        true,
                      )
                    }
                    className="px-2.5 py-1 rounded-md bg-[var(--aqua-panel)] border border-[var(--aqua-border)] text-[var(--aqua-cyan)] text-[10px] font-semibold hover:border-[var(--aqua-cyan)]"
                  >
                    3D
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
