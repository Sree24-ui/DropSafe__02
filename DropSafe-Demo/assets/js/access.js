const AccessPage = (() => {
  let role = 'nurse';
  let mode = 'signin';
  const $ = id => document.getElementById(id);

  function params() { return new URLSearchParams(location.search); }
  function setRole(next) { role = next; sessionStorage.setItem('dropsafe_role', role); update(); }
  function setMode(next) { mode = next; update(); }

  function update() {
    document.querySelectorAll('.role-tab').forEach(tab => tab.classList.toggle('active', tab.dataset.role === role));
    document.querySelectorAll('.auth-tab').forEach(tab => tab.classList.toggle('active', tab.dataset.mode === mode));
    const isAdmin = role === 'admin';
    const isSignup = mode === 'signup' || mode === 'register';
    const isRegister = mode === 'register';
    document.querySelectorAll('.admin-only').forEach(el => el.style.display = isAdmin ? 'block' : 'none');
    document.querySelectorAll('.signup-only').forEach(el => el.style.display = isSignup ? 'block' : 'none');
    document.querySelectorAll('.register-only').forEach(el => el.style.display = isRegister ? 'block' : 'none');
    $('accessHeading').textContent = `${isAdmin ? 'Admin' : 'Nurse'} ${mode === 'signin' ? 'sign in' : mode === 'signup' ? 'sign up' : 'new register'}`;
    $('accessSub').textContent = isAdmin
      ? 'Admins enter the full ward command center with reports, devices, and authority controls.'
      : 'Nurses enter a focused dashboard with assigned beds, patient details, and alerts.';
    $('accessSubmit').textContent = mode === 'signin' ? 'Sign in and continue' : mode === 'signup' ? 'Create account' : 'Register and continue';
    $('accessMessage').textContent = isAdmin ? 'Use ADMIN-DEMO as the demo admin code.' : 'Demo nurse access works with any email and password.';
    $('accessMessage').style.color = '';
  }

  function syncStoreProfile(email) {
    if (typeof DropSafeStore === 'undefined') return;
    const nurseId = role === 'admin' ? 'N-005' : 'N-001';
    DropSafeStore.setCurrentUser(nurseId, role);
    const name = $('fullName').value.trim() || (role === 'admin' ? 'Admin User' : 'Sr. Rekha Nair');
    const employeeId = $('employeeId').value.trim() || nurseId;
    const ward = $('wardName').value.trim() || (role === 'admin' ? 'All Wards' : 'Surgical Ward B');
    DropSafeStore.updateProfile(nurseId, { name, employeeId, ward, email });
  }

  async function submit(event) {
    event.preventDefault();
    const email = $('accessEmail').value.trim();
    const password = $('accessPassword').value.trim();
    const confirm = $('accessConfirm').value.trim();
    if ((mode === 'signup' || mode === 'register') && password !== confirm) return setError('Passwords do not match.');
    if (role === 'admin' && mode === 'register' && $('adminCode').value.trim() && $('adminCode').value.trim() !== 'ADMIN-DEMO') return setError('Invalid demo admin access code.');
    try {
      $('accessSubmit').disabled = true;
      $('accessSubmit').textContent = 'Preparing dashboard...';
      sessionStorage.setItem('dropsafe_role', role);
      sessionStorage.setItem('dropsafe_access_mode', mode);
      if (mode === 'signin') await FirebaseAuth.signIn(email, password, { role });
      else await FirebaseAuth.signUp(email, password, { role });
      syncStoreProfile(email);
      window.location.href = `portal.html?role=${encodeURIComponent(role)}`;
    } catch (error) {
      setError(error.message || 'Access failed.');
      $('accessSubmit').disabled = false;
      update();
    }
  }

  function setError(message) { $('accessMessage').textContent = message; $('accessMessage').style.color = '#dc2626'; }
  document.addEventListener('DOMContentLoaded', () => {
    FirebaseAuth.init();
    role = params().get('role') === 'admin' ? 'admin' : 'nurse';
    mode = ['signin', 'signup', 'register'].includes(params().get('mode')) ? params().get('mode') : 'signin';
    update();
  });
  return { setRole, setMode, submit };
})();
