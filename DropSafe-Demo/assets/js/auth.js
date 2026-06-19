const FirebaseAuth = (() => {
  const CONFIG = {
    apiKey: 'AIzaSyAohhXIgzrTNuHcXXhWeYbNlrQXC3OzD8o',
    authDomain: 'dropsafe-f2e96.firebaseapp.com',
    databaseURL: 'https://dropsafe-f2e96-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'dropsafe-f2e96',
    storageBucket: 'dropsafe-f2e96.firebasestorage.app',
    messagingSenderId: '378582447973',
    appId: '1:378582447973:web:e10727ce84b08de1ec938c'
  };

  function init() {
    if (!window.firebase) return null;
    if (!firebase.apps.length) firebase.initializeApp(CONFIG);
    return firebase.auth();
  }

  function getAuthErrorMessage(error) {
    if (!error || !error.code) return error?.message || 'Authentication failed.';
    switch (error.code) {
      case 'auth/operation-not-allowed':
        return 'Email/password sign-in is disabled for this Firebase project. Enable it in Firebase console > Authentication > Sign-in method: https://console.firebase.google.com/project/dropsafe-f2e96/authentication/providers';
      case 'auth/invalid-email':
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/email-already-in-use':
      case 'auth/weak-password':
        return error.message;
      default:
        return error.message || 'Authentication failed.';
    }
  }

  function demoUser(email, options = {}) {
    const role = options.role || sessionStorage.getItem('dropsafe_role') || 'nurse';
    return { email, displayName: email ? email.split('@')[0] : role === 'admin' ? 'Demo Admin' : 'Demo Nurse', role, isDemo: true };
  }

  function saveRole(options = {}) {
    if (options.role) sessionStorage.setItem('dropsafe_role', options.role);
  }

  function signIn(email, password, options = {}) {
    saveRole(options);
    const auth = init();
    if (!auth) {
      const user = demoUser(email, options);
      sessionStorage.setItem('dropsafe_demo_user', JSON.stringify(user));
      return Promise.resolve(user);
    }
    return firebase.auth().signInWithEmailAndPassword(email, password)
      .catch(error => { error.message = getAuthErrorMessage(error); throw error; });
  }

  function signUp(email, password, options = {}) {
    saveRole(options);
    const auth = init();
    if (!auth) {
      const user = demoUser(email, options);
      sessionStorage.setItem('dropsafe_demo_user', JSON.stringify(user));
      return Promise.resolve(user);
    }
    return firebase.auth().createUserWithEmailAndPassword(email, password)
      .catch(error => { error.message = getAuthErrorMessage(error); throw error; });
  }

  function signOut() {
    sessionStorage.removeItem('dropsafe_demo_user');
    sessionStorage.removeItem('dropsafe_access_mode');
    if (!window.firebase) return Promise.resolve();
    return firebase.auth().signOut();
  }

  function onAuthStateChanged(fn) {
    if (!window.firebase) {
      const raw = sessionStorage.getItem('dropsafe_demo_user');
      fn(raw ? JSON.parse(raw) : demoUser('demo@dropsafe.health'));
      return;
    }
    init();
    firebase.auth().onAuthStateChanged(user => {
      const role = sessionStorage.getItem('dropsafe_role') || 'nurse';
      if (user) user.role = role;
      fn(user || demoUser('demo@dropsafe.health', { role }));
    });
  }

  function currentUser() {
    if (!window.firebase) {
      const raw = sessionStorage.getItem('dropsafe_demo_user');
      return raw ? JSON.parse(raw) : demoUser('demo@dropsafe.health');
    }
    const user = firebase.auth().currentUser;
    if (user) user.role = sessionStorage.getItem('dropsafe_role') || 'nurse';
    return user || demoUser('demo@dropsafe.health');
  }

  return { init, signIn, signUp, signOut, onAuthStateChanged, currentUser };
})();
