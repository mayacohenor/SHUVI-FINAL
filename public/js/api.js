// Shuvi (שובי) - Client API & State Service

const API_BASE = '/api';

export const AuthState = {
  getToken: () => localStorage.getItem('shuvi_token'),
  setToken: (token) => localStorage.setItem('shuvi_token', token),
  getUser: () => {
    try {
      const u = localStorage.getItem('shuvi_user');
      if (!u) return null;
      const user = JSON.parse(u);
      if (user && typeof user.karma_points === 'undefined') {
        user.karma_points = typeof user.points !== 'undefined' ? user.points : 85;
        localStorage.setItem('shuvi_user', JSON.stringify(user));
      }
      return user;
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

// Password security policy: at least 8 characters, at least one letter, at least one number
export function checkPasswordPolicy(password) {
  const str = password || '';
  const hasLength = str.length >= 8;
  const hasLetter = /[a-zA-Zא-ת]/.test(str);
  const hasNumber = /\d/.test(str);
  return {
    hasLength,
    hasLetter,
    hasNumber,
    isValid: hasLength && hasLetter && hasNumber
  };
}

export function updatePasswordChecklistUI(password, containerEl) {
  const res = checkPasswordPolicy(password);
  if (!containerEl) return res;

  const lenEl = containerEl.querySelector('[id$="CheckLength"]') || containerEl.querySelector('.policy-check-length');
  const letterEl = containerEl.querySelector('[id$="CheckLetter"]') || containerEl.querySelector('.policy-check-letter');
  const numEl = containerEl.querySelector('[id$="CheckNumber"]') || containerEl.querySelector('.policy-check-number');

  if (lenEl) {
    lenEl.classList.toggle('valid', res.hasLength);
    const icon = lenEl.querySelector('.policy-icon');
    if (icon) icon.textContent = res.hasLength ? '✓' : '✕';
  }
  if (letterEl) {
    letterEl.classList.toggle('valid', res.hasLetter);
    const icon = letterEl.querySelector('.policy-icon');
    if (icon) icon.textContent = res.hasLetter ? '✓' : '✕';
  }
  if (numEl) {
    numEl.classList.toggle('valid', res.hasNumber);
    const icon = numEl.querySelector('.policy-icon');
    if (icon) icon.textContent = res.hasNumber ? '✓' : '✕';
  }

  return res;
}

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
          if (token) {
            AuthState.logout();
          }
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

// ========================================================
// Gamification: Karma Points Helpers & State Synchronization
// ========================================================
export function getKarmaPoints() {
  const user = AuthState.getUser();
  if (user && user.role !== 'anonymous') {
    return parseInt(user.karma_points || user.points || '85', 10);
  }
  const guestKarma = localStorage.getItem('shuvi_guest_karma');
  return guestKarma ? parseInt(guestKarma, 10) : 10;
}

export function updateKarmaBadgeUI() {
  const pts = getKarmaPoints();
  const badgeScore = document.getElementById('headerKarmaBadgeScore');
  const badgeBtn = document.getElementById('headerKarmaBadgeBtn');
  const sidebarScore = document.getElementById('sidebarKarmaPointsText');

  if (badgeScore) badgeScore.textContent = pts;
  if (sidebarScore) sidebarScore.textContent = pts;
  if (badgeBtn) {
    badgeBtn.setAttribute('title', `מרכז הקארמה - צברת ${pts} נקודות קארמה! לחץ לצפייה`);
    badgeBtn.setAttribute('aria-label', `מרכז הקארמה - ${pts} נקודות`);
  }

  updateKarmaModalContent(pts);
}

export function updateKarmaModalContent(pts) {
  const user = AuthState.getUser();
  const heroScoreEl = document.getElementById('karmaModalHeroScore');
  const heroHighlightEl = document.getElementById('karmaHeroHighlightPoints');
  const encouragementEl = document.getElementById('karmaHeroEncouragement');

  if (heroScoreEl) heroScoreEl.textContent = pts;
  if (heroHighlightEl) heroHighlightEl.textContent = pts;
  if (encouragementEl) {
    encouragementEl.innerHTML = `צברת <span class="highlight-score" id="karmaHeroHighlightPoints">${pts}</span> נקודות קארמה! כל הכבוד על העזרה לקהילה.`;
  }

  // Milestone target (spec: milestone of 150 points)
  const targetMilestone = pts >= 150 ? (Math.ceil((pts + 1) / 50) * 50) : 150;
  const progressPercent = Math.min(100, Math.max(5, Math.round((pts / targetMilestone) * 100)));
  const remaining = Math.max(0, targetMilestone - pts);

  const fillEl = document.getElementById('karmaMilestoneProgressFill');
  const badgeEl = document.getElementById('karmaMilestonePercentBadge');
  const targetEl = document.getElementById('karmaTargetMilestone');
  const remainingEl = document.getElementById('karmaMilestoneRemaining');
  const currentLabelEl = document.getElementById('karmaStepCurrentLabel');
  const targetLabelEl = document.getElementById('karmaStepTargetLabel');

  if (fillEl) fillEl.style.width = `${progressPercent}%`;
  if (badgeEl) badgeEl.textContent = `${progressPercent}%`;
  if (targetEl) targetEl.textContent = targetMilestone;
  if (remainingEl) {
    remainingEl.textContent = remaining === 0 
      ? 'כל הכבוד! הגעת ליעד הנוכחי 🏆' 
      : `נותרו עוד ${remaining} נקודות למדליית זהב כיתתית! 🏅`;
  }
  if (currentLabelEl) currentLabelEl.textContent = `${pts} נק׳ (עכשיו)`;
  if (targetLabelEl) targetLabelEl.textContent = `${targetMilestone} נק׳ 🎯`;

  // Comparative horizontal bar chart (User vs Class Average)
  const className = user?.grade_class || user?.class_grade || "כיתה ד'2";
  let classAverage = 65;
  try {
    const scores = JSON.parse(localStorage.getItem('shuvi_class_scores') || '{}');
    if (scores[className]) {
      classAverage = Math.max(50, Math.min(130, Math.round(55 + (scores[className] * 0.3))));
    }
  } catch {}

  const classBadge = document.getElementById('karmaComparisonClassBadge');
  const classLabel = document.getElementById('karmaChartClassLabel');
  const userVal = document.getElementById('karmaChartUserVal');
  const classVal = document.getElementById('karmaChartClassVal');
  const userBar = document.getElementById('karmaChartUserBar');
  const classBar = document.getElementById('karmaChartClassBar');
  const standingBadge = document.getElementById('karmaUserStandingBadge');
  const feedbackBox = document.getElementById('karmaComparisonFeedbackBox');
  const feedbackText = document.getElementById('karmaComparisonFeedbackText');

  if (classBadge) classBadge.textContent = className;
  if (classLabel) classLabel.textContent = `ממוצע כיתתי (${className})`;
  if (userVal) userVal.textContent = `${pts} נק׳`;
  if (classVal) classVal.textContent = `${classAverage} נק׳`;

  const maxVal = Math.max(pts, classAverage, 100) * 1.15;
  const userWidth = Math.min(100, Math.max(16, Math.round((pts / maxVal) * 100)));
  const classWidth = Math.min(100, Math.max(16, Math.round((classAverage / maxVal) * 100)));

  if (userBar) userBar.style.width = `${userWidth}%`;
  if (classBar) classBar.style.width = `${classWidth}%`;

  const diff = pts - classAverage;
  if (diff > 0) {
    if (standingBadge) {
      standingBadge.textContent = 'מעל הממוצע! 🚀';
      standingBadge.className = 'badge-tag-user badge-above';
    }
    if (feedbackBox) feedbackBox.className = 'comparison-feedback-box feedback-above';
    if (feedbackText) {
      feedbackText.innerHTML = `מדהים! אתם מובילים ב-<strong>${diff} נקודות</strong> מעל הממוצע הכיתתי ומסייעים לכיתה לזכות בתואר הכיתה המשיבה של בית הספר! 🏆`;
    }
  } else if (diff === 0) {
    if (standingBadge) {
      standingBadge.textContent = 'בדיוק בממוצע 🎯';
      standingBadge.className = 'badge-tag-user badge-equal';
    }
    if (feedbackBox) feedbackBox.className = 'comparison-feedback-box feedback-equal';
    if (feedbackText) {
      feedbackText.innerHTML = `אתם בדיוק בקו הממוצע הכיתתי של <strong>${className}</strong>! עוד סריקה אחת קטנה ואתם מעל הממוצע! ⭐`;
    }
  } else {
    if (standingBadge) {
      standingBadge.textContent = `עוד ${Math.abs(diff)} נק׳ לממוצע 💪`;
      standingBadge.className = 'badge-tag-user badge-below';
    }
    if (feedbackBox) feedbackBox.className = 'comparison-feedback-box feedback-below';
    if (feedbackText) {
      feedbackText.innerHTML = `כל הכבוד על ההשתתפות! עוד <strong>${Math.abs(diff)} נקודות</strong> (סריקה והשבה אחת) ואתם מגיעים לממוצע הכיתתי של <strong>${className}</strong>! 🌟`;
    }
  }
}

// Navigation Header & RTL Off-Canvas Drawer Renderer
export function setupNavigation(activePage = '') {
  const header = document.querySelector('.app-header');
  if (!header) return;

  const user = AuthState.getUser();
  const karmaPoints = getKarmaPoints();

  // 1. Render Top App Header (With Karma Badge and Home Logo)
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

        <a href="/scans.html" class="brand" title="חזרה לדף הבית - הפריטים שלי">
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
        <!-- Karma Badge (Header): Dynamic indicator showing total accumulated points -->
        <button type="button" class="header-karma-badge-btn" id="headerKarmaBadgeBtn" aria-label="מרכז הקארמה" title="מרכז הקארמה - צברת ${karmaPoints} נקודות קארמה! לחץ לצפייה">
          <span class="karma-badge-icon">
            <svg class="karma-star-svg" width="18" height="18" viewBox="0 0 24 24" fill="#FFB800" stroke="#E67E22" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
          </span>
          <span class="karma-badge-score" id="headerKarmaBadgeScore">${karmaPoints}</span>
          <span class="karma-badge-label">קארמה</span>
        </button>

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
      <!-- Drawer Header with clickable retro logo shortcut & clean slogan -->
      <div class="offcanvas-header">
        <button type="button" class="offcanvas-close-btn" id="closeMenuBtn" aria-label="סגור תפריט" title="סגור תפריט">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
        <a href="/scans.html" class="offcanvas-logo-link" id="sidebarLogoLink" title="חזרה לדף הבית - הפריטים שלי">
          <img src="assets/images/shuvi-logo.jpg" alt="שובי לוגו" class="offcanvas-logo-img sidebar-logo">
        </a>
        <h2 class="offcanvas-title"><a href="/scans.html" class="offcanvas-title-link" title="חזרה לדף הבית">Shuvi • שובי</a></h2>
        <p class="offcanvas-slogan">כי לכל דבר יש בית ❤️</p>
      </div>

      <!-- Navigation Links with Child-Friendly Retro SVG Icons -->
      <nav class="offcanvas-nav">
        <!-- 1. My Items (הפריטים שלי) -->
        <a href="/scans.html" class="offcanvas-link ${activePage === 'items' || activePage === 'scans' ? 'active' : ''}">
          <div class="offcanvas-link-icon-box">
            <!-- Retro House & Heart SVG -->
            <svg class="retro-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 9.5L12 3l9 6.5V20a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9.5z"></path>
              <path d="M9 22V12h6v10"></path>
              <circle cx="12" cy="7.5" r="1.5" fill="currentColor"></circle>
            </svg>
          </div>
          <div class="offcanvas-link-text">
            <span class="offcanvas-link-label">הפריטים שלי</span>
            <span class="offcanvas-link-desc">צפייה בציוד הילדים, סטטוסים וניהול 🧸</span>
          </div>
        </a>

        <!-- 2. Karma Hub (מרכז הקארמה) -->
        <button type="button" class="offcanvas-link offcanvas-karma-link" id="sidebarKarmaLink" title="מרכז הקארמה וההשבות">
          <div class="offcanvas-link-icon-box karma-icon-box">
            <svg class="retro-svg" width="22" height="22" viewBox="0 0 24 24" fill="#FFB800" stroke="#D49B55" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
          </div>
          <div class="offcanvas-link-text">
            <span class="offcanvas-link-label">מרכז הקארמה</span>
            <span class="offcanvas-link-desc">צברת <strong id="sidebarKarmaPointsText">${karmaPoints}</strong> נקודות קארמה ⭐</span>
          </div>
        </button>

        <!-- 3. Report Found Item / Scan (מצאתם אבידה? סרקו כאן) -->
        <a href="/scan.html" class="offcanvas-link ${activePage === 'scan' ? 'active' : ''}">
          <div class="offcanvas-link-icon-box">
            <!-- Retro Camera & Smart QR Tag SVG -->
            <svg class="retro-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
              <circle cx="12" cy="13" r="4"></circle>
              <path d="M12 11v4M10 13h4" stroke-width="1.8"></path>
            </svg>
          </div>
          <div class="offcanvas-link-text">
            <span class="offcanvas-link-label">מצאתם אבידה? סרקו כאן</span>
            <span class="offcanvas-link-desc">סריקת קוד QR או הצמדת NFC להשבה מיידית 📷</span>
          </div>
        </a>

        <!-- 3. Messages & Inquiries (הודעות ופניות) -->
        <a href="/contact.html" class="offcanvas-link ${activePage === 'contact' ? 'active' : ''}">
          <div class="offcanvas-link-icon-box" style="position:relative;">
            <!-- Retro Mail & Envelope SVG -->
            <svg class="retro-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="4" width="20" height="16" rx="3"></rect>
              <path d="M22 7l-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>
              <path d="M12 11v.01" stroke-width="3"></path>
            </svg>
            <span class="sidebar-unread-badge" id="sidebarInboxBadge" style="display:none;">0</span>
          </div>
          <div class="offcanvas-link-text">
            <span class="offcanvas-link-label">הודעות ופניות</span>
            <span class="offcanvas-link-desc">תיבת הודעות, פניות ומענה מצוות המוסד 💌</span>
          </div>
        </a>

        ${(user?.role === 'admin' || user?.role === 'administrative') ? `
          <!-- Dashboard for Staff & Admin -->
          <a href="/dashboard.html" class="offcanvas-link ${activePage === 'dashboard' ? 'active' : ''}">
            <div class="offcanvas-link-icon-box">
              <svg class="retro-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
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
          </a>

          <!-- Unregistered Lost Items View (Global) -->
          <a href="/admin.html#unregistered" class="offcanvas-link ${activePage === 'unregistered' ? 'active' : ''}">
            <div class="offcanvas-link-icon-box">
              <svg class="retro-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#C0392B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                <line x1="12" y1="9" x2="12" y2="13"></line>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
              </svg>
            </div>
            <div class="offcanvas-link-text">
              <span class="offcanvas-link-label">פריטים אבודים שאינם במאגר</span>
              <span class="offcanvas-link-desc">מעקב גלובלי אחר סריקות ללא תגית רשומה ⚠️</span>
            </div>
          </a>

          <!-- Admin Center -->
          <a href="/admin.html" class="offcanvas-link ${activePage === 'admin' ? 'active' : ''}">
            <div class="offcanvas-link-icon-box">
              <svg class="retro-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
              </svg>
            </div>
            <div class="offcanvas-link-text">
              <span class="offcanvas-link-label">ניהול מערכת</span>
              <span class="offcanvas-link-desc">משתמשים, בתי ספר וכלל הפריטים ⚙️</span>
            </div>
          </a>

          <!-- Interactive Demo Portal & Cloud Gallery (Admin Shortcut) -->
          <a href="/docs/media/index.html" target="_blank" rel="noopener" class="offcanvas-link" id="sidebarAdminGalleryLink">
            <div class="offcanvas-link-icon-box">
              <svg class="retro-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2E7D5B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
                <line x1="8" y1="21" x2="16" y2="21"></line>
                <line x1="12" y1="17" x2="12" y2="21"></line>
              </svg>
            </div>
            <div class="offcanvas-link-text">
              <span class="offcanvas-link-label">מרכז הדגמות וגלריית תוצרים</span>
              <span class="offcanvas-link-desc">אב-טיפוס, API, Power BI ודוחות בדיקה 🎯</span>
            </div>
          </a>
        ` : ''}
      </nav>

      <!-- Drawer Footer with User info & Subtle Secondary Logout -->
      <div class="offcanvas-footer">
        ${user ? `
          <div class="offcanvas-user-card" id="sidebarUserProfileTrigger" role="button" tabindex="0" title="לחץ לעריכת הפרופיל האישי שלך">
            <img src="${user.profile_picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}" class="offcanvas-user-avatar" id="sidebarUserAvatarImg" alt="${user.first_name || 'משתמש'}">
            <div class="offcanvas-user-info">
              <strong class="offcanvas-user-name" id="sidebarUserNameText">${user.first_name || 'משתמש'} ${user.last_name || ''}</strong>
              <span class="offcanvas-user-meta" id="sidebarUserMetaText">${translateRole(user.role)} • בית ספר: ${user.school_name || 'כללי'}</span>
            </div>
            <button type="button" class="offcanvas-user-card-edit-badge" id="sidebarCardEditBadgeBtn" title="עריכת פרופיל אישי" aria-label="עריכת פרופיל אישי">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 20h9"></path>
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
              </svg>
            </button>
          </div>
          <div class="offcanvas-footer-actions">
            <button type="button" id="drawerLogoutBtn" class="offcanvas-action-pill-btn offcanvas-logout-btn" title="יציאה מהחשבון" aria-label="יציאה מהחשבון">
              <svg class="logout-icon-svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" y1="12" x2="9" y2="12"></line>
              </svg>
              <span>יציאה</span>
            </button>
          </div>
        ` : `
          <a href="/login.html" class="btn btn-primary btn-block">התחברות למערכת ➔</a>
        `}
      </div>
    </aside>
  `;

  document.body.insertAdjacentHTML('beforeend', drawerMarkup);

  // 4. Inject Global User Profile Edit Modal
  document.getElementById('userProfileEditModal')?.remove();
  const profileModalMarkup = `
    <div class="modal-overlay" id="userProfileEditModal" aria-hidden="true">
      <div class="modal-card modal-form-card profile-edit-modal-card">
        <div class="modal-header">
          <div class="modal-header-text">
            <h3 class="modal-title" style="font-weight:900; color:var(--primary); font-size:1.35rem; display:flex; align-items:center; gap:0.5rem;">
              <span>👤 עריכת פרופיל אישי</span>
            </h3>
            <p class="modal-subtitle" style="font-size:0.86rem; color:var(--text-muted); margin-top:0.25rem;">
              עדכון פרטי המשתמש, דוא"ל, תמונת פרופיל וניהול ילדי המשפחה
            </p>
          </div>
          <button type="button" class="modal-close" id="closeProfileModalBtn" aria-label="סגור חלון">&times;</button>
        </div>

        <form id="userProfileEditForm" class="retro-craft-form">
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label" for="profileFirstName">שם פרטי *</label>
              <input type="text" id="profileFirstName" class="form-input" placeholder="למשל: מאיה" required autocomplete="off">
            </div>
            <div class="form-group">
              <label class="form-label" for="profileLastName">שם משפחה *</label>
              <input type="text" id="profileLastName" class="form-input" placeholder="למשל: כהן-אור" required autocomplete="off">
            </div>
          </div>

          <div class="form-group" style="margin-top:0.85rem;">
            <label class="form-label" for="profileEmail">כתובת דוא"ל (Email) *</label>
            <input type="email" id="profileEmail" class="form-input" placeholder="למשל: maya@shuvi.co.il" dir="ltr" required autocomplete="off">
          </div>

          <!-- Profile Picture File Upload -->
          <div class="form-group" style="margin-top:0.85rem;">
            <label class="form-label">תמונת פרופיל</label>
            <div class="file-upload-wrapper profile-file-wrapper">
              <label for="profilePicFileInput" class="file-upload-box">
                <input type="file" id="profilePicFileInput" class="file-upload-input" accept="image/*">
                <div class="file-upload-content">
                  <span class="file-upload-icon">📷</span>
                  <span class="file-upload-text" id="profilePicFileLabel">בחר תמונה מהמכשיר (PNG, JPG, WebP)</span>
                </div>
              </label>
              <div class="avatar-preview-box" id="profilePicPreviewContainer" style="display:none;">
                <img id="profilePicPreviewImg" src="" alt="תצוגה מקדימה" class="avatar-preview-thumb">
                <button type="button" id="removeProfilePicBtn" class="avatar-remove-btn" title="הסר תמונה">✕</button>
              </div>
            </div>
          </div>

          <!-- Nested Section: Password Change Section in Edit Profile Modal -->
          <div class="profile-password-section" style="margin-top:1.15rem; background:#FAF5EF; border:1.8px solid var(--border); border-radius:18px; padding:1.15rem;">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:0.75rem;">
              <h4 style="font-weight:800; color:var(--primary); font-size:1.02rem; margin:0; display:flex; align-items:center; gap:0.45rem;">
                <span>🔒 שינוי סיסמה</span>
              </h4>
              <span style="font-size:0.78rem; color:var(--text-muted); font-weight:600;">(השאר ריק אם אינך מעוניין לשנות)</span>
            </div>

            <div class="form-grid-2">
              <div class="form-group">
                <label class="form-label" for="profileNewPassword">סיסמה חדשה</label>
                <div class="input-wrapper">
                  <input type="password" id="profileNewPassword" class="form-input" placeholder="הזן סיסמה חדשה" autocomplete="new-password">
                </div>
              </div>
              <div class="form-group">
                <label class="form-label" for="profileConfirmPassword">אימות סיסמה חדשה</label>
                <div class="input-wrapper">
                  <input type="password" id="profileConfirmPassword" class="form-input" placeholder="הקלד שוב לאימות" autocomplete="new-password">
                </div>
              </div>
            </div>

            <!-- Live Validation Checklist for Profile Password -->
            <div class="password-policy-checklist" id="profilePasswordChecklist" style="margin-top:0.65rem; display:none;">
              <div class="policy-item" id="profilePwCheckLength">
                <span class="policy-icon">✕</span>
                <span class="policy-text">8 תווים לפחות</span>
              </div>
              <div class="policy-item" id="profilePwCheckLetter">
                <span class="policy-icon">✕</span>
                <span class="policy-text">מכיל אותיות</span>
              </div>
              <div class="policy-item" id="profilePwCheckNumber">
                <span class="policy-icon">✕</span>
                <span class="policy-text">מכיל מספרים</span>
              </div>
            </div>

            <!-- Password Match Error Message -->
            <div class="password-match-feedback" id="profilePasswordMatchFeedback" style="display:none;">
              <span>⚠️ הסיסמאות אינן תואמות</span>
            </div>
          </div>

          <!-- Nested Section: Family Children Management -->
          <div class="profile-children-section">
            <div class="profile-children-header">
              <div class="profile-children-header-text">
                <span class="profile-children-badge">👨‍👩‍👧‍👦 המשפחה שלי</span>
                <h4 class="profile-children-title">ניהול ילדי המשפחה</h4>
                <p class="profile-children-desc">שיוך ילדים, מוסדות חינוך וסריקת חפצים אישיים</p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="profileAddChildBtn">
                <span>+ הוספת ילד/ה</span>
              </button>
            </div>

            <!-- Children dynamic list -->
            <div class="profile-children-list" id="profileChildrenList">
              <!-- Rendered dynamically -->
            </div>

            <div class="profile-children-footer">
              <button type="button" class="btn-link-action" id="profileManageAllChildrenBtn">
                <span>מעבר לניהול ילדים ופריטים מלא ➔</span>
              </button>
            </div>
          </div>

          <!-- Modal Footer Actions with Save Changes -->
          <div class="modal-form-actions" style="margin-top:1.5rem; display:flex; justify-content:space-between; align-items:center; gap:0.75rem;">
            <button type="button" class="btn btn-secondary" id="cancelProfileModalBtn">ביטול</button>
            <button type="submit" id="saveProfileBtn" class="btn btn-primary btn-save-profile" style="padding:0.75rem 1.75rem; font-weight:800; border-radius:9999px;">
              <span>💾 שמור שינויים</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', profileModalMarkup);

  // 5. Inject Global Mobile Floating Action Button (FAB)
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

  // 6. Inject Global Karma Center Hub Modal
  document.getElementById('karmaCenterModal')?.remove();
  const karmaModalMarkup = `
    <div class="modal-overlay" id="karmaCenterModal" aria-hidden="true">
      <div class="modal-card karma-modal-card">
        <div class="karma-modal-header">
          <div class="karma-modal-header-text">
            <span class="karma-header-badge">💛 קהילת שובי</span>
            <h3 class="karma-modal-title">מרכז הקארמה וההשבות</h3>
          </div>
          <button type="button" class="modal-close" id="closeKarmaModalBtn" aria-label="סגור חלון">&times;</button>
        </div>

        <!-- 1. Hero Encouragement Card -->
        <div class="karma-hero-card">
          <div class="karma-hero-icon-wrap">
            <svg class="karma-hero-star-svg" width="58" height="58" viewBox="0 0 24 24" fill="#FFB800" stroke="#E67E22" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
            <span class="karma-sparkle-1">✨</span>
            <span class="karma-sparkle-2">⭐</span>
          </div>

          <div class="karma-points-counter-box">
            <span class="karma-counter-num" id="karmaModalHeroScore">${karmaPoints}</span>
            <span class="karma-counter-suffix">נקודות קארמה</span>
          </div>

          <h4 class="karma-hero-encouragement" id="karmaHeroEncouragement">
            צברת <span class="highlight-score" id="karmaHeroHighlightPoints">${karmaPoints}</span> נקודות קארמה! כל הכבוד על העזרה לקהילה.
          </h4>
          <p class="karma-hero-subtext" id="karmaHeroSubtext">
            כל פעולת סריקה, דיווח והשבה עוזרת לחפצים אבודים לחזור הביתה בבטחה ❤️
          </p>
        </div>

        <!-- 2. Next Milestone Progress Bar -->
        <div class="karma-milestone-card">
          <div class="milestone-card-header">
            <div class="milestone-title-group">
              <span class="milestone-icon">🎯</span>
              <div>
                <strong class="milestone-title">היעד הבא: <span id="karmaTargetMilestone">150</span> נקודות</strong>
                <span class="milestone-subtitle" id="karmaMilestoneRemaining">התקדמות למדליית זהב קהילתית 🏅</span>
              </div>
            </div>
            <span class="milestone-percent-badge" id="karmaMilestonePercentBadge">57%</span>
          </div>

          <div class="milestone-progress-track">
            <div class="milestone-progress-fill" id="karmaMilestoneProgressFill" style="width: 57%;">
              <div class="progress-shine"></div>
            </div>
          </div>

          <div class="milestone-steps-labels">
            <span class="step-label start">0 נק׳</span>
            <span class="step-label current" id="karmaStepCurrentLabel">${karmaPoints} נק׳ (עכשיו)</span>
            <span class="step-label target" id="karmaStepTargetLabel">150 נק׳ 🏆</span>
          </div>
        </div>

        <!-- 3. Comparative Bar Chart vs Class Average -->
        <div class="karma-comparison-card">
          <div class="comparison-card-header">
            <div class="comparison-title-box">
              <span class="comparison-icon">📊</span>
              <h4 class="comparison-title">תחרות בריאה: השוואה לממוצע הכיתתי</h4>
            </div>
            <span class="class-name-badge" id="karmaComparisonClassBadge">כיתה ד'2</span>
          </div>
          <p class="comparison-desc">ראו כיצד התרומה האישית שלכם מקדמת את הכיתה והשכבה שלכם!</p>

          <div class="comparison-chart-bars">
            <!-- User Bar -->
            <div class="comparison-bar-row user-bar-row">
              <div class="bar-meta-row">
                <span class="bar-owner-label">
                  <span class="bar-avatar-mini">⭐</span>
                  <strong>הנקודות שלך</strong>
                  <span class="badge-tag-user badge-above" id="karmaUserStandingBadge">מעל הממוצע! 🚀</span>
                </span>
                <span class="bar-val-text" id="karmaChartUserVal">${karmaPoints} נק׳</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill user-fill" id="karmaChartUserBar" style="width: 74%;">
                  <span class="bar-inner-text">אתם כאן 👈</span>
                </div>
              </div>
            </div>

            <!-- Class Average Bar -->
            <div class="comparison-bar-row class-bar-row">
              <div class="bar-meta-row">
                <span class="bar-owner-label">
                  <span class="bar-avatar-mini">🏫</span>
                  <span id="karmaChartClassLabel">ממוצע כיתתי (כיתה ד'2)</span>
                </span>
                <span class="bar-val-text" id="karmaChartClassVal">65 נק׳</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill class-fill" id="karmaChartClassBar" style="width: 56%;">
                  <span class="bar-inner-text">ממוצע</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Motivational Feedback Box -->
          <div class="comparison-feedback-box feedback-above" id="karmaComparisonFeedbackBox">
            <span class="feedback-icon">🎉</span>
            <p class="feedback-text" id="karmaComparisonFeedbackText">
              מדהים! אתם מובילים מעל הממוצע הכיתתי ומסייעים לכיתה לזכות בתואר הכיתה המשיבה של בית הספר! 🏆
            </p>
          </div>
        </div>

        <!-- 4. Gamified Points Tips Guide -->
        <div class="karma-actions-guide-card">
          <h4 class="actions-guide-title">
            <span>💡 איך צוברים עוד נקודות קארמה?</span>
          </h4>
          <div class="actions-guide-grid">
            <div class="guide-item">
              <div class="guide-item-icon">📷</div>
              <div class="guide-item-info">
                <strong>סריקה והשבת חפץ שנמצא</strong>
                <span>דיווח על פריט שנמצא והחזרתו למשפחה</span>
              </div>
              <span class="guide-pts-badge">+10 נק׳</span>
            </div>
            <div class="guide-item">
              <div class="guide-item-icon">🏫</div>
              <div class="guide-item-info">
                <strong>השארת חפץ אצל השומר/מזכירות</strong>
                <span>מסירה מהירה ובטוחה במוסד הלימודי</span>
              </div>
              <span class="guide-pts-badge">+10 נק׳</span>
            </div>
            <div class="guide-item">
              <div class="guide-item-icon">🏷️</div>
              <div class="guide-item-info">
                <strong>סימון ציוד בית ספר אישי</strong>
                <span>הצמדת תגית שובי לכל מעיל, קלמר ובקבוק</span>
              </div>
              <span class="guide-pts-badge">+5 נק׳</span>
            </div>
          </div>
        </div>

        <!-- Modal Footer -->
        <div class="karma-modal-footer" style="margin-top:0.5rem;">
          <button type="button" class="btn btn-primary btn-block" id="closeKarmaHubFooterBtn" style="border-radius:18px; padding:0.75rem 1.25rem; font-weight:800; font-size:1rem;">
            סגור וחזור לאפליקציה ✨
          </button>
        </div>

      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', karmaModalMarkup);

  // 7. Attach Drawer & Karma Event Listeners
  const openBtn = document.getElementById('openMenuBtn');
  const avatarBtn = document.getElementById('headerAvatarBtn');
  const closeBtn = document.getElementById('closeMenuBtn');
  const drawer = document.getElementById('shuviOffcanvasDrawer');
  const backdrop = document.getElementById('shuviOffcanvasBackdrop');

  // Sidebar logo shortcut (clicks back to default home page /scans.html)
  const sidebarLogoLink = document.getElementById('sidebarLogoLink');
  sidebarLogoLink?.addEventListener('click', () => {
    closeDrawer();
  });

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

  // Karma Modal logic
  const karmaModal = document.getElementById('karmaCenterModal');
  const karmaBadgeBtn = document.getElementById('headerKarmaBadgeBtn');
  const sidebarKarmaBtn = document.getElementById('sidebarKarmaLink');
  const closeKarmaBtn = document.getElementById('closeKarmaModalBtn');
  const closeKarmaFooterBtn = document.getElementById('closeKarmaHubFooterBtn');

  function openKarmaModal() {
    closeDrawer();
    const pts = getKarmaPoints();
    updateKarmaModalContent(pts);
    karmaModal?.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeKarmaModal() {
    karmaModal?.classList.remove('active');
    document.body.style.overflow = '';
  }

  karmaBadgeBtn?.addEventListener('click', openKarmaModal);
  sidebarKarmaBtn?.addEventListener('click', openKarmaModal);
  closeKarmaBtn?.addEventListener('click', closeKarmaModal);
  closeKarmaFooterBtn?.addEventListener('click', closeKarmaModal);
  karmaModal?.addEventListener('click', (e) => {
    if (e.target === karmaModal) closeKarmaModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (karmaModal?.classList.contains('active')) {
        closeKarmaModal();
      } else if (profileModal?.classList.contains('active')) {
        closeProfileModal();
      } else if (drawer?.classList.contains('open')) {
        closeDrawer();
      }
    }
  });

  document.getElementById('drawerLogoutBtn')?.addEventListener('click', () => AuthState.logout());

  // 7. Setup Edit Profile Modal Logic
  const profileModal = document.getElementById('userProfileEditModal');
  const profileForm = document.getElementById('userProfileEditForm');
  const profileTriggerCard = document.getElementById('sidebarUserProfileTrigger');
  const profilePencilBtn = document.getElementById('sidebarCardEditBadgeBtn');
  const closeProfileBtn = document.getElementById('closeProfileModalBtn');
  const cancelProfileBtn = document.getElementById('cancelProfileModalBtn');
  const profilePicInput = document.getElementById('profilePicFileInput');
  const profilePicPreviewContainer = document.getElementById('profilePicPreviewContainer');
  const profilePicPreviewImg = document.getElementById('profilePicPreviewImg');
  const removeProfilePicBtn = document.getElementById('removeProfilePicBtn');
  const profilePicLabel = document.getElementById('profilePicFileLabel');
  const profileChildrenList = document.getElementById('profileChildrenList');
  const profileAddChildBtn = document.getElementById('profileAddChildBtn');
  const profileManageAllBtn = document.getElementById('profileManageAllChildrenBtn');

  let currentProfilePicData = '';

  // Setup placeholder clear on focus (Retro UI system standard)
  profileForm?.querySelectorAll('input[placeholder]').forEach(inp => {
    inp.addEventListener('focus', () => {
      inp.dataset.savedPlaceholder = inp.placeholder;
      inp.placeholder = '';
    });
    inp.addEventListener('blur', () => {
      if (inp.dataset.savedPlaceholder) {
        inp.placeholder = inp.dataset.savedPlaceholder;
      }
    });
  });

  function renderProfileChildrenList() {
    if (!profileChildrenList) return;
    const children = window._shuviChildren || [];
    if (!children || children.length === 0) {
      profileChildrenList.innerHTML = `
        <div style="text-align:center; padding:1rem; color:var(--text-muted); font-size:0.86rem;">
          <p>טרם נרשמו ילדים למשפחה</p>
          <button type="button" class="btn-link-action" id="profileAddFirstChildBtn" style="margin-top:0.35rem; font-size:0.82rem;">+ לחץ כאן להוספת ילד/ה ראשון/ה</button>
        </div>
      `;
      document.getElementById('profileAddFirstChildBtn')?.addEventListener('click', () => {
        closeProfileModal();
        if (document.getElementById('openAddChildModalBtn')) {
          document.getElementById('openAddChildModalBtn').click();
        } else {
          window.location.href = '/scans.html';
        }
      });
      return;
    }

    profileChildrenList.innerHTML = children.map(child => {
      const emoji = (child.gender === 'female' || (child.name || '').includes('יעל')) ? '👧' : '👦';
      const cName = (child.name || `${child.first_name || ''} ${child.last_name || ''}`).trim();
      const schoolName = (child.school_name || '').trim();
      let cClass = '';
      if (schoolName.includes('גן')) {
        cClass = schoolName;
        if (cClass.includes('גן חובה כלנית')) cClass = 'גן כלנית';
        else if (cClass.includes('גן חובה ')) cClass = cClass.replace('גן חובה ', 'גן ');
        else if (cClass.includes('גן טרום חובה ')) cClass = cClass.replace('גן טרום חובה ', 'גן ');
      } else {
        let gClass = (child.grade_class || '').trim();
        if (!gClass || gClass.includes('גן') || gClass.includes('בית ספר') || gClass.includes('תלמיד')) {
          if (child.id === 7 || (child.name || '').includes('נוגה')) gClass = "א'1";
          else if (child.id === 3 || (child.name || '').includes('עמית')) gClass = "ד'2";
          else gClass = "ב'2";
        }
        gClass = gClass.replace(/^כיתה\s*/, '').trim();
        cClass = `כיתה ${gClass}`;
      }

      return `
        <div class="profile-child-row">
          <div class="profile-child-avatar">${emoji}</div>
          <div class="profile-child-info">
            <span class="profile-child-name">${cName}</span>
            <span class="profile-child-class">${cClass}</span>
          </div>
          <div class="profile-child-actions">
            <button type="button" class="profile-child-btn-edit" data-id="${child.id}" title="עריכת פרטי ${cName}" aria-label="עריכה">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>
              </svg>
            </button>
            <button type="button" class="profile-child-btn-delete" data-id="${child.id}" title="מחיקת ${cName}" aria-label="מחיקה">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </button>
          </div>
        </div>
      `;
    }).join('');

    // Attach row edit/delete triggers
    profileChildrenList.querySelectorAll('.profile-child-btn-edit').forEach(btn => {
      btn.addEventListener('click', () => {
        const cId = btn.dataset.id;
        closeProfileModal();
        if (window._shuviOpenEditChild) {
          window._shuviOpenEditChild(cId);
        } else {
          window.location.href = '/scans.html';
        }
      });
    });

    profileChildrenList.querySelectorAll('.profile-child-btn-delete').forEach(btn => {
      btn.addEventListener('click', () => {
        const cId = btn.dataset.id;
        if (window._shuviDeleteChild) {
          window._shuviDeleteChild(cId);
          setTimeout(renderProfileChildrenList, 300);
        } else {
          window.location.href = '/scans.html';
        }
      });
    });
  }

  function openProfileModal() {
    closeDrawer();
    const currentUser = AuthState.getUser();
    if (!currentUser) {
      window.location.href = '/login.html';
      return;
    }

    const firstNameInp = document.getElementById('profileFirstName');
    const lastNameInp = document.getElementById('profileLastName');
    const emailInp = document.getElementById('profileEmail');

    if (firstNameInp) firstNameInp.value = currentUser.first_name || '';
    if (lastNameInp) lastNameInp.value = currentUser.last_name || '';
    if (emailInp) emailInp.value = currentUser.email || '';

    currentProfilePicData = currentUser.profile_picture || '';
    if (currentProfilePicData && profilePicPreviewImg && profilePicPreviewContainer) {
      profilePicPreviewImg.src = currentProfilePicData;
      profilePicPreviewContainer.style.display = 'block';
      if (profilePicLabel) profilePicLabel.textContent = 'תמונת פרופיל קיימת (לחץ להחלפה)';
    } else if (profilePicPreviewContainer) {
      profilePicPreviewContainer.style.display = 'none';
      if (profilePicLabel) profilePicLabel.textContent = 'בחר תמונה מהמכשיר (PNG, JPG, WebP)';
    }

    // Reset password fields and checklist
    const newPwInp = document.getElementById('profileNewPassword');
    const confirmPwInp = document.getElementById('profileConfirmPassword');
    const pwChecklist = document.getElementById('profilePasswordChecklist');
    const matchFeedback = document.getElementById('profilePasswordMatchFeedback');
    const saveBtn = document.getElementById('saveProfileBtn');

    if (newPwInp) {
      newPwInp.value = '';
      newPwInp.classList.remove('input-error', 'input-valid');
    }
    if (confirmPwInp) {
      confirmPwInp.value = '';
      confirmPwInp.classList.remove('input-error', 'input-valid');
    }
    if (pwChecklist) {
      pwChecklist.style.display = 'none';
      updatePasswordChecklistUI('', pwChecklist);
    }
    if (matchFeedback) {
      matchFeedback.style.display = 'none';
    }
    if (saveBtn) {
      saveBtn.disabled = false;
    }

    renderProfileChildrenList();

    profileModal?.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeProfileModal() {
    profileModal?.classList.remove('active');
    document.body.style.overflow = '';
  }

  profilePencilBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    openProfileModal();
  });
  profileTriggerCard?.addEventListener('click', openProfileModal);
  closeProfileBtn?.addEventListener('click', closeProfileModal);
  cancelProfileBtn?.addEventListener('click', closeProfileModal);

  profileModal?.addEventListener('click', (e) => {
    if (e.target === profileModal) closeProfileModal();
  });

  // Profile picture file upload
  profilePicInput?.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('נא לבחור קובץ תמונה תקין', 'error');
      profilePicInput.value = '';
      return;
    }

    const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB limit
    if (file.size > MAX_FILE_SIZE) {
      showToast('הקובץ גדול מדי, אנא בחר תמונה עד 5MB', 'error');
      profilePicInput.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      currentProfilePicData = loadEvent.target.result;
      if (profilePicPreviewImg) profilePicPreviewImg.src = currentProfilePicData;
      if (profilePicPreviewContainer) profilePicPreviewContainer.style.display = 'block';
      if (profilePicLabel) profilePicLabel.textContent = file.name;
    };
    reader.readAsDataURL(file);
  });

  removeProfilePicBtn?.addEventListener('click', () => {
    currentProfilePicData = '';
    if (profilePicInput) profilePicInput.value = '';
    if (profilePicPreviewContainer) profilePicPreviewContainer.style.display = 'none';
    if (profilePicLabel) profilePicLabel.textContent = 'בחר תמונה מהמכשיר (PNG, JPG, WebP)';
  });

  // Children section action buttons
  profileAddChildBtn?.addEventListener('click', () => {
    closeProfileModal();
    if (document.getElementById('openAddChildModalBtn')) {
      document.getElementById('openAddChildModalBtn').click();
    } else {
      window.location.href = '/scans.html';
    }
  });

  profileManageAllBtn?.addEventListener('click', () => {
    closeProfileModal();
    if (document.getElementById('openMyChildrenModalBtn')) {
      document.getElementById('openMyChildrenModalBtn').click();
    } else {
      window.location.href = '/scans.html';
    }
  });

  // Password Policy Live Validation & Match Validation (Edit Profile)
  const newPwInp = document.getElementById('profileNewPassword');
  const confirmPwInp = document.getElementById('profileConfirmPassword');
  const pwChecklist = document.getElementById('profilePasswordChecklist');
  const matchFeedback = document.getElementById('profilePasswordMatchFeedback');

  function validateProfilePasswords() {
    const newPw = (newPwInp?.value || '').trim();
    const confirmPw = (confirmPwInp?.value || '').trim();
    const saveBtn = document.getElementById('saveProfileBtn');

    // If both empty -> user is not changing password -> allow saving
    if (!newPw && !confirmPw) {
      if (pwChecklist) pwChecklist.style.display = 'none';
      if (matchFeedback) matchFeedback.style.display = 'none';
      newPwInp?.classList.remove('input-error', 'input-valid');
      confirmPwInp?.classList.remove('input-error', 'input-valid');
      if (saveBtn) saveBtn.disabled = false;
      return true;
    }

    // User started typing password
    if (pwChecklist) pwChecklist.style.display = 'flex';
    const policy = updatePasswordChecklistUI(newPw, pwChecklist);

    let matchOk = false;
    if (confirmPw.length > 0) {
      if (newPw !== confirmPw) {
        matchOk = false;
        if (matchFeedback) {
          matchFeedback.innerHTML = '<span>⚠️ הסיסמאות אינן תואמות</span>';
          matchFeedback.className = 'password-match-feedback';
          matchFeedback.style.display = 'flex';
        }
        confirmPwInp?.classList.add('input-error');
        confirmPwInp?.classList.remove('input-valid');
      } else {
        matchOk = true;
        if (matchFeedback) {
          matchFeedback.innerHTML = '<span>✓ הסיסמאות תואמות</span>';
          matchFeedback.className = 'password-match-feedback valid';
          matchFeedback.style.display = 'flex';
        }
        confirmPwInp?.classList.remove('input-error');
        confirmPwInp?.classList.add('input-valid');
      }
    } else {
      if (matchFeedback) {
        matchFeedback.innerHTML = '<span>⚠️ יש להקליד שוב את הסיסמה לאימות</span>';
        matchFeedback.className = 'password-match-feedback';
        matchFeedback.style.display = 'flex';
      }
      confirmPwInp?.classList.add('input-error');
    }

    if (policy.isValid) {
      newPwInp?.classList.remove('input-error');
      newPwInp?.classList.add('input-valid');
    } else {
      newPwInp?.classList.add('input-error');
      newPwInp?.classList.remove('input-valid');
    }

    const canSave = policy.isValid && matchOk && (newPw === confirmPw);
    if (saveBtn) {
      saveBtn.disabled = !canSave;
    }
    return canSave;
  }

  newPwInp?.addEventListener('input', validateProfilePasswords);
  confirmPwInp?.addEventListener('input', validateProfilePasswords);

  // Save profile submit
  profileForm?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const firstName = document.getElementById('profileFirstName')?.value.trim();
    const lastName = document.getElementById('profileLastName')?.value.trim();
    const email = document.getElementById('profileEmail')?.value.trim();

    if (!firstName || !lastName) {
      showToast('נא למלא שם פרטי ושם משפחה', 'error');
      return;
    }

    if (!email) {
      showToast('נא להזין כתובת דוא"ל', 'error');
      document.getElementById('profileEmail')?.focus();
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('נא להזין כתובת דוא"ל תקינה (למשל: name@domain.com)', 'error');
      document.getElementById('profileEmail')?.focus();
      return;
    }

    if (currentProfilePicData && currentProfilePicData.length > 7 * 1024 * 1024) {
      showToast('הקובץ גדול מדי, אנא בחר תמונה עד 5MB', 'error');
      return;
    }

    const newPw = (newPwInp?.value || '').trim();
    if (newPw) {
      const isPwValid = validateProfilePasswords();
      if (!isPwValid) {
        showToast('נא לוודא שהסיסמה עומדת בכללי האבטחה ושהאימות תואם', 'error');
        return;
      }
    }

    const saveBtn = document.getElementById('saveProfileBtn');
    const origHtml = saveBtn.innerHTML;
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<span>שומר שינויים...</span>';

    try {
      const payload = {
        first_name: firstName,
        last_name: lastName,
        email,
        profile_picture: currentProfilePicData || undefined
      };
      if (newPw) {
        payload.password = newPw;
      }

      const res = await API.put('/auth/profile', payload);

      if (res.user) {
        AuthState.setUser(res.user);
      }
      if (res.token) {
        AuthState.setToken(res.token);
      }

      // Update sidebar footer UI immediately
      const nameText = document.getElementById('sidebarUserNameText');
      const avatarImg = document.getElementById('sidebarUserAvatarImg');
      if (nameText) nameText.textContent = `${firstName} ${lastName}`;
      if (avatarImg && res.user?.profile_picture) avatarImg.src = res.user.profile_picture;

      // Update header mini-avatar if present
      const headerAvatar = document.querySelector('.header-mini-avatar');
      if (headerAvatar && res.user?.profile_picture) headerAvatar.src = res.user.profile_picture;

      // If page has a dynamic profile update hook (e.g. Scans greeting)
      if (typeof window._shuviOnProfileUpdated === 'function') {
        window._shuviOnProfileUpdated(res.user);
      }

      showToast('הפרופיל עודכן בהצלחה! ✨', 'success');
      closeProfileModal();
    } catch (err) {
      showToast(err.message || 'שגיאה בעדכון הפרופיל', 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.innerHTML = origHtml;
    }
  });

  window._shuviOpenProfileModal = openProfileModal;
  window._shuviOpenKarmaCenter = openKarmaModal;
  window._shuviUpdateKarmaBadge = updateKarmaBadgeUI;

  // Listen to external karma updates
  window.addEventListener('shuvi_karma_updated', () => updateKarmaBadgeUI());
  window.addEventListener('storage', (e) => {
    if (e.key === 'shuvi_user' || e.key === 'shuvi_guest_karma') {
      updateKarmaBadgeUI();
    }
  });

  // Initialize live sidebar unread inbox counter & karma badge
  updateSidebarInboxBadge();
  updateKarmaBadgeUI();
}

export function getInboxUnreadCount() {
  try {
    const raw = localStorage.getItem('shuvi_user_inbox_messages');
    if (!raw) {
      return 2; // Default mock unread count for initial demo
    }
    const list = JSON.parse(raw);
    return list.filter(m => m.status === 'unread').length;
  } catch (e) {
    return 0;
  }
}

export function updateSidebarInboxBadge(count) {
  const badge = document.getElementById('sidebarInboxBadge');
  if (!badge) return;

  const finalCount = typeof count === 'number' ? count : getInboxUnreadCount();
  if (finalCount > 0) {
    badge.textContent = finalCount > 99 ? '99+' : String(finalCount);
    badge.style.display = 'flex';
  } else {
    badge.style.display = 'none';
  }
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

// -------------------------------------------------------------
// Security Auto-Logout (Inactivity Timer - 10 minutes / 600,000ms)
// -------------------------------------------------------------
const INACTIVITY_TIMEOUT_MS = 600000; // 10 minutes
let inactivityTimer = null;

export function initInactivityTimer() {
  // 1. Check if user was redirected due to inactivity timeout
  if (sessionStorage.getItem('shuvi_inactivity_logout') === 'true') {
    sessionStorage.removeItem('shuvi_inactivity_logout');
    setTimeout(() => {
      showToast('נותקת מהמערכת עקב חוסר פעילות לשם שמירה על אבטחת המידע', 'info');
    }, 350);
  }

  // 2. Only active for authenticated non-anonymous users
  const user = AuthState.getUser();
  const token = AuthState.getToken();
  if (!user || !token || AuthState.isAnonymous()) {
    return;
  }

  function handleAutoLogout() {
    console.warn('[Security] Inactivity timeout reached (10 minutes). Executing auto-logout.');
    localStorage.removeItem('shuvi_token');
    localStorage.removeItem('shuvi_user');
    sessionStorage.setItem('shuvi_inactivity_logout', 'true');
    window.location.href = '/login.html';
  }

  function resetInactivityTimer() {
    if (inactivityTimer) clearTimeout(inactivityTimer);
    inactivityTimer = setTimeout(handleAutoLogout, INACTIVITY_TIMEOUT_MS);
  }

  // Throttled activity listener (resets at most once every 1.5s)
  let lastActivityTime = 0;
  function onUserActivity() {
    const now = Date.now();
    if (now - lastActivityTime > 1500) {
      lastActivityTime = now;
      resetInactivityTimer();
    }
  }

  // Attach global event listeners to document: mousemove, keydown, click, touchstart, scroll
  ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'].forEach(evt => {
    document.addEventListener(evt, onUserActivity, { passive: true });
  });

  // Start timer
  resetInactivityTimer();
}

// Automatically initialize inactivity timer
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initInactivityTimer());
} else {
  initInactivityTimer();
}
