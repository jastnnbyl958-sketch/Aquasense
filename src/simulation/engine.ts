import { FACILITIES } from './facilities';
import {
  AiClassification,
  AiConceptDiagnosis,
  AlertRecord,
  Esp32ConnectivityState,
  Esp32Telemetry,
  EventHistoryRecord,
  FacilityId,
  IotConnectionStatus,
  MultiEventConfig,
  PipeRuntimeState,
  ScenarioType,
  SensorRuntimeState,
  SensorStatus,
  SimulationState,
  SmartphoneNotification,
  StripTelemetrySummary,
  StripZoneTelemetry,
  TelemetryPoint,
} from './types';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatSimTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function calculateWaterLoss(
  leakRateLpm: number,
  durationMinutes: number,
): number {
  if (leakRateLpm <= 0 || durationMinutes <= 0) return 0;
  return round2(leakRateLpm * durationMinutes);
}

export function calculateRemainingVolumeLiters(
  capacityLiters: number,
  tankLevelPct: number,
): number {
  return Math.max(0, Math.round((capacityLiters * tankLevelPct) / 100));
}

export function getAverageSensorHealthPct(
  sensors: Record<string, SensorRuntimeState>,
): number {
  const list = Object.values(sensors);
  if (list.length === 0) return 0;
  const total = list.reduce((acc, s) => {
    if (s.status === 'OPEN_CIRCUIT' || s.status === 'UNKNOWN') return acc + 0;
    return acc + s.referenceResponsePct;
  }, 0);
  return Math.round(total / list.length);
}

export function formatUnifiedSensorStatus(
  status: SensorStatus,
): StripZoneTelemetry['displayStatus'] {
  switch (status) {
    case 'LEAK_DETECTED':
      return 'LEAK DETECTED';
    case 'OPEN_CIRCUIT':
      return 'SENSOR FAULT';
    case 'DEGRADED':
      return 'DEGRADED';
    case 'UNKNOWN':
      return 'UNKNOWN / UNMONITORED';
    default:
      return 'NORMAL';
  }
}

export function getPipeSimulatedLengthMeters(
  points: { x: number; y: number; z: number }[],
): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    const dz = points[i].z - points[i - 1].z;
    total += Math.hypot(dx, dy, dz);
  }
  return round2(total);
}

export function getStripNetworkSummary(
  state: SimulationState,
): StripTelemetrySummary {
  const facility = FACILITIES[state.facilityId];
  const offline = state.esp32.connectivity === 'hardware_failure';
  const monitoredPipes = facility.pipes.filter((p) => p.hasSensingStrip);
  const unmonitoredPipes = facility.pipes.filter((p) => !p.hasSensingStrip);

  const lengthBySensor = new Map<string, number>();
  let totalSimulatedLengthMeters = 0;
  for (const p of monitoredPipes) {
    const len = getPipeSimulatedLengthMeters(p.points);
    totalSimulatedLengthMeters += len;
    if (p.sensorId) {
      lengthBySensor.set(p.sensorId, (lengthBySensor.get(p.sensorId) ?? 0) + len);
    }
  }

  let healthyCount = 0;
  let leakCount = 0;
  let faultCount = 0;
  let degradedCount = 0;
  let unknownOrUnmonitoredCount = unmonitoredPipes.length;

  const strips: StripZoneTelemetry[] = facility.sensors.map((s) => {
    const rt = state.sensors[s.id];
    const pipeDef = facility.pipes.find((p) => p.id === s.pipeId);
    const effectiveStatus: SensorStatus = offline
      ? 'UNKNOWN'
      : rt?.status ?? 'NORMAL';

    if (effectiveStatus === 'NORMAL') healthyCount++;
    else if (effectiveStatus === 'LEAK_DETECTED') leakCount++;
    else if (effectiveStatus === 'OPEN_CIRCUIT') {
      faultCount++;
      unknownOrUnmonitoredCount++;
    } else if (effectiveStatus === 'DEGRADED') degradedCount++;
    else unknownOrUnmonitoredCount++;

    const waterPathState: StripZoneTelemetry['waterPathState'] =
      offline || effectiveStatus === 'UNKNOWN' || !rt?.signalReliable
        ? 'UNKNOWN'
        : rt.waterDetected
          ? 'WET'
          : 'DRY';

    const healthPathState: StripZoneTelemetry['healthPathState'] =
      offline || effectiveStatus === 'UNKNOWN' || !rt?.signalReliable
        ? 'UNKNOWN'
        : !rt.continuityOk
          ? 'OPEN FAULT'
          : effectiveStatus === 'DEGRADED'
            ? 'DEGRADED'
            : 'CONTINUOUS';

    return {
      sensorId: s.id,
      zoneId: s.zoneId,
      zoneName: s.zoneName,
      pipeId: s.pipeId,
      pipeName: pipeDef?.name ?? s.locationLabel,
      lengthMeters: round2(
        lengthBySensor.get(s.id) ??
          (pipeDef ? getPipeSimulatedLengthMeters(pipeDef.points) : 0),
      ),
      status: effectiveStatus,
      displayStatus: formatUnifiedSensorStatus(effectiveStatus),
      waterPathState,
      healthPathState,
      monitoringState: offline
        ? 'Data Unavailable'
        : rt?.zoneMonitoringState ?? 'Monitored',
      referenceResponsePct: offline ? 0 : rt?.referenceResponsePct ?? 0,
    };
  });

  const lastDiagnosticEvent =
    state.history.find((h) =>
      [
        'Diagnostic Test',
        'Sensor Disconnected',
        'Sensor Degraded',
        'Leak Triggered',
        'Scenario Reset',
        'ESP32 Connectivity',
      ].includes(h.type),
    )?.message ??
    state.lastDiagnosticRunAt ??
    'Baseline OK';

  return {
    totalSimulatedLengthMeters: round2(totalSimulatedLengthMeters),
    monitoredPipeCount: monitoredPipes.length,
    unmonitoredPipeCount: unmonitoredPipes.length,
    totalMonitoredZones: facility.sensors.length,
    healthyCount,
    leakCount,
    faultCount,
    degradedCount,
    unknownOrUnmonitoredCount,
    lastDiagnosticEvent,
    strips,
  };
}

export function getEsp32BaselineForState(
  connectivity: Esp32ConnectivityState,
  autoMonitor = true,
  uptimeSeconds = 0,
): Esp32Telemetry {
  if (connectivity === 'low_signal') {
    return {
      connectivity: 'low_signal',
      rssiDbm: -86,
      packetLossPct: 28,
      latencyMs: 245,
      voltageV: 3.24,
      autoMonitor,
      uptimeSeconds,
    };
  }
  if (connectivity === 'hardware_failure') {
    return {
      connectivity: 'hardware_failure',
      rssiDbm: -110,
      packetLossPct: 100,
      latencyMs: 0,
      voltageV: 0,
      autoMonitor,
      uptimeSeconds: 0,
    };
  }
  return {
    connectivity: 'optimal',
    rssiDbm: -54,
    packetLossPct: 0.4,
    latencyMs: 18,
    voltageV: 3.31,
    autoMonitor,
    uptimeSeconds,
  };
}

export function mapEsp32ToIotStatus(
  connectivity: Esp32ConnectivityState,
): IotConnectionStatus {
  if (connectivity === 'low_signal') return 'delayed';
  if (connectivity === 'hardware_failure') return 'disconnected';
  return 'connected';
}

export function evaluateAiConceptDiagnosis(params: {
  sensors: Record<string, SensorRuntimeState>;
  pressureBar: number;
  baselinePressureBar: number;
  flowLpm: number;
  baselineFlowLpm: number;
  iotStatus: IotConnectionStatus;
}): AiConceptDiagnosis {
  const sensorList = Object.values(params.sensors);
  const leakSensors = sensorList.filter((s) => s.status === 'LEAK_DETECTED');
  const openCircuitSensors = sensorList.filter(
    (s) => s.status === 'OPEN_CIRCUIT',
  );
  const degradedSensors = sensorList.filter((s) => s.status === 'DEGRADED');
  const unknownSensors = sensorList.filter(
    (s) => s.status === 'UNKNOWN' || !s.signalReliable,
  );

  const pressureDelta = params.pressureBar - params.baselinePressureBar;
  const flowDelta = params.flowLpm - params.baselineFlowLpm;
  const hasPressureAnomaly = Math.abs(pressureDelta) >= 0.7;
  const hasCommunicationIssue =
    params.iotStatus === 'disconnected' || params.iotStatus === 'unknown';

  const secondaryFlags: string[] = [];
  if (leakSensors.length > 0) {
    secondaryFlags.push(
      `Water on ${leakSensors.map((s) => s.id).join(', ')}`,
    );
  }
  if (openCircuitSensors.length > 0) {
    secondaryFlags.push(
      `Open-circuit on ${openCircuitSensors.map((s) => s.id).join(', ')}`,
    );
  }
  if (degradedSensors.length > 0) {
    secondaryFlags.push(
      `Degraded ref on ${degradedSensors.map((s) => s.id).join(', ')}`,
    );
  }
  if (unknownSensors.length > 0) {
    secondaryFlags.push(
      `Unreliable signal on ${unknownSensors.map((s) => s.id).join(', ')}`,
    );
  }
  if (hasPressureAnomaly) {
    secondaryFlags.push(
      `Pressure ${pressureDelta >= 0 ? '+' : ''}${round2(pressureDelta)} bar`,
    );
  }
  if (hasCommunicationIssue || params.iotStatus === 'delayed') {
    secondaryFlags.push(`ESP32 link: ${params.iotStatus}`);
  }

  let classification: AiClassification = 'NORMAL';
  let detectedAnomaly = 'Nominal baseline';
  let ruleExplanation =
    'All sensing strips dry with continuous health track and nominal hydraulics.';
  let recommendedAction = 'Routine monitoring active.';

  if (leakSensors.length > 0) {
    classification = 'LEAK';
    detectedAnomaly = `${leakSensors.map((s) => s.id).join(', ')} wet (${flowDelta >= 0 ? '+' : ''}${round2(flowDelta)} L/min)`;
    ruleExplanation =
      'Water-sensing track triggered wet threshold with intact continuity.';
    recommendedAction = 'Close zone valve and inspect pipe joint.';
  } else if (unknownSensors.length > 0 || hasCommunicationIssue) {
    classification = 'UNKNOWN';
    detectedAnomaly = hasCommunicationIssue
      ? `ESP32 link ${params.iotStatus}`
      : `Unreliable signal on ${unknownSensors.map((s) => s.id).join(', ')}`;
    ruleExplanation =
      'Telemetry incomplete; safety guardrail blocks NORMAL assumption.';
    recommendedAction = 'Check ESP32 power, antenna signal, and wiring.';
  } else if (openCircuitSensors.length > 0) {
    classification = 'SENSOR FAULT';
    detectedAnomaly = `Open circuit on ${openCircuitSensors.map((s) => s.id).join(', ')}`;
    ruleExplanation =
      'Health-monitoring track detected wiring/trace break.';
    recommendedAction = 'Inspect strip terminals and harness continuity.';
  } else if (degradedSensors.length > 0) {
    classification = 'DEGRADED';
    detectedAnomaly = `Ref response ${Math.min(...degradedSensors.map((s) => s.referenceResponsePct))}%`;
    ruleExplanation =
      'Continuity intact but reference response degraded below threshold.';
    recommendedAction = 'Inspect sensing strip sensitivity.';
  } else if (hasPressureAnomaly) {
    classification = 'PRESSURE ANOMALY';
    detectedAnomaly = `${round2(params.pressureBar)} bar vs ${params.baselinePressureBar} bar`;
    ruleExplanation =
      'Pressure shift detected without water on sensing strip.';
    recommendedAction = 'Check booster pump and supply valve.';
  }

  const pipelineStages: AiConceptDiagnosis['pipelineStages'] = [
    {
      stage: '1. Data Acquisition',
      status: hasCommunicationIssue ? 'Unavailable' : 'Normal',
      detail: `${sensorList.length} strips · ${round2(params.pressureBar)} bar · ${round2(params.flowLpm)} L/min`,
    },
    {
      stage: '2. Signal Validation',
      status:
        unknownSensors.length > 0 || hasCommunicationIssue
          ? 'Unavailable'
          : 'Normal',
      detail:
        unknownSensors.length > 0
          ? `${unknownSensors.length} node(s) failed check`
          : 'Packets valid',
    },
    {
      stage: '3. Health Track Check',
      status:
        openCircuitSensors.length > 0
          ? 'Fault'
          : degradedSensors.length > 0
            ? 'Flagged'
            : 'Normal',
      detail:
        openCircuitSensors.length > 0
          ? `Open-circuit (${openCircuitSensors.map((s) => s.id).join(', ')})`
          : degradedSensors.length > 0
            ? 'Attenuated ref check'
            : 'Continuity OK',
    },
    {
      stage: '4. Classification',
      status:
        classification === 'NORMAL'
          ? 'Normal'
          : classification === 'UNKNOWN'
            ? 'Unavailable'
            : classification === 'SENSOR FAULT'
              ? 'Fault'
              : 'Flagged',
      detail: classification,
    },
  ];

  return {
    classification,
    detectedAnomaly,
    ruleExplanation,
    recommendedAction,
    secondaryFlags,
    pipelineStages,
  };
}

function buildBaselineTelemetrySeries(
  pressureBar: number,
  flowLpm: number,
  tankLevelPct: number,
  sensorHealthPct: number,
): TelemetryPoint[] {
  const points: TelemetryPoint[] = [];
  for (let i = 0; i < 12; i++) {
    const wave = Math.sin(i * 0.7) * 0.04;
    points.push({
      tick: i,
      label: `-${(11 - i) * 5}s`,
      pressureBar: round2(pressureBar + wave),
      flowLpm: round2(flowLpm + Math.cos(i * 0.6) * 0.35),
      tankLevelPct: round2(tankLevelPct + (11 - i) * 0.02),
      sensorHealthPct,
      waterLossLiters: 0,
      activeAlerts: 0,
    });
  }
  return points;
}

function createEventRecord(
  type: EventHistoryRecord['type'],
  facilityId: FacilityId,
  zoneId: string,
  severity: EventHistoryRecord['severity'],
  message: string,
  elapsedSeconds: number,
): EventHistoryRecord {
  return {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: `T+${formatSimTime(elapsedSeconds)}`,
    isoTime: new Date().toISOString(),
    type,
    facilityId,
    zoneId,
    severity,
    message,
  };
}

function createNotificationRecord(
  title: SmartphoneNotification['title'],
  severity: SmartphoneNotification['severity'],
  detail: string,
  zoneId: string,
  elapsedSeconds: number,
): SmartphoneNotification {
  return {
    id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    severity,
    detail,
    zoneId,
    timestamp: `T+${formatSimTime(elapsedSeconds)}`,
    dismissed: false,
  };
}

function syncTelemetryTailAlertCount(
  series: TelemetryPoint[],
  alerts: AlertRecord[],
): TelemetryPoint[] {
  if (series.length === 0) return series;
  const activeCount = alerts.filter((a) => a.status === 'Active').length;
  const last = series[series.length - 1];
  if (last.activeAlerts === activeCount) return series;
  return [...series.slice(0, -1), { ...last, activeAlerts: activeCount }];
}

export function createInitialSimulationState(
  facilityId: FacilityId = 'house',
): SimulationState {
  const facility = FACILITIES[facilityId];
  const defaultZone =
    facility.sensors[1]?.zoneId ?? facility.sensors[0]?.zoneId ?? 'A-01';

  const sensors: Record<string, SensorRuntimeState> = {};
  for (const s of facility.sensors) {
    sensors[s.id] = {
      id: s.id,
      status: 'NORMAL',
      waterDetected: false,
      continuityOk: true,
      referenceResponsePct: 98,
      signalReliable: true,
      lastDiagnosticLabel: 'Continuity OK',
      zoneMonitoringState: 'Monitored',
    };
  }

  const pipes: Record<string, PipeRuntimeState> = {};
  const branchCount = Math.max(
    1,
    facility.pipes.filter((p) => p.type === 'secondary_branch').length,
  );
  for (const p of facility.pipes) {
    pipes[p.id] = {
      id: p.id,
      pressureBar: facility.baselinePressureBar,
      flowLpm:
        p.type === 'secondary_branch'
          ? round2(facility.baselineFlowLpm / branchCount)
          : facility.baselineFlowLpm,
      isLeaking: false,
      valveOpen: true,
      monitoringStatus: 'Active',
    };
  }

  const esp32 = getEsp32BaselineForState('optimal', true, 142);

  const aiDiagnosis = evaluateAiConceptDiagnosis({
    sensors,
    pressureBar: facility.baselinePressureBar,
    baselinePressureBar: facility.baselinePressureBar,
    flowLpm: facility.baselineFlowLpm,
    baselineFlowLpm: facility.baselineFlowLpm,
    iotStatus: 'connected',
  });

  return {
    facilityId,
    scenario: 'normal',
    activeZoneId: defaultZone,
    multiEvent: {
      leakZoneId: defaultZone,
      disconnectedZoneId:
        facility.sensors[2]?.zoneId ?? facility.sensors[0]?.zoneId ?? null,
      degradedZoneId: null,
      pressureAnomalyActive: true,
      unknownZoneId: null,
    },
    isRunning: true,
    isPaused: false,
    elapsedSeconds: 0,
    scenarioDurationMinutes: 0,
    leakRateLpm: 2.0,
    estimatedWaterLossLiters: 0,
    nominalPressureBar: facility.baselinePressureBar,
    nominalFlowLpm: facility.baselineFlowLpm,
    systemPressureBar: facility.baselinePressureBar,
    systemFlowLpm: facility.baselineFlowLpm,
    tankLevelPct: 84,
    pumpRunning: true,
    pumpPowerPct: 100,
    autoShutoffEnabled: false,
    iotStatus: 'connected',
    esp32,
    sensors,
    pipes,
    alerts: [],
    notifications: [],
    history: [
      createEventRecord(
        'Facility Selected',
        facilityId,
        'MAIN',
        'info',
        `${facility.shortName} initialized`,
        0,
      ),
    ],
    telemetrySeries: buildBaselineTelemetrySeries(
      facility.baselinePressureBar,
      facility.baselineFlowLpm,
      84,
      98,
    ),
    aiDiagnosis,
    lastDiagnosticRunAt: 'Baseline OK',
  };
}

export function setEsp32ConnectivityState(
  prev: SimulationState,
  connectivity: Esp32ConnectivityState,
): SimulationState {
  const facility = FACILITIES[prev.facilityId];
  const nextEsp32 = getEsp32BaselineForState(
    connectivity,
    prev.esp32.autoMonitor,
    connectivity === 'hardware_failure' ? 0 : prev.esp32.uptimeSeconds,
  );
  const iotStatus = mapEsp32ToIotStatus(connectivity);

  const aiDiagnosis = evaluateAiConceptDiagnosis({
    sensors: prev.sensors,
    pressureBar: prev.systemPressureBar,
    baselinePressureBar: facility.baselinePressureBar,
    flowLpm: prev.systemFlowLpm,
    baselineFlowLpm: facility.baselineFlowLpm,
    iotStatus,
  });

  let nextAlerts = prev.alerts;
  let nextNotifications = prev.notifications;
  const nextHistory = [...prev.history];

  if (connectivity === 'low_signal') {
    const alert: AlertRecord = {
      id: `alt-esp32-low-${Date.now()}`,
      timestamp: `T+${formatSimTime(prev.elapsedSeconds)}`,
      facilityId: facility.id,
      facilityName: facility.name,
      zoneId: 'ESP32',
      category: 'Communication failure',
      severity: 'warning',
      description: `Low Signal (${nextEsp32.rssiDbm} dBm, ${nextEsp32.latencyMs} ms, ${nextEsp32.packetLossPct}% loss)`,
      status: 'Active',
      recommendedAction: 'Check Wi-Fi antenna and repeater proximity.',
    };
    nextAlerts = [alert, ...nextAlerts].slice(0, 20);
    nextNotifications = [
      createNotificationRecord(
        'Low Signal',
        'warning',
        `ESP32 RSSI ${nextEsp32.rssiDbm} dBm · ${nextEsp32.packetLossPct}% packet loss`,
        'ESP32',
        prev.elapsedSeconds,
      ),
      ...nextNotifications,
    ].slice(0, 16);
    nextHistory.unshift(
      createEventRecord(
        'ESP32 Connectivity',
        facility.id,
        'ESP32',
        'warning',
        `ESP32 Low Signal (${nextEsp32.rssiDbm} dBm)`,
        prev.elapsedSeconds,
      ),
    );
  } else if (connectivity === 'hardware_failure') {
    const alert: AlertRecord = {
      id: `alt-esp32-fail-${Date.now()}`,
      timestamp: `T+${formatSimTime(prev.elapsedSeconds)}`,
      facilityId: facility.id,
      facilityName: facility.name,
      zoneId: 'ESP32',
      category: 'Communication failure',
      severity: 'critical',
      description: 'Hardware Failure — ESP32 edge controller offline (0.00 V / no heartbeat)',
      status: 'Active',
      recommendedAction: 'Inspect 3.3V power rail, MCU reset pin, and harness plug.',
    };
    nextAlerts = [alert, ...nextAlerts].slice(0, 20);
    nextNotifications = [
      createNotificationRecord(
        'Hardware Failure',
        'critical',
        'ESP32 node offline — 0.00V rail / telemetry timeout',
        'ESP32',
        prev.elapsedSeconds,
      ),
      ...nextNotifications,
    ].slice(0, 16);
    nextHistory.unshift(
      createEventRecord(
        'ESP32 Connectivity',
        facility.id,
        'ESP32',
        'critical',
        'ESP32 Hardware Failure — node offline',
        prev.elapsedSeconds,
      ),
    );
  } else if (prev.esp32.connectivity !== 'optimal') {
    nextAlerts = nextAlerts.map((a) =>
      a.zoneId === 'ESP32' ? { ...a, status: 'Resolved' as const } : a,
    );
    nextNotifications = [
      createNotificationRecord(
        'Signal Restored',
        'info',
        `ESP32 online (${nextEsp32.rssiDbm} dBm · ${nextEsp32.latencyMs} ms)`,
        'ESP32',
        prev.elapsedSeconds,
      ),
      ...nextNotifications,
    ].slice(0, 16);
    nextHistory.unshift(
      createEventRecord(
        'ESP32 Connectivity',
        facility.id,
        'ESP32',
        'info',
        `ESP32 link restored (${nextEsp32.rssiDbm} dBm)`,
        prev.elapsedSeconds,
      ),
    );
  }

  return {
    ...prev,
    iotStatus,
    esp32: nextEsp32,
    aiDiagnosis,
    alerts: nextAlerts,
    notifications: nextNotifications,
    history: nextHistory.slice(0, 60),
    telemetrySeries: syncTelemetryTailAlertCount(
      prev.telemetrySeries,
      nextAlerts,
    ),
  };
}

export function toggleEsp32AutoMonitor(
  prev: SimulationState,
): SimulationState {
  return {
    ...prev,
    esp32: {
      ...prev.esp32,
      autoMonitor: !prev.esp32.autoMonitor,
    },
  };
}

export function dismissNotificationState(
  prev: SimulationState,
  notificationId: string,
): SimulationState {
  return {
    ...prev,
    notifications: prev.notifications.map((n) =>
      n.id === notificationId ? { ...n, dismissed: true } : n,
    ),
  };
}

export function clearNotificationsState(
  prev: SimulationState,
): SimulationState {
  return {
    ...prev,
    notifications: [],
  };
}

export function applyScenario(
  prev: SimulationState,
  scenario: ScenarioType,
  options?: {
    zoneId?: string;
    leakRateLpm?: number;
    durationMinutes?: number;
    multiEvent?: Partial<MultiEventConfig>;
  },
): SimulationState {
  const facility = FACILITIES[prev.facilityId];
  const zoneId = options?.zoneId ?? prev.activeZoneId;
  const leakRateLpm = options?.leakRateLpm ?? prev.leakRateLpm;
  const multiEvent: MultiEventConfig = {
    ...prev.multiEvent,
    ...(options?.multiEvent ?? {}),
  };

  const sensors: Record<string, SensorRuntimeState> = {};
  for (const s of facility.sensors) {
    sensors[s.id] = {
      id: s.id,
      status: 'NORMAL',
      waterDetected: false,
      continuityOk: true,
      referenceResponsePct: 98,
      signalReliable: true,
      lastDiagnosticLabel: 'Continuity OK',
      zoneMonitoringState: 'Monitored',
    };
  }

  const pumpScale = Math.max(0.6, Math.min(1.4, (prev.pumpPowerPct ?? 100) / 100));
  let nominalPressureBar = round2(facility.baselinePressureBar * pumpScale);
  let nominalFlowLpm = round2(facility.baselineFlowLpm * pumpScale);
  const nextEsp32 =
    scenario === 'normal'
      ? getEsp32BaselineForState('optimal', prev.esp32.autoMonitor, prev.esp32.uptimeSeconds)
      : prev.esp32;
  const iotStatus: IotConnectionStatus =
    scenario === 'normal'
      ? 'connected'
      : prev.iotStatus === 'disconnected' && scenario !== 'unknown'
        ? 'connected'
        : prev.iotStatus;

  const newAlerts: AlertRecord[] = [];
  const newNotifications: SmartphoneNotification[] = [];
  const newEvents: EventHistoryRecord[] = [];
  const leakingZones = new Set<string>();
  const disconnectedZones = new Set<string>();
  const degradedZones = new Set<string>();
  const unknownZones = new Set<string>();
  let pressureAnomalyActive = false;

  if (scenario === 'normal') {
    newEvents.push(
      createEventRecord(
        'Scenario Reset',
        prev.facilityId,
        'MAIN',
        'info',
        'Baseline restored',
        0,
      ),
    );
  } else if (scenario === 'leak') {
    leakingZones.add(zoneId);
  } else if (scenario === 'disconnection' || scenario === 'strip_damage') {
    disconnectedZones.add(zoneId);
  } else if (scenario === 'degradation') {
    degradedZones.add(zoneId);
  } else if (scenario === 'pressure_anomaly') {
    pressureAnomalyActive = true;
  } else if (scenario === 'unknown') {
    unknownZones.add(zoneId);
  } else if (scenario === 'multi_event') {
    if (multiEvent.leakZoneId) leakingZones.add(multiEvent.leakZoneId);
    if (multiEvent.disconnectedZoneId)
      disconnectedZones.add(multiEvent.disconnectedZoneId);
    if (multiEvent.degradedZoneId) degradedZones.add(multiEvent.degradedZoneId);
    if (multiEvent.unknownZoneId) unknownZones.add(multiEvent.unknownZoneId);
    pressureAnomalyActive = multiEvent.pressureAnomalyActive;
  }

  const nextElapsed = scenario === 'normal' ? 0 : prev.elapsedSeconds;

  for (const sDef of facility.sensors) {
    const runtime = sensors[sDef.id];
    if (unknownZones.has(sDef.zoneId)) {
      runtime.status = 'UNKNOWN';
      runtime.signalReliable = false;
      runtime.referenceResponsePct = 0;
      runtime.lastDiagnosticLabel = 'Signal Timeout';
      runtime.zoneMonitoringState = 'Data Unavailable';
      newAlerts.push({
        id: `alt-${sDef.id}-unk`,
        timestamp: `T+${formatSimTime(nextElapsed)}`,
        facilityId: facility.id,
        facilityName: facility.name,
        zoneId: sDef.zoneId,
        category: 'Unknown condition',
        severity: 'warning',
        description: `Telemetry timeout on ${sDef.id} (${sDef.zoneName})`,
        status: 'Active',
        recommendedAction: 'Check ESP32 wire and connector.',
      });
      newNotifications.push(
        createNotificationRecord(
          'Hardware Failure',
          'critical',
          `${sDef.id} telemetry timeout in ${sDef.zoneId}`,
          sDef.zoneId,
          nextElapsed,
        ),
      );
      newEvents.push(
        createEventRecord(
          'Unknown Condition',
          facility.id,
          sDef.zoneId,
          'warning',
          `${sDef.id} signal timeout`,
          nextElapsed,
        ),
      );
    } else if (disconnectedZones.has(sDef.zoneId)) {
      runtime.status = 'OPEN_CIRCUIT';
      runtime.continuityOk = false;
      runtime.referenceResponsePct = 0;
      runtime.lastDiagnosticLabel = 'Sensor Strip Damage (Open Circuit)';
      runtime.zoneMonitoringState = 'Unmonitored';
      newAlerts.push({
        id: `alt-${sDef.id}-disc`,
        timestamp: `T+${formatSimTime(nextElapsed)}`,
        facilityId: facility.id,
        facilityName: facility.name,
        zoneId: sDef.zoneId,
        category: 'Sensor disconnection',
        severity: 'warning',
        description: `Sensor fault on health track (${sDef.id}) — zone unmonitored`,
        status: 'Active',
        recommendedAction: 'Inspect strip continuity terminals & connector.',
      });
      newNotifications.push(
        createNotificationRecord(
          'Open Circuit',
          'warning',
          `${sDef.id} strip damage (${sDef.zoneId}) — Unmonitored`,
          sDef.zoneId,
          nextElapsed,
        ),
      );
      newEvents.push(
        createEventRecord(
          'Sensor Disconnected',
          facility.id,
          sDef.zoneId,
          'warning',
          `Sensor Strip Damage on ${sDef.id} (${sDef.zoneId} unmonitored)`,
          nextElapsed,
        ),
      );
    } else if (leakingZones.has(sDef.zoneId)) {
      runtime.status = 'LEAK_DETECTED';
      runtime.waterDetected = true;
      runtime.continuityOk = true;
      runtime.referenceResponsePct = 96;
      runtime.lastDiagnosticLabel = 'Wet / Continuity OK';
      runtime.zoneMonitoringState = 'Monitored';
      newAlerts.push({
        id: `alt-${sDef.id}-leak`,
        timestamp: `T+${formatSimTime(nextElapsed)}`,
        facilityId: facility.id,
        facilityName: facility.name,
        zoneId: sDef.zoneId,
        category: 'Leak detected',
        severity: 'critical',
        description: `Leak detected in ${sDef.zoneId} (${round2(leakRateLpm)} L/min)`,
        status: 'Active',
        recommendedAction: `Close ${sDef.zoneId} valve.`,
      });
      newNotifications.push(
        createNotificationRecord(
          'Leak Detected',
          'critical',
          `${sDef.id} wet in ${sDef.zoneId} · ${round2(leakRateLpm)} L/min`,
          sDef.zoneId,
          nextElapsed,
        ),
      );
      newEvents.push(
        createEventRecord(
          'Leak Triggered',
          facility.id,
          sDef.zoneId,
          'critical',
          `Leak in ${sDef.zoneId} (${round2(leakRateLpm)} L/min)`,
          nextElapsed,
        ),
      );
    } else if (degradedZones.has(sDef.zoneId)) {
      runtime.status = 'DEGRADED';
      runtime.continuityOk = true;
      runtime.referenceResponsePct = 52;
      runtime.lastDiagnosticLabel = 'Ref 52%';
      runtime.zoneMonitoringState = 'Partially Monitored';
      newAlerts.push({
        id: `alt-${sDef.id}-deg`,
        timestamp: `T+${formatSimTime(nextElapsed)}`,
        facilityId: facility.id,
        facilityName: facility.name,
        zoneId: sDef.zoneId,
        category: 'Sensor degradation',
        severity: 'warning',
        description: `${sDef.id} reference response 52%`,
        status: 'Active',
        recommendedAction: 'Inspect flexible strip.',
      });
      newNotifications.push(
        createNotificationRecord(
          'Sensor Degraded',
          'warning',
          `${sDef.id} ref response 52% in ${sDef.zoneId}`,
          sDef.zoneId,
          nextElapsed,
        ),
      );
      newEvents.push(
        createEventRecord(
          'Sensor Degraded',
          facility.id,
          sDef.zoneId,
          'warning',
          `${sDef.id} degraded (52%)`,
          nextElapsed,
        ),
      );
    }
  }

  if (leakingZones.size > 0) {
    nominalPressureBar = round2(
      Math.max(
        1.0,
        nominalPressureBar - (0.35 + leakRateLpm * 0.08) * leakingZones.size,
      ),
    );
    nominalFlowLpm = round2(nominalFlowLpm + leakRateLpm * leakingZones.size);
  }

  if (pressureAnomalyActive) {
    nominalPressureBar = round2(
      Math.max(0.8, nominalPressureBar + (leakingZones.size > 0 ? -0.65 : 1.45)),
    );
    nominalFlowLpm = round2(
      Math.max(1.0, nominalFlowLpm + (leakingZones.size > 0 ? 1.8 : -2.4)),
    );
    newAlerts.push({
      id: `alt-main-pressure`,
      timestamp: `T+${formatSimTime(nextElapsed)}`,
      facilityId: facility.id,
      facilityName: facility.name,
      zoneId: 'MAIN',
      category: 'Pressure anomaly',
      severity: 'warning',
      description: `Line pressure ${nominalPressureBar} bar (baseline ${facility.baselinePressureBar} bar)`,
      status: 'Active',
      recommendedAction: 'Check pump pressure regulator.',
    });
    newNotifications.push(
      createNotificationRecord(
        'Pressure Anomaly',
        'warning',
        `Main line ${nominalPressureBar} bar`,
        'MAIN',
        nextElapsed,
      ),
    );
    newEvents.push(
      createEventRecord(
        'Pressure Anomaly',
        facility.id,
        'MAIN',
        'warning',
        `Pressure ${nominalPressureBar} bar`,
        nextElapsed,
      ),
    );
  }

  const durationMinutes =
    options?.durationMinutes ??
    (leakingZones.size > 0
      ? Math.max(prev.scenarioDurationMinutes, 0.5)
      : 0);
  const waterLossLiters =
    leakingZones.size > 0
      ? calculateWaterLoss(leakRateLpm * leakingZones.size, durationMinutes)
      : 0;

  const baseTankPct = scenario === 'normal' ? 84 : prev.tankLevelPct;
  const deltaLossForTank =
    scenario === 'normal'
      ? 0
      : Math.max(0, waterLossLiters - prev.estimatedWaterLossLiters);
  const nextTankPct =
    scenario === 'normal'
      ? 84
      : round2(
          Math.max(
            5,
            baseTankPct - (deltaLossForTank / facility.tankCapacityLiters) * 100,
          ),
        );

  if (nextTankPct <= 25 && scenario !== 'normal') {
    newAlerts.push({
      id: `alt-tank-low`,
      timestamp: `T+${formatSimTime(nextElapsed)}`,
      facilityId: facility.id,
      facilityName: facility.name,
      zoneId: 'MAIN',
      category: 'Tank-level warning',
      severity: 'warning',
      description: `Tank reserve ${nextTankPct}%`,
      status: 'Active',
      recommendedAction: 'Close leaking branch valve.',
    });
  }

  const branchPipes = facility.pipes.filter(
    (p) => p.type === 'secondary_branch',
  );
  const branchCount = Math.max(1, branchPipes.length);
  const nonLeakBranchTotal = Math.max(
    1.0,
    nominalFlowLpm - leakRateLpm * leakingZones.size,
  );
  const perHealthyBranchFlow = round2(nonLeakBranchTotal / branchCount);

  const pipes: Record<string, PipeRuntimeState> = {};
  for (const p of facility.pipes) {
    const isZoneLeak = leakingZones.has(p.zoneId);
    const isZoneDisc = disconnectedZones.has(p.zoneId);
    const isZoneDeg = degradedZones.has(p.zoneId);
    const isZoneUnk = unknownZones.has(p.zoneId);
    const isMainTrunk = p.zoneId === 'MAIN' || p.type !== 'secondary_branch';

    pipes[p.id] = {
      id: p.id,
      pressureBar: isZoneLeak
        ? round2(Math.max(0.9, nominalPressureBar - 0.25))
        : nominalPressureBar,
      flowLpm:
        p.type === 'secondary_branch'
          ? isZoneLeak
            ? round2(perHealthyBranchFlow + leakRateLpm)
            : perHealthyBranchFlow
          : nominalFlowLpm,
      isLeaking: isZoneLeak,
      valveOpen: true,
      monitoringStatus: isZoneUnk
        ? 'Unknown'
        : isZoneDisc
          ? 'Fault'
          : isZoneDeg
            ? 'Degraded'
            : pressureAnomalyActive && isMainTrunk
              ? 'PressureAnomaly'
              : 'Active',
    };
  }

  const aiDiagnosis = evaluateAiConceptDiagnosis({
    sensors,
    pressureBar: nominalPressureBar,
    baselinePressureBar: facility.baselinePressureBar,
    flowLpm: nominalFlowLpm,
    baselineFlowLpm: facility.baselineFlowLpm,
    iotStatus,
  });

  const resolvedOld =
    scenario === 'normal'
      ? prev.alerts.map((a) => ({ ...a, status: 'Resolved' as const }))
      : [];

  const combinedAlerts =
    scenario === 'normal'
      ? resolvedOld.slice(0, 12)
      : [...newAlerts, ...prev.alerts.filter((a) => a.status !== 'Active')].slice(
          0,
          20,
        );

  const combinedNotifications =
    scenario === 'normal'
      ? prev.notifications.map((n) => ({ ...n, dismissed: true })).slice(0, 12)
      : [...newNotifications, ...prev.notifications].slice(0, 16);

  const sensorHealthPct = getAverageSensorHealthPct(sensors);
  const nextPoint: TelemetryPoint = {
    tick: (prev.telemetrySeries[prev.telemetrySeries.length - 1]?.tick ?? 0) + 1,
    label: `T+${formatSimTime(nextElapsed)}`,
    pressureBar: nominalPressureBar,
    flowLpm: nominalFlowLpm,
    tankLevelPct: nextTankPct,
    sensorHealthPct,
    waterLossLiters,
    activeAlerts: combinedAlerts.filter((a) => a.status === 'Active').length,
  };

  return {
    ...prev,
    scenario,
    activeZoneId: zoneId,
    multiEvent,
    isRunning: true,
    isPaused: false,
    pumpRunning: true,
    elapsedSeconds: nextElapsed,
    leakRateLpm,
    scenarioDurationMinutes: durationMinutes,
    estimatedWaterLossLiters: waterLossLiters,
    nominalPressureBar,
    nominalFlowLpm,
    systemPressureBar: nominalPressureBar,
    systemFlowLpm: nominalFlowLpm,
    tankLevelPct: nextTankPct,
    iotStatus,
    esp32: nextEsp32,
    sensors,
    pipes,
    alerts: combinedAlerts,
    notifications: combinedNotifications,
    history: [...newEvents, ...prev.history].slice(0, 60),
    telemetrySeries:
      scenario === 'normal'
        ? buildBaselineTelemetrySeries(
            facility.baselinePressureBar,
            facility.baselineFlowLpm,
            84,
            98,
          )
        : [...prev.telemetrySeries.slice(-23), nextPoint],
    aiDiagnosis,
  };
}

export function stepSimulation(
  prev: SimulationState,
  dtSeconds = 2,
): SimulationState {
  if (!prev.isRunning || prev.isPaused) return prev;

  const facility = FACILITIES[prev.facilityId];
  const nextElapsed = prev.elapsedSeconds + dtSeconds;

  const branchPipes = facility.pipes.filter(
    (p) => p.type === 'secondary_branch',
  );
  const monitoredSensorPipes = facility.sensors
    .map((s) => facility.pipes.find((p) => p.id === s.pipeId))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const openLeakingPipes = monitoredSensorPipes.filter((p) => {
    const rt = prev.pipes[p.id];
    return rt?.isLeaking && rt?.valveOpen;
  });
  const activeLeakCount = openLeakingPipes.length;
  const hasActiveLeak = activeLeakCount > 0;

  const nextDurationMin = hasActiveLeak
    ? round2(prev.scenarioDurationMinutes + dtSeconds / 60)
    : prev.scenarioDurationMinutes;

  const deltaLoss = hasActiveLeak
    ? prev.leakRateLpm * activeLeakCount * (dtSeconds / 60)
    : 0;
  const nextWaterLoss = hasActiveLeak
    ? calculateWaterLoss(prev.leakRateLpm * activeLeakCount, nextDurationMin)
    : prev.estimatedWaterLossLiters;

  const normalDrift = hasActiveLeak
    ? -(deltaLoss / facility.tankCapacityLiters) * 100
    : Math.sin(nextElapsed * 0.15) * 0.02;
  const nextTankPct = round2(
    Math.min(98, Math.max(5, prev.tankLevelPct + normalDrift)),
  );

  const jitterP = Math.sin(nextElapsed * 0.45) * 0.04;
  const jitterF = Math.cos(nextElapsed * 0.5) * 0.22;

  const pressureBar = round2(Math.max(0.8, prev.nominalPressureBar + jitterP));
  const flowLpm = round2(Math.max(0, prev.nominalFlowLpm + jitterF));

  const openBranchCount = Math.max(
    1,
    branchPipes.filter((p) => prev.pipes[p.id]?.valveOpen !== false).length,
  );
  const nonLeakFlow = Math.max(
    0,
    flowLpm - (hasActiveLeak ? prev.leakRateLpm * activeLeakCount : 0),
  );
  const perOpenBranch = round2(nonLeakFlow / openBranchCount);

  const nextPipes: Record<string, PipeRuntimeState> = {};
  for (const p of facility.pipes) {
    const cur = prev.pipes[p.id];
    if (!cur) continue;
    const isLeakOpen = cur.isLeaking && cur.valveOpen;
    nextPipes[p.id] = {
      ...cur,
      pressureBar: !cur.valveOpen
        ? 0.2
        : isLeakOpen
          ? round2(Math.max(0.9, pressureBar - 0.25))
          : pressureBar,
      flowLpm: !cur.valveOpen
        ? 0
        : p.type === 'secondary_branch'
          ? isLeakOpen
            ? round2(perOpenBranch + prev.leakRateLpm)
            : perOpenBranch
          : flowLpm,
    };
  }

  let nextAlerts = prev.alerts;
  const nextNotifications = [...prev.notifications];
  const nextHistory = [...prev.history];

  // Auto-Shutoff Protection: isolates any open leaking monitored pipe valve when enabled
  let autoIsolatedZone = false;
  if (prev.autoShutoffEnabled && openLeakingPipes.length > 0) {
    for (const lp of openLeakingPipes) {
      const cur = nextPipes[lp.id];
      if (cur && cur.valveOpen) {
        nextPipes[lp.id] = {
          ...cur,
          valveOpen: false,
          flowLpm: 0,
          pressureBar: 0.2,
        };
        autoIsolatedZone = true;
        nextNotifications.unshift(
          createNotificationRecord(
            'Auto-Shutoff',
            'info',
            `Auto-closed valve in ${lp.zoneId} after leak trigger`,
            lp.zoneId,
            nextElapsed,
          ),
        );
        nextHistory.unshift(
          createEventRecord(
            'Auto-Shutoff Triggered',
            facility.id,
            lp.zoneId,
            'warning',
            `Auto-shutoff isolated ${lp.zoneId} valve`,
            nextElapsed,
          ),
        );
      }
    }
  }

  let effectivePressureBar = pressureBar;
  let effectiveFlowLpm = flowLpm;
  if (autoIsolatedZone) {
    const remainingOpenBranches = branchPipes.filter(
      (p) => nextPipes[p.id]?.valveOpen !== false,
    );
    const pumpScale = Math.max(0.6, Math.min(1.4, (prev.pumpPowerPct ?? 100) / 100));
    const healthyPerBranch = round2(
      (facility.baselineFlowLpm * pumpScale) / Math.max(1, branchPipes.length),
    );
    effectiveFlowLpm = round2(remainingOpenBranches.length * healthyPerBranch);
    effectivePressureBar = round2(facility.baselinePressureBar * pumpScale);
    for (const p of facility.pipes) {
      const cur = nextPipes[p.id];
      if (!cur || !cur.valveOpen) continue;
      nextPipes[p.id] = {
        ...cur,
        pressureBar: effectivePressureBar,
        flowLpm:
          p.type === 'secondary_branch' ? healthyPerBranch : effectiveFlowLpm,
      };
    }
  }

  // Update ESP32 live connectivity telemetry
  const conn = prev.esp32.connectivity;
  const rssiJitter = Math.round(Math.sin(nextElapsed * 0.7) * 2);
  const latJitter = Math.round(Math.cos(nextElapsed * 0.55) * 8);
  const nextEsp32: Esp32Telemetry =
    conn === 'hardware_failure'
      ? { ...prev.esp32, uptimeSeconds: 0, latencyMs: 0, packetLossPct: 100, voltageV: 0 }
      : conn === 'low_signal'
        ? {
            ...prev.esp32,
            rssiDbm: Math.min(-78, Math.max(-94, -86 + rssiJitter)),
            latencyMs: Math.max(140, 245 + latJitter * 3),
            packetLossPct: Math.max(15, Math.min(42, 28 + rssiJitter * 2)),
            voltageV: round2(3.24 + Math.sin(nextElapsed * 0.3) * 0.03),
            uptimeSeconds: prev.esp32.uptimeSeconds + dtSeconds,
          }
        : {
            ...prev.esp32,
            rssiDbm: Math.min(-45, Math.max(-64, -54 + rssiJitter)),
            latencyMs: Math.max(10, 18 + Math.abs(latJitter)),
            packetLossPct: 0.4,
            voltageV: round2(3.31 + Math.sin(nextElapsed * 0.3) * 0.01),
            uptimeSeconds: prev.esp32.uptimeSeconds + dtSeconds,
          };

  // Auto-monitor ensures active Low Signal / Hardware Failure alert exists if autoMonitor enabled
  if (prev.esp32.autoMonitor) {
    if (
      conn === 'low_signal' &&
      !nextNotifications.some((n) => !n.dismissed && n.title === 'Low Signal')
    ) {
      nextNotifications.unshift(
        createNotificationRecord(
          'Low Signal',
          'warning',
          `ESP32 RSSI ${nextEsp32.rssiDbm} dBm · ${nextEsp32.packetLossPct}% packet loss`,
          'ESP32',
          nextElapsed,
        ),
      );
    } else if (
      conn === 'hardware_failure' &&
      !nextNotifications.some(
        (n) => !n.dismissed && n.title === 'Hardware Failure',
      )
    ) {
      nextNotifications.unshift(
        createNotificationRecord(
          'Hardware Failure',
          'critical',
          'ESP32 node offline — check 3.3V rail & bus',
          'ESP32',
          nextElapsed,
        ),
      );
    }
  }

  if (
    nextTankPct <= 25 &&
    !prev.alerts.some(
      (a) => a.category === 'Tank-level warning' && a.status === 'Active',
    )
  ) {
    const tankAlert: AlertRecord = {
      id: `alt-tank-low-${Math.round(nextElapsed)}`,
      timestamp: `T+${formatSimTime(nextElapsed)}`,
      facilityId: facility.id,
      facilityName: facility.name,
      zoneId: 'MAIN',
      category: 'Tank-level warning',
      severity: 'warning',
      description: `Tank reserve ${nextTankPct}%`,
      status: 'Active',
      recommendedAction: 'Isolate leaking branch.',
    };
    nextAlerts = [tankAlert, ...nextAlerts].slice(0, 20);
    nextHistory.unshift(
      createEventRecord(
        'Alert Generated',
        facility.id,
        'MAIN',
        'warning',
        `Tank low (${nextTankPct}%)`,
        nextElapsed,
      ),
    );
  }

  const nextNotificationsTrimmed = nextNotifications.slice(0, 16);
  const nextHistoryTrimmed = nextHistory.slice(0, 60);

  // If auto-shutoff changed hydraulics this tick, update AI & chart values coherently
  const finalPressureBar = autoIsolatedZone ? effectivePressureBar : pressureBar;
  const finalFlowLpm = autoIsolatedZone ? effectiveFlowLpm : flowLpm;

  const activeAlertsCount = nextAlerts.filter((a) => a.status === 'Active').length;
  const sensorHealthPct = getAverageSensorHealthPct(prev.sensors);

  const aiDiagnosis = evaluateAiConceptDiagnosis({
    sensors: prev.sensors,
    pressureBar: finalPressureBar,
    baselinePressureBar: facility.baselinePressureBar,
    flowLpm: finalFlowLpm,
    baselineFlowLpm: facility.baselineFlowLpm,
    iotStatus: prev.iotStatus,
  });

  const point: TelemetryPoint = {
    tick: (prev.telemetrySeries[prev.telemetrySeries.length - 1]?.tick ?? 0) + 1,
    label: `T+${formatSimTime(nextElapsed)}`,
    pressureBar: finalPressureBar,
    flowLpm: finalFlowLpm,
    tankLevelPct: nextTankPct,
    sensorHealthPct,
    waterLossLiters: nextWaterLoss,
    activeAlerts: activeAlertsCount,
  };

  return {
    ...prev,
    elapsedSeconds: nextElapsed,
    scenarioDurationMinutes: nextDurationMin,
    estimatedWaterLossLiters: nextWaterLoss,
    nominalPressureBar: autoIsolatedZone ? effectivePressureBar : prev.nominalPressureBar,
    nominalFlowLpm: autoIsolatedZone ? effectiveFlowLpm : prev.nominalFlowLpm,
    systemPressureBar: finalPressureBar,
    systemFlowLpm: finalFlowLpm,
    tankLevelPct: nextTankPct,
    esp32: nextEsp32,
    pipes: nextPipes,
    alerts: nextAlerts,
    notifications: nextNotificationsTrimmed,
    history: nextHistoryTrimmed,
    telemetrySeries: [...prev.telemetrySeries.slice(-23), point],
    aiDiagnosis,
  };
}

export function startSimulationState(prev: SimulationState): SimulationState {
  if (prev.isRunning && !prev.isPaused) return prev;
  const facility = FACILITIES[prev.facilityId];

  if (prev.isRunning && prev.isPaused) {
    return {
      ...prev,
      isPaused: false,
      pumpRunning: true,
      history: [
        createEventRecord(
          'Simulation Started',
          facility.id,
          prev.activeZoneId,
          'info',
          `Resumed (${prev.scenario})`,
          prev.elapsedSeconds,
        ),
        ...prev.history,
      ].slice(0, 60),
    };
  }

  const pressureBar = prev.nominalPressureBar;
  const flowLpm = prev.nominalFlowLpm;
  const branchPipes = facility.pipes.filter(
    (p) => p.type === 'secondary_branch',
  );
  const openBranches = branchPipes.filter(
    (p) => prev.pipes[p.id]?.valveOpen !== false,
  );
  const monitoredSensorPipes = facility.sensors
    .map((s) => facility.pipes.find((p) => p.id === s.pipeId))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const activeLeakCount = monitoredSensorPipes.filter(
    (p) => prev.pipes[p.id]?.valveOpen !== false && prev.pipes[p.id]?.isLeaking,
  ).length;
  const nonLeakFlow = Math.max(0, flowLpm - activeLeakCount * prev.leakRateLpm);
  const perBranch = round2(nonLeakFlow / Math.max(1, openBranches.length));

  const pipes: Record<string, PipeRuntimeState> = {};
  for (const p of facility.pipes) {
    const cur = prev.pipes[p.id];
    if (!cur) continue;
    const isLeakOpen = cur.isLeaking && cur.valveOpen;
    pipes[p.id] = {
      ...cur,
      pressureBar: !cur.valveOpen
        ? 0.2
        : isLeakOpen
          ? round2(Math.max(0.9, pressureBar - 0.25))
          : pressureBar,
      flowLpm: !cur.valveOpen
        ? 0
        : p.type === 'secondary_branch'
          ? isLeakOpen
            ? round2(perBranch + prev.leakRateLpm)
            : perBranch
          : flowLpm,
    };
  }

  const aiDiagnosis = evaluateAiConceptDiagnosis({
    sensors: prev.sensors,
    pressureBar,
    baselinePressureBar: facility.baselinePressureBar,
    flowLpm,
    baselineFlowLpm: facility.baselineFlowLpm,
    iotStatus: prev.iotStatus,
  });

  const nextPoint: TelemetryPoint = {
    tick: (prev.telemetrySeries[prev.telemetrySeries.length - 1]?.tick ?? 0) + 1,
    label: `T+${formatSimTime(prev.elapsedSeconds)}`,
    pressureBar,
    flowLpm,
    tankLevelPct: prev.tankLevelPct,
    sensorHealthPct: getAverageSensorHealthPct(prev.sensors),
    waterLossLiters: prev.estimatedWaterLossLiters,
    activeAlerts: prev.alerts.filter((a) => a.status === 'Active').length,
  };

  return {
    ...prev,
    isRunning: true,
    isPaused: false,
    pumpRunning: true,
    systemPressureBar: pressureBar,
    systemFlowLpm: flowLpm,
    pipes,
    aiDiagnosis,
    telemetrySeries: [...prev.telemetrySeries.slice(-23), nextPoint],
    history: [
      createEventRecord(
        'Simulation Started',
        facility.id,
        prev.activeZoneId,
        'info',
        `Started (${prev.scenario})`,
        prev.elapsedSeconds,
      ),
      ...prev.history,
    ].slice(0, 60),
  };
}

export function pauseSimulationState(prev: SimulationState): SimulationState {
  if (!prev.isRunning || prev.isPaused) return prev;
  return {
    ...prev,
    isPaused: true,
    history: [
      createEventRecord(
        'Simulation Paused',
        prev.facilityId,
        prev.activeZoneId,
        'info',
        `Paused at T+${formatSimTime(prev.elapsedSeconds)}`,
        prev.elapsedSeconds,
      ),
      ...prev.history,
    ].slice(0, 60),
  };
}

export function stopSimulationState(prev: SimulationState): SimulationState {
  if (!prev.isRunning) return prev;
  const facility = FACILITIES[prev.facilityId];
  const staticPressureBar = round2(facility.baselinePressureBar * 0.18);

  const pipes: Record<string, PipeRuntimeState> = {};
  for (const p of facility.pipes) {
    const cur = prev.pipes[p.id];
    if (!cur) continue;
    pipes[p.id] = {
      ...cur,
      pressureBar: staticPressureBar,
      flowLpm: 0,
    };
  }

  const nextPoint: TelemetryPoint = {
    tick: (prev.telemetrySeries[prev.telemetrySeries.length - 1]?.tick ?? 0) + 1,
    label: `T+${formatSimTime(prev.elapsedSeconds)}`,
    pressureBar: staticPressureBar,
    flowLpm: 0,
    tankLevelPct: prev.tankLevelPct,
    sensorHealthPct: getAverageSensorHealthPct(prev.sensors),
    waterLossLiters: prev.estimatedWaterLossLiters,
    activeAlerts: prev.alerts.filter((a) => a.status === 'Active').length,
  };

  return {
    ...prev,
    isRunning: false,
    isPaused: false,
    pumpRunning: false,
    systemPressureBar: staticPressureBar,
    systemFlowLpm: 0,
    pipes,
    telemetrySeries: [...prev.telemetrySeries.slice(-23), nextPoint],
    history: [
      createEventRecord(
        'Simulation Stopped',
        prev.facilityId,
        'MAIN',
        'info',
        'Pump stopped',
        prev.elapsedSeconds,
      ),
      ...prev.history,
    ].slice(0, 60),
  };
}

export function toggleValveState(
  prev: SimulationState,
  pipeId: string,
): SimulationState {
  const facility = FACILITIES[prev.facilityId];
  const pipeDef = facility.pipes.find((p) => p.id === pipeId);
  const pipeCur = prev.pipes[pipeId];
  if (!pipeDef || !pipeCur) return prev;

  const nextOpen = !pipeCur.valveOpen;
  const nextPipes: Record<string, PipeRuntimeState> = {
    ...prev.pipes,
    [pipeId]: {
      ...pipeCur,
      valveOpen: nextOpen,
      flowLpm: nextOpen ? pipeCur.flowLpm : 0,
      pressureBar: nextOpen ? prev.nominalPressureBar : 0.2,
    },
  };

  const branchPipes = facility.pipes.filter(
    (p) => p.type === 'secondary_branch',
  );
  const openBranches = branchPipes.filter((p) => nextPipes[p.id]?.valveOpen);
  const monitoredSensorPipes = facility.sensors
    .map((s) => facility.pipes.find((p) => p.id === s.pipeId))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const activeLeakCount = monitoredSensorPipes.filter(
    (p) => nextPipes[p.id]?.valveOpen && nextPipes[p.id]?.isLeaking,
  ).length;
  const pumpScale = Math.max(0.6, Math.min(1.4, (prev.pumpPowerPct ?? 100) / 100));
  const healthyPerBranch = round2(
    (facility.baselineFlowLpm * pumpScale) / Math.max(1, branchPipes.length),
  );
  const mainClosed = facility.pipes.some(
    (p) =>
      (p.type === 'main_inlet' || p.type === 'main_supply') &&
      !nextPipes[p.id]?.valveOpen,
  );

  const nominalFlowLpm =
    !prev.isRunning || mainClosed
      ? 0
      : round2(
          openBranches.length * healthyPerBranch +
            activeLeakCount * prev.leakRateLpm,
        );

  const nextPressureBar =
    !prev.isRunning || mainClosed
      ? round2(facility.baselinePressureBar * 0.18)
      : round2(
          Math.max(
            1.0,
            facility.baselinePressureBar * pumpScale -
              activeLeakCount * (0.35 + prev.leakRateLpm * 0.08) +
              (prev.scenario === 'pressure_anomaly' ||
              (prev.scenario === 'multi_event' &&
                prev.multiEvent.pressureAnomalyActive)
                ? activeLeakCount > 0
                  ? -0.65
                  : 1.45
                : 0),
          ),
        );

  for (const p of facility.pipes) {
    const cur = nextPipes[p.id];
    if (!cur) continue;
    const isLeakOpen = cur.isLeaking && cur.valveOpen;
    nextPipes[p.id] = {
      ...cur,
      pressureBar:
        !cur.valveOpen || mainClosed
          ? 0.2
          : isLeakOpen
            ? round2(Math.max(0.9, nextPressureBar - 0.25))
            : nextPressureBar,
      flowLpm:
        !cur.valveOpen || !prev.isRunning || mainClosed
          ? 0
          : p.type === 'secondary_branch'
            ? isLeakOpen
              ? round2(healthyPerBranch + prev.leakRateLpm)
              : healthyPerBranch
            : nominalFlowLpm,
    };
  }

  const aiDiagnosis = evaluateAiConceptDiagnosis({
    sensors: prev.sensors,
    pressureBar: nextPressureBar,
    baselinePressureBar: facility.baselinePressureBar,
    flowLpm: nominalFlowLpm,
    baselineFlowLpm: facility.baselineFlowLpm,
    iotStatus: prev.iotStatus,
  });

  const evt = createEventRecord(
    'Valve Toggled',
    facility.id,
    pipeDef.zoneId,
    'info',
    `${nextOpen ? 'Opened' : 'Closed'} valve (${pipeDef.zoneId})`,
    prev.elapsedSeconds,
  );

  const nextPoint: TelemetryPoint = {
    tick: (prev.telemetrySeries[prev.telemetrySeries.length - 1]?.tick ?? 0) + 1,
    label: `T+${formatSimTime(prev.elapsedSeconds)}`,
    pressureBar: nextPressureBar,
    flowLpm: nominalFlowLpm,
    tankLevelPct: prev.tankLevelPct,
    sensorHealthPct: getAverageSensorHealthPct(prev.sensors),
    waterLossLiters: prev.estimatedWaterLossLiters,
    activeAlerts: prev.alerts.filter((a) => a.status === 'Active').length,
  };

  return {
    ...prev,
    nominalPressureBar: nextPressureBar,
    nominalFlowLpm,
    systemPressureBar: nextPressureBar,
    systemFlowLpm: nominalFlowLpm,
    pipes: nextPipes,
    aiDiagnosis,
    telemetrySeries: [...prev.telemetrySeries.slice(-23), nextPoint],
    history: [evt, ...prev.history].slice(0, 60),
  };
}

export function acknowledgeAlertState(
  prev: SimulationState,
  alertId: string,
): SimulationState {
  const alerts = prev.alerts.map((a) =>
    a.id === alertId ? { ...a, status: 'Acknowledged' as const } : a,
  );
  return {
    ...prev,
    alerts,
    telemetrySeries: syncTelemetryTailAlertCount(prev.telemetrySeries, alerts),
  };
}

export function runDiagnosticCheck(prev: SimulationState): SimulationState {
  const facility = FACILITIES[prev.facilityId];
  const openCount = Object.values(prev.sensors).filter(
    (s) => s.status === 'OPEN_CIRCUIT',
  ).length;
  const degCount = Object.values(prev.sensors).filter(
    (s) => s.status === 'DEGRADED',
  ).length;
  const unkCount = Object.values(prev.sensors).filter(
    (s) => s.status === 'UNKNOWN',
  ).length;

  const summary =
    openCount === 0 && degCount === 0 && unkCount === 0
      ? 'All strip continuity & ref checks passed'
      : `Flagged: ${openCount} open, ${degCount} degraded, ${unkCount} timeout`;

  const evt = createEventRecord(
    'Diagnostic Test',
    facility.id,
    'ALL',
    openCount > 0 || unkCount > 0 || degCount > 0 ? 'warning' : 'info',
    summary,
    prev.elapsedSeconds,
  );

  return {
    ...prev,
    lastDiagnosticRunAt: `T+${formatSimTime(prev.elapsedSeconds)}`,
    history: [evt, ...prev.history].slice(0, 60),
  };
}

export function setIotStatusAndSync(
  prev: SimulationState,
  iotStatus: IotConnectionStatus,
): SimulationState {
  if (iotStatus === 'delayed') {
    return setEsp32ConnectivityState(prev, 'low_signal');
  }
  if (iotStatus === 'disconnected' || iotStatus === 'unknown') {
    return setEsp32ConnectivityState(prev, 'hardware_failure');
  }
  return setEsp32ConnectivityState(prev, 'optimal');
}

export function setPumpPowerState(
  prev: SimulationState,
  rawPct: number,
): SimulationState {
  const pumpPowerPct = Math.round(Math.max(60, Math.min(140, rawPct)));
  const facility = FACILITIES[prev.facilityId];
  const scale = pumpPowerPct / 100;

  const branchPipes = facility.pipes.filter(
    (p) => p.type === 'secondary_branch',
  );
  const openBranches = branchPipes.filter((p) => prev.pipes[p.id]?.valveOpen !== false);
  const monitoredSensorPipes = facility.sensors
    .map((s) => facility.pipes.find((p) => p.id === s.pipeId))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const activeLeakCount = monitoredSensorPipes.filter(
    (p) => prev.pipes[p.id]?.valveOpen !== false && prev.pipes[p.id]?.isLeaking,
  ).length;
  const mainClosed = facility.pipes.some(
    (p) =>
      (p.type === 'main_inlet' || p.type === 'main_supply') &&
      prev.pipes[p.id]?.valveOpen === false,
  );
  const pressureAnomalyActive =
    prev.scenario === 'pressure_anomaly' ||
    (prev.scenario === 'multi_event' && prev.multiEvent.pressureAnomalyActive);

  const healthyPerBranch = round2(
    (facility.baselineFlowLpm * scale) / Math.max(1, branchPipes.length),
  );
  const nominalFlowLpm =
    !prev.isRunning || mainClosed
      ? 0
      : round2(
          openBranches.length * healthyPerBranch +
            activeLeakCount * prev.leakRateLpm +
            (pressureAnomalyActive ? (activeLeakCount > 0 ? 1.8 : -2.4) : 0),
        );

  const nextPressureBar =
    !prev.isRunning || mainClosed
      ? round2(facility.baselinePressureBar * 0.18)
      : round2(
          Math.max(
            0.8,
            facility.baselinePressureBar * scale -
              activeLeakCount * (0.35 + prev.leakRateLpm * 0.08) +
              (pressureAnomalyActive ? (activeLeakCount > 0 ? -0.65 : 1.45) : 0),
          ),
        );

  const nextPipes: Record<string, PipeRuntimeState> = {};
  for (const p of facility.pipes) {
    const cur = prev.pipes[p.id];
    if (!cur) continue;
    const isLeakOpen = cur.isLeaking && cur.valveOpen;
    nextPipes[p.id] = {
      ...cur,
      pressureBar:
        !cur.valveOpen || mainClosed
          ? 0.2
          : isLeakOpen
            ? round2(Math.max(0.9, nextPressureBar - 0.25))
            : nextPressureBar,
      flowLpm:
        !cur.valveOpen || !prev.isRunning || mainClosed
          ? 0
          : p.type === 'secondary_branch'
            ? isLeakOpen
              ? round2(healthyPerBranch + prev.leakRateLpm)
              : healthyPerBranch
            : nominalFlowLpm,
    };
  }

  const aiDiagnosis = evaluateAiConceptDiagnosis({
    sensors: prev.sensors,
    pressureBar: nextPressureBar,
    baselinePressureBar: facility.baselinePressureBar,
    flowLpm: nominalFlowLpm,
    baselineFlowLpm: facility.baselineFlowLpm,
    iotStatus: prev.iotStatus,
  });

  const evt = createEventRecord(
    'Pump Drive Adjusted',
    facility.id,
    'MAIN',
    pumpPowerPct >= 125 || pumpPowerPct <= 75 ? 'warning' : 'info',
    `Pump drive set to ${pumpPowerPct}% (${nextPressureBar} bar)`,
    prev.elapsedSeconds,
  );

  const nextPoint: TelemetryPoint = {
    tick: (prev.telemetrySeries[prev.telemetrySeries.length - 1]?.tick ?? 0) + 1,
    label: `T+${formatSimTime(prev.elapsedSeconds)}`,
    pressureBar: nextPressureBar,
    flowLpm: nominalFlowLpm,
    tankLevelPct: prev.tankLevelPct,
    sensorHealthPct: getAverageSensorHealthPct(prev.sensors),
    waterLossLiters: prev.estimatedWaterLossLiters,
    activeAlerts: prev.alerts.filter((a) => a.status === 'Active').length,
  };

  return {
    ...prev,
    pumpPowerPct,
    nominalPressureBar: nextPressureBar,
    nominalFlowLpm,
    systemPressureBar: nextPressureBar,
    systemFlowLpm: nominalFlowLpm,
    pipes: nextPipes,
    aiDiagnosis,
    telemetrySeries: [...prev.telemetrySeries.slice(-23), nextPoint],
    history: [evt, ...prev.history].slice(0, 60),
  };
}

export function toggleAutoShutoffState(
  prev: SimulationState,
): SimulationState {
  const nextEnabled = !prev.autoShutoffEnabled;
  let nextState: SimulationState = {
    ...prev,
    autoShutoffEnabled: nextEnabled,
  };
  if (nextEnabled) {
    const facility = FACILITIES[prev.facilityId];
    const openLeaking = facility.sensors
      .map((s) => facility.pipes.find((p) => p.id === s.pipeId))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .filter(
        (p) =>
          Boolean(nextState.pipes[p.id]?.isLeaking) &&
          Boolean(nextState.pipes[p.id]?.valveOpen),
      );
    for (const lp of openLeaking) {
      nextState = toggleValveState(nextState, lp.id);
      nextState = {
        ...nextState,
        notifications: [
          createNotificationRecord(
            'Auto-Shutoff',
            'info',
            `Auto-closed valve in ${lp.zoneId} after leak trigger`,
            lp.zoneId,
            nextState.elapsedSeconds,
          ),
          ...nextState.notifications,
        ].slice(0, 16),
      };
    }
  }
  return nextState;
}
