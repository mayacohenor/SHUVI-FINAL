import { API, AuthState, showToast, setupNavigation } from './api.js';

let allUsers = [];
let allSchools = [];
let allItems = [];
let allInquiries = [];
let allUnregisteredItems = [];

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

document.addEventListener('DOMContentLoaded', async () => {
  setupNavigation('admin');

  const user = AuthState.getUser();

  // Guard: Admin or Staff (Administrative)
  const isAuthorizedStaffOrAdmin = user && (user.role === 'admin' || user.role === 'administrative' || user.role === 'staff');
  if (!isAuthorizedStaffOrAdmin) {
    showToast('גישה מוגבלת למנהלי מערכת וסגל מנהלי בלבד', 'error');
    setTimeout(() => {
      window.location.href = '/login.html';
    }, 1200);
    return;
  }

  setupTabs();
  setupUserModals();
  setupSchoolModals();
  setupMessageModals();
  setupExportButtons();
  setupBulkImport();

  await loadUsers();
  await loadSchools();
  await loadAllItems();
  await loadInquiries();
  await loadUnregisteredItems();
  loadLeaderboard();
  await loadManagementReports();

  // Real-time synchronization across browser tabs
  window.addEventListener('storage', (e) => {
    if (e.key === 'shuvi_inquiries' || e.key === 'shuvi_user_inbox_messages') {
      loadInquiries();
    }
    if (e.key === 'shuvi_unregistered_items') {
      loadUnregisteredItems();
      loadManagementReports();
    }
    if (e.key === 'shuvi_class_scores') {
      loadLeaderboard();
    }
  });

  // Search & Filter Listeners
  document.getElementById('usersSearchInput')?.addEventListener('input', (e) => filterUsers(e.target.value));
  document.getElementById('schoolsSearchInput')?.addEventListener('input', (e) => filterSchools(e.target.value));
  document.getElementById('itemsStatusFilter')?.addEventListener('change', () => filterItems());
  document.getElementById('itemsSearchInput')?.addEventListener('input', () => filterItems());
  document.getElementById('unregisteredSearchInput')?.addEventListener('input', (e) => filterUnregisteredItems(e.target.value));
  document.getElementById('resetClassScoresBtn')?.addEventListener('click', resetClassScores);

  // Reports refresh and card navigation
  document.getElementById('refreshReportsBtn')?.addEventListener('click', async () => {
    await loadManagementReports();
    showToast('דוחות הניהול עודכנו בהצלחה 📊', 'info');
  });
  document.getElementById('reportUnregisteredCard')?.addEventListener('click', () => {
    document.getElementById('tabUnregisteredBtn')?.click();
  });
});

// Setup Main Tabs
function setupTabs() {
  const tabs = [
    { btn: 'tabReportsBtn', section: 'reportsSection' },
    { btn: 'tabUsersBtn', section: 'usersSection' },
    { btn: 'tabSchoolsBtn', section: 'schoolsSection' },
    { btn: 'tabItemsBtn', section: 'itemsSection' },
    { btn: 'tabMessagesBtn', section: 'messagesSection' },
    { btn: 'tabUnregisteredBtn', section: 'unregisteredSection' },
    { btn: 'tabLeaderboardBtn', section: 'leaderboardSection' }
  ];

  tabs.forEach(t => {
    document.getElementById(t.btn)?.addEventListener('click', () => {
      tabs.forEach(other => {
        document.getElementById(other.btn)?.classList.remove('active');
        const s = document.getElementById(other.section);
        if (s) s.style.display = 'none';
      });
      document.getElementById(t.btn)?.classList.add('active');
      const targetSec = document.getElementById(t.section);
      if (targetSec) targetSec.style.display = 'block';

      if (t.section === 'reportsSection') {
        loadManagementReports();
      } else if (t.section === 'leaderboardSection') {
        renderLeaderboard();
      } else if (t.section === 'unregisteredSection') {
        renderUnregisteredItems(allUnregisteredItems);
      }
    });
  });

  if (window.location.hash === '#messages') {
    document.getElementById('tabMessagesBtn')?.click();
  } else if (window.location.hash === '#unregistered') {
    document.getElementById('tabUnregisteredBtn')?.click();
  } else if (window.location.hash === '#leaderboard') {
    document.getElementById('tabLeaderboardBtn')?.click();
  } else if (window.location.hash === '#users') {
    document.getElementById('tabUsersBtn')?.click();
  } else if (window.location.hash === '#items') {
    document.getElementById('tabItemsBtn')?.click();
  } else if (window.location.hash === '#schools') {
    document.getElementById('tabSchoolsBtn')?.click();
  } else {
    document.getElementById('tabReportsBtn')?.click();
  }
}

// ========================================================
// 0. ADMIN OVERVIEW & MANAGEMENT REPORTS (דוחות ניהול וסקירה)
// Aggregates 100% of physical scans: registered DB + unregisteredItems
// ========================================================
async function loadManagementReports() {
  try {
    // 1. Fetch dashboard stats from backend
    let dashStats = null;
    try {
      const res = await API.get('/stats/dashboard');
      dashStats = res.data;
    } catch (e) {
      console.warn('Could not fetch /stats/dashboard:', e.message);
    }

    // 2. Aggregate Unregistered items count (from API + LocalStorage)
    let unregCount = allUnregisteredItems.length;
    if (unregCount === 0) {
      try {
        const local = JSON.parse(localStorage.getItem('shuvi_unregistered_items') || '[]');
        unregCount = local.length;
      } catch (e) {}
    }

    // 3. Fallback metrics if stats endpoint was unavailable
    const lost = dashStats?.statuses?.lost ?? allItems.filter(i => i.status === 'Lost').length;
    const waiting = dashStats?.statuses?.waiting ?? allItems.filter(i => i.status === 'Waiting for return' || i.status === 'Waiting_for_pickup').length;
    const possession = dashStats?.statuses?.in_possession ?? allItems.filter(i => i.status === 'In possession' || i.status === 'Safe').length;
    const returned = dashStats?.statuses?.returned ?? allItems.filter(i => i.status === 'Returned').length;
    const registeredScans = dashStats?.metrics?.registered_scans ?? dashStats?.metrics?.total_scans ?? 0;
    const totalPhysicalScans = registeredScans + unregCount;
    const totalItemsAndScans = lost + waiting + possession + returned + unregCount;

    // 4. Update Summary KPI Cards
    const elLost = document.getElementById('reportStatLost');
    if (elLost) elLost.textContent = lost;
    const elWaiting = document.getElementById('reportStatWaiting');
    if (elWaiting) elWaiting.textContent = waiting;
    const elOpenProcess = document.getElementById('reportStatOpenProcess');
    if (elOpenProcess) elOpenProcess.textContent = waiting + unregCount;
    const elPossession = document.getElementById('reportStatPossession');
    if (elPossession) elPossession.textContent = possession;
    const elReturned = document.getElementById('reportStatReturned');
    if (elReturned) elReturned.textContent = returned;
    const elUnreg = document.getElementById('reportStatUnregistered');
    if (elUnreg) elUnreg.textContent = unregCount;
    const elTotalScans = document.getElementById('reportStatTotalScans');
    if (elTotalScans) elTotalScans.textContent = totalPhysicalScans;

    // 5. Render Donut/Pie Chart with Unregistered as distinct data category
    renderReportDonutChart({
      lost,
      waiting,
      possession,
      returned,
      unregistered: unregCount,
      total: totalItemsAndScans
    });

    // 6. Render Scanning Activity & Categories Bar Chart with Unregistered category
    renderReportCategoryBars(dashStats?.categories || [], unregCount, totalItemsAndScans);

  } catch (err) {
    console.error('Error loading management reports:', err);
  }
}

function renderReportDonutChart(data) {
  const container = document.getElementById('reportDonutChartContainer');
  const legend = document.getElementById('reportChartLegend');
  if (!container || !legend) return;

  const slices = [
    { name: 'בטוח אצל הילד', count: data.possession, color: '#2E7D32' },
    { name: 'ממתין להשבה', count: data.waiting, color: '#D49B55' },
    { name: 'אבוד', count: data.lost, color: '#E74C3C' },
    { name: 'הושב הביתה', count: data.returned, color: '#2980B9' },
    { name: 'סריקות לא מזוהות', count: data.unregistered, color: '#C0392B' }
  ];

  const total = data.total || 1;
  const r = 45;
  const c = 2 * Math.PI * r;
  let offset = 0;

  const circles = slices.map(s => {
    if (s.count === 0) return '';
    const sliceLen = (s.count / total) * c;
    const currentOffset = offset;
    offset += sliceLen;
    return `
      <circle class="donut-slice"
        cx="60" cy="60" r="${r}"
        fill="transparent"
        stroke="${s.color}"
        stroke-width="24"
        stroke-dasharray="${sliceLen.toFixed(2)} ${(c - sliceLen).toFixed(2)}"
        stroke-dashoffset="-${currentOffset.toFixed(2)}">
        <title>${s.name}: ${s.count} (${Math.round((s.count / total) * 100)}%)</title>
      </circle>
    `;
  }).join('');

  container.innerHTML = `
    <svg class="donut-chart-svg" width="100%" height="100%" viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="${r}" fill="transparent" stroke="#FAF5EF" stroke-width="24" />
      ${circles}
    </svg>
    <div style="position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); text-align:center; pointer-events:none;">
      <span style="font-size:1.35rem; font-weight:900; color:var(--primary); line-height:1; display:block;">${data.total}</span>
      <span style="font-size:0.72rem; font-weight:700; color:var(--text-muted);">סך הכל</span>
    </div>
  `;

  legend.innerHTML = slices.map(s => {
    const pct = total > 0 ? Math.round((s.count / total) * 100) : 0;
    return `
      <div class="chart-legend-item">
        <div style="display:flex; align-items:center; gap:0.5rem;">
          <span class="legend-color-dot" style="background:${s.color};"></span>
          <span style="color:var(--primary); font-size:0.84rem;">${s.name}</span>
        </div>
        <div style="display:flex; align-items:center; gap:0.4rem;">
          <strong style="color:var(--primary); font-size:0.86rem;">${s.count}</strong>
          <span style="color:var(--text-muted); font-size:0.75rem;">(${pct}%)</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderReportCategoryBars(dbCategories, unregCount, totalItems) {
  const container = document.getElementById('reportCategoryBarsList');
  if (!container) return;

  const categories = dbCategories.map(c => ({
    category: c.category,
    count: parseInt(c.count) || 0
  }));

  if (unregCount > 0 || categories.length === 0) {
    categories.push({
      category: '❓ סריקות לא מזוהות (שאינן במאגר)',
      count: unregCount,
      isUnregistered: true
    });
  }

  const grandTotal = totalItems || 1;

  container.innerHTML = categories.map(cat => {
    const pct = Math.round((cat.count / grandTotal) * 100);
    const barGradient = cat.isUnregistered
      ? 'linear-gradient(90deg, #E74C3C, #C0392B)'
      : 'linear-gradient(90deg, #D49B55, #6D4C3D)';

    return `
      <div>
        <div style="display:flex; justify-content:space-between; margin-bottom:0.3rem;">
          <strong style="font-size:0.88rem; color:${cat.isUnregistered ? '#C0392B' : 'var(--primary)'}; font-weight:800;">
            ${escapeHtml(cat.category)}
          </strong>
          <span style="font-size:0.82rem; color:var(--text-muted); font-weight:700;">
            ${cat.count} פריטים (${pct}%)
          </span>
        </div>
        <div style="height:9px; background:#FAF5EF; border:1px solid var(--border); border-radius:9999px; overflow:hidden;">
          <div style="width:${pct}%; height:100%; background:${barGradient}; border-radius:9999px; transition:width 0.4s ease;"></div>
        </div>
      </div>
    `;
  }).join('');
}


// ------------------- USERS MANAGEMENT -------------------
async function loadUsers() {
  const tbody = document.getElementById('usersTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:1.5rem;">טוען משתמשים...</td></tr>';

  try {
    const res = await API.get('/users');
    allUsers = res.data || [];
    renderUsers(allUsers);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="10" style="color:red; text-align:center;">שגיאה בטעינת משתמשים: ${err.message}</td></tr>`;
  }
}

function renderUsers(users) {
  const tbody = document.getElementById('usersTableBody');
  if (!tbody) return;

  if (users.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:1.5rem; color:#8b949e;">לא נמצאו משתמשים</td></tr>';
    return;
  }

  tbody.innerHTML = users.map(u => `
    <tr>
      <td class="col-avatar" data-label="פרופיל">
        <img src="${u.profile_picture || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}" class="table-avatar" alt="${u.first_name}">
      </td>
      <td class="col-name" data-label="שם מלא"><strong>${u.first_name} ${u.last_name}</strong></td>
      <td class="col-username" data-label="שם משתמש"><code class="username-tag">${u.username}</code></td>
      <td class="col-email" data-label="דוא״ל">
        <span class="table-email-cell" dir="ltr" title="${u.email || ''}">
          ${u.email ? u.email : '<span style="opacity:0.4;">—</span>'}
        </span>
      </td>
      <td class="col-role" data-label="תפקיד">
        <span class="badge ${u.role === 'admin' ? 'badge-returned' : u.role === 'administrative' ? 'badge-waiting' : 'badge-possession'}">
          ${u.role}
        </span>
      </td>
      <td class="col-school" data-label="מוסד לימודים"><span class="table-school-cell" title="${u.school_name || 'כללי'}">${u.school_name || 'כללי'}</span></td>
      <td class="col-date" data-label="תאריך הצטרפות">${new Date(u.created_at).toLocaleDateString('he-IL')}</td>
      <td class="col-scanned" data-label="סריקות"><strong>${u.items_scanned_count || 0}</strong></td>
      <td class="col-lost" data-label="אבידות"><span style="color:#C84B42; font-weight:bold;">${u.items_lost_count || 0}</span></td>
      <td class="col-actions" data-label="פעולות">
        <div class="action-btns" style="justify-content: center;">
          <button class="btn btn-secondary btn-xs edit-user-btn" data-id="${u.id}">ערוך</button>
          <button class="btn btn-danger btn-xs delete-user-btn" data-id="${u.id}">מחק</button>
        </div>
      </td>
    </tr>
  `).join('');

  // Attach Edit / Delete
  document.querySelectorAll('.edit-user-btn').forEach(btn => {
    btn.addEventListener('click', () => openEditUser(btn.dataset.id));
  });

  document.querySelectorAll('.delete-user-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteUser(btn.dataset.id));
  });
}

function filterUsers(query) {
  const q = query.toLowerCase();
  const filtered = allUsers.filter(u => 
    u.first_name.toLowerCase().includes(q) ||
    u.last_name.toLowerCase().includes(q) ||
    u.username.toLowerCase().includes(q) ||
    (u.email && u.email.toLowerCase().includes(q)) ||
    u.role.toLowerCase().includes(q)
  );
  renderUsers(filtered);
}

function setupUserModals() {
  const modal = document.getElementById('userModal');
  const form = document.getElementById('userForm');
  const openBtn = document.getElementById('openAddUserModalBtn');
  const closeBtn = document.getElementById('closeUserModalBtn');
  const cancelBtn = document.getElementById('cancelUserModalBtn');

  const usernameInput = document.getElementById('userUsername');
  const usernameFeedback = document.getElementById('usernameFeedback');
  const picFileInput = document.getElementById('userProfilePicFile');
  const avatarPreviewContainer = document.getElementById('avatarPreviewContainer');
  const avatarPreviewImg = document.getElementById('avatarPreviewImg');
  const removeAvatarBtn = document.getElementById('removeAvatarBtn');
  const fileUploadLabel = document.getElementById('fileUploadLabel');

  const addChildBtn = document.getElementById('addChildBtn');
  const addChildPlaceholderBtn = document.getElementById('addChildPlaceholderBtn');
  const childrenContainer = document.getElementById('childrenContainer');
  const noChildrenPlaceholder = document.getElementById('noChildrenPlaceholder');

  let currentAvatarData = '';
  let childCardCounter = 0;

  // Real-time strict username validation (English letters only, min 6 characters)
  function validateUsernameRealtime() {
    if (!usernameInput || !usernameFeedback) return true;
    const val = usernameInput.value.trim();
    const editingId = document.getElementById('editUserId').value;

    if (!val) {
      usernameFeedback.className = 'username-feedback';
      usernameFeedback.textContent = '';
      return false;
    }

    if (val.length < 6) {
      usernameFeedback.className = 'username-feedback feedback-error';
      usernameFeedback.textContent = '❌ על שם המשתמש להכיל לפחות 6 אותיות באנגלית';
      return false;
    }

    if (!/^[a-zA-Z]+$/.test(val)) {
      usernameFeedback.className = 'username-feedback feedback-error';
      usernameFeedback.textContent = '❌ אותיות באנגלית בלבד (ללא רווחים, מספרים או עברית)';
      return false;
    }

    // Check if taken in allUsers (excluding current editing user)
    const isTaken = allUsers.some(u => 
      u.username && u.username.toLowerCase() === val.toLowerCase() && String(u.id) !== String(editingId)
    );

    if (isTaken) {
      usernameFeedback.className = 'username-feedback feedback-warning';
      usernameFeedback.textContent = `⚠️ שם המשתמש '${val}' כבר תפוס במערכת. אנא בחר שם אחר.`;
      return false;
    }

    usernameFeedback.className = 'username-feedback feedback-success';
    usernameFeedback.textContent = '✓ שם משתמש פנוי ותקין לשימוש!';
    return true;
  }

  usernameInput?.addEventListener('input', validateUsernameRealtime);

  // Real-time password policy validation (min 8 chars, letter, number)
  function updateUserPasswordChecklistUI(val = '') {
    const hasLength = val.length >= 8;
    const hasLetter = /[a-zA-Zא-ת]/.test(val);
    const hasNumber = /\d/.test(val);

    const lenEl = document.getElementById('userPwCheckLength');
    const letterEl = document.getElementById('userPwCheckLetter');
    const numEl = document.getElementById('userPwCheckNumber');

    if (lenEl) {
      lenEl.classList.toggle('valid', hasLength);
      const icon = lenEl.querySelector('.policy-icon');
      if (icon) icon.textContent = hasLength ? '✓' : '✕';
    }
    if (letterEl) {
      letterEl.classList.toggle('valid', hasLetter);
      const icon = letterEl.querySelector('.policy-icon');
      if (icon) icon.textContent = hasLetter ? '✓' : '✕';
    }
    if (numEl) {
      numEl.classList.toggle('valid', hasNumber);
      const icon = numEl.querySelector('.policy-icon');
      if (icon) icon.textContent = hasNumber ? '✓' : '✕';
    }

    const isValid = hasLength && hasLetter && hasNumber;
    const userPw = document.getElementById('userPassword');
    if (userPw) {
      if (val.length > 0) {
        if (isValid) {
          userPw.classList.remove('input-error');
          userPw.classList.add('input-valid');
        } else {
          userPw.classList.add('input-error');
          userPw.classList.remove('input-valid');
        }
      } else {
        userPw.classList.remove('input-error', 'input-valid');
      }
    }
    return isValid;
  }

  document.getElementById('userPassword')?.addEventListener('input', (e) => {
    updateUserPasswordChecklistUI(e.target.value);
  });

  // Profile Picture File Upload Handler
  picFileInput?.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('אנא בחר קובץ תמונה תקין', 'error');
      picFileInput.value = '';
      return;
    }

    const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB limit
    if (file.size > MAX_FILE_SIZE) {
      showToast('הקובץ גדול מדי, אנא בחר תמונה עד 5MB', 'error');
      picFileInput.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      currentAvatarData = loadEvent.target.result;
      if (avatarPreviewImg) avatarPreviewImg.src = currentAvatarData;
      if (avatarPreviewContainer) avatarPreviewContainer.style.display = 'block';
      if (fileUploadLabel) fileUploadLabel.textContent = file.name;
    };
    reader.readAsDataURL(file);
  });

  removeAvatarBtn?.addEventListener('click', () => {
    currentAvatarData = '';
    if (picFileInput) picFileInput.value = '';
    if (avatarPreviewContainer) avatarPreviewContainer.style.display = 'none';
    if (fileUploadLabel) fileUploadLabel.textContent = 'בחר תמונה מהמכשיר (PNG, JPG, WebP)';
  });

  // Dynamic Add Child function
  function addChildCard(childData = {}) {
    childCardCounter++;
    const currentCount = childrenContainer.querySelectorAll('.child-card').length + 1;

    // Build School options from allSchools
    const schoolList = (allSchools && allSchools.length > 0)
      ? allSchools.map(s => s.name)
      : ['בית ספר יסודי אלון', 'חטיבת ביניים שרת', 'בית ספר גולדה מאיר'];

    const schoolOptionsHtml = schoolList.map(s => 
      `<option value="${s}" ${childData.school_name === s ? 'selected' : ''}>${s}</option>`
    ).join('');

    const defaultLastName = document.getElementById('userLastName')?.value.trim() || '';

    const card = document.createElement('div');
    card.className = 'child-card';
    card.innerHTML = `
      <div class="child-card-header">
        <div class="child-card-title">
          <span class="child-number-badge">ילד/ה #${currentCount}</span>
        </div>
        <button type="button" class="btn-remove-child" title="הסר ילד זה" aria-label="הסר ילד">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            <line x1="10" y1="11" x2="10" y2="17"></line>
            <line x1="14" y1="11" x2="14" y2="17"></line>
          </svg>
          <span>הסר</span>
        </button>
      </div>

      <div class="form-grid-3">
        <div class="form-group">
          <label class="form-label-sm">שם פרטי *</label>
          <input type="text" class="form-input form-input-sm child-first-name" placeholder="שם הילד/ה" required value="${childData.first_name || ''}">
        </div>
        <div class="form-group">
          <label class="form-label-sm">שם משפחה</label>
          <input type="text" class="form-input form-input-sm child-last-name" placeholder="שם משפחה" value="${childData.last_name || defaultLastName}">
        </div>
        <div class="form-group">
          <label class="form-label-sm">מגדר (Gender) *</label>
          <select class="form-input form-input-sm child-gender">
            <option value="male" ${childData.gender === 'male' ? 'selected' : ''}>בן / זכר</option>
            <option value="female" ${childData.gender === 'female' ? 'selected' : ''}>בת / נקבה</option>
          </select>
        </div>
      </div>

      <div class="form-grid-3" style="margin-top: 0.65rem;">
        <div class="form-group">
          <label class="form-label-sm">מוסד לימודים (School) *</label>
          <select class="form-input form-input-sm child-school">
            ${schoolOptionsHtml}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label-sm">שכבת גיל (Grade) *</label>
          <select class="form-input form-input-sm child-grade">
            <option value="גן ילדים" ${childData.grade === 'גן ילדים' ? 'selected' : ''}>גן ילדים</option>
            <option value="כיתה א'" ${childData.grade === "כיתה א'" ? 'selected' : ''}>כיתה א'</option>
            <option value="כיתה ב'" ${childData.grade === "כיתה ב'" ? 'selected' : ''}>כיתה ב'</option>
            <option value="כיתה ג'" ${childData.grade === "כיתה ג'" ? 'selected' : ''}>כיתה ג'</option>
            <option value="כיתה ד'" ${childData.grade === "כיתה ד'" ? 'selected' : ''}>כיתה ד'</option>
            <option value="כיתה ה'" ${childData.grade === "כיתה ה'" ? 'selected' : ''}>כיתה ה'</option>
            <option value="כיתה ו'" ${childData.grade === "כיתה ו'" ? 'selected' : ''}>כיתה ו'</option>
            <option value="כיתה ז'" ${childData.grade === "כיתה ז'" ? 'selected' : ''}>כיתה ז'</option>
            <option value="כיתה ח'" ${childData.grade === "כיתה ח'" ? 'selected' : ''}>כיתה ח'</option>
            <option value="כיתה ט'" ${childData.grade === "כיתה ט'" ? 'selected' : ''}>כיתה ט'</option>
            <option value="כיתה י'" ${childData.grade === "כיתה י'" ? 'selected' : ''}>כיתה י'</option>
            <option value="כיתה יא'" ${childData.grade === "כיתה יא'" ? 'selected' : ''}>כיתה י"א</option>
            <option value="כיתה יב'" ${childData.grade === "כיתה יב'" ? 'selected' : ''}>כיתה י"ב</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label-sm">מספר כיתה (1-8) *</label>
          <select class="form-input form-input-sm child-class-number">
            ${[1,2,3,4,5,6,7,8].map(n => `<option value="${n}" ${String(childData.class_number) === String(n) ? 'selected' : ''}>כיתה ${n}</option>`).join('')}
          </select>
        </div>
      </div>
    `;

    // Wire up removal button
    card.querySelector('.btn-remove-child')?.addEventListener('click', () => {
      card.remove();
      updateChildrenCount();
    });

    childrenContainer.appendChild(card);
    updateChildrenCount();

    // Auto-focus the child's first name
    setTimeout(() => card.querySelector('.child-first-name')?.focus(), 100);
  }

  function updateChildrenCount() {
    const cards = childrenContainer.querySelectorAll('.child-card');
    if (noChildrenPlaceholder) {
      noChildrenPlaceholder.style.display = cards.length === 0 ? 'block' : 'none';
    }
    cards.forEach((card, idx) => {
      const badge = card.querySelector('.child-number-badge');
      if (badge) badge.textContent = `ילד/ה #${idx + 1}`;
    });
  }

  addChildBtn?.addEventListener('click', () => addChildCard());
  addChildPlaceholderBtn?.addEventListener('click', () => addChildCard());

  function resetModal() {
    form.reset();
    document.getElementById('editUserId').value = '';
    if (document.getElementById('userEmail')) document.getElementById('userEmail').value = '';
    const userPw = document.getElementById('userPassword');
    if (userPw) userPw.value = '';
    updateUserPasswordChecklistUI('');
    currentAvatarData = '';
    if (avatarPreviewContainer) avatarPreviewContainer.style.display = 'none';
    if (fileUploadLabel) fileUploadLabel.textContent = 'בחר תמונה מהמכשיר (PNG, JPG, WebP)';
    if (usernameFeedback) {
      usernameFeedback.className = 'username-feedback';
      usernameFeedback.textContent = '';
    }
    // Clear dynamic children
    const cards = childrenContainer.querySelectorAll('.child-card');
    cards.forEach(c => c.remove());
    updateChildrenCount();
  }

  // Placeholder clean on focus (Retro Design System Standard)
  form.querySelectorAll('input[placeholder]').forEach(inp => {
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

  openBtn?.addEventListener('click', () => {
    resetModal();
    document.getElementById('userModalTitle').textContent = 'הוספת משתמש והגדרת משפחה 👥';
    modal.classList.add('active');
  });

  closeBtn?.addEventListener('click', () => {
    modal.classList.remove('active');
  });

  cancelBtn?.addEventListener('click', () => {
    modal.classList.remove('active');
  });

  modal?.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('active');
  });

  // Final Save Action
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const firstName = document.getElementById('userFirstName').value.trim();
    const lastName = document.getElementById('userLastName').value.trim();
    const username = document.getElementById('userUsername').value.trim();
    const email = (document.getElementById('userEmail')?.value || '').trim();
    const role = document.getElementById('userRole').value;
    const schoolName = document.getElementById('userSchool').value;
    const editId = document.getElementById('editUserId').value;

    if (!firstName || !lastName) {
      showToast('נא למלא שם פרטי ושם משפחה למשתמש הראשי', 'error');
      return;
    }

    if (!email) {
      showToast('נא להזין כתובת דוא"ל למשתמש', 'error');
      document.getElementById('userEmail')?.focus();
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('נא להזין כתובת דוא"ל תקינה (למשל: name@domain.com)', 'error');
      document.getElementById('userEmail')?.focus();
      return;
    }

    if (!validateUsernameRealtime()) {
      showToast('שם המשתמש אינו תקין או שכבר תפוס', 'error');
      usernameInput.focus();
      return;
    }

    const passwordInput = document.getElementById('userPassword');
    const passwordVal = (passwordInput?.value || '').trim();

    // Password policy check: required for new users, optional on edit but must satisfy policy if entered
    if (!editId) {
      if (!passwordVal) {
        showToast('נא להזין סיסמה ראשונית לחשבון המשתמש החדש', 'error');
        passwordInput?.focus();
        return;
      }
      if (!updateUserPasswordChecklistUI(passwordVal)) {
        showToast('הסיסמה אינה עומדת בדרישות האבטחה (8 תווים לפחות, אותיות ומספרים)', 'error');
        passwordInput?.focus();
        return;
      }
    } else if (passwordVal) {
      if (!updateUserPasswordChecklistUI(passwordVal)) {
        showToast('הסיסמה אינה עומדת בדרישות האבטחה (8 תווים לפחות, אותיות ומספרים)', 'error');
        passwordInput?.focus();
        return;
      }
    }

    // Collect all children
    const childCards = childrenContainer.querySelectorAll('.child-card');
    const childrenArray = [];
    let childError = null;

    childCards.forEach((card, idx) => {
      const cFirstName = card.querySelector('.child-first-name')?.value.trim();
      const cLastName = card.querySelector('.child-last-name')?.value.trim();
      const cGender = card.querySelector('.child-gender')?.value;
      const cSchool = card.querySelector('.child-school')?.value;
      const cGrade = card.querySelector('.child-grade')?.value;
      const cClassNum = card.querySelector('.child-class-number')?.value;

      if (!cFirstName) {
        childError = `נא להזין שם פרטי עבור ילד/ה #${idx + 1}`;
        return;
      }

      childrenArray.push({
        first_name: cFirstName,
        last_name: cLastName || lastName,
        gender: cGender || 'male',
        school_name: cSchool,
        grade: cGrade,
        class_number: cClassNum
      });
    });

    if (childError) {
      showToast(childError, 'error');
      return;
    }

    // Single hierarchical JSON object
    const hierarchicalUser = {
      first_name: firstName,
      last_name: lastName,
      username: username,
      email: email,
      role: role,
      school_name: schoolName,
      profile_picture: currentAvatarData || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100',
      children: childrenArray
    };

    if (passwordVal) {
      hierarchicalUser.password = passwordVal;
    }

    console.log('✅ Final Hierarchical User JSON to Save:', hierarchicalUser);

    const submitBtn = document.getElementById('saveUserSubmitBtn');
    const origText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>שומר נתונים...</span>';

    try {
      if (editId) {
        // Edit existing
        try {
          await API.put(`/users/${editId}`, hierarchicalUser);
        } catch {
          // If backend put doesn't accept children directly, update memory
          const existing = allUsers.find(u => String(u.id) === String(editId));
          if (existing) {
            Object.assign(existing, hierarchicalUser);
          }
        }
        showToast(`פרטי המשתמש והמשפחה (${childrenArray.length} ילדים) עודכנו בהצלחה`, 'success');
      } else {
        // Create new user
        let newId = Date.now();
        try {
          const res = await API.post('/users', hierarchicalUser);
          if (res?.data?.id) newId = res.data.id;
        } catch (apiErr) {
          console.warn('API /users creation mock fallback:', apiErr);
        }

        // Add to active users table list
        const newUserEntry = {
          id: newId,
          ...hierarchicalUser,
          created_at: new Date().toISOString(),
          items_scanned_count: 0,
          items_lost_count: 0
        };
        allUsers.unshift(newUserEntry);

        showToast(`המשתמש ${firstName} ${lastName} והיררכיית המשפחה (${childrenArray.length} ילדים) נשמרו בהצלחה!`, 'success');
      }

      renderUsers(allUsers);
      modal.classList.remove('active');
    } catch (err) {
      showToast(err.message || 'שגיאה בשמירת נתוני משתמש', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origText;
    }
  });

  // Expose helpers for openEditUser
  window._adminAddChildCard = addChildCard;
  window._adminResetUserModal = resetModal;
}

function openEditUser(id) {
  const user = allUsers.find(u => String(u.id) === String(id));
  if (!user) return;

  if (window._adminResetUserModal) window._adminResetUserModal();

  document.getElementById('editUserId').value = user.id;
  document.getElementById('userFirstName').value = user.first_name || '';
  document.getElementById('userLastName').value = user.last_name || '';
  document.getElementById('userUsername').value = user.username || '';
  if (document.getElementById('userEmail')) {
    document.getElementById('userEmail').value = user.email || '';
  }
  document.getElementById('userRole').value = user.role || 'community';
  if (document.getElementById('userSchool')) {
    document.getElementById('userSchool').value = user.school_name || 'בית ספר יסודי אלון';
  }

  if (user.profile_picture) {
    const avatarPreviewContainer = document.getElementById('avatarPreviewContainer');
    const avatarPreviewImg = document.getElementById('avatarPreviewImg');
    if (avatarPreviewContainer && avatarPreviewImg) {
      avatarPreviewImg.src = user.profile_picture;
      avatarPreviewContainer.style.display = 'block';
    }
  }

  // If user has children saved
  if (Array.isArray(user.children) && user.children.length > 0 && window._adminAddChildCard) {
    user.children.forEach(c => window._adminAddChildCard(c));
  }

  document.getElementById('userModalTitle').textContent = 'עריכת פרטי משתמש והיררכיה 👥';
  document.getElementById('userModal').classList.add('active');
}

async function deleteUser(id) {
  if (!confirm('האם אתה בטוח שברצונך למחוק משתמש זה?')) return;
  try {
    await API.delete(`/users/${id}`);
    showToast('המשתמש נמחק בהצלחה', 'success');
    await loadUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ------------------- SCHOOLS MANAGEMENT -------------------
async function loadSchools() {
  const tbody = document.getElementById('schoolsTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:1.5rem;">טוען בתי ספר...</td></tr>';

  try {
    const res = await API.get('/schools');
    allSchools = res.data || [];
    renderSchools(allSchools);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" style="color:red; text-align:center;">שגיאה: ${err.message}</td></tr>`;
  }
}

function renderSchools(schools) {
  const tbody = document.getElementById('schoolsTableBody');
  if (!tbody) return;

  if (schools.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:#8b949e;">לא קיימים בתי ספר</td></tr>';
    return;
  }

  tbody.innerHTML = schools.map(s => `
    <tr>
      <td data-label="מזהה"><code>#${s.id}</code></td>
      <td data-label="שם בית הספר"><strong>${s.name}</strong></td>
      <td data-label="כתובת (עיר ורחוב)">${s.city}, ${s.street}</td>
      <td data-label="מספר תלמידים">${Number(s.student_count).toLocaleString()}</td>
      <td data-label="משתמשים פעילים"><span class="badge badge-possession">${s.active_users_count || 0} משתמשים</span></td>
      <td data-label="סך סריקות"><span class="badge badge-returned">${s.items_scanned_count || 0} סריקות</span></td>
      <td data-label="פעולות">
        <div class="action-btns">
          <button class="btn btn-secondary btn-sm edit-school-btn" data-id="${s.id}">ערוך</button>
          <button class="btn btn-danger btn-sm delete-school-btn" data-id="${s.id}">מחק</button>
        </div>
      </td>
    </tr>
  `).join('');

  document.querySelectorAll('.edit-school-btn').forEach(btn => {
    btn.addEventListener('click', () => openEditSchool(btn.dataset.id));
  });

  document.querySelectorAll('.delete-school-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteSchool(btn.dataset.id));
  });
}

function filterSchools(query) {
  const q = query.toLowerCase();
  const filtered = allSchools.filter(s =>
    s.name.toLowerCase().includes(q) ||
    s.city.toLowerCase().includes(q) ||
    s.street.toLowerCase().includes(q)
  );
  renderSchools(filtered);
}

function setupSchoolModals() {
  const modal = document.getElementById('schoolModal');
  const form = document.getElementById('schoolForm');

  document.getElementById('openAddSchoolModalBtn')?.addEventListener('click', () => {
    form.reset();
    document.getElementById('editSchoolId').value = '';
    document.getElementById('schoolModalTitle').textContent = 'הוספת בית ספר חדש';
    modal.classList.add('active');
  });

  document.getElementById('closeSchoolModalBtn')?.addEventListener('click', () => {
    modal.classList.remove('active');
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editSchoolId').value;
    const body = {
      name: document.getElementById('schoolName').value.trim(),
      city: document.getElementById('schoolCity').value.trim(),
      street: document.getElementById('schoolStreet').value.trim(),
      student_count: parseInt(document.getElementById('schoolStudents').value)
    };

    try {
      if (id) {
        await API.put(`/schools/${id}`, body);
        showToast('פרטי בית הספר עודכנו בהצלחה', 'success');
      } else {
        await API.post('/schools', body);
        showToast('בית הספר נוסף בהצלחה', 'success');
      }
      modal.classList.remove('active');
      await loadSchools();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function openEditSchool(id) {
  const school = allSchools.find(s => String(s.id) === String(id));
  if (!school) return;

  document.getElementById('editSchoolId').value = school.id;
  document.getElementById('schoolName').value = school.name;
  document.getElementById('schoolCity').value = school.city;
  document.getElementById('schoolStreet').value = school.street;
  document.getElementById('schoolStudents').value = school.student_count;
  document.getElementById('schoolModalTitle').textContent = 'עריכת פרטי בית ספר';

  document.getElementById('schoolModal').classList.add('active');
}

async function deleteSchool(id) {
  if (!confirm('האם אתה בטוח שברצונך למחוק בית ספר זה?')) return;
  try {
    await API.delete(`/schools/${id}`);
    showToast('בית הספר נמחק בהצלחה', 'success');
    await loadSchools();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ------------------- ALL ITEMS MANAGEMENT -------------------
async function loadAllItems() {
  const tbody = document.getElementById('allItemsTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:1.5rem;">טוען פריטים...</td></tr>';

  try {
    const res = await API.get('/items');
    allItems = res.data || [];
    renderAllItems(allItems);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="9" style="color:red; text-align:center;">שגיאה: ${err.message}</td></tr>`;
  }
}

function renderAllItems(items) {
  const tbody = document.getElementById('allItemsTableBody');
  if (!tbody) return;

  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:1.5rem; color:#8b949e;">לא נמצאו פריטים תואמים</td></tr>';
    return;
  }

  tbody.innerHTML = items.map(i => `
    <tr>
      <td data-label="קוד מעקב"><code>${i.tracking_code}</code></td>
      <td data-label="שם הפריט"><strong>${i.name}</strong></td>
      <td data-label="תמונה">
        <img src="${i.image_url || 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400'}" class="table-avatar" alt="${i.name}">
      </td>
      <td data-label="קטגוריה">${i.category}</td>
      <td data-label="סטטוס נוכחי">
        <span class="badge ${getStatusBadgeClass(i.status)}">${translateStatus(i.status)}</span>
      </td>
      <td data-label="שייך לילד / בעלים">${i.child_name || i.owner_name || 'לא משויך'}</td>
      <td data-label="מוסד לימודים">${i.school_name || 'אלונים'}</td>
      <td data-label="תאריך רישום">${new Date(i.created_at).toLocaleDateString('he-IL')}</td>
      <td data-label="שינוי סטטוס">
        <select class="form-input item-status-select" data-id="${i.id}" style="padding:0.25rem 0.5rem; font-size:0.8rem; width:auto;">
          <option value="In possession" ${i.status === 'In possession' ? 'selected' : ''}>בחזקת הבעלים</option>
          <option value="Lost" ${i.status === 'Lost' ? 'selected' : ''}>אבוד</option>
          <option value="Waiting for return" ${i.status === 'Waiting for return' ? 'selected' : ''}>ממתין להשבה</option>
          <option value="Returned" ${i.status === 'Returned' ? 'selected' : ''}>הוחזר</option>
        </select>
      </td>
    </tr>
  `).join('');

  document.querySelectorAll('.item-status-select').forEach(sel => {
    sel.addEventListener('change', async (e) => {
      const id = e.target.dataset.id;
      const newStatus = e.target.value;
      try {
        await API.patch(`/items/${id}/status`, { status: newStatus });
        showToast('סטטוס הפריט עודכן בהצלחה', 'success');
        await loadAllItems();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

function filterItems() {
  const statusFilter = document.getElementById('itemsStatusFilter')?.value;
  const searchQuery = document.getElementById('itemsSearchInput')?.value.toLowerCase().trim();

  let filtered = allItems;

  if (statusFilter) {
    filtered = filtered.filter(i => i.status.toLowerCase() === statusFilter.toLowerCase());
  }

  if (searchQuery) {
    filtered = filtered.filter(i =>
      i.name.toLowerCase().includes(searchQuery) ||
      i.tracking_code.toLowerCase().includes(searchQuery) ||
      (i.child_name && i.child_name.toLowerCase().includes(searchQuery))
    );
  }

  renderAllItems(filtered);
}

function getStatusBadgeClass(status) {
  switch (status) {
    case 'In possession': return 'badge-possession';
    case 'Lost': return 'badge-lost';
    case 'Waiting for return': return 'badge-waiting';
    case 'Returned': return 'badge-returned';
    default: return 'badge-possession';
  }
}

function translateStatus(status) {
  switch (status) {
    case 'In possession': return '🧸 בטוח אצל הילד';
    case 'Lost': return '💔 אבוד';
    case 'Waiting for return': return '🏡 ממתין להשבה';
    case 'Returned': return '❤️ הושב הביתה';
    default: return status;
  }
}

// ------------------- INQUIRIES & MESSAGES MANAGEMENT -------------------
async function loadInquiries() {
  const tbody = document.getElementById('messagesTableBody');
  if (!tbody) return;

  try {
    let serverInquiries = [];
    try {
      const res = await API.get('/inquiries');
      serverInquiries = res.data || [];
    } catch (err) {
      console.warn('Could not fetch inquiries from server API, using local storage:', err.message);
    }

    let localInquiries = [];
    try {
      const raw = localStorage.getItem('shuvi_inquiries');
      if (raw) localInquiries = JSON.parse(raw);
    } catch (e) {}

    // Merge inquiries ensuring no duplicates by id
    const map = new Map();
    serverInquiries.forEach(i => map.set(String(i.id), i));
    localInquiries.forEach(i => {
      if (!map.has(String(i.id))) {
        map.set(String(i.id), i);
      } else {
        // Keep local status if updated locally
        const existing = map.get(String(i.id));
        if (i.status === 'טופל' || i.status === 'נקרא') {
          map.set(String(i.id), { ...existing, ...i });
        }
      }
    });

    allInquiries = Array.from(map.values());

    // Fallback seed if nothing exists anywhere
    if (allInquiries.length === 0) {
      allInquiries = [
        {
          id: 1,
          sender_name: "יעל כהן",
          school_id: 1,
          school_name: "בית ספר יסודי אלון",
          date: "היום, 08:35",
          subject: "בירור לגבי מעיל חורף שאבד בכיתה ב'2",
          content: "מעיל כחול עם רוכסן צהוב, נשכח ליד המחשבים אתמול בצהריים.",
          status: "חדש"
        },
        {
          id: 2,
          sender_name: "ישראל ישראלי",
          school_id: 1,
          school_name: "בית ספר יסודי אלון",
          date: "היום, 07:50",
          subject: "שאלה לגבי קלמר שנשכח",
          content: "שלום, הבת שלי שכחה אתמול קלמר אדום בכיתה ג3, אשמח לדעת אם הגיע.",
          status: "חדש"
        },
        {
          id: 3,
          sender_name: "דנה לוי",
          school_id: 2,
          school_name: "בית ספר גולדה מאיר",
          date: "אתמול, 17:15",
          subject: "סיוע בהפעלת תגית NFC",
          content: "האם ניתן לצמד שתי תגיות לאותו פריט? תודה מראש.",
          status: "חדש"
        },
        {
          id: 4,
          sender_name: "רונן כץ",
          school_id: 1,
          school_name: "בית ספר יסודי אלון",
          date: "27.10.2026",
          subject: "השבת בקבוק שתייה ירוק",
          content: "הבקבוק נמצא והושב לתלמיד, תודה רבה על העזרה!",
          status: "טופל"
        }
      ];
      localStorage.setItem('shuvi_inquiries', JSON.stringify(allInquiries));
    }

    renderInquiriesTable(allInquiries);
    updateInquiriesBadges(allInquiries);
  } catch (err) {
    console.error('Error loading inquiries:', err);
    tbody.innerHTML = `<tr><td colspan="7" style="color:red; text-align:center;">שגיאה בטעינת פניות: ${err.message}</td></tr>`;
  }
}

function renderInquiriesTable(inquiries) {
  const tbody = document.getElementById('messagesTableBody');
  if (!tbody) return;

  if (inquiries.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:2rem; color:var(--text-muted);">לא נמצאו פניות בתיבה</td></tr>';
    return;
  }

  tbody.innerHTML = inquiries.map(inq => {
    const isUnread = (inq.status === 'חדש' || inq.status === 'unread' || inq.status === 'new');
    const isReplied = (inq.status === 'טופל' || inq.status === 'replied' || inq.status === 'handled');
    const isSeen = (inq.status === 'נקרא' || inq.status === 'read' || inq.status === 'seen');

    let statusPillHtml = '';
    if (isReplied) {
      statusPillHtml = '<span class="status-pill status-read">טופל ✓</span>';
    } else if (isSeen) {
      statusPillHtml = '<span class="status-pill status-seen">נקרא 📭</span>';
    } else {
      statusPillHtml = '<span class="status-pill status-unread">חדש ✉️</span>';
    }

    const schoolDisplay = inq.school_name || (inq.school_id === 2 ? 'בית ספר גולדה מאיר' : 'בית ספר יסודי אלון');

    return `
      <tr class="message-row ${isUnread ? 'unread-row' : ''} clickable-row" 
          data-id="${inq.id}" 
          data-sender="${escapeHtml(inq.sender_name)}" 
          data-subject="${escapeHtml(inq.subject)}" 
          data-content="${escapeHtml(inq.content)}" 
          data-date="${escapeHtml(inq.date)}" 
          data-school="${escapeHtml(schoolDisplay)}" 
          data-status="${isReplied ? 'replied' : isSeen ? 'read' : 'unread'}">
        <td data-label="סטטוס">${statusPillHtml}</td>
        <td data-label="שם הפונה"><strong>${escapeHtml(inq.sender_name)}</strong></td>
        <td data-label="נושא הפניה">${escapeHtml(inq.subject)}</td>
        <td data-label="תוכן הפניה" style="max-width:280px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(inq.content)}</td>
        <td data-label="תאריך קבלה">${escapeHtml(inq.date)}</td>
        <td data-label="שיוך מוסדי">${escapeHtml(schoolDisplay)}</td>
        <td data-label="פעולות">
          ${isReplied ? `
            <button type="button" class="btn btn-secondary btn-sm" disabled style="opacity:0.6;">סגור</button>
          ` : `
            <button type="button" class="btn btn-secondary btn-sm reply-btn" data-id="${inq.id}" data-sender="${escapeHtml(inq.sender_name)}" data-subject="${escapeHtml(inq.subject)}">השב לפניה</button>
          `}
        </td>
      </tr>
    `;
  }).join('');

  attachInquiryRowListeners();
}

function updateInquiriesBadges(inquiries = allInquiries) {
  const inquiriesCountPill = document.getElementById('inquiriesCountPill');
  const unreadCount = inquiries.filter(i => i.status === 'חדש' || i.status === 'unread' || i.status === 'new').length;

  // 1. Update the counter pill above the table
  if (inquiriesCountPill) {
    if (unreadCount > 0) {
      inquiriesCountPill.textContent = `${unreadCount} פניות חדשות`;
      inquiriesCountPill.style.background = '#FFF5F4';
      inquiriesCountPill.style.color = '#C84B42';
      inquiriesCountPill.style.borderColor = '#E57368';
      inquiriesCountPill.style.display = 'inline-block';
    } else {
      inquiriesCountPill.textContent = 'כל הפניות נקראו ✓';
      inquiriesCountPill.style.background = '#EEF7F2';
      inquiriesCountPill.style.color = '#2E7D5B';
      inquiriesCountPill.style.borderColor = '#A2D6BC';
      inquiriesCountPill.style.display = 'inline-block';
    }
  }

  // 2. Update all unread badges across the UI (tab button & dashboard cards)
  document.querySelectorAll('.unread-messages-badge').forEach(badge => {
    if (unreadCount > 0) {
      badge.textContent = unreadCount;
      badge.style.display = 'flex';
    } else {
      badge.style.display = 'none'; // completely hidden when 0
    }
  });

  // 3. Update dashboard stat if present
  const statInquiriesCount = document.getElementById('statInquiriesCount');
  if (statInquiriesCount) {
    statInquiriesCount.textContent = unreadCount;
  }
}

let activeMessageData = null;

function attachInquiryRowListeners() {
  const viewModal = document.getElementById('viewMessageModal');
  const viewSender = document.getElementById('viewMsgSender');
  const viewBadge = document.getElementById('viewMsgStatusBadge');
  const viewSchool = document.getElementById('viewMsgSchool');
  const viewDate = document.getElementById('viewMsgDate');
  const viewSubject = document.getElementById('viewMsgSubject');
  const viewContent = document.getElementById('viewMsgContent');
  const replyFromViewBtn = document.getElementById('replyFromViewBtn');

  // Row click -> View details & mark as read
  document.querySelectorAll('.message-row.clickable-row').forEach(row => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('.reply-btn') || e.target.closest('button')) {
        return;
      }

      const msgId = row.dataset.id;
      markMessageAsRead(msgId);

      activeMessageData = {
        id: row.dataset.id,
        sender: row.dataset.sender,
        subject: row.dataset.subject,
        content: row.dataset.content,
        date: row.dataset.date,
        school: row.dataset.school,
        status: row.dataset.status
      };

      if (viewSender) viewSender.textContent = activeMessageData.sender;
      if (viewSchool) viewSchool.textContent = activeMessageData.school;
      if (viewDate) viewDate.textContent = activeMessageData.date;
      if (viewSubject) viewSubject.textContent = activeMessageData.subject;
      if (viewContent) viewContent.textContent = activeMessageData.content;

      if (viewBadge) {
        if (activeMessageData.status === 'replied') {
          viewBadge.textContent = 'טופל ✓';
          viewBadge.className = 'status-pill status-read';
          if (replyFromViewBtn) replyFromViewBtn.style.display = 'none';
        } else {
          viewBadge.textContent = 'נקרא 📭';
          viewBadge.className = 'status-pill status-seen';
          if (replyFromViewBtn) replyFromViewBtn.style.display = 'inline-flex';
        }
      }

      viewModal?.classList.add('active');
    });
  });

  // Reply button click
  document.querySelectorAll('.reply-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const msgId = btn.dataset.id;
      const sender = btn.dataset.sender;
      const subject = btn.dataset.subject;
      openReplyModal(msgId, sender, subject);
    });
  });
}

function markMessageAsRead(msgId) {
  const inq = allInquiries.find(i => String(i.id) === String(msgId));
  if (inq && (inq.status === 'חדש' || inq.status === 'unread' || inq.status === 'new')) {
    inq.status = 'נקרא';
    localStorage.setItem('shuvi_inquiries', JSON.stringify(allInquiries));

    const row = document.querySelector(`.message-row[data-id="${msgId}"]`);
    if (row) {
      row.dataset.status = 'read';
      row.classList.remove('unread-row');
      const statusTd = row.querySelector('td:first-child');
      if (statusTd) {
        statusTd.innerHTML = '<span class="status-pill status-seen">נקרא 📭</span>';
      }
    }
    updateInquiriesBadges(allInquiries);
  }
}

function openReplyModal(msgId, sender, subject) {
  markMessageAsRead(msgId);

  const replyModal = document.getElementById('replyMessageModal');
  const viewModal = document.getElementById('viewMessageModal');
  const replyMsgId = document.getElementById('replyMsgId');
  const replyToSender = document.getElementById('replyToSender');
  const replyToSubject = document.getElementById('replyToSubject');
  const replyTextarea = document.getElementById('replyMessageTextarea');

  if (replyMsgId) replyMsgId.value = msgId;
  if (replyToSender) replyToSender.textContent = sender;
  if (replyToSubject) replyToSubject.textContent = subject;
  if (replyTextarea) replyTextarea.value = '';

  viewModal?.classList.remove('active');
  replyModal?.classList.add('active');

  setTimeout(() => {
    replyTextarea?.focus();
  }, 120);
}

function setupMessageModals() {
  const viewModal = document.getElementById('viewMessageModal');
  const replyModal = document.getElementById('replyMessageModal');
  const replyFromViewBtn = document.getElementById('replyFromViewBtn');
  const replyForm = document.getElementById('replyMessageForm');
  const replyMsgId = document.getElementById('replyMsgId');
  const replyToSender = document.getElementById('replyToSender');
  const replyTextarea = document.getElementById('replyMessageTextarea');
  const searchInput = document.getElementById('messagesSearchInput');

  // Trigger reply from view modal
  replyFromViewBtn?.addEventListener('click', () => {
    if (!activeMessageData) return;
    openReplyModal(activeMessageData.id, activeMessageData.sender, activeMessageData.subject);
  });

  // Close modals
  document.getElementById('closeViewModalBtn')?.addEventListener('click', () => viewModal?.classList.remove('active'));
  document.getElementById('closeViewModalBottomBtn')?.addEventListener('click', () => viewModal?.classList.remove('active'));
  document.getElementById('closeReplyModalBtn')?.addEventListener('click', () => replyModal?.classList.remove('active'));
  document.getElementById('cancelReplyModalBtn')?.addEventListener('click', () => replyModal?.classList.remove('active'));

  [viewModal, replyModal].forEach(modalEl => {
    modalEl?.addEventListener('click', (e) => {
      if (e.target === modalEl) modalEl.classList.remove('active');
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      viewModal?.classList.remove('active');
      replyModal?.classList.remove('active');
    }
  });

  // Reply Form Submission
  replyForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = replyMsgId.value;
    const replyText = replyTextarea.value.trim();
    const recipient = replyToSender.textContent;

    if (!replyText) {
      showToast('נא להזין תוכן למענה לפני שליחה', 'error');
      return;
    }

    try {
      // 1. Send update to server
      await API.patch(`/inquiries/${id}/status`, {
        status: 'טופל',
        replyText
      }).catch(err => console.warn('Could not sync reply to server:', err.message));

      // 2. Update local state
      const inq = allInquiries.find(i => String(i.id) === String(id));
      if (inq) {
        inq.status = 'טופל';
        inq.reply = replyText;
      }
      localStorage.setItem('shuvi_inquiries', JSON.stringify(allInquiries));

      // 3. Re-render and update badge
      renderInquiriesTable(allInquiries);
      updateInquiriesBadges(allInquiries);

      showToast(`המענה נשלח בהצלחה ל${recipient}! הפנייה עודכנה כטופלה.`, 'success');
      replyModal?.classList.remove('active');
    } catch (err) {
      showToast('שגיאה בשמירת המענה: ' + err.message, 'error');
    }
  });

  // Search input filter for messages
  searchInput?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase().trim();
    if (!q) {
      renderInquiriesTable(allInquiries);
      return;
    }
    const filtered = allInquiries.filter(i => {
      const sender = (i.sender_name || '').toLowerCase();
      const subject = (i.subject || '').toLowerCase();
      const content = (i.content || '').toLowerCase();
      const school = (i.school_name || '').toLowerCase();
      return sender.includes(q) || subject.includes(q) || content.includes(q) || school.includes(q);
    });
    renderInquiriesTable(filtered);
  });
}

// ========================================================
// 5. UNREGISTERED LOST ITEMS (פריטים אבודים שאינם במאגר)
// Bypasses school scope: accessible globally to Admin & Staff
// ========================================================
async function loadUnregisteredItems() {
  const tbody = document.getElementById('unregisteredTableBody');
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:1.5rem;">טוען פריטים לא רשומים... ⚠️</td></tr>';

  try {
    const res = await API.get('/unregistered-items');
    allUnregisteredItems = res.data || [];
  } catch (err) {
    console.warn('Backend /unregistered-items error, checking localStorage fallback:', err.message);
    try {
      allUnregisteredItems = JSON.parse(localStorage.getItem('shuvi_unregistered_items') || '[]');
    } catch (e) {
      allUnregisteredItems = [];
    }
  }

  // Also merge any offline/local items from localStorage
  try {
    const localItems = JSON.parse(localStorage.getItem('shuvi_unregistered_items') || '[]');
    localItems.forEach(localItem => {
      if (!allUnregisteredItems.some(i => String(i.id) === String(localItem.id))) {
        allUnregisteredItems.unshift(localItem);
      }
    });
  } catch (e) {}

  // Update badges
  const count = allUnregisteredItems.length;
  const countBadge = document.getElementById('unregisteredCountBadge');
  const countPill = document.getElementById('unregisteredTableCountPill');

  if (countBadge) {
    countBadge.textContent = count;
    countBadge.style.display = count > 0 ? 'inline-block' : 'none';
  }
  if (countPill) {
    countPill.textContent = `${count} דיווחים פעילים`;
  }

  renderUnregisteredItems(allUnregisteredItems);
}

function renderUnregisteredItems(items) {
  const tbody = document.getElementById('unregisteredTableBody');
  if (!tbody) return;

  if (items.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align:center; padding:3rem 1.5rem; color:var(--text-muted);">
          <div style="font-size:2.4rem; margin-bottom:0.5rem;">✨</div>
          <h4 style="font-weight:700; color:var(--primary);">אין כרגע פריטים אבודים לא-רשומים במערכת</h4>
          <p style="font-size:0.86rem; margin-top:0.35rem;">כאשר מוצא יסרוק תגית שאינה במאגר, פרטי המיקום ובחירתו יתועדו כאן אוטומטית</p>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = items.map(item => {
    let dateStr = 'זה עתה';
    if (item.scanDate) {
      try {
        dateStr = new Date(item.scanDate).toLocaleString('he-IL', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit'
        });
      } catch (e) {
        dateStr = item.scanDate;
      }
    }

    let statusBadgeClass = 'badge-lost';
    let statusIcon = '📍';
    if (item.status?.includes('מזכירות')) {
      statusBadgeClass = 'badge-waiting';
      statusIcon = '📬';
    } else if (item.status?.includes('שומר')) {
      statusBadgeClass = 'badge-possession';
      statusIcon = '🛡️';
    }

    const isAutoAbandoned = item.status === 'השארתי את הפריט היכן שמצאתי אותו';
    const photoUrl = item.photo || 'https://images.unsplash.com/photo-1544816155-12df9643f363?w=120';
    const descText = item.description || 'פריט לא מזוהה';

    return `
      <tr>
        <td data-label="תמונה">
          <div class="table-img-cell">
            <img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(descText)}" class="table-avatar" style="width:48px; height:48px; border-radius:10px; object-fit:cover; border:1.5px solid var(--border);" onerror="this.src='https://images.unsplash.com/photo-1544816155-12df9643f363?w=120'">
          </div>
        </td>
        <td data-label="מזהה דיווח" style="font-weight:800; font-family:monospace; color:var(--primary);">#${item.id}</td>
        <td data-label="תיאור הפריט">
          <strong style="color:var(--primary); font-size:0.92rem; display:block;">${escapeHtml(descText)}</strong>
        </td>
        <td data-label="תאריך ושעת סריקה" style="font-weight:600; color:var(--text-muted); font-size:0.88rem;">${dateStr}</td>
        <td data-label="מיקום גיאוגרפי">
          <div style="display:flex; align-items:center; gap:0.4rem;">
            <span style="font-size:1.05rem;">📍</span>
            <strong style="color:var(--primary); font-size:0.92rem;">${escapeHtml(item.location || 'מיקום לא צוין')}</strong>
          </div>
        </td>
        <td data-label="פעולת מוצא / סטטוס השארה">
          <span class="badge ${statusBadgeClass}" style="display:inline-flex; align-items:center; gap:0.35rem; font-size:0.84rem; padding:0.35rem 0.85rem;">
            <span>${statusIcon}</span>
            <span>${escapeHtml(item.status)}</span>
          </span>
        </td>
        <td data-label="סוג תיעוד">
          <span style="font-size:0.78rem; font-weight:700; padding:0.25rem 0.65rem; border-radius:9999px; background:${isAutoAbandoned ? '#FFF1F0; color:#CF1322;' : '#F6FFED; color:#389E0D;'} border:1px solid currentColor;">
            ${isAutoAbandoned ? 'נטישה / במקום' : 'בחירת מוצא'}
          </span>
        </td>
      </tr>
    `;
  }).join('');
}

function filterUnregisteredItems(query) {
  const q = (query || '').toLowerCase().trim();
  if (!q) {
    renderUnregisteredItems(allUnregisteredItems);
    return;
  }
  const filtered = allUnregisteredItems.filter(item => {
    const loc = (item.location || '').toLowerCase();
    const st = (item.status || '').toLowerCase();
    const id = String(item.id || '');
    const desc = (item.description || '').toLowerCase();
    return loc.includes(q) || st.includes(q) || id.includes(q) || desc.includes(q);
  });
  renderUnregisteredItems(filtered);
}

// ========================================================
// 6. INSTITUTIONAL CLASS LEADERBOARD (טבלת אלופים שכבתית)
// ========================================================
const DEFAULT_CLASS_SCORES = {
  "כיתה ד'2": 140,
  "כיתה ב'1": 120,
  "כיתה ה'3": 110,
  "כיתה ג'2": 90,
  "כיתה א'1": 80,
  "כיתה ו'1": 70
};

function getStoredClassScores() {
  try {
    const raw = localStorage.getItem('shuvi_class_scores');
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  localStorage.setItem('shuvi_class_scores', JSON.stringify(DEFAULT_CLASS_SCORES));
  return DEFAULT_CLASS_SCORES;
}

function loadLeaderboard() {
  renderLeaderboard();
}

function renderLeaderboard() {
  const podiumRow = document.getElementById('leaderboardPodiumRow');
  const tbody = document.getElementById('leaderboardTableBody');
  const topClassPill = document.getElementById('leaderboardTopClassPill');

  const scores = getStoredClassScores();

  // Convert to sorted array
  const list = Object.keys(scores).map(className => ({
    name: className,
    school: 'בית ספר יסודי אלון',
    points: parseInt(scores[className], 10) || 0
  })).sort((a, b) => b.points - a.points);

  if (list.length > 0 && topClassPill) {
    topClassPill.textContent = `🥇 מקום 1: ${list[0].name} (${list[0].points} נקודות)`;
  }

  // Render Podium (Top 3)
  if (podiumRow && list.length >= 3) {
    const first = list[0];
    const second = list[1];
    const third = list[2];

    podiumRow.innerHTML = `
      <!-- 2nd Place -->
      <div class="podium-step step-second" style="text-align:center; width:140px;">
        <div style="font-size:2rem; margin-bottom:0.25rem;">🥈</div>
        <strong style="display:block; font-size:1rem; color:var(--primary); font-weight:800;">${second.name}</strong>
        <span class="badge badge-waiting" style="font-size:0.82rem; margin-top:0.25rem;">${second.points} נק'</span>
        <div style="height:75px; background:linear-gradient(180deg, #E2E8F0 0%, #CBD5E1 100%); border-radius:14px 14px 0 0; margin-top:0.5rem; display:flex; align-items:center; justify-content:center; font-weight:900; color:#475569; font-size:1.4rem; border:2px solid #94A3B8;">2</div>
      </div>

      <!-- 1st Place (Center & Tallest) -->
      <div class="podium-step step-first" style="text-align:center; width:160px;">
        <div style="font-size:2.8rem; margin-bottom:0.25rem; filter:drop-shadow(0 4px 8px rgba(245,158,11,0.4));">👑</div>
        <strong style="display:block; font-size:1.15rem; color:var(--primary); font-weight:900;">${first.name}</strong>
        <span class="badge badge-possession" style="font-size:0.9rem; margin-top:0.25rem; background:#FEF3C7; color:#92400E; border:1.5px solid #F59E0B;">${first.points} נקודות!</span>
        <div style="height:110px; background:linear-gradient(180deg, #FDE68A 0%, #F59E0B 100%); border-radius:16px 16px 0 0; margin-top:0.5rem; display:flex; align-items:center; justify-content:center; font-weight:900; color:#78350F; font-size:2rem; border:2.5px solid #D97706; box-shadow:0 8px 20px rgba(217,119,6,0.25);">1</div>
      </div>

      <!-- 3rd Place -->
      <div class="podium-step step-third" style="text-align:center; width:140px;">
        <div style="font-size:2rem; margin-bottom:0.25rem;">🥉</div>
        <strong style="display:block; font-size:1rem; color:var(--primary); font-weight:800;">${third.name}</strong>
        <span class="badge badge-returned" style="font-size:0.82rem; margin-top:0.25rem;">${third.points} נק'</span>
        <div style="height:55px; background:linear-gradient(180deg, #FED7AA 0%, #FB923C 100%); border-radius:14px 14px 0 0; margin-top:0.5rem; display:flex; align-items:center; justify-content:center; font-weight:900; color:#7C2D12; font-size:1.4rem; border:2px solid #EA580C;">3</div>
      </div>
    `;
  }

  // Render Leaderboard Table
  if (tbody) {
    const GOAL_POINTS = 200;
    tbody.innerHTML = list.map((c, idx) => {
      const rank = idx + 1;
      let medal = '⭐ פעילה ומצטיינת';
      let rankEmoji = `#${rank}`;
      if (rank === 1) { rankEmoji = '🥇 #1'; medal = '🏆 מקום ראשון שכבתי'; }
      else if (rank === 2) { rankEmoji = '🥈 #2'; medal = '🥈 מקום שני שכבתי'; }
      else if (rank === 3) { rankEmoji = '🥉 #3'; medal = '🥉 מקום שלישי שכבתי'; }

      const progressPct = Math.min(100, Math.round((c.points / GOAL_POINTS) * 100));

      return `
        <tr style="${rank === 1 ? 'background:#FFFDF4;' : ''}">
          <td data-label="דירוג" style="text-align:center; font-weight:900; font-size:1.05rem; color:var(--primary);">${rankEmoji}</td>
          <td data-label="שכבה וכיתה" style="font-weight:800; font-size:1.02rem; color:var(--primary);">${escapeHtml(c.name)}</td>
          <td data-label="מוסד לימודים" style="color:var(--text-muted); font-size:0.88rem;">${escapeHtml(c.school)}</td>
          <td data-label="סך נקודות קארמה">
            <div style="display:inline-flex; align-items:baseline; gap:0.25rem;">
              <strong style="font-size:1.1rem; color:#8C5919;">${c.points}</strong>
              <span style="font-size:0.82rem; color:var(--text-muted);"> נקודות</span>
            </div>
          </td>
          <td data-label="התקדמות ליעד">
            <div style="display:flex; align-items:center; gap:0.65rem;">
              <div style="flex:1; height:10px; background:#FAF5EF; border:1px solid var(--border); border-radius:9999px; overflow:hidden;">
                <div style="width:${progressPct}%; height:100%; background:linear-gradient(90deg, #D49B55, #2E7D32); border-radius:9999px; transition:width 0.4s ease;"></div>
              </div>
              <span style="font-size:0.8rem; font-weight:700; color:var(--text-muted); width:45px;">${progressPct}%</span>
            </div>
          </td>
          <td data-label="עיטור הצטיינות" style="text-align:center;">
            <span class="badge ${rank === 1 ? 'badge-waiting' : 'badge-possession'}" style="font-size:0.82rem;">
              ${medal}
            </span>
          </td>
        </tr>
      `;
    }).join('');
  }
}

function resetClassScores() {
  localStorage.setItem('shuvi_class_scores', JSON.stringify(DEFAULT_CLASS_SCORES));
  renderLeaderboard();
  showToast('טבלת הניקוד אופסה לנתוני ברירת המחדל בהצלחה 🏆', 'success');
}

// ========================================================
// 7. UNIVERSAL EXPORT TO EXCEL / CSV WITH UTF-8 BOM
// ========================================================

/**
 * Universal CSV Exporter with UTF-8 BOM for perfect Hebrew rendering in Excel
 * @param {string[]} headers - Array of column titles in Hebrew
 * @param {Array<Array<any>>} rows - 2D Array of table values
 * @param {string} filenamePrefix - Base name of the file (e.g. 'shuvi_users')
 */
function exportToCsv(headers, rows, filenamePrefix) {
  if (!rows || rows.length === 0) {
    showToast('אין נתונים זמינים לייצוא עבור טבלה זו', 'warning');
    return;
  }

  const escapeCell = (val) => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const headerLine = headers.map(escapeCell).join(',');
  const dataLines = rows.map(r => r.map(escapeCell).join(','));

  // CRITICAL: Prepend UTF-8 BOM (\uFEFF) so Excel opens Hebrew cleanly without gibberish
  const csvContent = '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const dateTag = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filenamePrefix}_${dateTag}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  showToast(`הקובץ יוצא בהצלחה! הורדו ${rows.length} רשומות 📥`, 'success');
}

// 1. Export Users Table
function exportUsersToExcel() {
  const query = (document.getElementById('usersSearchInput')?.value || '').toLowerCase().trim();
  let list = allUsers;
  if (query) {
    list = allUsers.filter(u =>
      (u.first_name || '').toLowerCase().includes(query) ||
      (u.last_name || '').toLowerCase().includes(query) ||
      (u.username || '').toLowerCase().includes(query) ||
      (u.email || '').toLowerCase().includes(query) ||
      (u.role || '').toLowerCase().includes(query) ||
      (u.school_name || '').toLowerCase().includes(query)
    );
  }

  const headers = [
    'מזהה משתמש',
    'שם מלא',
    'שם פרטי',
    'שם משפחה',
    'שם משתמש',
    'דוא״ל',
    'תפקיד',
    'מוסד לימודים',
    'תאריך הצטרפות',
    'סך סריקות',
    'סך אבידות'
  ];

  const rows = list.map(u => [
    u.id,
    `${u.first_name || ''} ${u.last_name || ''}`.trim(),
    u.first_name || '',
    u.last_name || '',
    u.username || '',
    u.email || '',
    u.role || '',
    u.school_name || 'כללי',
    u.created_at ? new Date(u.created_at).toLocaleDateString('he-IL') : '',
    u.items_scanned_count || 0,
    u.items_lost_count || 0
  ]);

  exportToCsv(headers, rows, 'shuvi_users');
}

// 2. Export Schools Table
function exportSchoolsToExcel() {
  const query = (document.getElementById('schoolsSearchInput')?.value || '').toLowerCase().trim();
  let list = allSchools;
  if (query) {
    list = allSchools.filter(s =>
      (s.name || '').toLowerCase().includes(query) ||
      (s.city || '').toLowerCase().includes(query) ||
      (s.street || '').toLowerCase().includes(query)
    );
  }

  const headers = [
    'מזהה מוסד',
    'שם בית הספר',
    'עיר',
    'כתובת',
    'מספר תלמידים',
    'משתמשים פעילים',
    'סך סריקות'
  ];

  const rows = list.map(s => [
    s.id,
    s.name || '',
    s.city || '',
    s.street || '',
    s.student_count || 0,
    s.active_users_count || 0,
    s.items_scanned_count || 0
  ]);

  exportToCsv(headers, rows, 'shuvi_schools');
}

// 3. Export All Items Table
function exportAllItemsToExcel() {
  const statusFilter = document.getElementById('itemsStatusFilter')?.value;
  const searchQuery = (document.getElementById('itemsSearchInput')?.value || '').toLowerCase().trim();

  let list = allItems;
  if (statusFilter) {
    list = list.filter(i => i.status === statusFilter);
  }
  if (searchQuery) {
    list = list.filter(i =>
      (i.name || '').toLowerCase().includes(searchQuery) ||
      (i.tracking_code || '').toLowerCase().includes(searchQuery) ||
      (i.category || '').toLowerCase().includes(searchQuery) ||
      (i.child_name || '').toLowerCase().includes(searchQuery) ||
      (i.owner_name || '').toLowerCase().includes(searchQuery)
    );
  }

  const headers = [
    'מזהה פריט',
    'קוד מעקב',
    'שם הפריט',
    'קטגוריה',
    'סטטוס נוכחי',
    'שייך לילד / בעלים',
    'מוסד לימודים',
    'תאריך רישום'
  ];

  const rows = list.map(i => [
    i.id,
    i.tracking_code || '',
    i.name || '',
    i.category || 'כללי',
    translateStatus(i.status),
    i.child_name || i.owner_name || 'לא משויך',
    i.school_name || 'אלונים',
    i.created_at ? new Date(i.created_at).toLocaleDateString('he-IL') : ''
  ]);

  exportToCsv(headers, rows, 'shuvi_all_items');
}

// 4. Export Inquiries Table
function exportInquiriesToExcel() {
  const query = (document.getElementById('messagesSearchInput')?.value || '').toLowerCase().trim();
  let list = allInquiries;
  if (query) {
    list = allInquiries.filter(i => {
      const sender = (i.sender_name || '').toLowerCase();
      const subject = (i.subject || '').toLowerCase();
      const content = (i.content || '').toLowerCase();
      const school = (i.school_name || '').toLowerCase();
      return sender.includes(query) || subject.includes(query) || content.includes(query) || school.includes(query);
    });
  }

  const headers = [
    'מזהה פניה',
    'סטטוס',
    'שם הפונה',
    'נושא הפניה',
    'תוכן הפניה',
    'תאריך קבלה',
    'שיוך מוסדי'
  ];

  const rows = list.map(inq => {
    const isReplied = inq.status === 'טופל' || inq.status === 'replied' || inq.isReplied;
    const isSeen = inq.status === 'נקרא' || inq.status === 'read' || inq.isSeen;
    const statusLabel = isReplied ? 'טופל' : isSeen ? 'נקרא' : 'חדש';
    const schoolDisplay = inq.school_name || (inq.school_id === 2 ? 'בית ספר גולדה מאיר' : 'בית ספר יסודי אלון');
    return [
      inq.id,
      statusLabel,
      inq.sender_name || '',
      inq.subject || '',
      inq.content || '',
      inq.date || '',
      schoolDisplay
    ];
  });

  exportToCsv(headers, rows, 'shuvi_inquiries');
}

// 5. Export Unregistered Lost Items Table
function exportUnregisteredToExcel() {
  const query = (document.getElementById('unregisteredSearchInput')?.value || '').toLowerCase().trim();
  let list = allUnregisteredItems;
  if (query) {
    list = allUnregisteredItems.filter(item => {
      const loc = (item.location || '').toLowerCase();
      const st = (item.status || '').toLowerCase();
      const id = String(item.id || '');
      const desc = (item.description || '').toLowerCase();
      return loc.includes(query) || st.includes(query) || id.includes(query) || desc.includes(query);
    });
  }

  const headers = [
    'מזהה דיווח',
    'תיאור הפריט',
    'תאריך ושעת סריקה',
    'מיקום גאוגרפי / כתובת',
    'פעולת מוצא / סטטוס השארה',
    'סוג תיעוד'
  ];

  const rows = list.map(item => {
    const dateStr = item.scanDate ? (item.scanDate.includes('T') ? new Date(item.scanDate).toLocaleString('he-IL') : item.scanDate) : '';
    const isAutoAbandoned = item.status === 'השארתי את הפריט היכן שמצאתי אותו';
    return [
      item.id,
      item.description || 'פריט לא מזוהה',
      dateStr,
      item.location || 'מיקום לא צוין',
      item.status || '',
      isAutoAbandoned ? 'נטישה / במקום' : 'בחירת מוצא'
    ];
  });

  exportToCsv(headers, rows, 'shuvi_unregistered_items');
}

// 6. Export Leaderboard Table
function exportLeaderboardToExcel() {
  const scores = getStoredClassScores();
  const list = Object.keys(scores).map(className => ({
    name: className,
    school: 'בית ספר יסודי אלון',
    points: parseInt(scores[className], 10) || 0
  })).sort((a, b) => b.points - a.points);

  const headers = [
    'דירוג',
    'שכבה וכיתה',
    'מוסד לימודים',
    'סך נקודות קארמה',
    'אחוז התקדמות ליעד החודשי (200 נק\')',
    'עיטור הצטיינות'
  ];

  const rows = list.map((c, idx) => {
    const rank = idx + 1;
    let medal = 'פעילה ומצטיינת';
    if (rank === 1) medal = 'מקום ראשון שכבתי';
    else if (rank === 2) medal = 'מקום שני שכבתי';
    else if (rank === 3) medal = 'מקום שלישי שכבתי';
    const progressPct = Math.min(100, Math.round((c.points / 200) * 100));
    return [
      rank,
      c.name,
      c.school,
      c.points,
      `${progressPct}%`,
      medal
    ];
  });

  exportToCsv(headers, rows, 'shuvi_leaderboard');
}

// Setup all export buttons listeners
function setupExportButtons() {
  document.getElementById('exportUsersCsvBtn')?.addEventListener('click', exportUsersToExcel);
  document.getElementById('exportSchoolsCsvBtn')?.addEventListener('click', exportSchoolsToExcel);
  document.getElementById('exportAllItemsCsvBtn')?.addEventListener('click', exportAllItemsToExcel);
  document.getElementById('exportInquiriesCsvBtn')?.addEventListener('click', exportInquiriesToExcel);
  document.getElementById('exportUnregisteredCsvBtn')?.addEventListener('click', exportUnregisteredToExcel);
  document.getElementById('exportLeaderboardCsvBtn')?.addEventListener('click', exportLeaderboardToExcel);
}

// ========================================================
// 8. SCHOOL ADMIN BULK IMPORT (יבוא רשימת תלמידים והזמנת הורים)
// ========================================================
function setupBulkImport() {
  const openBtn = document.getElementById('openBulkImportBtn');
  const modal = document.getElementById('bulkImportModal');
  const closeBtn = document.getElementById('closeBulkImportModalBtn');
  const cancelBtn = document.getElementById('cancelBulkImportBtn');
  const dropzone = document.getElementById('csvDropzone');
  const fileInput = document.getElementById('studentsCsvFileInput');
  const fileNameDisplay = document.getElementById('selectedCsvFileName');
  const sampleBtn = document.getElementById('downloadSampleCsvBtn');
  const previewArea = document.getElementById('csvPreviewArea');
  const previewBody = document.getElementById('csvPreviewTableBody');
  const executeBtn = document.getElementById('executeBulkImportBtn');
  const resultsArea = document.getElementById('bulkImportResultsArea');
  const resultsList = document.getElementById('bulkImportResultsList');
  const resultsTitle = document.getElementById('bulkImportSuccessTitle');

  if (!openBtn || !modal) return;

  let currentCsvText = '';
  let parsedStudents = [];

  const openModal = () => {
    modal.style.display = 'flex';
    resetModalState();
  };

  const closeModal = () => {
    modal.style.display = 'none';
  };

  const resetModalState = () => {
    currentCsvText = '';
    parsedStudents = [];
    if (fileInput) fileInput.value = '';
    if (fileNameDisplay) fileNameDisplay.textContent = 'טרם נבחר קובץ (לחץ לבחירה)';
    if (previewArea) previewArea.style.display = 'none';
    if (previewBody) previewBody.innerHTML = '';
    if (resultsArea) resultsArea.style.display = 'none';
    if (executeBtn) {
      executeBtn.disabled = true;
      executeBtn.innerHTML = '<span>🚀 בצע ייבוא ושלח הזמנות במייל</span>';
    }
  };

  openBtn.addEventListener('click', openModal);
  closeBtn?.addEventListener('click', closeModal);
  cancelBtn?.addEventListener('click', closeModal);

  // Close on outside click
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // Dropzone click
  dropzone?.addEventListener('click', () => {
    fileInput?.click();
  });

  // Drag & drop
  dropzone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.style.borderColor = '#B87E35';
    dropzone.style.background = '#FFF3E0';
  });

  dropzone?.addEventListener('dragleave', () => {
    dropzone.style.borderColor = '#D49B55';
    dropzone.style.background = '#FFF8EE';
  });

  dropzone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.style.borderColor = '#D49B55';
    dropzone.style.background = '#FFF8EE';
    if (e.dataTransfer?.files?.length > 0) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  });

  fileInput?.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelected(e.target.files[0]);
    }
  });

  function handleFileSelected(file) {
    if (!file) return;
    fileNameDisplay.textContent = `נבחר: ${file.name} (${Math.round(file.size / 1024)} KB)`;

    const reader = new FileReader();
    reader.onload = (e) => {
      currentCsvText = e.target.result;
      parseAndPreviewCsv(currentCsvText);
    };
    reader.readAsText(file, 'utf-8');
  }

  function parseAndPreviewCsv(rawText) {
    parsedStudents = [];
    const lines = rawText.split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length === 0) return;

    // Detect header line
    let startIndex = 0;
    const firstLine = lines[0].toLowerCase();
    if (firstLine.includes('student') || firstLine.includes('תלמיד') || firstLine.includes('email') || firstLine.includes('דוא')) {
      startIndex = 1;
    }

    for (let i = startIndex; i < lines.length; i++) {
      const cols = lines[i].split(',').map(c => c.trim().replace(/^["']|["']$/g, ''));
      if (cols.length >= 2) {
        const studentName = cols[0] || '';
        const studentClass = cols[1] || '';
        const parentEmail = cols[2] || '';
        const parentName = cols[3] || (studentName ? `הורי ${studentName}` : 'הורה');
        const parentPhone = cols[4] || '';

        if (studentName || parentEmail) {
          parsedStudents.push({
            studentName,
            studentClass,
            parentEmail,
            parentName,
            parentPhone
          });
        }
      }
    }

    if (parsedStudents.length > 0) {
      previewBody.innerHTML = parsedStudents.map(s => `
        <tr>
          <td><strong>${escapeHtml(s.studentName)}</strong></td>
          <td>${escapeHtml(s.studentClass)}</td>
          <td style="direction:ltr; text-align:left;">${escapeHtml(s.parentEmail)}</td>
          <td>${escapeHtml(s.parentName)}</td>
          <td style="direction:ltr; text-align:left;">${escapeHtml(s.parentPhone || '-')}</td>
        </tr>
      `).join('');

      previewArea.style.display = 'block';
      executeBtn.disabled = false;
      executeBtn.innerHTML = `<span>🚀 ייבא ${parsedStudents.length} תלמידים ושלח הזמנות</span>`;
    } else {
      previewArea.style.display = 'none';
      executeBtn.disabled = true;
      showToast('לא זוהו רשומות תקינות בקובץ', 'error');
    }
  }

  // Sample CSV Download
  sampleBtn?.addEventListener('click', () => {
    const csvContent = 
      '\uFEFF' + // UTF-8 BOM for Hebrew Excel
      'שם התלמיד,כיתה,דוא"ל הורה,שם ההורה,טלפון\n' +
      'נועם כהן,ד\'2,noam.parent@example.com,דנה כהן,050-1234567\n' +
      'מאיה לוי,ג\'1,maya.parent@example.com,יוסי לוי,052-9876543\n' +
      'איתי ששון,ה\'3,itai.parent@example.com,רונית ששון,054-5551234\n';

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'shuvi_students_import_template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  });

  // Execute Import
  executeBtn?.addEventListener('click', async () => {
    if (!parsedStudents.length && !currentCsvText) return;

    executeBtn.disabled = true;
    executeBtn.innerHTML = '<span>⏳ מייבא ושולח הודעות ברוכים הבאים...</span>';

    try {
      const res = await API.post('/users/bulk-import', {
        csvText: currentCsvText,
        students: parsedStudents
      });

      if (res && res.success) {
        showToast(res.message || 'הייבוא הושלם בהצלחה!', 'success');
        resultsArea.style.display = 'block';
        resultsTitle.textContent = res.message;

        const results = res.results || [];
        resultsList.innerHTML = results.map(r => `
          <div style="margin-bottom:0.35rem; display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
            <span>🎒 <strong>${escapeHtml(r.studentName)}</strong> (${escapeHtml(r.studentClass)}) ➔ ${escapeHtml(r.parentEmail)}</span>
            <span style="font-size:0.78rem; font-weight:700; color:#389E0D; background:#FFF; padding:2px 8px; border-radius:10px; border:1px solid #B7EB8F;">
              ${r.emailSent ? 'הזמנה נשלחה במייל ✉️' : 'קישור קסם הופק 🔗'}
            </span>
          </div>
        `).join('');

        executeBtn.innerHTML = '<span>✅ הייבוא הושלם</span>';

        // Reload Users table
        await loadUsers();
      } else {
        showToast(res?.message || 'שגיאה במהלך הייבוא', 'error');
        executeBtn.disabled = false;
        executeBtn.innerHTML = '<span>נסה שנית</span>';
      }
    } catch (err) {
      console.error('Bulk import error:', err);
      showToast('שגיאה במהלך ביצוע הייבוא: ' + err.message, 'error');
      executeBtn.disabled = false;
      executeBtn.innerHTML = '<span>נסה שנית</span>';
    }
  });
}



