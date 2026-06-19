/**
 * DropSafe — Firebase realtime service
 */
const FirebaseService = (() => {
  const CONFIG = {
    apiKey: 'AIzaSyAohhXIgzrTNuHcXXhWeYbNlrQXC3OzD8o',
    authDomain: 'dropsafe-f2e96.firebaseapp.com',
    databaseURL: 'https://dropsafe-f2e96-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'dropsafe-f2e96',
    storageBucket: 'dropsafe-f2e96.firebasestorage.app',
    messagingSenderId: '378582447973',
    appId: '1:378582447973:web:e10727ce84b08de1ec938c'
  };

  const DB_ROOT = 'dropsafe';
  const THRESHOLDS = {
    WARNING_ETA_MINS: 45,
    CRITICAL_ETA_MINS: 15,
    MIN_FLOW_MLDHR: 2,
    WARNING_PCT: 0.30,
    OFFLINE_MINS: 5
  };

  let patients = [];
  let deviceState = {};
  let listeners = [];
  let connected = false;
  let demoMode = false;
  let demoInterval = null;

  function on(event, fn) {
    listeners.push({ event, fn });
  }

  function emit(event, data) {
    listeners.filter(l => l.event === event).forEach(l => l.fn(data));
  }

  function statusColor(s) {
    return s === 'critical' ? 'var(--red)' : s === 'warning' ? 'var(--amber)' : 'var(--sky)';
  }

  function etaLabel(mins) {
    if (!isFinite(mins) || mins > 9000) return '—';
    if (mins < 60) return mins + 'm';
    return Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm';
  }

  function signalLabel(rssi) {
    if (rssi == null) return 'N/A';
    if (rssi > -60) return 'Strong';
    if (rssi > -75) return 'Moderate';
    return 'Weak';
  }

  function processReading(deviceId, rawData, meta) {
    if (!meta) return;

    const newWeight = parseFloat(rawData.weight);
    const newTimestamp = rawData.timestamp ? parseInt(rawData.timestamp) : Date.now();
    if (isNaN(newWeight)) return;

    if (!deviceState[deviceId]) {
      deviceState[deviceId] = { prevWeight: null, prevTimestamp: null, flowHistory: [], prevStatus: 'normal', offlineTimer: null };
    }
    const ds = deviceState[deviceId];

    if (ds.offlineTimer) clearTimeout(ds.offlineTimer);
    ds.offlineTimer = setTimeout(() => emit('offline', { deviceId, meta }), THRESHOLDS.OFFLINE_MINS * 60000);

    const mlLeft = Math.max(0, Math.round(newWeight - (meta.tarePlusHook || 0)));
    let flowRate = 0;
    const hadPrev = ds.prevWeight != null && ds.prevTimestamp != null;

    if (hadPrev) {
      const drop = ds.prevWeight - newWeight;
      const hrs = (newTimestamp - ds.prevTimestamp) / 3600000;
      if (hrs > 0) flowRate = Math.max(0, Math.round(drop / hrs));
    }

    ds.prevWeight = newWeight;
    ds.prevTimestamp = newTimestamp;
    ds.flowHistory.push(flowRate);
    if (ds.flowHistory.length > 16) ds.flowHistory.shift();

    const chartHistory = ds.flowHistory.length < 2 ? [0, ...ds.flowHistory] : ds.flowHistory;
    const eta = flowRate > THRESHOLDS.MIN_FLOW_MLDHR ? Math.round((mlLeft / flowRate) * 60) : (mlLeft < 5 ? 0 : 9999);

    let status = 'normal';
    const pctRemaining = mlLeft / meta.prescribed;
    if (mlLeft < 5 || (hadPrev && flowRate < THRESHOLDS.MIN_FLOW_MLDHR) || eta <= THRESHOLDS.CRITICAL_ETA_MINS) {
      status = 'critical';
    } else if (eta <= THRESHOLDS.WARNING_ETA_MINS || pctRemaining < THRESHOLDS.WARNING_PCT) {
      status = 'warning';
    }

    if (ds.prevStatus !== status && status !== 'normal') {
      emit('statusChange', { deviceId, meta, status, prevStatus: ds.prevStatus, mlLeft, eta });
    }
    ds.prevStatus = status;

    const existing = patients.find(p => p.id === meta.id);
    const alertHistory = existing ? [...existing.alerts] : [];
    if (status === 'critical' && (!alertHistory.length || !alertHistory[alertHistory.length - 1].includes('critically'))) {
      alertHistory.push(`Bag critically low — ${mlLeft} mL remaining`);
    }

    const patientObj = {
      id: meta.id,
      name: meta.name,
      age: meta.age,
      bed: meta.bed,
      bedId: meta.bedId,
      ward: meta.ward,
      admitted: meta.admitted,
      fluid: meta.fluid,
      prescribed: meta.prescribed,
      notes: existing ? existing.notes : meta.notes,
      mlLeft,
      flowRate,
      eta,
      status,
      history: chartHistory,
      alerts: alertHistory,
      lastSeen: newTimestamp,
      device: {
        id: deviceId,
        battery: rawData.battery != null ? rawData.battery + '%' : 'N/A',
        signal: signalLabel(rawData.rssi),
        firmware: rawData.firmware || 'v2.1.4'
      }
    };

    const idx = patients.findIndex(p => p.id === meta.id);
    if (idx >= 0) patients[idx] = patientObj;
    else patients.push(patientObj);

    emit('update', { patients: [...patients], syncTime: Date.now() });
  }

  function startDemo(deviceMap) {
    if (demoInterval) clearInterval(demoInterval);
    demoMode = true;
    patients = [];
    deviceState = {};
    emit('connected', { connected: true, demo: true });

    const entries = Object.entries(deviceMap);
    if (!entries.length) {
      emit('update', { patients: [], syncTime: Date.now() });
      return;
    }

    const weights = [48, 182, 520, 195, 720, 390];
    entries.forEach(([deviceId, meta], i) => {
      processReading(deviceId, { weight: weights[i % weights.length], timestamp: Date.now() - 30000, battery: 85, rssi: -55 }, meta);
    });

    setTimeout(() => {
      entries.forEach(([deviceId, meta], i) => {
        const w = weights[i % weights.length];
        processReading(deviceId, { weight: w - 0.3, timestamp: Date.now(), battery: 84, rssi: -54 }, meta);
      });
    }, 600);

    demoInterval = setInterval(() => {
      if (!demoMode) return;
      [...patients].forEach(p => {
        const meta = deviceMap[p.device.id];
        if (!meta) return;
        const newMl = Math.max(0, p.mlLeft - Math.max(p.flowRate, 30) / 120);
        processReading(p.device.id, {
          weight: newMl + (meta.tarePlusHook || 0),
          timestamp: Date.now(),
          battery: 80 + Math.floor(Math.random() * 15),
          rssi: -50 - Math.floor(Math.random() * 20)
        }, meta);
      });
    }, 4000);
  }

  function init() {
    const deviceMap = DropSafeStore.getDeviceMap();

    /* Boot demo immediately so UI is never empty */
    startDemo(deviceMap);

    if (typeof firebase === 'undefined') return;

    try {
      if (!firebase.apps.length) firebase.initializeApp(CONFIG);
      const db = firebase.database();

      db.ref('.info/connected').on('value', snap => {
        connected = snap.val();
        emit('connected', { connected, demo: demoMode });
      });

      attachListeners(db);
    } catch (e) {
      console.warn('[DropSafe] Firebase unavailable, demo mode active', e);
    }
  }

  function attachListeners(db) {
    const deviceMap = DropSafeStore.getDeviceMap();
    const ids = Object.keys(deviceMap);

    if (!ids.length) {
      startDemo(deviceMap);
      return;
    }

    ids.forEach(deviceId => {
      const path = `${DB_ROOT}/${deviceId}`;
      db.ref(path).on('value', snap => {
        const data = snap.val();
        if (!data || data.weight === undefined) return;
        if (demoMode) {
          demoMode = false;
          if (demoInterval) clearInterval(demoInterval);
        }
        processReading(deviceId, data, deviceMap[deviceId]);
      }, err => {
        console.error('[DropSafe] listener error', path, err);
      });
    });
  }

  function refreshListeners() {
    patients = [];
    deviceState = {};
    if (demoMode) {
      if (demoInterval) clearInterval(demoInterval);
      startDemo(DropSafeStore.getDeviceMap());
      return;
    }
    if (typeof firebase !== 'undefined' && firebase.apps.length) {
      attachListeners(firebase.database());
    }
  }

  function getPatients() { return patients; }

  return { init, refreshListeners, getPatients, on, etaLabel, statusColor };
})();
