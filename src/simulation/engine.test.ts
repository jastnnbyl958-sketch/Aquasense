import test from 'node:test';
import assert from 'node:assert/strict';
import { FACILITIES } from './facilities';
import {
  acknowledgeAlertState,
  applyScenario,
  calculateWaterLoss,
  clearNotificationsState,
  createInitialSimulationState,
  dismissNotificationState,
  getStripNetworkSummary,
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
} from './engine';

test('all four facilities have distinct layouts, ESP32 coordinates, and connected pipes', () => {
  const ids = ['house', 'school', 'office', 'public'] as const;
  const dims = new Set(ids.map((id) => JSON.stringify(FACILITIES[id].dimensions)));
  assert.equal(dims.size, 4, 'Each facility must have distinct 3D dimensions');

  for (const id of ids) {
    const f = FACILITIES[id];
    assert.ok(f.rooms.length >= 5, `${id} has rooms`);
    assert.ok(f.pipes.length >= 6, `${id} has connected pipes`);
    assert.ok(f.sensors.length >= 4, `${id} has monitored branch + main sensors`);
    assert.ok(f.esp32Position, `${id} has wall-mounted ESP32 node position`);
    assert.ok(f.pressureSensorPosition, `${id} has inline pressure sensor`);
    assert.ok(f.flowSensorPosition, `${id} has inline flow sensor`);
    assert.ok(
      f.pipes.some((p) => p.type !== 'secondary_branch' && p.hasSensingStrip),
      `${id} extends strip coverage across main supply / risers`,
    );
    assert.ok(
      f.pipes.some((p) => !p.hasSensingStrip),
      `${id} keeps optional intentionally unmonitored street inlet stub`,
    );
    for (const sensor of f.sensors) {
      const pipe = f.pipes.find((p) => p.id === sensor.pipeId);
      assert.ok(pipe, `Sensor ${sensor.id} links to valid pipe ${sensor.pipeId}`);
    }
  }
});

test('water loss formula computes Leak Flow Rate * Duration accurately', () => {
  assert.equal(calculateWaterLoss(2, 10), 20);
  assert.equal(calculateWaterLoss(3.5, 4), 14);
  assert.equal(calculateWaterLoss(0, 10), 0);
});

test('leak scenario updates sensor, pipe, water loss, notification, and AI classification consistently', () => {
  const base = createInitialSimulationState('house');
  assert.equal(base.aiDiagnosis.classification, 'NORMAL');
  assert.equal(base.alerts.length, 0);

  const leaking = applyScenario(base, 'leak', {
    zoneId: 'B-02',
    leakRateLpm: 2.5,
    durationMinutes: 4,
  });

  assert.equal(leaking.sensors['S-B02'].status, 'LEAK_DETECTED');
  assert.equal(leaking.sensors['S-B02'].waterDetected, true);
  assert.equal(leaking.pipes['p-house-zone-b'].isLeaking, true);
  assert.equal(leaking.estimatedWaterLossLiters, 10);
  assert.equal(leaking.aiDiagnosis.classification, 'LEAK');
  assert.ok(leaking.alerts.some((a) => a.category === 'Leak detected' && a.zoneId === 'B-02'));
  assert.ok(leaking.notifications.some((n) => n.title === 'Leak Detected' && !n.dismissed));
  assert.ok(leaking.systemFlowLpm > base.systemFlowLpm);
  assert.ok(leaking.systemPressureBar < base.systemPressureBar);

  const stepped = stepSimulation(leaking, 60);
  assert.equal(stepped.scenarioDurationMinutes, 5);
  assert.equal(stepped.estimatedWaterLossLiters, 12.5);
});

test('sensor disconnection marks OPEN_CIRCUIT and never classifies zone as NORMAL', () => {
  const base = createInitialSimulationState('school');
  const disconnected = applyScenario(base, 'disconnection', { zoneId: 'C-03' });

  assert.equal(disconnected.sensors['S-C03'].status, 'OPEN_CIRCUIT');
  assert.equal(disconnected.sensors['S-C03'].continuityOk, false);
  assert.equal(disconnected.sensors['S-C03'].zoneMonitoringState, 'Unmonitored');
  assert.equal(disconnected.aiDiagnosis.classification, 'SENSOR FAULT');
  assert.notEqual(disconnected.aiDiagnosis.classification, 'NORMAL');
  assert.ok(disconnected.notifications.some((n) => n.title === 'Open Circuit'));
});

test('sensor degradation retains continuity while reducing reference diagnostic response', () => {
  const base = createInitialSimulationState('office');
  const degraded = applyScenario(base, 'degradation', { zoneId: 'A-01' });

  assert.equal(degraded.sensors['S-A01'].status, 'DEGRADED');
  assert.equal(degraded.sensors['S-A01'].continuityOk, true);
  assert.ok(degraded.sensors['S-A01'].referenceResponsePct < 70);
  assert.equal(degraded.aiDiagnosis.classification, 'DEGRADED');
});

test('unknown condition and disconnected IoT never assume NORMAL operation', () => {
  const base = createInitialSimulationState('public');
  const unk = applyScenario(base, 'unknown', { zoneId: 'D-04' });
  assert.equal(unk.sensors['S-D04'].status, 'UNKNOWN');
  assert.equal(unk.aiDiagnosis.classification, 'UNKNOWN');

  const iotDown = setIotStatusAndSync(base, 'disconnected');
  assert.equal(iotDown.aiDiagnosis.classification, 'UNKNOWN');
});

test('ESP32 connectivity monitor emits Low Signal and Hardware Failure alerts cleanly', () => {
  const base = createInitialSimulationState('house');
  assert.equal(base.esp32.connectivity, 'optimal');
  assert.ok(base.esp32.rssiDbm > -70);

  const lowSig = setEsp32ConnectivityState(base, 'low_signal');
  assert.equal(lowSig.esp32.connectivity, 'low_signal');
  assert.ok(lowSig.esp32.rssiDbm <= -80);
  assert.ok(lowSig.esp32.packetLossPct >= 15);
  assert.equal(lowSig.iotStatus, 'delayed');
  assert.equal(lowSig.notifications[0]?.title, 'Low Signal');
  assert.equal(lowSig.notifications[0]?.severity, 'warning');
  assert.ok(lowSig.alerts.some((a) => a.category === 'Communication failure'));

  const hwFail = setEsp32ConnectivityState(lowSig, 'hardware_failure');
  assert.equal(hwFail.esp32.connectivity, 'hardware_failure');
  assert.equal(hwFail.esp32.voltageV, 0);
  assert.equal(hwFail.esp32.packetLossPct, 100);
  assert.equal(hwFail.iotStatus, 'disconnected');
  assert.equal(hwFail.aiDiagnosis.classification, 'UNKNOWN');
  assert.equal(hwFail.notifications[0]?.title, 'Hardware Failure');
  assert.equal(hwFail.notifications[0]?.severity, 'critical');

  const dismissed = dismissNotificationState(hwFail, hwFail.notifications[0].id);
  assert.equal(dismissed.notifications[0].dismissed, true);

  // If autoMonitor is active and node remains failed, stepSimulation re-surfaces alert if cleared/dismissed
  const steppedFail = stepSimulation(dismissed, 2);
  assert.ok(steppedFail.notifications.some((n) => !n.dismissed && n.title === 'Hardware Failure'));

  const restored = setEsp32ConnectivityState(steppedFail, 'optimal');
  assert.equal(restored.esp32.connectivity, 'optimal');
  assert.equal(restored.notifications[0]?.title, 'Signal Restored');
  assert.equal(restored.aiDiagnosis.classification, 'NORMAL');

  const toggledMonitor = toggleEsp32AutoMonitor(restored);
  assert.equal(toggledMonitor.esp32.autoMonitor, false);
  const cleared = clearNotificationsState(toggledMonitor);
  assert.equal(cleared.notifications.length, 0);
});

test('multi-event scenario distinguishes leak, disconnection, and pressure anomaly simultaneously', () => {
  const base = createInitialSimulationState('house');
  const multi = applyScenario(base, 'multi_event', {
    multiEvent: {
      leakZoneId: 'B-02',
      disconnectedZoneId: 'C-03',
      pressureAnomalyActive: true,
    },
  });

  assert.equal(multi.sensors['S-B02'].status, 'LEAK_DETECTED');
  assert.equal(multi.sensors['S-C03'].status, 'OPEN_CIRCUIT');
  assert.ok(multi.alerts.length >= 3);
  assert.ok(multi.aiDiagnosis.secondaryFlags.length >= 3);
});

test('reset to normal and diagnostic test work cleanly', () => {
  const base = createInitialSimulationState('house');
  const leaking = applyScenario(base, 'leak', { zoneId: 'A-01' });
  const diag = runDiagnosticCheck(leaking);
  assert.ok(diag.history.some((h) => h.type === 'Diagnostic Test'));

  const reset = applyScenario(diag, 'normal');
  assert.equal(reset.scenario, 'normal');
  assert.equal(reset.aiDiagnosis.classification, 'NORMAL');
  assert.equal(reset.estimatedWaterLossLiters, 0);
  assert.equal(reset.alerts.filter((a) => a.status === 'Active').length, 0);
});

test('start, pause, stop, and step keep KPIs, pipes, and telemetry charts synchronized', () => {
  const base = createInitialSimulationState('house');
  const leaking = applyScenario(base, 'leak', {
    zoneId: 'B-02',
    leakRateLpm: 3.0,
    durationMinutes: 2,
  });

  const paused = pauseSimulationState(leaking);
  assert.equal(paused.isRunning, true);
  assert.equal(paused.isPaused, true);
  assert.ok(paused.history.some((h) => h.type === 'Simulation Paused'));

  const afterPauseStep = stepSimulation(paused, 30);
  assert.equal(afterPauseStep.elapsedSeconds, paused.elapsedSeconds);
  assert.equal(afterPauseStep.estimatedWaterLossLiters, paused.estimatedWaterLossLiters);

  const resumed = startSimulationState(paused);
  assert.equal(resumed.isRunning, true);
  assert.equal(resumed.isPaused, false);
  const stepped = stepSimulation(resumed, 60);
  const latestPoint = stepped.telemetrySeries[stepped.telemetrySeries.length - 1];
  assert.equal(latestPoint.pressureBar, stepped.systemPressureBar);
  assert.equal(latestPoint.flowLpm, stepped.systemFlowLpm);
  assert.equal(latestPoint.tankLevelPct, stepped.tankLevelPct);
  assert.equal(latestPoint.waterLossLiters, stepped.estimatedWaterLossLiters);
  assert.ok(stepped.tankLevelPct < resumed.tankLevelPct, 'Tank drains proportionally during active leak');

  const stopped = stopSimulationState(stepped);
  assert.equal(stopped.isRunning, false);
  assert.equal(stopped.pumpRunning, false);
  assert.equal(stopped.systemFlowLpm, 0);
  assert.equal(stopped.pipes['p-house-zone-b'].flowLpm, 0);
  assert.ok(stopped.history.some((h) => h.type === 'Simulation Stopped'));

  const restarted = startSimulationState(stopped);
  assert.equal(restarted.isRunning, true);
  assert.equal(restarted.pumpRunning, true);
  assert.ok(restarted.systemFlowLpm > 0);
  assert.equal(restarted.pipes['p-house-zone-b'].isLeaking, true);
});

test('toggling isolation valve stops branch flow and halts water loss accumulation', () => {
  const base = createInitialSimulationState('house');
  const leaking = applyScenario(base, 'leak', {
    zoneId: 'B-02',
    leakRateLpm: 2.5,
    durationMinutes: 2,
  });

  const closed = toggleValveState(leaking, 'p-house-zone-b');
  assert.equal(closed.pipes['p-house-zone-b'].valveOpen, false);
  assert.equal(closed.pipes['p-house-zone-b'].flowLpm, 0);
  assert.ok(closed.systemFlowLpm < leaking.systemFlowLpm);
  assert.ok(closed.history.some((h) => h.type === 'Valve Toggled'));

  const steppedClosed = stepSimulation(closed, 60);
  assert.equal(
    steppedClosed.estimatedWaterLossLiters,
    closed.estimatedWaterLossLiters,
    'Closed valve prevents further leak loss',
  );
});

test('pressure anomaly flags main trunk pipes and alert acknowledgement syncs chart count', () => {
  const base = createInitialSimulationState('office');
  const mainPipeId = FACILITIES.office.pipes.find((p) => p.zoneId === 'MAIN')!.id;
  const anomaly = applyScenario(base, 'pressure_anomaly', { zoneId: 'A-01' });
  assert.equal(anomaly.aiDiagnosis.classification, 'PRESSURE ANOMALY');
  assert.equal(anomaly.pipes[mainPipeId].monitoringStatus, 'PressureAnomaly');
  assert.ok(anomaly.alerts.length >= 1);

  const acked = acknowledgeAlertState(anomaly, anomaly.alerts[0].id);
  const tail = acked.telemetrySeries[acked.telemetrySeries.length - 1];
  assert.equal(
    tail.activeAlerts,
    acked.alerts.filter((a) => a.status === 'Active').length,
  );
});

test('pump drive override scales pressure and flow and auto-shutoff isolates leaking branch', () => {
  const base = createInitialSimulationState('house');
  const boosted = setPumpPowerState(base, 130);
  assert.equal(boosted.pumpPowerPct, 130);
  assert.ok(boosted.systemPressureBar > base.systemPressureBar);
  assert.ok(boosted.systemFlowLpm > base.systemFlowLpm);

  const armed = toggleAutoShutoffState(boosted);
  assert.equal(armed.autoShutoffEnabled, true);

  const leak = applyScenario(armed, 'leak', { zoneId: 'B-02', leakRateLpm: 3.0 });
  assert.equal(leak.pipes['p-house-zone-b'].isLeaking, true);
  assert.equal(leak.pipes['p-house-zone-b'].valveOpen, true);

  const stepped = stepSimulation(leak, 2);
  assert.equal(stepped.pipes['p-house-zone-b'].valveOpen, false, 'Auto-shutoff closes leaking valve');
  assert.equal(stepped.pipes['p-house-zone-b'].flowLpm, 0);
  assert.ok(stepped.notifications.some((n) => n.title === 'Auto-Shutoff'));
  assert.ok(stepped.history.some((h) => h.type === 'Auto-Shutoff Triggered'));
});

test('strip_damage triggers SENSOR FAULT, marks zone Unmonitored, and updates strip summary', () => {
  const base = createInitialSimulationState('office');
  const summaryNormal = getStripNetworkSummary(base);
  assert.ok(summaryNormal.totalSimulatedLengthMeters > 20);
  assert.equal(summaryNormal.totalMonitoredZones, 5);
  assert.equal(summaryNormal.healthyCount, 5);
  assert.equal(summaryNormal.faultCount, 0);

  const damaged = applyScenario(base, 'strip_damage', { zoneId: 'B-02' });
  const summaryFault = getStripNetworkSummary(damaged);
  assert.equal(summaryFault.faultCount, 1);
  assert.equal(summaryFault.healthyCount, 4);
  const zoneB = summaryFault.strips.find((s) => s.zoneId === 'B-02')!;
  assert.equal(zoneB.displayStatus, 'SENSOR FAULT');
  assert.equal(zoneB.healthPathState, 'OPEN FAULT');
  assert.equal(zoneB.monitoringState, 'Unmonitored');

  const mainLeak = applyScenario(base, 'leak', {
    zoneId: 'MAIN',
    leakRateLpm: 3.0,
    durationMinutes: 2,
  });
  const summaryLeak = getStripNetworkSummary(mainLeak);
  assert.equal(summaryLeak.leakCount, 1);
  assert.equal(mainLeak.estimatedWaterLossLiters, 6);
});

