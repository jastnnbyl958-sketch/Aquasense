export type FacilityId = 'house' | 'school' | 'office' | 'public';

export type ThemeId = 'arctic' | 'daylight' | 'thermal' | 'emerald' | 'cobalt';

export type DeviceInterfaceMode = 'phone' | 'laptop';

export type PhoneTabId = 'live' | 'sensors' | 'simulate' | 'alerts';

export type WorkspaceView = 'digital_twin' | 'sensor_explorer';

export type VisualMode = 'all' | 'pipes_strip' | 'wiring_esp32';

export type WallMode = 'cutaway' | 'transparent' | 'hidden';

export type CameraPreset =
  | 'isometric'
  | 'strip'
  | 'esp32'
  | 'pump'
  | 'tank'
  | 'top'
  | 'reset';

export type SensorStatus =
  | 'NORMAL'
  | 'LEAK_DETECTED'
  | 'OPEN_CIRCUIT'
  | 'DEGRADED'
  | 'UNKNOWN';

export type ScenarioType =
  | 'normal'
  | 'leak'
  | 'disconnection'
  | 'strip_damage'
  | 'degradation'
  | 'pressure_anomaly'
  | 'unknown'
  | 'multi_event';

export type AiClassification =
  | 'NORMAL'
  | 'LEAK'
  | 'SENSOR FAULT'
  | 'DEGRADED'
  | 'PRESSURE ANOMALY'
  | 'UNKNOWN';

export type IotConnectionStatus =
  | 'connected'
  | 'disconnected'
  | 'delayed'
  | 'unknown';

export type Esp32ConnectivityState =
  | 'optimal'
  | 'low_signal'
  | 'hardware_failure';

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type AlertCategory =
  | 'Leak detected'
  | 'Sensor disconnection'
  | 'Sensor degradation'
  | 'Pressure anomaly'
  | 'Flow anomaly'
  | 'Tank-level warning'
  | 'Communication failure'
  | 'Unknown condition';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type RoomType =
  | 'living'
  | 'kitchen'
  | 'bathroom'
  | 'bedroom'
  | 'utility'
  | 'corridor'
  | 'classroom'
  | 'office'
  | 'lab'
  | 'restroom'
  | 'concourse'
  | 'annex';

export interface RoomDefinition {
  id: string;
  name: string;
  floor: number;
  roomType?: RoomType;
  zoneId?: string;
  position: Vec3;
  size: Vec3;
  accentColor?: string;
  description: string;
}

export interface PipeSegmentDefinition {
  id: string;
  name: string;
  zoneId: string;
  type: 'main_inlet' | 'main_supply' | 'riser' | 'secondary_branch';
  points: Vec3[];
  radius: number;
  hasSensingStrip: boolean;
  sensorId?: string;
  hasValve?: boolean;
  valvePosition?: Vec3;
  floor: number;
}

export interface SensorDefinition {
  id: string;
  name: string;
  zoneId: string;
  zoneName: string;
  pipeId: string;
  locationLabel: string;
  floor: number;
  position: Vec3;
}

export interface FacilityDefinition {
  id: FacilityId;
  name: string;
  shortName: string;
  subtitle: string;
  description: string;
  floors: number;
  dimensions: Vec3;
  tankCapacityLiters: number;
  baselinePressureBar: number;
  baselineFlowLpm: number;
  tankPosition: Vec3;
  pumpPosition: Vec3;
  inletPosition: Vec3;
  esp32Position: Vec3;
  pressureSensorPosition: Vec3;
  flowSensorPosition: Vec3;
  rooms: RoomDefinition[];
  pipes: PipeSegmentDefinition[];
  sensors: SensorDefinition[];
  cameraDefault: {
    position: Vec3;
    target: Vec3;
  };
}

export interface SensorRuntimeState {
  id: string;
  status: SensorStatus;
  waterDetected: boolean;
  continuityOk: boolean;
  referenceResponsePct: number;
  signalReliable: boolean;
  lastDiagnosticLabel: string;
  zoneMonitoringState:
    | 'Monitored'
    | 'Partially Monitored'
    | 'Unmonitored'
    | 'Data Unavailable';
}

export interface PipeRuntimeState {
  id: string;
  pressureBar: number;
  flowLpm: number;
  isLeaking: boolean;
  valveOpen: boolean;
  monitoringStatus:
    | 'Active'
    | 'Fault'
    | 'Degraded'
    | 'Unknown'
    | 'PressureAnomaly';
}

export interface Esp32Telemetry {
  connectivity: Esp32ConnectivityState;
  rssiDbm: number;
  packetLossPct: number;
  latencyMs: number;
  voltageV: number;
  autoMonitor: boolean;
  uptimeSeconds: number;
}

export interface SmartphoneNotification {
  id: string;
  title:
    | 'Low Signal'
    | 'Hardware Failure'
    | 'Leak Detected'
    | 'Open Circuit'
    | 'Sensor Degraded'
    | 'Pressure Anomaly'
    | 'Signal Restored'
    | 'Auto-Shutoff';
  severity: AlertSeverity;
  detail: string;
  zoneId: string;
  timestamp: string;
  dismissed: boolean;
}

export interface AlertRecord {
  id: string;
  timestamp: string;
  facilityId: FacilityId;
  facilityName: string;
  zoneId: string;
  category: AlertCategory;
  severity: AlertSeverity;
  description: string;
  status: 'Active' | 'Acknowledged' | 'Resolved';
  recommendedAction: string;
}

export interface EventHistoryRecord {
  id: string;
  timestamp: string;
  isoTime: string;
  type:
    | 'Facility Selected'
    | 'Simulation Started'
    | 'Simulation Paused'
    | 'Simulation Stopped'
    | 'Valve Toggled'
    | 'Leak Triggered'
    | 'Sensor Disconnected'
    | 'Sensor Degraded'
    | 'Pressure Anomaly'
    | 'Unknown Condition'
    | 'ESP32 Connectivity'
    | 'Diagnostic Test'
    | 'Alert Generated'
    | 'Scenario Reset'
    | 'Auto-Shutoff Triggered'
    | 'Pump Drive Adjusted';
  facilityId: FacilityId;
  zoneId: string;
  severity: AlertSeverity;
  message: string;
}

export interface TelemetryPoint {
  tick: number;
  label: string;
  pressureBar: number;
  flowLpm: number;
  tankLevelPct: number;
  sensorHealthPct: number;
  waterLossLiters: number;
  activeAlerts: number;
}

export interface AiConceptDiagnosis {
  classification: AiClassification;
  detectedAnomaly: string;
  ruleExplanation: string;
  recommendedAction: string;
  secondaryFlags: string[];
  pipelineStages: {
    stage: string;
    status: 'Normal' | 'Flagged' | 'Fault' | 'Unavailable';
    detail: string;
  }[];
}

export interface MultiEventConfig {
  leakZoneId: string | null;
  disconnectedZoneId: string | null;
  degradedZoneId: string | null;
  pressureAnomalyActive: boolean;
  unknownZoneId: string | null;
}

export interface SelectableTwinObject {
  kind:
    | 'pipe'
    | 'sensor'
    | 'strip'
    | 'wire'
    | 'esp32'
    | 'pressure_sensor'
    | 'flow_sensor'
    | 'tank_sensor'
    | 'valve'
    | 'room'
    | 'pump'
    | 'tank';
  id: string;
  title: string;
  zoneId: string;
  focusPoint: Vec3;
  floor?: number;
  meta?: Record<string, string | number | boolean>;
}

export interface SimulationState {
  facilityId: FacilityId;
  scenario: ScenarioType;
  activeZoneId: string;
  multiEvent: MultiEventConfig;
  isRunning: boolean;
  isPaused: boolean;
  elapsedSeconds: number;
  scenarioDurationMinutes: number;
  leakRateLpm: number;
  estimatedWaterLossLiters: number;
  nominalPressureBar: number;
  nominalFlowLpm: number;
  systemPressureBar: number;
  systemFlowLpm: number;
  tankLevelPct: number;
  pumpRunning: boolean;
  pumpPowerPct: number;
  autoShutoffEnabled: boolean;
  iotStatus: IotConnectionStatus;
  esp32: Esp32Telemetry;
  sensors: Record<string, SensorRuntimeState>;
  pipes: Record<string, PipeRuntimeState>;
  alerts: AlertRecord[];
  notifications: SmartphoneNotification[];
  history: EventHistoryRecord[];
  telemetrySeries: TelemetryPoint[];
  aiDiagnosis: AiConceptDiagnosis;
  lastDiagnosticRunAt: string | null;
}

export interface StripZoneTelemetry {
  sensorId: string;
  zoneId: string;
  zoneName: string;
  pipeId: string;
  pipeName: string;
  lengthMeters: number;
  status: SensorStatus;
  displayStatus:
    | 'NORMAL'
    | 'LEAK DETECTED'
    | 'SENSOR FAULT'
    | 'DEGRADED'
    | 'UNKNOWN / UNMONITORED';
  waterPathState: 'DRY' | 'WET' | 'UNKNOWN';
  healthPathState: 'CONTINUOUS' | 'OPEN FAULT' | 'DEGRADED' | 'UNKNOWN';
  monitoringState:
    | 'Monitored'
    | 'Partially Monitored'
    | 'Unmonitored'
    | 'Data Unavailable';
  referenceResponsePct: number;
}

export interface StripTelemetrySummary {
  totalSimulatedLengthMeters: number;
  monitoredPipeCount: number;
  unmonitoredPipeCount: number;
  totalMonitoredZones: number;
  healthyCount: number;
  leakCount: number;
  faultCount: number;
  degradedCount: number;
  unknownOrUnmonitoredCount: number;
  lastDiagnosticEvent: string;
  strips: StripZoneTelemetry[];
}

