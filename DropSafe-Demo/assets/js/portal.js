/**
 * DropSafe Portal — SPA Router & Views
 */
const Portal = (() => {
  let currentView = 'dashboard';
  let patients = [];
  let alertFeed = [];
  let activeFilter = 'all';
  let selectedPatientId = null;
  let transferState = { fromNurseId: null, selectedBeds: [] };
  let alarmDisabled = false;
  let notificationOpen = false;
  let profileOpen = false;

  /* ── Utilities ── */
  function $(id) { return document.getElementById(id); }
  function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

  function showToast(type, title, msg) {
    const icons = { critical: '🚨', warning: '⚠️', info: 'ℹ️', success: '✅' };
    const el = document.createElement('div');
    el.className = `toast toast-${type === 'success' ? 'info' : type}`;
    el.innerHTML = `
      <div style="font-size:18px">${icons[type] || 'ℹ️'}</div>
      <div><div class="toast-title">${esc(title)}</div><div class="toast-msg">${esc(msg)}</div></div>
      <button class="toast-dismiss" onclick="this.parentElement.remove()">✕</button>`;
    $('toastContainer').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateX(20px)'; setTimeout(() => el.remove(), 300); }, 4500);
  }

  function sparkline(data, color) {
    const W = 220, H = 44, pad = 3;
    if (!data || data.length < 2) return `<svg viewBox="0 0 ${W} ${H}" class="chart-svg"><text x="50%" y="50%" text-anchor="middle" fill="var(--text-muted)" font-size="10">Waiting…</text></svg>`;
    const max = Math.max(...data) + 5, min = Math.max(0, Math.min(...data) - 5), range = max - min || 1;
    const pts = data.map((v, i) => `${pad + (i / (data.length - 1)) * (W - pad * 2)},${H - pad - ((v - min) / range) * (H - pad * 2)}`);
    const safeCol = color.replace(/[^a-zA-Z0-9-]/g, '_');
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="chart-svg">
      <defs><linearGradient id="sf-${safeCol}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity=".25"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      <path d="M${pad},${H} L${pts.join(' L')} L${W - pad},${H} Z" fill="url(#sf-${safeCol})"/>
      <path d="M${pts.join(' L')}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="${pts[pts.length - 1].split(',')[0]}" cy="${pts[pts.length - 1].split(',')[1]}" r="3" fill="${color}" stroke="white" stroke-width="1.5"/>
    </svg>`;
  }

  function pct(p) { return Math.min(100, Math.max(0, Math.round((p.mlLeft / p.prescribed) * 100))); }
  function statusClass(s) { return s === 'critical' ? 'badge-critical' : s === 'warning' ? 'badge-warning' : 'badge-normal'; }
  function stripeClass(s) { return s === 'critical' ? 'stripe-critical' : s === 'warning' ? 'stripe-warning' : 'stripe-normal'; }
  function fillClass(s) { return s === 'critical' ? 'fill-critical' : s === 'warning' ? 'fill-warning' : 'fill-normal'; }
  function metricClass(s) { return s === 'critical' ? 'metric-critical' : s === 'warning' ? 'metric-warning' : 'metric-normal'; }

  function getInitials(text) {
    if (!text) return 'RN';
    const parts = text.split(/\s+|@|\.|_/).filter(Boolean).slice(0, 2);
    return parts.map(part => part[0]?.toUpperCase() || '').join('') || 'RN';
  }

  function renderNotificationPanel() {
    const panel = $('notifPanel');
    if (!panel) return;
    const activeCount = alertFeed.length;
    panel.innerHTML = `
      <div class="panel-head">
        <div><div class="panel-title">Alarm list</div><small>${activeCount} active alert${activeCount === 1 ? '' : 's'}</small></div>
        <button class="panel-action" onclick="Portal.toggleNotificationPanel()">Close</button>
      </div>
      <button class="panel-action" style="margin-bottom:10px" onclick="Portal.toggleAlarmMute()">${alarmDisabled ? 'Enable alarms' : 'Mute alarms'}</button>
      ${activeCount ? alertFeed.map((a, i) => `
        <div class="notif-row ${a.type}">
          <span><strong>${a.bed}</strong> · ${esc(a.msg)}</span>
          <small>${a.time}</small>
          <button class="panel-action" style="margin-top:8px" onclick="Portal.ackAlert(${i}); Portal.renderNotificationPanel()">Dismiss</button>
        </div>
      `).join('') : '<div class="panel-empty">No active alarms. All monitors are stable.</div>'}`;
  }

  function renderProfileMenu() {
    const panel = $('profileMenu');
    if (!panel) return;
    const user = window.FirebaseAuth?.currentUser() || {};
    const state = DropSafeStore.get();
    const nurseId = state.currentUser?.nurseId;
    const profile = DropSafeStore.getProfile ? DropSafeStore.getProfile(nurseId) : {};
    const email = user.email || 'Signed in user';
    const name = profile.name || user.displayName || email.split('@')[0] || 'DropSafe User';
    const photo = profile.photo || user.photoURL || '';
    panel.innerHTML = `
      <div class="panel-head">
        <div style="display:flex;gap:10px;align-items:center"><div style="width:40px;height:40px">${photo?`<img src="${photo}" style="width:40px;height:40px;border-radius:6px;object-fit:cover"/>`:`<div style="width:40px;height:40px;border-radius:6px;background:linear-gradient(135deg,var(--sky-light),var(--sky));display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700">${getInitials(name)}</div>`}</div><div><div class="panel-title">${esc(name)}</div><small>${esc(email)}</small></div></div>
        <button class="panel-action" onclick="Portal.toggleProfileMenu()">Close</button>
      </div>
      <div class="profile-menu-row">
        <button onclick="Portal.closePanels();Portal.navigate('profile')">View profile</button>
        <button onclick="Portal.closePanels();Portal.navigate('settings')">Settings</button>
        <button onclick="Portal.logout()">Sign out</button>
      </div>`;
  }

  function setProfileAvatar() {
    const avatar = $('profileAvatar');
    if (!avatar) return;
    const user = window.FirebaseAuth?.currentUser();
    const nurseId = DropSafeStore.get().currentUser.nurseId;
    const profile = DropSafeStore.getProfile ? DropSafeStore.getProfile(nurseId) : {};
    if (profile && profile.photo) {
      avatar.innerHTML = `<img src="${profile.photo}" alt="avatar" style="width:28px;height:28px;border-radius:6px;object-fit:cover"/>`;
    } else {
      avatar.textContent = getInitials(profile.name || user?.displayName || user?.email || 'RN');
    }
  }

  function closePanels() {
    notificationOpen = false;
    profileOpen = false;
    $('notifPanel')?.classList.remove('open');
    $('profileMenu')?.classList.remove('open');
  }

  function toggleNotificationPanel() {
    notificationOpen = !notificationOpen;
    profileOpen = false;
    renderNotificationPanel();
    $('notifPanel')?.classList.toggle('open', notificationOpen);
    $('profileMenu')?.classList.remove('open');
    // aria
    document.getElementById('notifPanel')?.setAttribute('aria-hidden', (!notificationOpen).toString());
    document.getElementById('notifBtn')?.setAttribute('aria-expanded', (notificationOpen).toString());
  }

  function toggleProfileMenu() {
    profileOpen = !profileOpen;
    notificationOpen = false;
    setProfileAvatar();
    renderProfileMenu();
    $('profileMenu')?.classList.toggle('open', profileOpen);
    $('notifPanel')?.classList.remove('open');
    // aria
    document.getElementById('profileMenu')?.setAttribute('aria-hidden', (!profileOpen).toString());
    document.getElementById('profileBtn')?.setAttribute('aria-expanded', (profileOpen).toString());
  }

  function toggleAlarmMute() {
    alarmDisabled = !alarmDisabled;
    renderNotificationPanel();
    showToast(alarmDisabled ? 'warning' : 'success', alarmDisabled ? 'Alarms muted' : 'Alarms enabled', alarmDisabled ? 'Critical alarms will remain silent.' : 'Alarms are now audible again.');
  }

  function showProfileInfo() {
    showToast('info', 'Profile', 'User profile details are available in future updates.');
  }

  function showSettings() {
    showToast('info', 'Settings', 'Settings page coming soon.');
  }

  function playAlarmTone() {
    if (alarmDisabled) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(720, ctx.currentTime);
    gain.gain.setValueAtTime(0.01, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.frequency.exponentialRampToValueAtTime(260, ctx.currentTime + 0.5);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.65);
    osc.stop(ctx.currentTime + 0.7);
  }

  function logout() {
    if (!window.FirebaseAuth) {
      return window.location.href = 'index.html';
    }
    window.FirebaseAuth.signOut().then(() => {
      window.location.href = 'index.html';
    }).catch(() => {
      showToast('warning', 'Sign out failed', 'Please try again.');
    });
  }


  /* ── Role state ── */
  function requestedRole() {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('role');
    if (fromUrl === 'admin' || fromUrl === 'nurse') return fromUrl;
    return sessionStorage.getItem('dropsafe_role') || DropSafeStore.get().currentUser?.role || 'nurse';
  }

  function currentRole() {
    return DropSafeStore.get().currentUser?.role || requestedRole();
  }

  function isAdmin() { return currentRole() === 'admin'; }

  function setRole(role) {
    const nurseId = role === 'admin' ? 'N-005' : 'N-001';
    sessionStorage.setItem('dropsafe_role', role);
    DropSafeStore.setCurrentUser(nurseId, role);
    applyRoleChrome();
  }

  function applyRoleChrome() {
    const role = currentRole();
    const admin = role === 'admin';
    document.body.dataset.role = role;
    document.querySelectorAll('[data-admin-only]').forEach(el => { el.style.display = admin ? '' : 'none'; });
    const user = DropSafeStore.get().nurses.find(n => n.id === DropSafeStore.get().currentUser.nurseId);
    const nameEl = document.querySelector('.sb-user-name');
    const roleEl = document.querySelector('.sb-user-role');
    const avatarEl = document.querySelector('.sb-avatar');
    if (nameEl) nameEl.textContent = user?.name || (admin ? 'Admin User' : 'Sr. Rekha Nair');
    if (roleEl) roleEl.textContent = admin ? 'Administrator · All wards' : 'Head Nurse · Surgical B';
    if (avatarEl) avatarEl.textContent = user?.avatar || (admin ? 'AU' : 'RN');
    const adminTab = document.querySelector('[data-view="admin"]');
    if (!admin && currentView === 'admin') navigate('dashboard');
    if (adminTab) adminTab.setAttribute('aria-hidden', admin ? 'false' : 'true');
  }

  function rolePatients() {
    if (isAdmin()) return patients;
    const bedIds = new Set(DropSafeStore.getBedsForNurse(DropSafeStore.get().currentUser.nurseId));
    return patients.filter(p => bedIds.has(p.bedId));
  }

  /* ── Navigation ── */
  function navigate(view) {
    if (!isAdmin() && (view === 'admin' || view === 'devices')) view = 'dashboard';
    currentView = view;
    document.querySelectorAll('.sb-item').forEach(el => el.classList.toggle('active', el.dataset.view === view));
    document.querySelectorAll('.view').forEach(el => el.classList.toggle('active', el.id === `view-${view}`));
    // top tabs highlight and ARIA
    document.querySelectorAll('.nav-tab').forEach(el => {
      const is = el.dataset.view === view;
      el.classList.toggle('active', is);
      el.setAttribute('aria-selected', is ? 'true' : 'false');
    });

    const titles = {
      dashboard: isAdmin() ? ['Admin Command Center', 'All patients, staff, reports'] : ['Nurse Workspace', 'Assigned IV monitoring'],
      devices: ['Device Management', 'Add & configure bed devices'],
      authority: ['Authority Assignment', 'Nurse bed assignments & emergency transfers'],
      admin: ['Admin Dashboard', 'System overview & activity'],
      profile: ['My Profile', 'Personal and contact information'],
      settings: ['Settings', 'Manage alerts, privacy, and access']
    };
    const [title, sub] = titles[view] || ['DropSafe', ''];
    $('headerTitle').textContent = title;
    $('headerSub').textContent = sub;

    const filters = $('dashboardFilters');
    if (filters) filters.style.display = view === 'dashboard' ? 'flex' : 'none';

    closeSidebar();
    // route to special views
    renderCurrentView();
  }

  function renderCurrentView() {
    if (currentView === 'dashboard') renderDashboard();
    else if (currentView === 'devices') renderDevices();
    else if (currentView === 'authority') renderAuthority();
    else if (currentView === 'admin') renderAdmin();
    else if (currentView === 'profile') renderProfileView();
    else if (currentView === 'settings') renderSettingsView();
  }

  /* ── Dashboard ── */
  function renderCard(p) {
    const pc = pct(p);
    const col = FirebaseService.statusColor(p.status);
    const prev = p.history.length > 1 ? p.history[p.history.length - 2] : p.flowRate;
    const trend = p.flowRate > prev ? '▲ Rising' : p.flowRate < prev ? '▼ Falling' : '→ Stable';
    const alertBar = p.status === 'critical'
      ? `<div class="card-alert-bar"><span class="dot-pulse dp-red"></span>CRITICAL — ${esc(p.alerts[p.alerts.length - 1] || 'Immediate action required')}</div>`
      : p.status === 'warning'
      ? `<div class="card-warn-bar"><span class="dot-pulse dp-amber"></span>${esc(p.alerts[p.alerts.length - 1] || 'Prepare replacement')}</div>` : '';

    return `<div class="bed-card status-${p.status}" onclick="Portal.openDetail('${p.id}')">
      <div class="card-stripe ${stripeClass(p.status)}"></div>${alertBar}
      <div class="card-head">
        <div><div class="card-bed-num">${esc(p.bed)}</div><div class="card-patient-name">${esc(p.name)}</div><div class="card-patient-id">${esc(p.id)} · Age ${p.age}</div></div>
        <div class="status-badge ${statusClass(p.status)}"><div class="badge-dot"></div>${p.status.toUpperCase()}</div>
      </div>
      <div class="card-body">
        <div class="card-main-row">
          <div class="iv-bag-wrap"><div class="iv-drop"></div><div class="iv-bag"><div class="iv-fill ${fillClass(p.status)}" style="height:${pc}%"></div></div><div class="iv-pct">${pc}%</div></div>
          <div class="metrics-grid">
            <div class="metric-item"><div class="metric-item-label">mL Remaining</div><div class="metric-item-val ${metricClass(p.status)}">${p.mlLeft}</div><div class="metric-item-sub">of ${p.prescribed} mL</div></div>
            <div class="metric-item"><div class="metric-item-label">ETA Empty</div><div class="metric-item-val ${metricClass(p.status)}">${FirebaseService.etaLabel(p.eta)}</div><div class="metric-item-sub">at current rate</div></div>
            <div class="metric-item" style="grid-column:span 2"><div class="metric-item-label">Flow Rate</div><div class="metric-item-val metric-blue">${p.flowRate} <span style="font-size:12px;color:var(--text-muted);font-weight:500">mL/hr</span> <span style="font-size:11px;color:var(--text-muted)">${trend}</span></div></div>
          </div>
        </div>
        <div class="card-chart"><div class="chart-label"><span>Flow Rate</span><span style="font-weight:700;color:var(--text-secondary)">${p.flowRate} mL/hr</span></div>${sparkline(p.history.slice(-8), col)}</div>
      </div>
      <div class="card-footer"><div class="card-fluid-info">💧 ${esc(p.fluid)}</div><button class="card-view-btn" onclick="event.stopPropagation();Portal.openDetail('${p.id}')">View →</button></div>
    </div>`;
  }

  function renderDashboard() {
    const visiblePatients = rolePatients();
    const filtered = activeFilter === 'all' ? visiblePatients : visiblePatients.filter(p => p.status === activeFilter);
    const crit = visiblePatients.filter(p => p.status === 'critical').length;
    const warn = visiblePatients.filter(p => p.status === 'warning').length;
    const norm = visiblePatients.filter(p => p.status === 'normal').length;
    const store = DropSafeStore.get();
    const nurse = store.nurses.find(n => n.id === store.currentUser.nurseId);
    const activeNurses = store.nurses.filter(n => n.role !== 'Administrator').length;

    const intro = $('roleDashboardIntro');
    if (intro) {
      intro.innerHTML = isAdmin() ? `
        <div class="role-intro admin-intro">
          <div>
            <span class="tag">Admin mode</span>
            <h2>Hospital command dashboard</h2>
            <p>Monitor all active IV lines, staff workload, device coverage, authority transfers, and export patient data for review.</p>
          </div>
          <div class="quick-actions" style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-start">
            <button class="btn btn-primary btn-sm" onclick="Portal.navigate('admin')">Open Admin Tools</button>
            <button class="btn btn-outline btn-sm" onclick="Portal.switchRole('nurse')">Switch to Nurse View</button>
            <button class="btn btn-ghost btn-sm" onclick="Portal.focusReports()">Build report</button>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-top:18px">
          <div class="stat-card" style="padding:14px 16px;box-shadow:none;border:1px solid var(--border2)"><div class="stat-label">Total beds visible</div><div class="stat-val" style="font-size:24px;">${patients.length}</div></div>
          <div class="stat-card" style="padding:14px 16px;box-shadow:none;border:1px solid var(--border2)"><div class="stat-label">Active nurses</div><div class="stat-val" style="font-size:24px;">${activeNurses}</div></div>
          <div class="stat-card" style="padding:14px 16px;box-shadow:none;border:1px solid var(--border2)"><div class="stat-label">Critical alerts</div><div class="stat-val" style="font-size:24px;color:var(--red);">${crit}</div></div>
          <div class="stat-card" style="padding:14px 16px;box-shadow:none;border:1px solid var(--border2)"><div class="stat-label">Warning alerts</div><div class="stat-val" style="font-size:24px;color:var(--amber);">${warn}</div></div>
        </div>
      ` : `
        <div class="role-intro nurse-intro">
          <div>
            <span class="tag">Nurse mode</span>
            <h2>My assigned beds</h2>
            <p>${esc(nurse?.name || 'Nurse')}, this view is scoped to the beds currently assigned to you. Admin controls and full-ward reports are hidden.</p>
          </div>
          <div class="nurse-mini-stats" style="display:flex;flex-wrap:wrap;gap:10px;margin-top:18px">
            <span class="stat-pill">${visiblePatients.length} assigned bed${visiblePatients.length !== 1 ? 's' : ''}</span>
            <span class="stat-pill" style="background:var(--red-lt);color:var(--red)">${crit} critical</span>
            <span class="stat-pill" style="background:var(--amber-lt);color:var(--amber)">${warn} warning</span>
          </div>
        </div>`;
    }

    const set = (id, val) => { const el = $(id); if (el) el.textContent = val; };
    set('statTotal', visiblePatients.length);
    set('statCritical', crit);
    set('statWarning', warn);
    set('statNormal', norm);
    set('alertCountBadge', crit + warn);
    set('visibleCount', filtered.length + ' bed' + (filtered.length !== 1 ? 's' : ''));

    const notif = $('notifBadge');
    if (notif) { notif.textContent = crit; notif.style.display = crit ? 'flex' : 'none'; }

    const grid = $('bedsGrid');
    if (grid) {
      grid.innerHTML = filtered.length
        ? filtered.map(renderCard).join('')
        : `<div class="empty-state"><div class="empty-state-icon">${visiblePatients.length ? '🔍' : '📡'}</div><div>${visiblePatients.length ? 'No beds match this filter.' : isAdmin() ? 'Waiting for device data…' : 'No beds are assigned to this nurse yet.'}</div></div>`;
    }

    renderAlerts();
  }

  function renderAlerts() {
    const list = $('alertsList');
    if (!list) return;
    if (!alertFeed.length) {
      list.innerHTML = `<div class="no-alerts"><div style="font-size:36px">✅</div><div>No active alerts.<br>All IV lines nominal.</div></div>`;
      return;
    }
    list.innerHTML = alertFeed.map((a, i) => `
      <div class="alert-item alert-item-${a.type}">
        <div class="alert-item-head"><span class="alert-item-type" style="color:${a.type === 'critical' ? 'var(--red)' : a.type === 'warning' ? 'var(--amber)' : 'var(--sky)'}">${a.type.toUpperCase()}</span><span class="alert-item-time">${a.time}</span></div>
        <div class="alert-item-msg"><strong>${esc(a.bed)}</strong> — ${esc(a.msg)}</div>
        <button class="alert-ack-btn" onclick="Portal.ackAlert(${i})">Acknowledge ✓</button>
      </div>`).join('');
  }

  /* ── Profile & Settings Views ── */
  function renderProfileView() {
    const userId = DropSafeStore.get().currentUser.nurseId;
    const profile = DropSafeStore.getProfile ? DropSafeStore.getProfile(userId) : {};
    const photoHtml = profile.photo ? `<div id="profilePhotoPreview"><img src="${profile.photo}" alt="avatar" class="profile-photo-preview"/></div>` : `<div id="profilePhotoPreview" class="profile-photo-placeholder">${getInitials(profile.name || profile.employeeId)}</div>`;
    $('profileContent').innerHTML = `
      <div class="page-header"><h1 class="page-title">Profile</h1><p class="page-desc">Update your personal information and contact details.</p></div>
      <div class="form-card">
        <form id="profileForm">
          <div class="profile-layout">
            <div>${photoHtml}<input class="photo-input" type="file" id="profilePhotoInput" accept="image/*" /></div>
            <div>
              <div class="form-grid">
                <div class="form-group"><label class="form-label">Full name</label><input class="form-input" id="profileName" value="${esc(profile.name || '')}"/></div>
                <div class="form-group"><label class="form-label">Age</label><input class="form-input" id="profileAge" type="number" value="${profile.age || ''}"/></div>
                <div class="form-group"><label class="form-label">Employee ID</label><input class="form-input" id="profileEmployee" value="${esc(profile.employeeId || '')}"/></div>
                <div class="form-group"><label class="form-label">Emergency contact</label><input class="form-input" id="profileEmergency" value="${esc(profile.emergency || '')}"/></div>
              </div>
              <div style="margin-top:12px"><label class="form-label">Address</label><input class="form-input" id="profileAddress" value="${esc(profile.address || '')}"/></div>
              <div style="margin-top:14px"><button class="btn btn-primary" id="saveProfileBtn">Save profile</button></div>
            </div>
          </div>
        </form>
      </div>`;

    document.getElementById('profileForm').addEventListener('submit', async e => {
      e.preventDefault();
      const name = document.getElementById('profileName').value.trim();
      const age = Number(document.getElementById('profileAge').value) || '';
      const employeeId = document.getElementById('profileEmployee').value.trim();
      const emergency = document.getElementById('profileEmergency').value.trim();
      const address = document.getElementById('profileAddress').value.trim();
      // Photo handling — prefer Firebase Storage when available
      const file = document.getElementById('profilePhotoInput').files[0];
      if (file && window.firebase && firebase.storage) {
        try {
          showToast('info', 'Uploading', 'Uploading profile photo...');
          const storageRef = firebase.storage().ref();
          const path = `profiles/${userId}/${Date.now()}_${file.name}`;
          const ref = storageRef.child(path);
          const snapshot = await ref.put(file);
          const url = await snapshot.ref.getDownloadURL();
          DropSafeStore.updateProfile(userId, { name, age, employeeId, emergency, address, photo: url });
          // try to update Firebase user profile for convenience
          try {
            const fbUser = window.FirebaseAuth?.currentUser();
            if (fbUser && fbUser.updateProfile) await fbUser.updateProfile({ photoURL: url, displayName: name });
          } catch (e) { /* ignore */ }
          setProfileAvatar();
          showToast('success', 'Profile saved', 'Profile photo uploaded');
        } catch (err) {
          showToast('warning', 'Upload failed', err.message || 'Could not upload photo');
        }
      } else if (file) {
        // fallback to base64 stored in localStorage
        const reader = new FileReader();
        reader.onload = () => {
          DropSafeStore.updateProfile(userId, { name, age, employeeId, emergency, address, photo: reader.result });
          setProfileAvatar();
          showToast('success', 'Profile saved', 'Your profile was updated.');
        };
        reader.readAsDataURL(file);
      } else {
        DropSafeStore.updateProfile(userId, { name, age, employeeId, emergency, address });
        setProfileAvatar();
        showToast('success', 'Profile saved', 'Your profile was updated.');
      }
    });

    // Live preview for photo input
    const photoInput = document.getElementById('profilePhotoInput');
    if (photoInput) {
      photoInput.addEventListener('change', e => {
        const f = e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => {
          const preview = document.getElementById('profilePhotoPreview');
          if (preview) preview.innerHTML = `<img src="${r.result}" alt="avatar" class="profile-photo-preview"/>`;
        };
        r.readAsDataURL(f);
      });
    }
  }

  function renderSettingsView() {
    const userId = DropSafeStore.get().currentUser.nurseId;
    const profile = DropSafeStore.getProfile ? DropSafeStore.getProfile(userId) : {};
    const prefs = profile.notificationPrefs || { email: true, sms: false, portal: true };
    $('settingsContent').innerHTML = `
      <div class="page-header"><h1 class="page-title">Settings</h1><p class="page-desc">Manage security, notifications, privacy and billing preferences.</p></div>
      <div class="form-card">
        <div class="settings-grid">
          <div class="settings-card"><h3>Notification Preferences</h3>
            <div class="toggle-list">
              <label class="toggle-row"><input type="checkbox" id="notifEmail" ${prefs.email ? 'checked' : ''}/> Email</label>
              <label class="toggle-row"><input type="checkbox" id="notifSms" ${prefs.sms ? 'checked' : ''}/> SMS</label>
              <label class="toggle-row"><input type="checkbox" id="notifPortal" ${prefs.portal ? 'checked' : ''}/> Portal inbox</label>
            </div>
          </div>
          <div class="settings-card"><h3>Privacy & Consent</h3>
            <label class="toggle-row"><input type="checkbox" id="hipaaConsent" ${profile.privacy && profile.privacy.hipaaConsent ? 'checked' : ''}/> I consent to compliant data handling</label>
          </div>
        </div>
        <h3 style="margin-top:18px">Security & Login</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-top:8px">
          <input id="newPassword" class="form-input" placeholder="New password (leave blank to keep)" type="password" />
          <input id="confirmPassword" class="form-input" placeholder="Confirm new password" type="password" />
        </div>
        <div style="margin-top:12px"><button class="btn btn-primary" id="saveSettingsBtn">Save settings</button></div>
        <h3 style="margin-top:18px">Two-Factor Authentication</h3>
        <div style="display:flex;align-items:center;gap:12px;margin-top:8px;flex-wrap:wrap">
          <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="twoFaToggle" ${profile.security && profile.security.twoFA ? 'checked' : ''}/> Enable 2‑Factor (TOTP placeholder)</label>
          <button class="btn btn-ghost" id="manage2faBtn">Manage 2FA</button>
        </div>
        <h3 style="margin-top:18px">Active Sessions</h3>
        <div id="sessionsList" style="margin-top:8px">
        </div>
        <div style="margin-top:8px"><button class="btn btn-danger" id="signoutOthers">Sign out other sessions</button></div>
      </div>`;

    document.getElementById('saveSettingsBtn').addEventListener('click', async e => {
      e.preventDefault();
      const prefsNew = { email: !!document.getElementById('notifEmail').checked, sms: !!document.getElementById('notifSms').checked, portal: !!document.getElementById('notifPortal').checked };
      const hipaa = !!document.getElementById('hipaaConsent').checked;
      DropSafeStore.updateProfile(userId, { notificationPrefs: prefsNew, privacy: { ...(profile.privacy||{}), hipaaConsent: hipaa } });
      const npw = document.getElementById('newPassword').value.trim();
      const cpw = document.getElementById('confirmPassword').value.trim();
      if (npw) {
        if (npw !== cpw) return showToast('warning', 'Passwords do not match', 'Please confirm your new password');
        const user = window.FirebaseAuth?.currentUser();
        if (user && user.updatePassword) {
          try { await user.updatePassword(npw); showToast('success', 'Password updated', 'Your password was changed'); } catch (err) { showToast('warning', 'Password update failed', err.message || 'Re-authentication required'); }
        } else showToast('info', 'Password update', 'Password change requires authentication provider support');
      } else {
        showToast('success', 'Settings saved', 'Your preferences were saved');
      }
      // re-render settings to reflect saved state
      renderSettingsView();
    });
    // 2FA toggle handler (client-side placeholder)
    document.getElementById('twoFaToggle').addEventListener('change', e => {
      const enabled = !!e.target.checked;
      DropSafeStore.updateProfile(userId, { security: { ...(profile.security || {}), twoFA: enabled } });
      showToast('success', '2FA updated', enabled ? 'Two-factor enabled (placeholder)' : 'Two-factor disabled');
    });
    document.getElementById('manage2faBtn').addEventListener('click', e => {
      showToast('info', '2FA', 'This demo shows a placeholder. Integrate TOTP/Authenticator for production.');
    });
    // Active sessions (mocked from profile.security.sessions)
    const sessions = (profile.security && profile.security.sessions) || [{ id: 'S-1', device: 'Chrome on macOS', ip: '203.0.113.12', when: 'Today 09:12' }];
    const sl = document.getElementById('sessionsList');
    sl.innerHTML = sessions.map(s => `<div class="session-row"><div style="font-weight:600">${esc(s.device)}</div><div style="font-size:12px;color:var(--text-muted)">${esc(s.ip)} · ${esc(s.when)}</div></div>`).join('');
    document.getElementById('signoutOthers').addEventListener('click', e => {
      DropSafeStore.updateProfile(userId, { security: { ...(profile.security || {}), sessions: [sessions[0]] } });
      showToast('success', 'Signed out', 'Other sessions were signed out (mock)');
      renderSettingsView();
    });
  }

  function setFilter(f, btn) {
    activeFilter = f;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderDashboard();
  }

  function saveThreshold(deviceId) {
    try {
      const el = document.getElementById('thresholdInput');
      if (!el) return showToast('warning', 'Not found', 'Threshold input not found');
      const val = Number(el.value) || 0;
      DropSafeStore.updateDevice(deviceId, { threshold: val });
      showToast('success', 'Threshold saved', `Threshold set to ${val} mL`);
      // refresh UI
      if (selectedPatientId) openDetail(selectedPatientId);
    } catch (err) {
      showToast('warning', 'Save failed', err.message || 'Could not save threshold');
    }
  }

  function pushAlert(type, bed, msg) {
    alertFeed.unshift({ type, bed, msg, time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) });
    if (alertFeed.length > 20) alertFeed.pop();
    if (currentView === 'dashboard') renderDashboard();
    if (type === 'critical') playAlarmTone();
    showToast(type, bed, msg);
  }

  function ackAlert(i) { alertFeed.splice(i, 1); renderDashboard(); }
  function clearAlerts() { alertFeed = []; renderDashboard(); }

  function openDetail(pid) {
    const p = patients.find(x => x.id === pid);
    if (!p) return;
    selectedPatientId = pid;
    const pc = pct(p);
    const col = FirebaseService.statusColor(p.status);
    $('detailBedNum').textContent = p.bed;
    $('detailPatientName').textContent = p.name;
    $('detailBadge').innerHTML = `<div class="status-badge ${statusClass(p.status)}"><div class="badge-dot"></div>${p.status.toUpperCase()}</div>`;
    $('detailBody').innerHTML = `
      <div class="detail-section"><div class="detail-section-title">IV Status</div>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">
          <div class="metric-item"><div class="metric-item-label">mL Left</div><div class="metric-item-val" style="color:${col}">${p.mlLeft}</div></div>
          <div class="metric-item"><div class="metric-item-label">ETA</div><div class="metric-item-val" style="color:${col}">${FirebaseService.etaLabel(p.eta)}</div></div>
          <div class="metric-item"><div class="metric-item-label">Flow</div><div class="metric-item-val metric-blue">${p.flowRate} mL/hr</div></div>
          <div class="metric-item"><div class="metric-item-label">Fill</div><div class="metric-item-val">${pc}%</div></div>
        </div>
      </div>
      <div class="detail-section"><div class="detail-section-title">Device — ${esc(p.device.id)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div class="metric-item"><div class="metric-item-label">Battery</div><div class="metric-item-val">${p.device.battery}</div></div>
          <div class="metric-item"><div class="metric-item-label">Signal</div><div class="metric-item-val">${p.device.signal}</div></div>
        </div>
        <div style="margin-top:10px">
          <label class="form-label">Set alert threshold (mL)</label>
          <div style="display:flex;gap:8px;margin-top:8px"><input id="thresholdInput" class="form-input" type="number" value="${p.device.threshold || p.device.tarePlusHook || 50}" /><button class="btn btn-ghost" onclick="Portal.saveThreshold('${p.device.id}')">Save</button></div>
        </div>
      </div>
      <div class="detail-section"><div class="detail-section-title">Flow History</div>${sparkline(p.history, col)}</div>
      <div class="detail-section"><div class="detail-section-title">Notes</div>
        <textarea class="form-textarea" id="notesArea">${esc(p.notes || '')}</textarea>
        <button class="btn btn-primary btn-sm" style="margin-top:10px" onclick="Portal.saveNote('${p.id}')">Save Note</button>
      </div>`;
    $('detailOverlay').classList.add('open');
    $('detailPanel').classList.add('open');
  }

  function closeDetail() {
    $('detailOverlay').classList.remove('open');
    $('detailPanel').classList.remove('open');
    selectedPatientId = null;
  }

  function saveNote(pid) {
    const p = patients.find(x => x.id === pid);
    if (p) p.notes = $('notesArea').value;
    showToast('success', 'Saved', `Notes updated for ${p.name}`);
  }

  /* ── Devices View ── */
  function renderDevices() {
    const store = DropSafeStore.get();
    const beds = store.beds;
    const devices = store.devices;

    $('devicesContent').innerHTML = `
      <div class="page-header"><h1 class="page-title">Device Management</h1><p class="page-desc">Register new DropSafe devices and assign them to beds. Each bed supports one active IV monitor.</p></div>

      <div class="form-card">
        <h3 style="font-family:var(--ff-d);font-size:16px;font-weight:700;margin-bottom:20px">➕ Add New Device</h3>
        <form id="addDeviceForm" onsubmit="Portal.handleAddDevice(event)">
          <div class="form-grid">
            <div class="form-group"><label class="form-label">Device ID *</label><input class="form-input" name="id" placeholder="DS-025 or node2" required></div>
            <div class="form-group"><label class="form-label">Bed *</label><select class="form-select" name="bedId" required>${beds.map(b => {
              const taken = devices.some(d => d.bedId === b.id);
              return `<option value="${b.id}" ${taken ? 'disabled' : ''}>${esc(b.label)}${taken ? ' (occupied)' : ''}</option>`;
            }).join('')}</select></div>
            <div class="form-group"><label class="form-label">Patient ID</label><input class="form-input" name="patientId" placeholder="P-2407"></div>
            <div class="form-group"><label class="form-label">Patient Name *</label><input class="form-input" name="patientName" placeholder="Full name" required></div>
            <div class="form-group"><label class="form-label">Age</label><input class="form-input" name="age" type="number" placeholder="45" min="0" max="120"></div>
            <div class="form-group"><label class="form-label">IV Fluid</label><input class="form-input" name="fluid" placeholder="0.9% Normal Saline"></div>
            <div class="form-group"><label class="form-label">Prescribed Volume (mL)</label><input class="form-input" name="prescribed" type="number" placeholder="500" min="50" max="3000"></div>
          </div>
          <button type="submit" class="btn btn-primary" style="margin-top:8px">Register Device</button>
        </form>
      </div>

      <div class="section-header"><div class="section-title">📡 Registered Devices <span class="section-count">${devices.length}</span></div></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Device</th><th>Bed</th><th>Patient</th><th>Fluid</th><th>Volume</th><th>Actions</th></tr></thead>
          <tbody>${devices.map(d => {
            const bed = beds.find(b => b.id === d.bedId);
            const live = patients.find(p => p.device?.id === d.id);
            const statusDot = live ? `<span style="color:${FirebaseService.statusColor(live.status)}">● ${live.status}</span>` : '<span style="color:var(--text-muted)">○ offline</span>';
            return `<tr>
              <td><strong>${esc(d.id)}</strong><br><small>${statusDot}</small></td>
              <td>${esc(bed?.label || d.bedId)}</td>
              <td>${esc(d.patientName)}<br><small style="color:var(--text-muted)">${esc(d.patientId)}</small></td>
              <td>${esc(d.fluid)}</td>
              <td>${d.prescribed} mL</td>
              <td><button class="btn btn-ghost btn-sm" onclick="Portal.removeDevice('${esc(d.id)}')">Remove</button></td>
            </tr>`;
          }).join('')}</tbody>
        </table>
      </div>`;
  }

  function handleAddDevice(e) {
    e.preventDefault();
    const f = e.target;
    const data = {
      id: f.id.value.trim(),
      bedId: f.bedId.value,
      patientId: f.patientId.value.trim() || 'P-' + Date.now().toString().slice(-4),
      patientName: f.patientName.value.trim(),
      age: parseInt(f.age.value) || 0,
      fluid: f.fluid.value.trim() || '0.9% Normal Saline',
      prescribed: parseInt(f.prescribed.value) || 500,
      tarePlusHook: 0,
      notes: ''
    };
    try {
      DropSafeStore.addDevice(data);
      FirebaseService.refreshListeners();
      showToast('success', 'Device Added', `${data.id} registered on ${data.bedId}`);
      f.reset();
      renderDevices();
    } catch (err) {
      showToast('warning', 'Error', err.message);
    }
  }

  function removeDevice(id) {
    if (!confirm(`Remove device ${id}?`)) return;
    DropSafeStore.removeDevice(id);
    FirebaseService.refreshListeners();
    showToast('info', 'Removed', `Device ${id} removed`);
    renderDevices();
  }

  /* ── Authority View ── */
  function renderAuthority() {
    const store = DropSafeStore.get();
    const nurses = store.nurses.filter(n => n.role !== 'Administrator');
    const assignments = store.assignments;
    const beds = store.beds;
    const transfers = store.transfers.filter(t => t.status === 'active');

    $('authorityContent').innerHTML = `
      <div class="page-header">
        <h1 class="page-title">Authority Assignment</h1>
        <p class="page-desc">Assign beds to nurses and transfer authority during emergencies when a nurse is unavailable.</p>
      </div>

      ${transfers.length ? `
      <div class="form-card" style="border-color:var(--amber);background:linear-gradient(135deg,var(--white),var(--amber-lt))">
        <h3 style="font-family:var(--ff-d);font-size:15px;font-weight:700;margin-bottom:14px;color:var(--amber)">⚡ Active Emergency Transfers</h3>
        ${transfers.map(t => {
          const from = store.nurses.find(n => n.id === t.fromNurseId);
          const to = store.nurses.find(n => n.id === t.toNurseId);
          const bedLabels = t.bedIds.map(bid => beds.find(b => b.id === bid)?.label || bid).join(', ');
          return `<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--amber-mid);flex-wrap:wrap;gap:10px">
            <div><strong>${esc(from?.name)}</strong> → <strong>${esc(to?.name)}</strong><br><small>${esc(bedLabels)} · ${esc(t.reason)}</small></div>
            <button class="btn btn-ghost btn-sm" onclick="Portal.revokeTransfer('${t.id}')">Revoke Transfer</button>
          </div>`;
        }).join('')}
      </div>` : ''}

      <div class="nurse-grid">
        ${nurses.map(n => {
          const assign = assignments.find(a => a.nurseId === n.id);
          const bedIds = assign?.bedIds || [];
          const isDelegated = assign?.delegated;
          return `<div class="nurse-card ${isDelegated ? 'delegated' : ''}">
            <div class="nurse-head">
              <div class="nurse-avatar">${esc(n.avatar)}</div>
              <div><div class="nurse-name">${esc(n.name)}</div><div class="nurse-role">${esc(n.role)} · ${bedIds.length}/${n.maxBeds} beds</div></div>
            </div>
            <div class="nurse-beds">
              ${bedIds.length ? bedIds.map(bid => {
                const bed = beds.find(b => b.id === bid);
                return `<span class="bed-chip">🛏️ ${esc(bed?.label || bid)}</span>`;
              }).join('') : '<span class="bed-chip empty">No beds assigned</span>'}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn btn-outline btn-sm" onclick="Portal.openAssignModal('${n.id}')">Assign Bed</button>
              ${bedIds.length ? `<button class="btn btn-primary btn-sm" onclick="Portal.openTransferModal('${n.id}')">Emergency Transfer</button>` : ''}
            </div>
          </div>`;
        }).join('')}
      </div>`;
  }

  function openAssignModal(nurseId) {
    const store = DropSafeStore.get();
    const nurse = store.nurses.find(n => n.id === nurseId);
    const assignedElsewhere = new Set();
    store.assignments.forEach(a => a.bedIds.forEach(b => assignedElsewhere.add(b)));

    $('modalTitle').textContent = `Assign Bed — ${nurse.name}`;
    $('modalBody').innerHTML = `
      <div class="form-group"><label class="form-label">Select Bed</label>
        <select class="form-select" id="assignBedSelect">
          ${store.beds.map(b => `<option value="${b.id}" ${assignedElsewhere.has(b.id) ? 'disabled' : ''}>${esc(b.label)}${assignedElsewhere.has(b.id) ? ' (assigned)' : ''}</option>`).join('')}
        </select>
      </div>`;
    $('modalFoot').innerHTML = `
      <button class="btn btn-ghost" onclick="Portal.closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="Portal.confirmAssign('${nurseId}')">Assign</button>`;
    $('modalOverlay').classList.add('open');
  }

  function confirmAssign(nurseId) {
    const bedId = $('assignBedSelect').value;
    DropSafeStore.assignBedToNurse(nurseId, bedId);
    closeModal();
    showToast('success', 'Assigned', `Bed assigned successfully`);
    renderAuthority();
  }

  function openTransferModal(fromNurseId) {
    transferState = { fromNurseId, selectedBeds: [] };
    const store = DropSafeStore.get();
    const nurse = store.nurses.find(n => n.id === fromNurseId);
    const bedIds = DropSafeStore.getBedsForNurse(fromNurseId);
    const otherNurses = store.nurses.filter(n => n.id !== fromNurseId && n.role !== 'Administrator');

    $('modalTitle').textContent = `Emergency Transfer — ${nurse.name}`;
    $('modalBody').innerHTML = `
      <p style="font-size:14px;color:var(--text-secondary);margin-bottom:18px">Select beds to transfer and choose a covering nurse. Use this when the assigned nurse is unavailable due to emergency.</p>
      <div class="form-group"><label class="form-label">Beds to Transfer</label>
        <div class="checkbox-group" id="transferBeds">${bedIds.map(bid => {
          const bed = store.beds.find(b => b.id === bid);
          return `<label class="checkbox-item" onclick="Portal.toggleTransferBed('${bid}', this)"><input type="checkbox" value="${bid}"> 🛏️ ${esc(bed?.label || bid)}</label>`;
        }).join('')}</div>
      </div>
      <div class="form-group"><label class="form-label">Transfer To *</label>
        <select class="form-select" id="transferToNurse">${otherNurses.map(n => `<option value="${n.id}">${esc(n.name)} (${n.role})</option>`).join('')}</select>
      </div>
      <div class="form-group"><label class="form-label">Reason *</label>
        <select class="form-select" id="transferReason">
          <option>Medical emergency — nurse called away</option>
          <option>Shift change — early departure</option>
          <option>Patient overload — redistribution</option>
          <option>Break coverage</option>
          <option>Other emergency</option>
        </select>
      </div>`;
    $('modalFoot').innerHTML = `
      <button class="btn btn-ghost" onclick="Portal.closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="Portal.confirmTransfer()">Transfer Authority</button>`;
    $('modalOverlay').classList.add('open');
  }

  function toggleTransferBed(bedId, el) {
    el.classList.toggle('selected');
    const idx = transferState.selectedBeds.indexOf(bedId);
    if (idx >= 0) transferState.selectedBeds.splice(idx, 1);
    else transferState.selectedBeds.push(bedId);
  }

  function confirmTransfer() {
    if (!transferState.selectedBeds.length) {
      showToast('warning', 'Select Beds', 'Choose at least one bed to transfer');
      return;
    }
    const toNurseId = $('transferToNurse').value;
    const reason = $('transferReason').value;
    try {
      DropSafeStore.transferAuthority(transferState.fromNurseId, toNurseId, transferState.selectedBeds, reason);
      closeModal();
      showToast('success', 'Authority Transferred', `${transferState.selectedBeds.length} bed(s) transferred`);
      renderAuthority();
    } catch (err) {
      showToast('warning', 'Error', err.message);
    }
  }

  function revokeTransfer(id) {
    DropSafeStore.revokeTransfer(id);
    showToast('info', 'Revoked', 'Transfer has been revoked');
    renderAuthority();
  }

  function closeModal() { $('modalOverlay').classList.remove('open'); }


  /* ── Reporting ── */
  function reportPatients() {
    return patients.length ? patients : FirebaseService.getPatients();
  }

  function reportPatientOptions() {
    const options = reportPatients().map(p => `<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.bed)})</option>`).join('');
    return `<option value="all">All patients</option>${options}`;
  }

  function buildReportRows(scope, patientId) {
    const base = patientId === 'all' ? reportPatients() : reportPatients().filter(p => p.id === patientId);
    const days = scope === 'day' ? 1 : scope === 'month' ? 30 : 12;
    const rows = [];
    base.forEach((p, pi) => {
      for (let i = 0; i < days; i++) {
        const date = new Date();
        if (scope === 'year') date.setMonth(date.getMonth() - i);
        else date.setDate(date.getDate() - i);
        const avgFlow = Math.max(8, Math.round((p.flowRate || 30) + ((i + pi) % 7 - 3) * 4));
        const lowEvents = p.status === 'critical' ? 2 + (i % 2) : p.status === 'warning' ? 1 : i % 9 === 0 ? 1 : 0;
        rows.push({
          date: scope === 'year' ? date.toLocaleString('en-IN', { month: 'short', year: 'numeric' }) : date.toLocaleDateString('en-IN'),
          patient: p.name,
          id: p.id,
          bed: p.bed,
          fluid: p.fluid,
          avgFlow,
          minMl: Math.max(0, Math.round((p.mlLeft || 0) - i * 2)),
          lowEvents,
          status: p.status
        });
      }
    });
    return rows;
  }

  function escapePdfText(text) {
    return String(text).replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7E]/g, '-');
  }

  function makePdf(title, lines) {
    const chunks = [];
    let y = 780;
    chunks.push('BT /F1 18 Tf 50 810 Td (' + escapePdfText(title) + ') Tj ET');
    lines.slice(0, 42).forEach(line => {
      chunks.push('BT /F1 9 Tf 50 ' + y + ' Td (' + escapePdfText(line) + ') Tj ET');
      y -= 16;
    });
    const stream = chunks.join('\n');
    const objects = [
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj',
      '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      '5 0 obj << /Length ' + stream.length + ' >> stream\n' + stream + '\nendstream endobj'
    ];
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    objects.forEach(obj => { offsets.push(pdf.length); pdf += obj + '\n'; });
    const xref = pdf.length;
    pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
    offsets.slice(1).forEach(offset => { pdf += String(offset).padStart(10, '0') + ' 00000 n \n'; });
    pdf += 'trailer << /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    return new Blob([pdf], { type: 'application/pdf' });
  }

  function downloadPatientReportPDF() {
    const scope = $('reportRange')?.value || 'day';
    const patientId = $('reportPatient')?.value || 'all';
    const rows = buildReportRows(scope, patientId);
    if (!rows.length) return showToast('warning', 'No data', 'No patient data is available for this report.');
    const title = `DropSafe ${scope.toUpperCase()} Patient Report`;
    const summary = [
      `Generated: ${new Date().toLocaleString('en-IN')}`,
      `Scope: ${scope}`,
      `Patient selection: ${patientId === 'all' ? 'All patients' : patientId}`,
      `Rows: ${rows.length}`,
      ' ',
      'Date | Patient | Bed | Fluid | Avg Flow | Min mL | Events | Status',
      ...rows.map(r => `${r.date} | ${r.patient} | ${r.bed} | ${r.fluid} | ${r.avgFlow} mL/hr | ${r.minMl} mL | ${r.lowEvents} | ${r.status}`)
    ];
    const blob = makePdf(title, summary);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dropsafe-${scope}-${patientId === 'all' ? 'all-patients' : patientId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('success', 'PDF downloaded', 'The patient report PDF has been created.');
  }

  function focusReports() {
    if (!isAdmin()) return showToast('warning', 'Admin only', 'Reports are available in admin mode.');
    navigate('admin');
    setTimeout(() => document.getElementById('reportBuilder')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  /* ── Admin View ── */
  function renderAdmin() {
    if (!isAdmin()) {
      $('adminContent').innerHTML = `<div class="page-header"><h1 class="page-title">Admin Dashboard</h1><p class="page-desc">Admin tools are hidden for nurse users.</p></div><button class="btn btn-primary" onclick="Portal.switchRole('admin')">Switch to Admin View</button>`;
      return;
    }
    const store = DropSafeStore.get();
    const crit = patients.filter(p => p.status === 'critical').length;
    const warn = patients.filter(p => p.status === 'warning').length;
    const activeTransfers = store.transfers.filter(t => t.status === 'active').length;
    const nurses = store.nurses.filter(n => n.role !== 'Administrator');
    const reportRows = buildReportRows('day', 'all');
    const lowEvents = reportRows.reduce((sum, row) => sum + row.lowEvents, 0);

    $('adminContent').innerHTML = `
      <div class="page-header"><h1 class="page-title">Admin Dashboard</h1><p class="page-desc">System overview for ${esc(store.settings.hospital)} — ${esc(store.settings.ward)}</p></div>

      <div class="role-switch-panel">
        <div><strong>Current mode: Admin</strong><span>Full ward controls, device management, staff authority, and patient report export are enabled.</span></div>
        <div class="quick-actions"><button class="btn btn-primary btn-sm" onclick="Portal.switchRole('admin')">Switch to Admin View</button><button class="btn btn-ghost btn-sm" onclick="Portal.switchRole('nurse')">Switch to Nurse View</button><button class="btn btn-danger btn-sm" onclick="Portal.resetDemo()">Reset Demo Data</button></div>
      </div>

      <div class="admin-grid">
        <div class="admin-card"><div class="admin-card-title">Active Devices</div><div class="admin-card-val">${store.devices.length}</div></div>
        <div class="admin-card"><div class="admin-card-title">Nursing Staff</div><div class="admin-card-val">${nurses.length}</div></div>
        <div class="admin-card"><div class="admin-card-title">Critical Alerts</div><div class="admin-card-val" style="color:var(--red)">${crit}</div></div>
        <div class="admin-card"><div class="admin-card-title">Low Events Today</div><div class="admin-card-val" style="color:var(--amber)">${lowEvents}</div></div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:20px">
        <div class="admin-card">
          <div class="admin-card-title">Ward Status</div>
          <div style="margin-top:12px;display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;justify-content:space-between;padding:10px;background:var(--red-lt);border-radius:9px"><span>Critical</span><strong style="color:var(--red)">${crit}</strong></div>
            <div style="display:flex;justify-content:space-between;padding:10px;background:var(--amber-lt);border-radius:9px"><span>Warning</span><strong style="color:var(--amber)">${warn}</strong></div>
            <div style="display:flex;justify-content:space-between;padding:10px;background:var(--mint);border-radius:9px"><span>Normal</span><strong style="color:var(--sky)">${patients.length - crit - warn}</strong></div>
            <div style="display:flex;justify-content:space-between;padding:10px;background:var(--surface2);border-radius:9px"><span>Active Transfers</span><strong>${activeTransfers}</strong></div>
          </div>
        </div>

        <div class="admin-card">
          <div class="admin-card-title">Staff Workload</div>
          <div style="margin-top:12px">${nurses.map(n => {
            const beds = DropSafeStore.getBedsForNurse(n.id).length;
            const pct = n.maxBeds ? Math.round((beds / n.maxBeds) * 100) : 0;
            return `<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px"><span>${esc(n.name)}</span><span>${beds}/${n.maxBeds}</span></div>
              <div style="height:6px;background:var(--border);border-radius:3px;overflow:hidden"><div style="height:100%;width:${pct}%;background:${pct > 80 ? 'var(--red)' : pct > 60 ? 'var(--amber)' : 'var(--sky)'};border-radius:3px;transition:width .5s"></div></div></div>`;
          }).join('')}</div>
        </div>
      </div>

      <div class="admin-card report-builder" id="reportBuilder">
        <div class="admin-card-title">Patient Data Export</div>
        <div class="report-controls">
          <div class="form-group"><label class="form-label">Report window</label><select class="form-select" id="reportRange"><option value="day">Entire day</option><option value="month">Entire month</option><option value="year">Entire year</option></select></div>
          <div class="form-group"><label class="form-label">Patient scope</label><select class="form-select" id="reportPatient">${reportPatientOptions()}</select></div>
          <div class="form-group"><label class="form-label">Analysis type</label><select class="form-select" id="reportAnalysis"><option>IV trend summary</option><option>Low-volume events</option><option>Staff review packet</option></select></div>
        </div>
        <div class="report-preview"><strong>PDF includes:</strong> patient/bed, fluid, average flow, minimum remaining volume, low-volume events, and status for the selected period.</div>
        <button class="btn btn-primary" onclick="Portal.downloadPatientReportPDF()">Download PDF Report</button>
      </div>

      <div class="admin-card" style="margin-top:20px">
        <div class="admin-card-title">Activity Log</div>
        <div class="activity-list" style="margin-top:12px;max-height:320px;overflow-y:auto">
          ${store.activityLog.length ? store.activityLog.slice(0, 20).map(log => `
            <div class="activity-item">
              <div class="activity-dot"></div>
              <div class="activity-time">${new Date(log.time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
              <div class="activity-text"><strong>${esc(log.action.replace(/_/g, ' '))}</strong> — ${esc(log.detail)}</div>
            </div>`).join('') : '<div style="color:var(--text-muted);padding:20px;text-align:center">No activity yet</div>'}
        </div>
      </div>`;
  }

  function switchRole(role) {
    setRole(role);
    showToast('info', 'Role switched', `Now viewing as ${role}`);
    navigate('dashboard');
  }

  function resetDemo() {
    if (!confirm('Reset all demo data to defaults?')) return;
    DropSafeStore.resetDemo();
    FirebaseService.refreshListeners();
    showToast('info', 'Reset', 'Demo data restored');
    renderCurrentView();
  }

  /* ── Sidebar ── */
  function toggleSidebar() {
    $('sidebar').classList.toggle('open');
    $('sidebarOverlay').classList.toggle('open');
  }
  function closeSidebar() {
    $('sidebar')?.classList.remove('open');
    $('sidebarOverlay')?.classList.remove('open');
  }

  function updateClock() {
    $('clockDisplay').textContent = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  }

  /* ── Init ── */
  function init() {
    setRole(requestedRole());

    FirebaseService.on('update', ({ patients: p }) => {
      patients = p;
      if (currentView === 'dashboard') renderDashboard();
      else if (currentView === 'admin') renderAdmin();
      else if (currentView === 'profile') renderProfileView();
      else if (currentView === 'settings') renderSettingsView();
      if (selectedPatientId) openDetail(selectedPatientId);
    });

    FirebaseService.on('connected', ({ connected, demo }) => {
      const pill = $('livePill');
      const text = $('liveText');
      const dot = $('liveDot');
      if (connected) {
        pill.style.background = 'var(--mint)'; pill.style.borderColor = 'var(--mint-mid)';
        text.textContent = demo ? 'DEMO' : 'LIVE'; text.style.color = 'var(--sky)';
        dot.style.background = 'var(--sky)';
      } else {
        pill.style.background = 'var(--amber-lt)'; text.textContent = 'RECONNECTING'; text.style.color = 'var(--amber)';
        dot.style.background = 'var(--amber)';
      }
    });

    FirebaseService.on('statusChange', ({ meta, status, mlLeft, eta }) => {
      if (status === 'critical') pushAlert('critical', meta.name, `Critical: only ${mlLeft} mL left. Immediate action required.`);
      else if (status === 'warning') pushAlert('warning', meta.name, `Warning: ~${FirebaseService.etaLabel(eta)} remaining.`);
    });

    const savedView = sessionStorage.getItem('dropsafe_view');
    if (savedView) sessionStorage.removeItem('dropsafe_view');
    navigate(savedView && ['dashboard','devices','authority','admin'].includes(savedView) ? savedView : 'dashboard');

    if (window.FirebaseAuth) {
      window.FirebaseAuth.onAuthStateChanged(user => {
        if (!user) {
          window.location.href = 'index.html';
          return;
        }
        // Sync Firebase profile into local DropSafeStore for current nurse
        try {
          const state = DropSafeStore.get();
          const nurseId = state.currentUser?.nurseId;
          if (nurseId) {
            const updates = {};
            if (user.displayName) updates.name = user.displayName;
            if (user.photoURL) updates.photo = user.photoURL;
            if (Object.keys(updates).length) DropSafeStore.updateProfile(nurseId, updates);
          }
        } catch (e) {
          console.warn('Profile sync failed', e);
        }
        setRole(user.role || requestedRole());
        setProfileAvatar();
        renderProfileMenu();
      });
    }

    /* Start data after UI is ready */
    requestAnimationFrame(() => FirebaseService.init());

    setInterval(updateClock, 1000);
    updateClock();

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeDetail(); closeModal(); closePanels(); closeSidebar(); }
    });

    document.addEventListener('click', event => {
      if (!event.target.closest('.header-right') && !event.target.closest('.popover-panel')) {
        closePanels();
      }
    });

    window.addEventListener('dropsafe:update', () => {
      if (currentView === 'devices') renderDevices();
      else if (currentView === 'authority') renderAuthority();
      else if (currentView === 'admin') renderAdmin();
      else if (currentView === 'profile') renderProfileView();
      else if (currentView === 'settings') renderSettingsView();
    });
  }

  return {
    init, navigate, setFilter, openDetail, closeDetail, saveNote,
    ackAlert, clearAlerts, handleAddDevice, removeDevice,
    openAssignModal, confirmAssign, openTransferModal, toggleTransferBed,
    confirmTransfer, revokeTransfer, closeModal, toggleSidebar, closeSidebar,
    switchRole, resetDemo,
    toggleNotificationPanel, toggleProfileMenu, closePanels, logout, toggleAlarmMute,
    showProfileInfo, showSettings, renderNotificationPanel, saveThreshold, downloadPatientReportPDF, focusReports
  };
})();

window.Portal = Portal;
document.addEventListener('DOMContentLoaded', () => Portal.init());
