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

// Navigation Header & RTL Off-Canvas Drawer Renderer
export function setupNavigation(activePage = '') {
  const header = document.querySelector('.app-header');
  if (!header) return;

  const user = AuthState.getUser();

  // 1. Render Top App Header (Clean & Uncluttered: profile & logout moved into sidebar)
  header.innerHTML = `
    <div class="header-inner">
      <div class="header-brand-side">
        <button type="button" class="menu-toggle-btn" id="openMenuBtn" aria-label="פתח תפריט צד" title="פתח תפריט">
          <svg class="menu-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" width="22" height="22" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="3" y1="12" x2="21" y2="12"></line>
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <line x1="3" y1="18" x2="21" y2="18"></line>
          </svg>
          <span>תפריט</span>
        </button>

        <a href="/scans.html" class="brand">
          <img src="assets/images/shuvi-logo.jpg" alt="שובי" class="brand-logo-img">
          <div class="brand-info">
            <span class="brand-title">שובי</span>
            <span class="brand-slogan">כי לכל דבר יש בית ❤️</span>
          </div>
        </a>
      </div>

      <!-- Center Prominent CTA: Found an item? Scan here -->
      <div class="header-center-cta">
        <a href="/scan.html" class="btn-report-found-cta desktop-cta" title="מצאתם אבידה? סרקו כאן">
          <svg class="cta-svg-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="7.5"></circle>
            <line x1="21" y1="21" x2="16.5" y2="16.5"></line>
            <path d="M11 8v6M8 11h6" stroke-width="2.2"></path>
          </svg>
          <span class="cta-btn-text">מצאתם אבידה? סרקו כאן</span>
          <span class="cta-sparkle">✨</span>
        </a>
      </div>

      <div class="header-action-side">
        ${user ? `
          <button type="button" class="header-avatar-trigger" id="headerAvatarBtn" aria-label="פתח תפריט ופרופיל משתמש" title="שלום ${user.first_name || 'משתמש'} • לחץ לפתיחת התפריט">
            <img src="${user.profile_picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}" class="header-mini-avatar" alt="User">
          </button>
        ` : `
          <a href="/login.html" class="btn btn-primary btn-sm">התחברות</a>
        `}
      </div>
    </div>
  `;

  // 2. Remove any existing off-canvas elements to prevent duplicates
  document.getElementById('shuviOffcanvasDrawer')?.remove();
  document.getElementById('shuviOffcanvasBackdrop')?.remove();

  // 3. Inject Global RTL Off-Canvas Drawer Container
  const drawerMarkup = `
    <div class="offcanvas-backdrop" id="shuviOffcanvasBackdrop"></div>
    <aside class="offcanvas-drawer" id="shuviOffcanvasDrawer" aria-label="תפריט ניווט ראשי">
      <!-- Drawer Header with prominent large retro logo -->
      <div class="offcanvas-header">
        <button type="button" class="offcanvas-close-btn" id="closeMenuBtn" aria-label="סגור תפריט">✕</button>
        <img src="assets/images/shuvi-logo.jpg" alt="שובי לוגו" class="offcanvas-logo-img">
        <h2 class="offcanvas-title">שובי • Shuvi</h2>
        <div class="offcanvas-ribbon">כי לכל דבר יש בית ❤️</div>
      </div>

      <!-- Navigation Links with Child-Friendly Retro SVG Icons -->
      <nav class="offcanvas-nav">
        <!-- 1. My Items (הפריטים שלי) -->
        <a href="/scans.html" class="offcanvas-link ${activePage === 'items' || activePage === 'scans' ? 'active' : ''}">
          <div class="offcanvas-link-icon-box">
            <!-- Retro House & Heart SVG -->
            <svg class="retro-svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 9.5L12 3l9 6.5V20a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9.5z"></path>
              <path d="M9 22V12h6v10"></path>
              <circle cx="12" cy="7.5" r="1.5" fill="currentColor"></circle>
            </svg>
          </div>
          <div class="offcanvas-link-text">
            <span class="offcanvas-link-label">הפריטים שלי</span>
            <span class="offcanvas-link-desc">צפייה בציוד הילדים, סטטוסים וניהול 🧸</span>
          </div>
          <svg class="offcanvas-link-arrow-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
        </a>

        <!-- 2. Report Found Item / Scan (מצאתם אבידה? סרקו כאן) -->
        <a href="/scan.html" class="offcanvas-link ${activePage === 'scan' ? 'active' : ''}">
          <div class="offcanvas-link-icon-box">
            <!-- Retro Camera & Smart QR Tag SVG -->
            <svg class="retro-svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
              <circle cx="12" cy="13" r="4"></circle>
              <path d="M12 11v4M10 13h4" stroke-width="1.8"></path>
            </svg>
          </div>
          <div class="offcanvas-link-text">
            <span class="offcanvas-link-label">מצאתם אבידה? סרקו כאן</span>
            <span class="offcanvas-link-desc">סריקת קוד QR או הצמדת NFC להשבה מיידית 📷</span>
          </div>
          <svg class="offcanvas-link-arrow-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
        </a>

        <!-- 3. Contact Us (צור קשר) -->
        <a href="/contact.html" class="offcanvas-link ${activePage === 'contact' ? 'active' : ''}">
          <div class="offcanvas-link-icon-box">
            <!-- Retro Mail & Envelope SVG -->
            <svg class="retro-svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="4" width="20" height="16" rx="3"></rect>
              <path d="M22 7l-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>
              <path d="M12 11v.01" stroke-width="3"></path>
            </svg>
          </div>
          <div class="offcanvas-link-text">
            <span class="offcanvas-link-label">צור קשר</span>
            <span class="offcanvas-link-desc">פניות, עזרה ודיווח לצוות בית הספר 💌</span>
          </div>
          <svg class="offcanvas-link-arrow-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
        </a>

        ${(user?.role === 'admin' || user?.role === 'administrative') ? `
          <!-- Dashboard for Staff & Admin -->
          <a href="/dashboard.html" class="offcanvas-link ${activePage === 'dashboard' ? 'active' : ''}">
            <div class="offcanvas-link-icon-box">
              <svg class="retro-svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="7" height="9" rx="1"></rect>
                <rect x="14" y="3" width="7" height="5" rx="1"></rect>
                <rect x="14" y="12" width="7" height="9" rx="1"></rect>
                <rect x="3" y="16" width="7" height="5" rx="1"></rect>
              </svg>
            </div>
            <div class="offcanvas-link-text">
              <span class="offcanvas-link-label">לוח בקרה מוסדי</span>
              <span class="offcanvas-link-desc">מדדי אבדות, השבות ופילוחים 📊</span>
            </div>
            <svg class="offcanvas-link-arrow-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          </a>
        ` : ''}

        ${user?.role === 'admin' ? `
          <!-- Admin Center -->
          <a href="/admin.html" class="offcanvas-link ${activePage === 'admin' ? 'active' : ''}">
            <div class="offcanvas-link-icon-box">
              <svg class="retro-svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
              </svg>
            </div>
            <div class="offcanvas-link-text">
              <span class="offcanvas-link-label">ניהול מערכת</span>
              <span class="offcanvas-link-desc">משתמשים, בתי ספר וכלל הפריטים ⚙️</span>
            </div>
            <svg class="offcanvas-link-arrow-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          </a>
        ` : ''}
      </nav>

      <!-- Drawer Footer with User info & Logout -->
      <div class="offcanvas-footer">
        ${user ? `
          <div class="offcanvas-user-card">
            <img src="${user.profile_picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}" class="offcanvas-user-avatar" alt="${user.name}">
            <div>
              <strong style="display:block; font-size:0.92rem; color:var(--primary);">${user.first_name || 'משתמש'} ${user.last_name || ''}</strong>
              <span style="font-size:0.78rem; color:var(--text-muted); font-weight:600;">${translateRole(user.role)} • בית ספר: ${user.school_name || 'כללי'}</span>
            </div>
          </div>
          <button type="button" id="drawerLogoutBtn" class="offcanvas-logout-btn">
            <span>🚪 יציאה מהחשבון</span>
          </button>
        ` : `
          <a href="/login.html" class="btn btn-primary btn-block">התחברות למערכת ➔</a>
        `}
      </div>
    </aside>
  `;

  document.body.insertAdjacentHTML('beforeend', drawerMarkup);

  // 4. Inject Global Mobile Floating Action Button (FAB)
  document.getElementById('mobileReportFoundFab')?.remove();
  const fabMarkup = `
    <a href="/scan.html" class="btn-report-found-fab mobile-fab" id="mobileReportFoundFab" title="מצאתם אבידה? סרקו כאן" aria-label="מצאתם אבידה? סרקו כאן">
      <svg class="cta-svg-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="11" cy="11" r="7.5"></circle>
        <line x1="21" y1="21" x2="16.5" y2="16.5"></line>
        <path d="M11 8v6M8 11h6" stroke-width="2.2"></path>
      </svg>
      <span class="cta-btn-text">מצאתם אבידה? סרקו כאן</span>
      <span class="cta-sparkle">✨</span>
    </a>
  `;
  document.body.insertAdjacentHTML('beforeend', fabMarkup);

  // 5. Attach Event Listeners
  const openBtn = document.getElementById('openMenuBtn');
  const avatarBtn = document.getElementById('headerAvatarBtn');
  const closeBtn = document.getElementById('closeMenuBtn');
  const drawer = document.getElementById('shuviOffcanvasDrawer');
  const backdrop = document.getElementById('shuviOffcanvasBackdrop');

  function openDrawer() {
    drawer?.classList.add('open');
    backdrop?.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    drawer?.classList.remove('open');
    backdrop?.classList.remove('open');
    document.body.style.overflow = '';
  }

  openBtn?.addEventListener('click', openDrawer);
  avatarBtn?.addEventListener('click', openDrawer);
  closeBtn?.addEventListener('click', closeDrawer);
  backdrop?.addEventListener('click', closeDrawer);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer?.classList.contains('open')) {
      closeDrawer();
    }
  });

  document.getElementById('drawerLogoutBtn')?.addEventListener('click', () => AuthState.logout());
}

function translateRole(role) {
  if (!role) return 'אורח';
  const r = role.toLowerCase();
  if (r.includes('admin')) return 'מנהל מערכת';
  if (r.includes('staff') || r.includes('administrative')) return 'סגל בית ספר';
  if (r.includes('parent') || r.includes('community')) return 'הורה';
  if (r.includes('student')) return 'תלמיד/ה';
  return 'עובר אורח';
}
