import React from 'react';
import {
  Activity,
  Box,
  Cpu,
  Info,
  Ruler,
  ShieldAlert,
} from 'lucide-react';
import { useSimulation } from '../../context/SimulationContext';
import { getStripNetworkSummary } from '../../simulation/engine';
import { StatusIndicator } from '../ui/SharedUI';

export function SensorStripMonitoringPanel({
  compact = false,
}: {
  compact?: boolean;
}) {
  const {
    state,
    facility,
    setWorkspaceView,
    selectTwinObject,
  } = useSimulation();

  const summary = getStripNetworkSummary(state);

  const handleFocusStrip = (pipeId: string, sensorId: string, zoneId: string) => {
    const sensorDef = facility.sensors.find((s) => s.id === sensorId);
    if (!sensorDef) return;
    selectTwinObject(
      {
        kind: 'strip',
        id: `STRIP-${zoneId}`,
        title: `External Strip ${sensorId} (${zoneId})`,
        zoneId,
        floor: sensorDef.floor,
        focusPoint: sensorDef.position,
        meta: { pipeId, sensorId },
      },
      true,
    );
  };

  return (
    <section
      data-testid="sensor-strip-monitoring-panel"
      className="rounded-2xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-3 space-y-2.5"
    >
      {/* Header + Proposed Architecture / Simulated Telemetry Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-4 h-4 text-[var(--aqua-cyan)] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--aqua-text-primary)] truncate">
              Sensor Strip Monitoring
            </div>
            <div className="text-[9px] font-mono uppercase tracking-wider text-[var(--aqua-cyan)]">
              Simulated Telemetry · Proposed Architecture
            </div>
          </div>
        </div>

        <button
          type="button"
          data-testid="open-sensor-explorer-panel-btn"
          onClick={() => setWorkspaceView('sensor_explorer')}
          className="px-2.5 py-1 rounded-lg bg-[var(--aqua-cyan)]/15 border border-[var(--aqua-cyan)]/50 text-[var(--aqua-cyan)] text-[10px] font-semibold flex items-center gap-1 hover:bg-[var(--aqua-cyan)]/25 transition-colors shrink-0"
        >
          <Box className="w-3 h-3" />
          <span>3D Strip Tech</span>
        </button>
      </div>

      {/* Network Summary Metrics */}
      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2 py-1.5">
          <div className="flex items-center justify-between text-[9px] text-[var(--aqua-text-secondary)] uppercase">
            <span>Strip Span</span>
            <Ruler className="w-3 h-3 text-[var(--aqua-cyan)]" />
          </div>
          <div className="mt-0.5 text-xs font-mono font-bold tabular-nums text-[var(--aqua-text-primary)]">
            {summary.totalSimulatedLengthMeters}
            <span className="text-[9px] font-normal text-[var(--aqua-text-secondary)] ml-0.5">
              m (sim)
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2 py-1.5">
          <div className="text-[9px] text-[var(--aqua-text-secondary)] uppercase">
            Monitored Pipes
          </div>
          <div className="mt-0.5 text-xs font-mono font-bold tabular-nums text-[var(--aqua-cyan)]">
            {summary.monitoredPipeCount}
            <span className="text-[9px] font-normal text-[var(--aqua-text-secondary)] ml-1">
              / {summary.unmonitoredPipeCount} unmon.
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2 py-1.5">
          <div className="text-[9px] text-[var(--aqua-text-secondary)] uppercase">
            Active Faults
          </div>
          <div
            className={`mt-0.5 text-xs font-mono font-bold tabular-nums ${
              summary.leakCount > 0
                ? 'text-[var(--aqua-red)]'
                : summary.faultCount + summary.degradedCount > 0
                  ? 'text-[var(--aqua-amber)]'
                  : 'text-[var(--aqua-green)]'
            }`}
          >
            {summary.leakCount + summary.faultCount + summary.degradedCount}
            <span className="text-[9px] font-normal text-[var(--aqua-text-secondary)] ml-1">
              zones
            </span>
          </div>
        </div>
      </div>

      {/* Unified 5-State Status Counters */}
      <div className="grid grid-cols-5 gap-1 text-center">
        <div className="rounded-lg bg-[var(--aqua-green)]/10 border border-[var(--aqua-green)]/30 py-1 px-1">
          <div className="text-[8px] font-mono text-[var(--aqua-green)] truncate">NORMAL</div>
          <div className="text-[11px] font-mono font-bold text-[var(--aqua-text-primary)]">
            {summary.healthyCount}
          </div>
        </div>
        <div className="rounded-lg bg-[var(--aqua-red)]/10 border border-[var(--aqua-red)]/30 py-1 px-1">
          <div className="text-[8px] font-mono text-[var(--aqua-red)] truncate">LEAK</div>
          <div className="text-[11px] font-mono font-bold text-[var(--aqua-text-primary)]">
            {summary.leakCount}
          </div>
        </div>
        <div className="rounded-lg bg-[var(--aqua-amber)]/10 border border-[var(--aqua-amber)]/30 py-1 px-1">
          <div className="text-[8px] font-mono text-[var(--aqua-amber)] truncate">FAULT</div>
          <div className="text-[11px] font-mono font-bold text-[var(--aqua-text-primary)]">
            {summary.faultCount}
          </div>
        </div>
        <div className="rounded-lg bg-[var(--aqua-amber)]/10 border border-[var(--aqua-amber)]/30 py-1 px-1">
          <div className="text-[8px] font-mono text-[var(--aqua-amber)] truncate">DEGR</div>
          <div className="text-[11px] font-mono font-bold text-[var(--aqua-text-primary)]">
            {summary.degradedCount}
          </div>
        </div>
        <div className="rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] py-1 px-1">
          <div className="text-[8px] font-mono text-[var(--aqua-text-secondary)] truncate">UNMON</div>
          <div className="text-[11px] font-mono font-bold text-[var(--aqua-text-primary)]">
            {summary.unknownOrUnmonitoredCount}
          </div>
        </div>
      </div>

      {/* Dual-Path Color Key */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] text-[9px] font-mono">
        <span className="flex items-center gap-1 text-[#00D8FF]">
          <span className="w-2 h-2 rounded-sm bg-[#00D8FF]" />
          Water Path (Cyan): Leak Contact
        </span>
        <span className="flex items-center gap-1 text-[#F59E0B]">
          <span className="w-2 h-2 rounded-sm bg-[#F59E0B]" />
          Health Path (Amber): Continuity Loop
        </span>
      </div>

      {/* Per-Strip Dual-Path Breakdown */}
      <div className={`space-y-1.5 ${compact ? 'max-h-48 overflow-y-auto pr-0.5' : ''}`}>
        {summary.strips.map((strip) => (
          <div
            key={strip.sensorId}
            data-testid={`strip-summary-row-${strip.zoneId}`}
            className="rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2.5 py-2 space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono font-bold text-[var(--aqua-text-primary)]">
                    {strip.sensorId}
                  </span>
                  <span className="text-[10px] font-mono text-[var(--aqua-cyan)]">
                    {strip.zoneId}
                  </span>
                  <span className="text-[10px] font-mono text-[var(--aqua-text-secondary)]">
                    · {strip.lengthMeters}m
                  </span>
                </div>
                <div className="text-[10px] text-[var(--aqua-text-secondary)] truncate">
                  {strip.pipeName}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <StatusIndicator status={strip.status} />
                <button
                  type="button"
                  onClick={() =>
                    handleFocusStrip(strip.pipeId, strip.sensorId, strip.zoneId)
                  }
                  aria-label={`Focus strip ${strip.sensorId} in 3D`}
                  className="px-1.5 py-0.5 rounded bg-[var(--aqua-panel)] border border-[var(--aqua-border)] text-[9px] font-mono text-[var(--aqua-cyan)] hover:border-[var(--aqua-cyan)]"
                >
                  3D
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[9px] font-mono pt-1 border-t border-[var(--aqua-border)]/60">
              <span>
                <span className="text-[var(--aqua-text-secondary)]">Water: </span>
                <span
                  className={
                    strip.waterPathState === 'WET'
                      ? 'text-[var(--aqua-red)] font-bold'
                      : strip.waterPathState === 'UNKNOWN'
                        ? 'text-[var(--aqua-text-secondary)]'
                        : 'text-[#00D8FF] font-semibold'
                  }
                >
                  {strip.waterPathState}
                </span>
              </span>
              <span>
                <span className="text-[var(--aqua-text-secondary)]">Health: </span>
                <span
                  className={
                    strip.healthPathState === 'OPEN FAULT'
                      ? 'text-[var(--aqua-amber)] font-bold'
                      : strip.healthPathState === 'DEGRADED'
                        ? 'text-[var(--aqua-amber)]'
                        : strip.healthPathState === 'UNKNOWN'
                          ? 'text-[var(--aqua-text-secondary)]'
                          : 'text-[var(--aqua-green)] font-semibold'
                  }
                >
                  {strip.healthPathState}
                </span>
              </span>
              <span className="text-[var(--aqua-text-secondary)]">
                {strip.monitoringState}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Last Diagnostic Event */}
      <div className="rounded-lg bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-2.5 py-1.5 flex items-start gap-2 text-[10px]">
        <Cpu className="w-3.5 h-3.5 text-[var(--aqua-cyan)] shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <span className="font-mono text-[var(--aqua-text-secondary)]">Last Event: </span>
          <span className="font-mono text-[var(--aqua-text-primary)] break-words">
            {summary.lastDiagnosticEvent}
          </span>
        </div>
      </div>

      {/* Required Scientific Scope Limitation */}
      <div className="rounded-lg bg-[var(--aqua-amber)]/10 border border-[var(--aqua-amber)]/35 px-2.5 py-1.5 flex items-start gap-1.5 text-[10px] text-[var(--aqua-text-secondary)] leading-snug">
        {summary.faultCount > 0 ? (
          <ShieldAlert className="w-3.5 h-3.5 text-[var(--aqua-amber)] shrink-0 mt-0.5" />
        ) : (
          <Info className="w-3.5 h-3.5 text-[var(--aqua-cyan)] shrink-0 mt-0.5" />
        )}
        <span>
          <strong className="text-[var(--aqua-text-primary)]">Scope Note:</strong>{' '}
          Electrical continuity alone does not guarantee full-length water sensitivity along every point of an external sensing strip.
        </span>
      </div>
    </section>
  );
}
