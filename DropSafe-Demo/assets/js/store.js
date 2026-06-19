/**
 * DropSafe — Client-side data store (localStorage)
 */
const DropSafeStore = (() => {
  const KEY = 'dropsafe_v2';

  const defaults = {
    nurses: [
      { id: 'N-001', name: 'Sr. Rekha Nair', role: 'Head Nurse', ward: 'Surgical B', avatar: 'RN', status: 'active', maxBeds: 6 },
      { id: 'N-002', name: 'Anita Rao', role: 'Staff Nurse', ward: 'Surgical B', avatar: 'AR', status: 'active', maxBeds: 5 },
      { id: 'N-003', name: 'Priya Menon', role: 'Staff Nurse', ward: 'Surgical B', avatar: 'PM', status: 'active', maxBeds: 5 },
      { id: 'N-004', name: 'Deepa Iyer', role: 'Staff Nurse', ward: 'Surgical B', avatar: 'DI', status: 'active', maxBeds: 5 },
      { id: 'N-005', name: 'Admin User', role: 'Administrator', ward: 'All Wards', avatar: 'AU', status: 'active', maxBeds: 0 }
    ],
    beds: [
      { id: 'B-201', label: 'Bay 2 · Bed 1', ward: 'Surgical B' },
      { id: 'B-202', label: 'Bay 2 · Bed 2', ward: 'Surgical B' },
      { id: 'B-301', label: 'Bay 3 · Bed 1', ward: 'Surgical B' },
      { id: 'B-302', label: 'Bay 3 · Bed 2', ward: 'Surgical B' },
      { id: 'B-401', label: 'Bay 4 · Bed 1', ward: 'Surgical B' },
      { id: 'B-402', label: 'Bay 4 · Bed 2', ward: 'Surgical B' }
    ],
    devices: [
      { id: 'node1', bedId: 'B-201', patientId: 'P-2401', patientName: 'Arun Sharma', age: 58, fluid: '0.9% Normal Saline', prescribed: 500, tarePlusHook: 0, notes: '', addedAt: Date.now() - 86400000 * 2 },
      { id: 'DS-007', bedId: 'B-202', patientId: 'P-2402', patientName: 'Sunita Patil', age: 43, fluid: 'Dextrose 5% in Water', prescribed: 1000, tarePlusHook: 0, notes: '', addedAt: Date.now() - 86400000 },
      { id: 'DS-003', bedId: 'B-301', patientId: 'P-2403', patientName: 'Ravi Kulkarni', age: 67, fluid: "Lactated Ringer's", prescribed: 750, tarePlusHook: 0, notes: 'Post-op day 4.', addedAt: Date.now() - 86400000 * 4 },
      { id: 'DS-019', bedId: 'B-302', patientId: 'P-2404', patientName: 'Meera Joshi', age: 29, fluid: '0.9% Normal Saline', prescribed: 500, tarePlusHook: 0, notes: 'New admission.', addedAt: Date.now() - 21600000 },
      { id: 'DS-011', bedId: 'B-401', patientId: 'P-2405', patientName: 'Vikram Desai', age: 51, fluid: 'Dextrose 10%', prescribed: 1000, tarePlusHook: 0, notes: '', addedAt: Date.now() - 86400000 * 3 },
      { id: 'DS-022', bedId: 'B-402', patientId: 'P-2406', patientName: 'Priya Reddy', age: 35, fluid: '0.45% Normal Saline', prescribed: 500, tarePlusHook: 0, notes: '', addedAt: Date.now() - 86400000 }
    ],
    assignments: [
      { nurseId: 'N-001', bedIds: ['B-201', 'B-202', 'B-301', 'B-302', 'B-401'], delegated: false },
      { nurseId: 'N-002', bedIds: ['B-402'], delegated: false },
      { nurseId: 'N-003', bedIds: [], delegated: false },
      { nurseId: 'N-004', bedIds: [], delegated: false }
    ],
    transfers: [],
    activityLog: [],
    currentUser: { nurseId: 'N-001', role: 'nurse' },
    profiles: {
      'N-001': { name: 'Sr. Rekha Nair', age: 44, employeeId: 'N-001', emergency: '', photo: '', address: '', contactVerified: false, notificationPrefs: { email: true, sms: false, portal: true }, security: { twoFA: false }, privacy: { hipaaConsent: true }, linkedAccounts: [], billing: {} }
    },
    settings: { ward: 'Surgical Ward B', hospital: 'Apollo Hospital, Pune' }
  };

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return structuredClone(defaults);
      return { ...structuredClone(defaults), ...JSON.parse(raw) };
    } catch {
      return structuredClone(defaults);
    }
  }

  let state = load();

  function save() {
    localStorage.setItem(KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent('dropsafe:update', { detail: state }));
  }

  function get() { return state; }

  function log(action, detail) {
    state.activityLog.unshift({
      id: 'LOG-' + Date.now(),
      action,
      detail,
      time: Date.now(),
      user: state.currentUser.nurseId
    });
    if (state.activityLog.length > 100) state.activityLog.pop();
    save();
  }

  /* ── Devices ── */
  function getDevices() { return state.devices; }

  function getDeviceMap() {
    const map = {};
    state.devices.forEach(d => {
      const bed = state.beds.find(b => b.id === d.bedId);
      map[d.id] = {
        id: d.patientId,
        name: d.patientName,
        age: d.age,
        bed: bed ? bed.label : d.bedId,
        ward: bed ? bed.ward : 'Surgical B',
        admitted: timeSince(d.addedAt),
        fluid: d.fluid,
        prescribed: d.prescribed,
        tarePlusHook: d.tarePlusHook || 0,
        notes: d.notes || '',
        bedId: d.bedId,
        deviceDbId: d.id
      };
    });
    return map;
  }

  function addDevice(device) {
    if (state.devices.some(d => d.id === device.id)) throw new Error('Device ID already exists');
    const bedTaken = state.devices.some(d => d.bedId === device.bedId);
    if (bedTaken) throw new Error('This bed already has a device assigned');
    state.devices.push({ ...device, addedAt: Date.now() });
    log('device_added', `Device ${device.id} added to bed ${device.bedId}`);
    save();
  }

  function removeDevice(deviceId) {
    state.devices = state.devices.filter(d => d.id !== deviceId);
    log('device_removed', `Device ${deviceId} removed`);
    save();
  }

  function updateDevice(deviceId, updates) {
    const idx = state.devices.findIndex(d => d.id === deviceId);
    if (idx < 0) throw new Error('Device not found');
    state.devices[idx] = { ...state.devices[idx], ...updates };
    log('device_updated', `Device ${deviceId} updated`);
    save();
  }

  /* ── Nurses & Authority ── */
  function getNurses() { return state.nurses; }

  function getAssignments() { return state.assignments; }

  function getBedsForNurse(nurseId) {
    const a = state.assignments.find(x => x.nurseId === nurseId);
    return a ? a.bedIds : [];
  }

  function assignBedToNurse(nurseId, bedId) {
    let assignment = state.assignments.find(a => a.nurseId === nurseId);
    if (!assignment) {
      assignment = { nurseId, bedIds: [], delegated: false };
      state.assignments.push(assignment);
    }
    state.assignments.forEach(a => {
      a.bedIds = a.bedIds.filter(b => b !== bedId);
    });
    assignment.bedIds.push(bedId);
    const nurse = state.nurses.find(n => n.id === nurseId);
    const bed = state.beds.find(b => b.id === bedId);
    log('bed_assigned', `${bed?.label || bedId} assigned to ${nurse?.name || nurseId}`);
    save();
  }

  function unassignBed(nurseId, bedId) {
    const a = state.assignments.find(x => x.nurseId === nurseId);
    if (a) a.bedIds = a.bedIds.filter(b => b !== bedId);
    log('bed_unassigned', `Bed ${bedId} unassigned from nurse ${nurseId}`);
    save();
  }

  function transferAuthority(fromNurseId, toNurseId, bedIds, reason) {
    const from = state.nurses.find(n => n.id === fromNurseId);
    const to = state.nurses.find(n => n.id === toNurseId);
    if (!from || !to) throw new Error('Invalid nurse selection');

    const fromAssign = state.assignments.find(a => a.nurseId === fromNurseId);
    let toAssign = state.assignments.find(a => a.nurseId === toNurseId);
    if (!toAssign) {
      toAssign = { nurseId: toNurseId, bedIds: [], delegated: false };
      state.assignments.push(toAssign);
    }

    bedIds.forEach(bedId => {
      if (fromAssign) fromAssign.bedIds = fromAssign.bedIds.filter(b => b !== bedId);
      if (!toAssign.bedIds.includes(bedId)) toAssign.bedIds.push(bedId);
    });

    const transfer = {
      id: 'TR-' + Date.now(),
      fromNurseId,
      toNurseId,
      bedIds: [...bedIds],
      reason,
      time: Date.now(),
      status: 'active'
    };
    state.transfers.unshift(transfer);
    if (fromAssign) fromAssign.delegated = true;

    log('authority_transfer', `${from.name} → ${to.name}: ${bedIds.length} bed(s). Reason: ${reason}`);
    save();
    return transfer;
  }

  function revokeTransfer(transferId) {
    const t = state.transfers.find(x => x.id === transferId);
    if (!t || t.status !== 'active') return;
    t.status = 'revoked';
    t.revokedAt = Date.now();
    const toAssign = state.assignments.find(a => a.nurseId === t.toNurseId);
    const fromAssign = state.assignments.find(a => a.nurseId === t.fromNurseId);
    t.bedIds.forEach(bedId => {
      if (toAssign) toAssign.bedIds = toAssign.bedIds.filter(b => b !== bedId);
      if (fromAssign && !fromAssign.bedIds.includes(bedId)) fromAssign.bedIds.push(bedId);
    });
    if (fromAssign) fromAssign.delegated = false;
    log('transfer_revoked', `Transfer ${transferId} revoked`);
    save();
  }

  function getTransfers() { return state.transfers; }

  function getAvailableBeds() {
    const used = new Set(state.devices.map(d => d.bedId));
    return state.beds.filter(b => !used.has(b.id));
  }

  function setCurrentUser(nurseId, role) {
    state.currentUser = { nurseId, role: role || 'nurse' };
    save();
  }

  function timeSince(ts) {
    const mins = Math.floor((Date.now() - ts) / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)} day${Math.floor(hrs / 24) > 1 ? 's' : ''} ago`;
  }

  function resetDemo() {
    state = structuredClone(defaults);
    save();
  }

  /* ── Profiles ── */
  function getProfile(nurseId) {
    if (!nurseId) nurseId = state.currentUser?.nurseId;
    state.profiles = state.profiles || {};
    return state.profiles[nurseId] || { name: '', age: '', employeeId: nurseId || '', emergency: '', photo: '', address: '', notificationPrefs: { email: true, sms: false, portal: true }, security: {}, privacy: {}, linkedAccounts: [], billing: {} };
  }

  function updateProfile(nurseId, updates) {
    if (!nurseId) nurseId = state.currentUser?.nurseId;
    state.profiles = state.profiles || {};
    state.profiles[nurseId] = { ...(state.profiles[nurseId] || {}), ...updates };
    log('profile_update', `Profile updated for ${nurseId}`);
    save();
  }

  return {
    get, save, log, getDevices, getDeviceMap, addDevice, removeDevice, updateDevice,
    getNurses, getAssignments, getBedsForNurse, assignBedToNurse, unassignBed,
    transferAuthority, revokeTransfer, getTransfers, getAvailableBeds, setCurrentUser,
    resetDemo, timeSince,
    getProfile, updateProfile
  };
})();
