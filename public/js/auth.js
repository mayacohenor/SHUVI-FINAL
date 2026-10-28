import { API, AuthState, showToast } from './api.js';

document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('loginForm');
  const usernameInput = document.getElementById('username');
  const passwordInput = document.getElementById('password');
  const togglePasswordBtn = document.getElementById('togglePasswordBtn');
  const anonymousEntryBtn = document.getElementById('anonymousEntryBtn');

  // If already logged in, redirect based on role
  const existingUser = AuthState.getUser();
  if (existingUser && AuthState.getToken()) {
    redirectByRole(existingUser.role);
    return;
  }

  // Standard SVG Password visibility toggle
  togglePasswordBtn?.addEventListener('click', () => {
    const isPassword = passwordInput.getAttribute('type') === 'password';
    passwordInput.setAttribute('type', isPassword ? 'text' : 'password');
    const eyeIcon = document.getElementById('eyeIcon');
    const eyeSlashIcon = document.getElementById('eyeSlashIcon');
    if (eyeIcon && eyeSlashIcon) {
      if (isPassword) {
        eyeIcon.classList.add('eye-hidden');
        eyeSlashIcon.classList.remove('eye-hidden');
      } else {
        eyeIcon.classList.remove('eye-hidden');
        eyeSlashIcon.classList.add('eye-hidden');
      }
    }
  });

  // Handle standard login
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
      showToast('נא למלא את כל השדות', 'error');
      return;
    }

    try {
      const submitBtn = document.getElementById('submitBtn');
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>מתחבר...</span>';

      const data = await API.post('/auth/login', { username, password });

      AuthState.setToken(data.token);
      AuthState.setUser(data.user);

      showToast(`ברוך הבא, ${data.user.first_name || data.user.name}!`, 'success');

      setTimeout(() => {
        redirectByRole(data.user.role);
      }, 500);
    } catch (err) {
      showToast(err.message || 'שם משתמש או סיסמה שגויים', 'error');
      const submitBtn = document.getElementById('submitBtn');
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<span>התחברות למערכת ➔</span>';
    }
  });

  // Handle Anonymous Entry (No credentials required)
  anonymousEntryBtn?.addEventListener('click', async () => {
    try {
      anonymousEntryBtn.disabled = true;
      const data = await API.post('/auth/anonymous', {});

      AuthState.setToken(data.token);
      AuthState.setUser(data.user);

      showToast('נכנסת כאורח אנונימי (Passerby)', 'info');

      setTimeout(() => {
        window.location.href = '/scan.html';
      }, 400);
    } catch (err) {
      showToast('שגיאה בכניסה כאנונימי', 'error');
      anonymousEntryBtn.disabled = false;
    }
  });
});

function redirectByRole(role) {
  if (role === 'admin') {
    window.location.href = '/admin.html';
  } else if (role === 'administrative') {
    window.location.href = '/dashboard.html';
  } else if (role === 'anonymous') {
    window.location.href = '/scan.html';
  } else {
    // Community Parent/Student
    window.location.href = '/scans.html';
  }
}
