import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  acknowledgeAlertState,
  applyScenario,
  clearNotificationsState,
  createInitialSimulationState,
  dismissNotificationState,
  pauseSimulationState,
  runDiagnosticCheck,
  setEsp32ConnectivityState,
  setIotStatusAndSync,
  setPumpPowerState,
  startSimulationState,
  stepSimulation,
  stopSimulationState,
  toggleAutoShutoffState,
  toggleEsp32AutoMonitor,
  toggleValveState,
} from '../simulation/engine';
import { FACILITIES } from '../simulation/facilities';
import {
  CameraPreset,
  DeviceInterfaceMode,
  Esp32ConnectivityState,
  FacilityDefinition,
  FacilityId,
  IotConnectionStatus,
  MultiEventConfig,
  PhoneTabId,
  ScenarioType,
  SelectableTwinObject,
  SimulationState,
  ThemeId,
  VisualMode,
  WallMode,
  WorkspaceView,
} from '../simulation/types';

interface SimulationContextValue {
  state: SimulationState;
  facility: FacilityDefinition;
  themeId: ThemeId;
  setThemeId: (theme: ThemeId) => void;
  deviceMode: DeviceInterfaceMode;
  setDeviceMode: (mode: DeviceInterfaceMode) => void;
  phoneTab: PhoneTabId;
  setPhoneTab: (tab: PhoneTabId) => void;
  workspaceView: WorkspaceView;
  setWorkspaceView: (view: WorkspaceView) => void;
  visualMode: VisualMode;
  setVisualMode: (mode: VisualMode) => void;
  wallMode: WallMode;
  setWallMode: (mode: WallMode) => void;
  floorFilter: number | 'all';
  setFloorFilter: (floor: number | 'all') => void;
  cameraPreset: CameraPreset;
  cameraTriggerId: number;
  triggerCameraPreset: (preset: CameraPreset) => void;
  focusTriggerId: number;
  selectedObject: SelectableTwinObject | null;
  selectTwinObject: (obj: SelectableTwinObject | null, focus?: boolean) => void;
  simplified3D: boolean;
  setSimplified3D: (val: boolean) => void;
  reducedMotion: boolean;
  selectFacility: (id: FacilityId) => void;
  setActiveZone: (zoneId: string) => void;
  triggerScenario: (
    scenario: ScenarioType,
    options?: {
      zoneId?: string;
      leakRateLpm?: number;
      durationMinutes?: number;
      multiEvent?: Partial<MultiEventConfig>;
    },
  ) => void;
  startSimulation: () => void;
  pauseSimulation: () => void;
  togglePause: () => void;
  stopScenario: () => void;
  resetSimulation: () => void;
  toggleValve: (pipeId: string) => void;
  setLeakRate: (rate: number) => void;
  setDurationMinutes: (mins: number) => void;
  setPumpPower: (pct: number) => void;
  toggleAutoShutoff: () => void;
  runDiagnostics: () => void;
  setIotStatus: (status: IotConnectionStatus) => void;
  setEsp32Connectivity: (status: Esp32ConnectivityState) => void;
  toggleAutoMonitor: () => void;
  dismissNotification: (id: string) => void;
  clearNotifications: () => void;
  acknowledgeAlert: (alertId: string) => void;
}

const SimulationContext = createContext<SimulationContextValue | null>(null);

export function SimulationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [themeId, setThemeId] = useState<ThemeId>('arctic');
  const [deviceMode, setDeviceMode] = useState<DeviceInterfaceMode>('phone');
  const [phoneTab, setPhoneTab] = useState<PhoneTabId>('live');
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>('digital_twin');
  const [visualMode, setVisualMode] = useState<VisualMode>('all');
  const [wallMode, setWallMode] = useState<WallMode>('cutaway');
  const [floorFilter, setFloorFilter] = useState<number | 'all'>('all');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('isometric');
  const [cameraTriggerId, setCameraTriggerId] = useState(0);
  const [focusTriggerId, setFocusTriggerId] = useState(0);
  const [selectedObject, setSelectedObject] =
    useState<SelectableTwinObject | null>(null);
  const [simplified3D, setSimplified3D] = useState(false);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }, []);

  const [state, setState] = useState<SimulationState>(() =>
    createInitialSimulationState('house'),
  );

  const facility = FACILITIES[state.facilityId];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setState((prev) => stepSimulation(prev, 2));
    }, 2000);
    return () => window.clearInterval(timer);
  }, []);

  const triggerCameraPreset = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraTriggerId((n) => n + 1);
  }, []);

  const selectTwinObject = useCallback(
    (obj: SelectableTwinObject | null, focus = false) => {
      setSelectedObject(obj);
      if (obj && focus) {
        setFocusTriggerId((n) => n + 1);
      }
    },
    [],
  );

  const selectFacility = useCallback((id: FacilityId) => {
    setFloorFilter('all');
    setSelectedObject(null);
    setState((prev) => {
      const fresh = createInitialSimulationState(id);
      fresh.leakRateLpm = prev.leakRateLpm;
      fresh.pumpPowerPct = prev.pumpPowerPct;
      fresh.autoShutoffEnabled = prev.autoShutoffEnabled;
      return fresh;
    });
    setCameraPreset('reset');
    setCameraTriggerId((n) => n + 1);
  }, []);

  const setActiveZone = useCallback((zoneId: string) => {
    setState((prev) => ({
      ...prev,
      activeZoneId: zoneId,
    }));
  }, []);

  const triggerScenario = useCallback(
    (
      scenario: ScenarioType,
      options?: {
        zoneId?: string;
        leakRateLpm?: number;
        durationMinutes?: number;
        multiEvent?: Partial<MultiEventConfig>;
      },
    ) => {
      setState((prev) => applyScenario(prev, scenario, options));
      if (
        scenario === 'leak' ||
        scenario === 'disconnection' ||
        scenario === 'strip_damage' ||
        scenario === 'degradation'
      ) {
        setVisualMode('pipes_strip');
      } else if (scenario === 'unknown') {
        setVisualMode('wiring_esp32');
      } else if (scenario === 'normal') {
        setVisualMode('all');
      }
    },
    [],
  );

  const startSimulation = useCallback(() => {
    setState((prev) => startSimulationState(prev));
  }, []);

  const pauseSimulation = useCallback(() => {
    setState((prev) => pauseSimulationState(prev));
  }, []);

  const togglePause = useCallback(() => {
    setState((prev) =>
      prev.isPaused || !prev.isRunning
        ? startSimulationState(prev)
        : pauseSimulationState(prev),
    );
  }, []);

  const stopScenario = useCallback(() => {
    setState((prev) => stopSimulationState(prev));
  }, []);

  const resetSimulation = useCallback(() => {
    setState((prev) => applyScenario(prev, 'normal'));
    setVisualMode('all');
    setWallMode('cutaway');
    setFloorFilter('all');
    setSelectedObject(null);
  }, []);

  const toggleValve = useCallback((pipeId: string) => {
    setState((prev) => toggleValveState(prev, pipeId));
  }, []);

  const setLeakRate = useCallback((rate: number) => {
    setState((prev) => {
      if (prev.scenario === 'leak' || prev.scenario === 'multi_event') {
        return applyScenario(prev, prev.scenario, { leakRateLpm: rate });
      }
      return { ...prev, leakRateLpm: rate };
    });
  }, []);

  const setDurationMinutes = useCallback((mins: number) => {
    setState((prev) => {
      if (prev.scenario === 'leak' || prev.scenario === 'multi_event') {
        return applyScenario(prev, prev.scenario, { durationMinutes: mins });
      }
      return { ...prev, scenarioDurationMinutes: mins };
    });
  }, []);

  const setPumpPower = useCallback((pct: number) => {
    setState((prev) => setPumpPowerState(prev, pct));
  }, []);

  const toggleAutoShutoff = useCallback(() => {
    setState((prev) => toggleAutoShutoffState(prev));
  }, []);

  const runDiagnostics = useCallback(() => {
    setState((prev) => runDiagnosticCheck(prev));
  }, []);

  const setIotStatus = useCallback((status: IotConnectionStatus) => {
    setState((prev) => setIotStatusAndSync(prev, status));
  }, []);

  const setEsp32Connectivity = useCallback((status: Esp32ConnectivityState) => {
    setState((prev) => setEsp32ConnectivityState(prev, status));
  }, []);

  const toggleAutoMonitor = useCallback(() => {
    setState((prev) => toggleEsp32AutoMonitor(prev));
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setState((prev) => dismissNotificationState(prev, id));
  }, []);

  const clearNotifications = useCallback(() => {
    setState((prev) => clearNotificationsState(prev));
  }, []);

  const acknowledgeAlert = useCallback((alertId: string) => {
    setState((prev) => acknowledgeAlertState(prev, alertId));
  }, []);

  const value: SimulationContextValue = {
    state,
    facility,
    themeId,
    setThemeId,
    deviceMode,
    setDeviceMode,
    phoneTab,
    setPhoneTab,
    workspaceView,
    setWorkspaceView,
    visualMode,
    setVisualMode,
    wallMode,
    setWallMode,
    floorFilter,
    setFloorFilter,
    cameraPreset,
    cameraTriggerId,
    triggerCameraPreset,
    focusTriggerId,
    selectedObject,
    selectTwinObject,
    simplified3D,
    setSimplified3D,
    reducedMotion,
    selectFacility,
    setActiveZone,
    triggerScenario,
    startSimulation,
    pauseSimulation,
    togglePause,
    stopScenario,
    resetSimulation,
    toggleValve,
    setLeakRate,
    setDurationMinutes,
    setPumpPower,
    toggleAutoShutoff,
    runDiagnostics,
    setIotStatus,
    setEsp32Connectivity,
    toggleAutoMonitor,
    dismissNotification,
    clearNotifications,
    acknowledgeAlert,
  };

  return (
    <SimulationContext.Provider value={value}>
      {children}
    </SimulationContext.Provider>
  );
}

export function useSimulation(): SimulationContextValue {
  const ctx = useContext(SimulationContext);
  if (!ctx) {
    throw new Error('useSimulation must be used inside SimulationProvider');
  }
  return ctx;
}
