// Shuvi (שובי) - Client API & State Service

const API_BASE = '/api';

export const AuthState = {
  getToken: () => localStorage.getItem('shuvi_token'),
  setToken: (token) => localStorage.setItem('shuvi_token', token),
  getUser: () => {
    try {
      const u = localStorage.getItem('shuvi_user');
      return u ? JSON.parse(u) : null;
    } catch {
      return null;
    }
  },
  setUser: (user) => localStorage.setItem('shuvi_user', JSON.stringify(user)),
  isAnonymous: () => {
    const user = AuthState.getUser();
    return user && user.role === 'anonymous';
  },
  logout: () => {
    localStorage.removeItem('shuvi_token');
    localStorage.removeItem('shuvi_user');
    window.location.href = '/login.html';
  }
};

export const API = {
  async request(endpoint, options = {}) {
    const token = AuthState.getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(AuthState.isAnonymous() && { 'x-anonymous-user': 'true' }),
      ...options.headers
    };

    try {
      const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401 && !endpoint.includes('/login') && !endpoint.includes('/anonymous')) {
          AuthState.logout();
        }
        throw new Error(data.message || 'שגיאת תקשורת עם השרת');
      }

      return data;
    } catch (err) {
      console.error(`[API Error] ${endpoint}:`, err);
      throw err;
    }
  },

  get: (endpoint) => API.request(endpoint, { method: 'GET' }),
  post: (endpoint, body) => API.request(endpoint, { method: 'POST', body: JSON.stringify(body) }),
  put: (endpoint, body) => API.request(endpoint, { method: 'PUT', body: JSON.stringify(body) }),
  patch: (endpoint, body) => API.request(endpoint, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (endpoint) => API.request(endpoint, { method: 'DELETE' })
};

// Global Toast Notification Helper
export function showToast(message, type = 'info') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span>${type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ'}</span> <div>${message}</div>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(20px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// Navigation Header Renderer
export function setupNavigation(activePage = '') {
  const header = document.querySelector('.app-header');
  if (!header) return;

  const user = AuthState.getUser();

  header.innerHTML = `
    <div style="display: flex; align-items: center; gap: 1.25rem;">
      <a href="/login.html" class="brand">
        <img src="assets/images/shuvi-logo.jpg" alt="שובי" class="brand-logo-img">
        <div class="brand-info">
          <span class="brand-title">שובי</span>
          <span class="brand-slogan">כי לכל דבר יש בית</span>
        </div>
      </a>
      <nav class="nav-links">
        <a href="/scans.html" class="nav-link ${activePage === 'scans' ? 'active' : ''}">🔍 סריקות ופריטים</a>
        ${(user?.role === 'admin' || user?.role === 'administrative') ? `
          <a href="/dashboard.html" class="nav-link ${activePage === 'dashboard' ? 'active' : ''}">📊 לוח בקרה</a>
        ` : ''}
        ${user?.role === 'admin' ? `
          <a href="/admin.html" class="nav-link ${activePage === 'admin' ? 'active' : ''}">⚙️ ניהול מערכת</a>
        ` : ''}
      </nav>
    </div>

    <div class="user-badge">
      ${user ? `
        <img src="${user.profile_picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}" class="user-avatar" alt="User">
        <div>
          <strong style="display:block; font-size:0.85rem;">${user.first_name || 'משתמש'} ${user.last_name || ''}</strong>
          <span style="font-size:0.75rem; color:var(--text-muted); text-transform:capitalize;">${user.role}</span>
        </div>
        <button id="logoutBtn" class="btn btn-secondary btn-sm" style="margin-right:0.5rem;">יציאה</button>
      ` : `
        <a href="/login.html" class="btn btn-primary btn-sm">התחברות</a>
      `}
    </div>
  `;

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => AuthState.logout());
  }
}
