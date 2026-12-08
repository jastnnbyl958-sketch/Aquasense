import React from 'react';
import {
  AlertSeverity,
  Esp32ConnectivityState,
  SensorStatus,
} from '../../simulation/types';

export function AquaSenseLogo({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M20 3L6 8.8V19.2C6 28.1 11.9 35.8 20 38C28.1 35.8 34 28.1 34 19.2V8.8L20 3Z"
        stroke="var(--aqua-cyan)"
        strokeWidth="2"
        fill="var(--aqua-panel)"
      />
      <path
        d="M20 10.5C20 10.5 13.5 18.2 13.5 22.8C13.5 26.4 16.4 29.2 20 29.2C23.6 29.2 26.5 26.4 26.5 22.8C26.5 18.2 20 10.5 20 10.5Z"
        fill="var(--aqua-cyan)"
        fillOpacity="0.22"
        stroke="var(--aqua-cyan)"
        strokeWidth="1.8"
      />
      <path
        d="M17.2 23.2C17.2 24.9 18.4 26.2 20 26.2"
        stroke="var(--aqua-green)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function StatusIndicator({
  status,
  label,
}: {
  status:
    | SensorStatus
    | Esp32ConnectivityState
    | 'NORMAL'
    | 'LEAK'
    | 'LEAK DETECTED'
    | 'SENSOR FAULT'
    | 'DEGRADED'
    | 'PRESSURE ANOMALY'
    | 'UNKNOWN'
    | 'UNKNOWN / UNMONITORED'
    | AlertSeverity;
  label?: string;
}) {
  const defaultLabelMap: Record<string, string> = {
    NORMAL: 'NORMAL',
    LEAK: 'LEAK DETECTED',
    LEAK_DETECTED: 'LEAK DETECTED',
    OPEN_CIRCUIT: 'SENSOR FAULT',
    'SENSOR FAULT': 'SENSOR FAULT',
    DEGRADED: 'DEGRADED',
    UNKNOWN: 'UNKNOWN / UNMONITORED',
    'UNKNOWN / UNMONITORED': 'UNKNOWN / UNMONITORED',
  };
  const text = label ?? defaultLabelMap[status] ?? status.replace(/_/g, ' ').toUpperCase();
  let colorClass =
    'text-[var(--aqua-green)] border-[var(--aqua-green)]/40 bg-[var(--aqua-green)]/12';
  let glyph = '●';

  if (
    status === 'LEAK_DETECTED' ||
    status === 'LEAK' ||
    status === 'LEAK DETECTED' ||
    status === 'critical' ||
    status === 'hardware_failure'
  ) {
    colorClass =
      'text-[var(--aqua-red)] border-[var(--aqua-red)]/50 bg-[var(--aqua-red)]/14';
    glyph = '▲';
  } else if (
    status === 'OPEN_CIRCUIT' ||
    status === 'DEGRADED' ||
    status === 'SENSOR FAULT' ||
    status === 'PRESSURE ANOMALY' ||
    status === 'warning' ||
    status === 'low_signal'
  ) {
    colorClass =
      'text-[var(--aqua-amber)] border-[var(--aqua-amber)]/50 bg-[var(--aqua-amber)]/14';
    glyph = '◆';
  } else if (status === 'UNKNOWN' || status === 'UNKNOWN / UNMONITORED') {
    colorClass =
      'text-[var(--aqua-text-secondary)] border-[var(--aqua-border)] bg-[var(--aqua-surface)]';
    glyph = '?';
  } else if (status === 'info') {
    colorClass =
      'text-[var(--aqua-cyan)] border-[var(--aqua-cyan)]/40 bg-[var(--aqua-cyan)]/12';
    glyph = '●';
  }

  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border whitespace-nowrap ${colorClass}`}
    >
      <span aria-hidden="true">{glyph}</span>
      <span>{text}</span>
    </span>
  );
}

export function MiniSparkline({
  values,
  color = 'var(--aqua-cyan)',
  minY,
  maxY,
}: {
  values: number[];
  color?: string;
  minY?: number;
  maxY?: number;
}) {
  const w = 150;
  const h = 42;
  const pad = 4;
  const rawMin = minY ?? Math.min(...values, 0);
  const rawMax = maxY ?? Math.max(...values, 10);
  const span = Math.max(0.01, rawMax - rawMin);

  const pts = values.map((v, i) => {
    const x =
      pad +
      (values.length <= 1
        ? (w - pad * 2) / 2
        : (i / (values.length - 1)) * (w - pad * 2));
    const y = pad + (h - pad * 2) - ((v - rawMin) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-10 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pts.join(' ')}
      />
    </svg>
  );
}

export function DualTelemetryChart({
  pressures,
  flows,
  labels,
  maxFlow,
}: {
  pressures: number[];
  flows: number[];
  labels: string[];
  maxFlow: number;
}) {
  const w = 420;
  const h = 132;
  const padL = 26;
  const padR = 26;
  const padT = 12;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const toPoints = (vals: number[], minV: number, maxV: number) => {
    const span = Math.max(0.1, maxV - minV);
    return vals
      .map((v, idx) => {
        const x =
          padL + (vals.length <= 1 ? plotW / 2 : (idx / (vals.length - 1)) * plotW);
        const norm = Math.max(0, Math.min(1, (v - minV) / span));
        const y = padT + plotH - norm * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const pPts = toPoints(pressures, 0.5, 6.5);
  const fPts = toPoints(flows, 0, Math.max(20, maxFlow));
  const firstLabel = labels[0] ?? '';
  const midLabel = labels[Math.floor(labels.length / 2)] ?? '';
  const lastLabel = labels[labels.length - 1] ?? '';

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-32 select-none"
      aria-label="Synchronized Pressure and Flow Telemetry Chart"
    >
      {[0, 0.33, 0.66, 1].map((frac) => {
        const y = padT + plotH * frac;
        return (
          <line
            key={frac}
            x1={padL}
            y1={y}
            x2={w - padR}
            y2={y}
            stroke="var(--aqua-border)"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
        );
      })}
      <polyline
        fill="none"
        stroke="var(--aqua-cyan)"
        strokeWidth="2.2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pPts}
      />
      <polyline
        fill="none"
        stroke="var(--aqua-blue)"
        strokeWidth="2.2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={fPts}
      />
      <text
        x="4"
        y={padT + 8}
        fontSize="9"
        fill="var(--aqua-cyan)"
        fontFamily="IBM Plex Mono, monospace"
      >
        6.5b
      </text>
      <text
        x="4"
        y={padT + plotH}
        fontSize="9"
        fill="var(--aqua-cyan)"
        fontFamily="IBM Plex Mono, monospace"
      >
        0.5b
      </text>
      <text
        x={w - padR + 4}
        y={padT + 8}
        fontSize="9"
        fill="var(--aqua-blue)"
        fontFamily="IBM Plex Mono, monospace"
      >
        {Math.round(Math.max(20, maxFlow))}L
      </text>
      <text
        x={w - padR + 4}
        y={padT + plotH}
        fontSize="9"
        fill="var(--aqua-blue)"
        fontFamily="IBM Plex Mono, monospace"
      >
        0L
      </text>
      <text
        x={padL}
        y={h - 5}
        fontSize="9"
        fill="var(--aqua-text-secondary)"
        fontFamily="IBM Plex Mono, monospace"
      >
        {firstLabel}
      </text>
      <text
        x={padL + plotW / 2 - 14}
        y={h - 5}
        fontSize="9"
        fill="var(--aqua-text-secondary)"
        fontFamily="IBM Plex Mono, monospace"
      >
        {midLabel}
      </text>
      <text
        x={w - padR - 32}
        y={h - 5}
        fontSize="9"
        fill="var(--aqua-text-secondary)"
        fontFamily="IBM Plex Mono, monospace"
      >
        {lastLabel}
      </text>
    </svg>
  );
}
