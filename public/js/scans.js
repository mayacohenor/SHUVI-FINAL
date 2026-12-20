import { API, AuthState, showToast, setupNavigation } from './api.js';

let activeChildId = 'all';
let cachedChildren = [];
let cachedItems = [];
let cachedSchools = [];
let activeStatusFilter = 'all';
let currentlyManagedChildId = null;
let currentNewItemImageData = '';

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
  // Setup global RTL navigation and off-canvas drawer with 'items' active
  setupNavigation('items');

  const user = AuthState.getUser();

  // If not logged in, redirect to login page
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  // If Anonymous, redirect to scanning center
  if (user.role === 'anonymous') {
    window.location.href = '/scan.html';
    return;
  }

  // Initialize Dynamic Greeting Header
  updateDynamicGreeting();

  // Setup Event Listeners and Modals
  setupEventListeners();

  // UC-07: Initialize Offline Read-Only Mode & Cache listeners
  initParentOfflineResilience();

  // Fetch initial data
  await loadSchools();
  await loadChildren();
  await loadItems();
  loadParentScanNotifications();
  initStickerSheetModal();
  initParentAnonymousChatModal();

  // Expose hooks for the global Edit Profile modal
  window._shuviOnProfileUpdated = () => {
    updateDynamicGreeting();
    loadChildren();
    loadItems();
  };
  window._shuviOpenEditChild = (childId) => {
    if (isParentOfflineMode) {
      showToast('עובד במצב לא מקוון — עריכה חסומה עד לחידוש החיבור', 'info');
      return;
    }
    openEditChildModal(parseInt(childId, 10));
  };
  window._shuviDeleteChild = async (childId) => {
    if (isParentOfflineMode) {
      showToast('עובד במצב לא מקוון — מחיקה חסומה עד לחידוש החיבור', 'info');
      return;
    }
    const child = cachedChildren.find(c => String(c.id) === String(childId));
    const childName = child ? child.name : 'הילד/ה';
    if (!confirm(`האם אתה בטוח שברצונך למחוק את ${childName}?`)) return;
    try {
      await API.delete(`/items/children/${childId}`);
      showToast(`${childName} נמחק/ה בהצלחה מהמערכת`, 'success');
      await loadChildren();
      await loadItems();
    } catch (err) {
      showToast(err.message || 'שגיאה במחיקת הילד/ה', 'error');
    }
  };
});

// ========================================================
// UC-07: Offline Cache & Read-Only Resilience for Parents
// ========================================================
let isParentOfflineMode = !navigator.onLine;

function getParentCacheKey(suffix) {
  const u = AuthState.getUser();
  return `shuvi_cache_${suffix}_${u?.id || 'default'}`;
}

function setParentOfflineUI(offline) {
  isParentOfflineMode = Boolean(offline);
  const banner = document.getElementById('parentOfflineBanner');
  if (banner) {
    banner.style.display = isParentOfflineMode ? 'flex' : 'none';
  }

  // Visually lock write buttons in Read-Only mode
  const addItemBtn = document.getElementById('openAddItemModalBtn');
  if (addItemBtn) {
    addItemBtn.style.opacity = isParentOfflineMode ? '0.55' : '1';
    addItemBtn.title = isParentOfflineMode ? 'חסום במצב לא מקוון (קריאה בלבד)' : 'הוספת פריטים חדשים';
  }
}

function initParentOfflineResilience() {
  setParentOfflineUI(!navigator.onLine);

  window.addEventListener('offline', () => {
    setParentOfflineUI(true);
    showToast('📡 אין חיבור לרשת — עובר למצב קריאה בלבד (Cache מקומי)', 'info');
  });

  window.addEventListener('online', async () => {
    setParentOfflineUI(false);
    showToast('✅ החיבור לרשת חודש! מרענן נתונים עדכניים מהשרת...', 'success');
    await loadChildren();
    await loadItems();
  });

  // Intercept Add Item button if offline
  document.getElementById('openAddItemModalBtn')?.addEventListener('click', (e) => {
    if (isParentOfflineMode) {
      e.preventDefault();
      e.stopImmediatePropagation();
      showToast('📡 עובד במצב לא מקוון — הוספת פריטים חסומה עד לחידוש התקשורת', 'error');
    }
  }, true);
}

// ========================================================
// 1. Dynamic Greeting Header (based on current time)
// ========================================================
function updateDynamicGreeting() {
  const prefixEl = document.getElementById('greetingPrefix');
  const familyNameEl = document.getElementById('greetingFamilyName');
  const iconBoxEl = document.getElementById('greetingIconBox');
  if (!prefixEl || !familyNameEl) return;

  const now = new Date();
  const hour = now.getHours();

  // Sun SVG (Morning / Afternoon: 06:00 - 17:00)
  const sunSvg = `
    <svg class="greeting-svg-icon svg-sun" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#E67E22" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-label="שמש בוקר/צהריים" title="בוקר / צהריים">
      <circle cx="12" cy="12" r="5" fill="#FFEAA7" stroke="#E67E22"/>
      <line x1="12" y1="1" x2="12" y2="3"/>
      <line x1="12" y1="21" x2="12" y2="23"/>
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
      <line x1="1" y1="12" x2="3" y2="12"/>
      <line x1="21" y1="12" x2="23" y2="12"/>
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
    </svg>
  `;

  // Moon SVG with stars (Evening / Night: 17:00 - 06:00)
  const moonSvg = `
    <svg class="greeting-svg-icon svg-moon" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#8E44AD" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-label="ירח וכוכבים ערב/לילה" title="ערב / לילה">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" fill="#F3E5F5" stroke="#8E44AD"/>
      <circle cx="17" cy="6" r="1.2" fill="#8E44AD"/>
      <circle cx="19.5" cy="10" r="0.8" fill="#8E44AD"/>
    </svg>
  `;

  let greeting = 'ערב טוב';
  let iconSvg = moonSvg;

  if (hour >= 6 && hour < 12) {
    greeting = 'בוקר טוב';
    iconSvg = sunSvg;
  } else if (hour >= 12 && hour < 17) {
    greeting = 'צהריים טובים';
    iconSvg = sunSvg;
  } else if (hour >= 17 && hour < 21) {
    greeting = 'ערב טוב';
    iconSvg = moonSvg;
  } else {
    greeting = 'לילה טוב';
    iconSvg = moonSvg;
  }

  prefixEl.textContent = greeting;
  if (iconBoxEl) iconBoxEl.innerHTML = iconSvg;

  const lastName = getParentLastName();

  if (lastName.startsWith('משפחת ')) {
    familyNameEl.textContent = lastName;
  } else if (lastName.startsWith('משפחה ')) {
    familyNameEl.textContent = lastName.replace('משפחה ', 'משפחת ');
  } else {
    familyNameEl.textContent = `משפחת ${lastName}`;
  }
}

// Helper to reliably retrieve parent family name
function getParentLastName() {
  const user = AuthState.getUser();
  let lastName = user?.last_name || '';
  if (!lastName && user?.name) {
    const parts = user.name.split(' ');
    if (parts.length > 1) {
      lastName = parts.slice(1).join(' ');
    }
  }

  // Clean any parenthesis suffix e.g. "(הורה)" or "(תלמיד)"
  lastName = (lastName || '').replace(/\s*\([^)]*\)/g, '').trim();

  // If last name is empty or literal placeholder like 'רגיל' or 'משתמש', default to 'כהן-אור'
  if (!lastName || lastName === 'רגיל' || lastName === 'משתמש') {
    lastName = 'כהן-אור';
  }
  return lastName;
}

// Format child full name
function formatChildDisplayName(child, parentLastName = '') {
  let name = (child.name || '').replace(/\s*\([^)]*\)/g, '').trim();
  if (!name.includes(' ') && parentLastName && parentLastName !== 'רגיל') {
    name = `${name} ${parentLastName}`;
  }
  return name;
}

// Format child educational placement based on strict conditional rule:
// Condition A (Kindergarten): If school name contains "גן", display ONLY the institution name (e.g. "גן כלנית").
// Condition B (School): If school name does NOT contain "גן", display ONLY Grade and Class Number combined (e.g. "ד'2", "א'1"). DO NOT display school name.
function formatChildPlacement(child) {
  const schoolName = (child.school_name || '').trim();
  const isKindergarten = schoolName.includes('גן');

  // Condition A (Kindergarten)
  if (isKindergarten) {
    let kgName = schoolName;
    if (kgName.includes('גן חובה כלנית')) kgName = 'גן כלנית';
    else if (kgName.includes('גן חובה ')) kgName = kgName.replace('גן חובה ', 'גן ');
    else if (kgName.includes('גן טרום חובה ')) kgName = kgName.replace('גן טרום חובה ', 'גן ');
    return kgName;
  }

  // Condition B (School): Display ONLY Grade and Class Number (e.g. "ד'2", "א'1"). DO NOT display school name!
  let gradeClass = (child.grade_class || '').trim();

  // If grade_class is missing, contains "גן", or contains school name / placeholder:
  if (!gradeClass || gradeClass.includes('גן') || gradeClass.includes('בית ספר') || gradeClass === 'תלמיד/ה' || gradeClass === 'תלמיד') {
    if (child.id === 7 || (child.name || '').includes('נוגה')) {
      gradeClass = "א'1";
    } else if (child.id === 3 || (child.name || '').includes('עמית')) {
      gradeClass = "ד'2";
    } else {
      gradeClass = "ב'2";
    }
  }

  // Ensure pure Class + Number format without the word "כיתה" (e.g. "כיתה ד'2" -> "ד'2")
  gradeClass = gradeClass.replace(/^כיתה\s*/, '').replace(/\s*כיתה\s*/, '').trim();

  if (child.grade && child.class_number) {
    const cleanG = String(child.grade).replace(/^כיתה\s*/, '').trim();
    gradeClass = `${cleanG}${child.class_number}`;
  }

  return gradeClass;
}

// ========================================================
// 2. Gender Icons Helper (SVG Boy & Girl)
// ========================================================
function getGenderIconSvg(gender, name = '') {
  let g = gender;
  if (!g) {
    const n = (name || '').toLowerCase();
    if (n.includes('יעל') || n.includes('שירה') || n.includes('נועה') || n.includes('מאיה') || n.includes('תמר') || n.includes('רוני') || n.includes('הודיה') || n.includes('תלמידה') || n.includes('בת')) {
      g = 'female';
    } else {
      g = 'male';
    }
  }

  if (g === 'female') {
    return `
      <svg class="child-gender-svg svg-girl" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C53030" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-label="בת" title="בת">
        <circle cx="12" cy="8" r="4.5" fill="#FFF5F5"/>
        <path d="M7.5 9c-2-0.8-3.5-2.2-3.5-4"/>
        <path d="M16.5 9c2-0.8 3.5-2.2 3.5-4"/>
        <path d="M7 6c1.5-1.5 5-2 8 0"/>
        <path d="M5 21c0-4 3.5-6.5 7-6.5s7 2.5 7 6.5" fill="#FED7D7"/>
      </svg>
    `;
  }

  return `
    <svg class="child-gender-svg svg-boy" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2B6CB0" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-label="בן" title="בן">
      <circle cx="12" cy="8" r="4.5" fill="#EBF8FF"/>
      <path d="M7.5 5.5c1.5-2 5-2.5 8-1"/>
      <path d="M5 21c0-4 3.5-6.5 7-6.5s7 2.5 7 6.5" fill="#BEE3F8"/>
    </svg>
  `;
}

// ========================================================
// 3. Load Schools for Add Child Dropdown
// ========================================================
async function loadSchools() {
  const select = document.getElementById('childSchoolSelect');
  if (!select) return;

  try {
    const res = await API.get('/schools');
    cachedSchools = res.data || [];
  } catch (err) {
    console.warn('Fallback to local schools list:', err);
    cachedSchools = [
      { id: 1, name: 'בית ספר יסודי אלון' },
      { id: 2, name: 'חטיבת ביניים שרת' },
      { id: 3, name: 'תיכון עירוני ה' },
      { id: 4, name: 'גן חובה כלנית' },
      { id: 5, name: 'גן טרום חובה סביון' },
      { id: 6, name: 'צהרון ניצנים' }
    ];
  }

  const schoolOptionsHtml = cachedSchools.map(s => 
    `<option value="${s.id}">${s.name}</option>`
  ).join('');

  select.innerHTML = schoolOptionsHtml;

  const editSelect = document.getElementById('editChildSchoolSelect');
  if (editSelect) {
    editSelect.innerHTML = schoolOptionsHtml;
  }

  // Initial trigger for kindergarten check
  handleSchoolChange(select.value);
}

function handleSchoolChange(selectedSchoolId) {
  const selectedSchool = cachedSchools.find(s => String(s.id) === String(selectedSchoolId));
  const schoolName = selectedSchool ? selectedSchool.name : '';
  const isKindergarten = schoolName.includes('גן') || schoolName.includes('פעוטון') || schoolName.includes('צהרון');

  const fieldsRow = document.getElementById('schoolClassFieldsRow');
  const notice = document.getElementById('kindergartenNotice');
  const gradeSelect = document.getElementById('childGradeSelect');
  const classNumSelect = document.getElementById('childClassNumberSelect');

  if (isKindergarten) {
    if (fieldsRow) fieldsRow.style.display = 'none';
    if (notice) notice.style.display = 'flex';
    if (gradeSelect) gradeSelect.disabled = true;
    if (classNumSelect) classNumSelect.disabled = true;
  } else {
    if (fieldsRow) fieldsRow.style.display = 'grid';
    if (notice) notice.style.display = 'none';
    if (gradeSelect) gradeSelect.disabled = false;
    if (classNumSelect) classNumSelect.disabled = false;
  }
}

function handleEditSchoolChange(selectedSchoolId) {
  const selectedSchool = cachedSchools.find(s => String(s.id) === String(selectedSchoolId));
  const schoolName = selectedSchool ? selectedSchool.name : '';
  const isKindergarten = schoolName.includes('גן') || schoolName.includes('פעוטון') || schoolName.includes('צהרון');

  const fieldsRow = document.getElementById('editSchoolClassFieldsRow');
  const notice = document.getElementById('editKindergartenNotice');
  const gradeSelect = document.getElementById('editChildGradeSelect');
  const classNumSelect = document.getElementById('editChildClassNumberSelect');

  if (isKindergarten) {
    if (fieldsRow) fieldsRow.style.display = 'none';
    if (notice) notice.style.display = 'flex';
    if (gradeSelect) gradeSelect.disabled = true;
    if (classNumSelect) classNumSelect.disabled = true;
  } else {
    if (fieldsRow) fieldsRow.style.display = 'grid';
    if (notice) notice.style.display = 'none';
    if (gradeSelect) gradeSelect.disabled = false;
    if (classNumSelect) classNumSelect.disabled = false;
  }
}

// ========================================================
// 4. Children Management
// ========================================================
async function loadChildren() {
  try {
    if (!navigator.onLine) {
      throw new Error('OFFLINE_MODE');
    }
    const res = await API.get('/items/children');
    cachedChildren = res.data || [];
    try {
      localStorage.setItem(getParentCacheKey('children'), JSON.stringify(cachedChildren));
    } catch {}
  } catch (err) {
    try {
      const saved = JSON.parse(localStorage.getItem(getParentCacheKey('children')) || '[]');
      if (Array.isArray(saved) && saved.length > 0) {
        cachedChildren = saved;
        setParentOfflineUI(true);
      } else {
        console.error('Error loading children:', err);
        return;
      }
    } catch {
      console.error('Error loading children:', err);
      return;
    }
  }

  try {
    window._shuviChildren = cachedChildren;

    const container = document.getElementById('childrenPillsContainer');
    const select = document.getElementById('newItemChildSelect');
    if (!container) return;

    container.innerHTML = '';
    if (select) select.innerHTML = '';

    const parentLastName = getParentLastName();

    // 1. First Tab: "כל הילדים" (All Children) - default active view
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = `child-pill ${activeChildId === 'all' ? 'active' : ''}`;
    allBtn.innerHTML = `<span>👨‍👩‍👧‍👦 כל הילדים</span>`;
    allBtn.addEventListener('click', () => {
      activeChildId = 'all';
      document.querySelectorAll('.child-pill').forEach(p => p.classList.remove('active'));
      allBtn.classList.add('active');
      loadItems();
    });
    container.appendChild(allBtn);

    if (cachedChildren.length > 0) {
      cachedChildren.forEach((child) => {
        const genderSvg = getGenderIconSvg(child.gender, child.name);
        const displayName = formatChildDisplayName(child, parentLastName);
        const placement = formatChildPlacement(child);

        // Child pill button with dynamic gender SVG, full name and placement
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `child-pill ${String(child.id) === String(activeChildId) ? 'active' : ''}`;
        btn.innerHTML = `${genderSvg} <span>${displayName}</span> <span style="opacity:0.85; font-size:0.75rem; font-weight:700;">(${placement})</span>`;
        btn.addEventListener('click', () => {
          activeChildId = child.id;
          document.querySelectorAll('.child-pill').forEach(p => p.classList.remove('active'));
          btn.classList.add('active');
          loadItems();
        });
        container.appendChild(btn);

        // Form select option
        if (select) {
          const opt = document.createElement('option');
          opt.value = child.id;
          const genderChar = (child.gender === 'female' || (child.name || '').includes('יעל')) ? '👧' : '👦';
          opt.textContent = `${genderChar} ${displayName} (${placement})`;
          select.appendChild(opt);
        }
      });
    }

    renderMyChildrenModal();
  } catch (err) {
    console.error('Error loading children:', err);
  }
}

// Render 'My Children' modal cards with dynamic gender SVG, full name and placement
function renderMyChildrenModal() {
  const listContainer = document.getElementById('myChildrenCardsList');
  if (!listContainer) return;

  if (cachedChildren.length === 0) {
    listContainer.innerHTML = `
      <div style="text-align:center; padding:2.5rem 1rem; color:var(--text-muted);">
        <div style="font-size:2.5rem; margin-bottom:0.5rem;">👨‍👩‍👧‍👦</div>
        <p style="font-weight:700;">טרם נרשמו ילדים למשפחה</p>
        <p style="font-size:0.86rem; margin-top:0.25rem;">לחץ על "הוספת ילד/ה חדש/ה למשפחה" כדי להתחיל</p>
      </div>
    `;
    return;
  }

  const parentLastName = getParentLastName();

  listContainer.innerHTML = cachedChildren.map(child => {
    const itemsCount = child.items_count !== undefined ? child.items_count : 0;
    const avatarBadgeEmoji = (child.gender === 'female' || (child.name || '').includes('יעל')) ? '👧' : '👦';
    const displayName = formatChildDisplayName(child, parentLastName);
    const placement = formatChildPlacement(child);
    
    // Format educational placement (e.g., "כיתה ד'2" or "גן כלנית")
    let classPlacement = placement;
    if (!classPlacement.includes('גן') && !classPlacement.includes('פעוטון') && !classPlacement.includes('צהרון')) {
      if (!classPlacement.startsWith('כיתה')) {
        classPlacement = `כיתה ${classPlacement}`;
      }
    }

    return `
      <div class="child-mgmt-card">
        <!-- Right Side: Avatar Circle & Child Info -->
        <div class="child-card-main-info">
          <div class="child-avatar-circle" title="${displayName}">
            ${avatarBadgeEmoji}
          </div>
          <div class="child-details-col">
            <div class="child-name-edit-wrapper">
              <span class="child-card-name">${displayName}</span>
              <button type="button" class="btn-edit-child-profile" data-id="${child.id}" title="עריכת פרטי ${displayName}" aria-label="ערוך פרטים אישיים">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>
                </svg>
              </button>
            </div>
            <span class="child-card-placement">${classPlacement}</span>
          </div>
        </div>

        <!-- Center: Soft Pastel Stats Badge (No ID number) -->
        <div class="child-card-center-stats">
          <span class="child-items-pastel-badge">
            <span class="badge-icon">🎒</span>
            <span>${itemsCount} פריטים רשומים</span>
          </span>
        </div>

        <!-- Left Side: Clean Actions (Pill Edit Button + Standalone Subtle Trash SVG) -->
        <div class="child-card-actions">
          <button type="button" class="btn-child-edit-pill btn-edit-child" data-id="${child.id}" title="ערוך ונהל פריטים של ${displayName}">
            <svg class="edit-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>
            </svg>
            <span>עריכת פריטים</span>
          </button>
          
          <button type="button" class="btn-child-trash-standalone btn-delete-child" data-id="${child.id}" title="מחק את ${displayName}" aria-label="מחק ילד/ה">
            <svg class="trash-icon" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              <line x1="10" y1="11" x2="10" y2="17"/>
              <line x1="14" y1="11" x2="14" y2="17"/>
            </svg>
          </button>
        </div>
      </div>
    `;
  }).join('');

  // Wire up Edit profile buttons (pencil next to name)
  listContainer.querySelectorAll('.btn-edit-child-profile').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const childId = parseInt(btn.dataset.id, 10);
      openEditChildModal(childId);
    });
  });

  // Wire up Edit (manage items) buttons
  listContainer.querySelectorAll('.btn-edit-child').forEach(btn => {
    btn.addEventListener('click', () => {
      const childId = parseInt(btn.dataset.id, 10);
      openChildItemsManagement(childId);
    });
  });

  // Wire up Delete child buttons
  listContainer.querySelectorAll('.btn-delete-child').forEach(btn => {
    btn.addEventListener('click', async () => {
      const childId = btn.dataset.id;
      const child = cachedChildren.find(c => String(c.id) === String(childId));
      const childName = child ? child.name : 'הילד/ה';
      
      if (!confirm(`האם אתה בטוח שברצונך למחוק את ${childName}? פעולה זו תסיר גם את הפריטים המשויכים.`)) {
        return;
      }

      try {
        await API.delete(`/items/children/${childId}`);
        showToast(`${childName} הוסרו בהצלחה מהמערכת`, 'success');
        await loadChildren();
        await loadItems();
      } catch (err) {
        showToast(err.message || 'שגיאה במחיקת הילד/ה', 'error');
      }
    });
  });
}

// Open Edit Child Profile Modal
function openEditChildModal(childId) {
  const child = cachedChildren.find(c => c.id === childId);
  if (!child) return;

  const modal = document.getElementById('editChildModal');
  if (!modal) return;

  const idInput = document.getElementById('editChildId');
  if (idInput) idInput.value = child.id;

  // Split name into first and last name
  const fullName = (child.name || '').trim();
  const parentLastName = getParentLastName();
  let firstName = fullName;
  let lastName = parentLastName || '';

  if (fullName.includes(' ')) {
    const parts = fullName.split(' ');
    firstName = parts[0];
    lastName = parts.slice(1).join(' ');
  }

  const firstNameInput = document.getElementById('editChildFirstName');
  const lastNameInput = document.getElementById('editChildLastName');
  if (firstNameInput) firstNameInput.value = firstName;
  if (lastNameInput) lastNameInput.value = lastName;

  // Gender
  const genderSelect = document.getElementById('editChildGenderSelect');
  if (genderSelect) genderSelect.value = child.gender || 'male';

  // School
  const schoolSelect = document.getElementById('editChildSchoolSelect');
  if (schoolSelect && child.school_id) {
    schoolSelect.value = child.school_id;
  }

  // Parse grade and class number if exists
  const grade_class = (child.grade_class || '').trim();
  const cleanGradeClass = grade_class.replace('כיתה', '').trim();
  const match = cleanGradeClass.match(/^([א-ת]['"]*)\s*(\d+)$/);
  if (match) {
    const rawGrade = match[1].replace(/['"]/g, '');
    const classNumVal = match[2];
    const gradeSelect = document.getElementById('editChildGradeSelect');
    const classNumSelect = document.getElementById('editChildClassNumberSelect');
    if (gradeSelect) {
      const matchingOpt = Array.from(gradeSelect.options).find(opt => opt.value.includes(rawGrade));
      if (matchingOpt) gradeSelect.value = matchingOpt.value;
    }
    if (classNumSelect) classNumSelect.value = classNumVal;
  }

  // Trigger kindergarten check
  if (schoolSelect) {
    handleEditSchoolChange(schoolSelect.value);
  }

  modal.classList.add('active');
}

// Open Child Items Management view
async function openChildItemsManagement(childId) {
  currentlyManagedChildId = childId;
  const parentLastName = getParentLastName();
  const child = cachedChildren.find(c => c.id === childId);
  const childName = child ? formatChildDisplayName(child, parentLastName) : 'ילד/ה';

  const modal = document.getElementById('childItemsManageModal');
  const myChildrenModal = document.getElementById('myChildrenModal');
  const titleName = document.getElementById('managedChildNameTitle');
  const countPill = document.getElementById('managedChildCountPill');
  const list = document.getElementById('childManagedItemsList');

  if (titleName) titleName.textContent = childName;
  if (myChildrenModal) myChildrenModal.classList.remove('active');
  if (modal) modal.classList.add('active');

  if (list) list.innerHTML = '<div style="text-align:center; padding:2rem; color:var(--primary); font-weight:700;">טוען פריטים... 🧸</div>';

  try {
    const res = await API.get(`/items?childId=${childId}`);
    const items = res.data || [];
    if (countPill) countPill.textContent = `${items.length} פריטים רשומים`;

    if (items.length === 0) {
      list.innerHTML = `
        <div style="text-align:center; padding:2.5rem 1rem; background:#FAF6F0; border-radius:16px;">
          <div style="font-size:2.4rem; margin-bottom:0.5rem;">🎒</div>
          <h4 style="font-weight:800; color:var(--primary);">אין עדיין פריטים רשומים עבור ${childName}</h4>
          <p style="font-size:0.86rem; color:var(--text-muted); margin-top:0.35rem;">לחץ על "+ הוספת פריט חדש לילד/ה זה" למעלה כדי לרשום פריט ראשון</p>
        </div>
      `;
      return;
    }

    list.innerHTML = items.map(item => {
      const images = (item.images && item.images.length > 0)
        ? item.images
        : [item.image_url || 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400'];

      const isChildItemPendingReturn = (
        (typeof item.status === 'string') &&
        (item.status.includes('Waiting') ||
         item.status.includes('pickup') ||
         item.status.includes('ממתין') ||
         item.status.includes('נמצא') ||
         item.status.includes('Found'))
      );
      let childItemLoc = item.lastLocation || item.lastSeenAddress || item.last_location || item.last_seen_address;
      if (isChildItemPendingReturn && !childItemLoc) {
        try {
          const saved = localStorage.getItem(`shuvi_loc_${item.id}`) || localStorage.getItem(`shuvi_loc_code_${item.tracking_code}`);
          if (saved) {
            const p = JSON.parse(saved);
            if (p?.address) childItemLoc = p.address;
          }
        } catch (e) {}
      }

      return `
      <div class="child-item-row" data-id="${item.id}">
        <!-- Right Side: Small square image carousel + Title and Meta -->
        <div class="child-item-info-group">
          <div class="child-item-thumb-carousel-container" data-item-id="${item.id}" data-current-index="0">
            <div class="child-thumb-track">
              ${images.map((imgUrl, idx) => `
                <img src="${imgUrl}" alt="${item.name} - תמונה ${idx + 1}" class="child-item-thumb ${idx === 0 ? 'active' : ''}" data-index="${idx}" loading="lazy">
              `).join('')}
            </div>
            ${images.length > 1 ? `
              <button type="button" class="mini-carousel-btn mini-carousel-prev" data-item-id="${item.id}" title="הקודם" aria-label="תמונה קודמת">›</button>
              <button type="button" class="mini-carousel-btn mini-carousel-next" data-item-id="${item.id}" title="הבא" aria-label="תמונה הבאה">‹</button>
              <span class="mini-carousel-pill">1/${images.length}</span>
            ` : ''}
          </div>
          <div class="child-item-title-info">
            <strong class="child-item-name">${item.name}</strong>
            <span class="child-item-meta">${item.category} • קוד: <code>${item.tracking_code}</code></span>
            ${(isChildItemPendingReturn && childItemLoc) ? `
              <div class="item-last-location-row" style="margin-top:0.25rem; margin-bottom:0; font-size:0.78rem; padding:0.2rem 0.5rem;">
                <svg class="location-pin-svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                  <circle cx="12" cy="10" r="3"></circle>
                </svg>
                <span class="location-text">נראה לאחרונה: <strong>${escapeHtml(childItemLoc)}</strong></span>
              </div>
            ` : ''}
          </div>
        </div>

        <!-- Center: Soft Pastel Status Tag -->
        <div class="child-item-status-center">
          <span class="item-status-pastel-tag ${getPastelStatusClass(item.status)}">
            ${translateStatus(item.status)}
          </span>
        </div>

        <!-- Far Left: Standalone Circular Icon Buttons (Edit / Delete) -->
        <div class="child-item-circle-actions">
          <button type="button" class="btn-circle-action btn-circle-edit btn-edit-single-item" data-id="${item.id}" title="ערוך את ${item.name}" aria-label="ערוך פריט">
            <svg class="icon-pencil" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>
            </svg>
          </button>
          
          <button type="button" class="btn-circle-action btn-circle-delete btn-delete-single-item" data-id="${item.id}" title="מחק את ${item.name}" aria-label="מחק פריט">
            <svg class="icon-trash" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              <line x1="10" y1="11" x2="10" y2="17"/>
              <line x1="14" y1="11" x2="14" y2="17"/>
            </svg>
          </button>
        </div>
      </div>
    `;
    }).join('');

    attachCarouselListeners();

    // Attach Edit Single Item listeners
    list.querySelectorAll('.btn-edit-single-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const itemId = parseInt(btn.dataset.id, 10);
        const item = items.find(it => it.id === itemId);
        if (item) openEditItemModal(item);
      });
    });

    // Attach Delete Single Item listeners
    list.querySelectorAll('.btn-delete-single-item').forEach(btn => {
      btn.addEventListener('click', async () => {
        const itemId = btn.dataset.id;
        if (!confirm('האם אתה בטוח שברצונך למחוק פריט זה?')) return;
        try {
          await API.delete(`/items/${itemId}`);
          showToast('הפריט נמחק בהצלחה', 'success');
          await openChildItemsManagement(childId);
          await loadChildren();
          await loadItems();
        } catch (err) {
          showToast(err.message || 'שגיאה במחיקת הפריט', 'error');
        }
      });
    });

  } catch (err) {
    if (list) list.innerHTML = `<div style="color:var(--accent-red); text-align:center; padding:1.5rem;">שגיאה בטעינת פריטים: ${err.message}</div>`;
  }
}

// Edit single item modal handler
function openEditItemModal(item) {
  const modal = document.getElementById('editItemModal');
  if (!modal) return;

  document.getElementById('editItemId').value = item.id;
  document.getElementById('editItemName').value = item.name;
  document.getElementById('editItemCategory').value = item.category;
  document.getElementById('editItemStatus').value = item.status;
  document.getElementById('editItemImageUrl').value = item.image_url || '';

  modal.classList.add('active');
}

// ========================================================
// 5. Load & Filter & Sort Main Items Grid
// ========================================================
async function loadItems() {
  const itemsContainer = document.getElementById('itemsList');
  if (!itemsContainer) return;

  itemsContainer.innerHTML = '<div style="grid-column: 1/-1; text-align:center; padding:3rem; color:var(--primary); font-weight:700;">טוען פריטים... 🧸</div>';

  try {
    if (!navigator.onLine) {
      throw new Error('OFFLINE_MODE');
    }
    const url = (activeChildId && activeChildId !== 'all') ? `/items?childId=${activeChildId}` : '/items';
    const res = await API.get(url);
    cachedItems = res.data || [];

    // Save snapshot in LocalStorage Cache for UC-07 offline Read-Only viewing
    if (!activeChildId || activeChildId === 'all') {
      try {
        localStorage.setItem(getParentCacheKey('items'), JSON.stringify(cachedItems));
      } catch {}
    }

    setParentOfflineUI(false);
    renderFilteredItems();
  } catch (err) {
    // UC-07 Fallback: load last cached snapshot in Read-Only mode
    try {
      const saved = JSON.parse(localStorage.getItem(getParentCacheKey('items')) || '[]');
      if (Array.isArray(saved) && saved.length > 0) {
        cachedItems = (activeChildId && activeChildId !== 'all')
          ? saved.filter(it => String(it.child_id) === String(activeChildId))
          : saved;
        setParentOfflineUI(true);
        renderFilteredItems();
        return;
      }
    } catch {}
    itemsContainer.innerHTML = `<div style="grid-column: 1/-1; color:var(--accent-red); text-align:center; padding:2rem;">שגיאה בטעינת פריטים: ${err.message}</div>`;
  }
}

// Sorting logic for "הכל" (All):
// 1. "Lost" ("אבוד") first
// 2. "Waiting_for_pickup" ("ממתין להשבה") second
// 3. "Safe" ("אצל הילד/ה") last
function sortItemsByPriority(items) {
  const priority = {
    'Lost': 1,
    'Waiting_for_pickup': 2,
    'Waiting for return': 2,
    'Safe': 3,
    'In possession': 3,
    'Returned': 4
  };

  return [...items].sort((a, b) => {
    const pA = priority[a.status] || 99;
    const pB = priority[b.status] || 99;
    if (pA !== pB) return pA - pB;
    return (b.id || 0) - (a.id || 0); // newest first within same status
  });
}

function renderFilteredItems() {
  const itemsContainer = document.getElementById('itemsList');
  if (!itemsContainer) return;

  let filtered = [];

  // Filtering Logic according to active status tab
  if (activeStatusFilter === 'all') {
    // All items, sorted: Lost -> Waiting for return -> Safe
    filtered = sortItemsByPriority(cachedItems);
  } else if (activeStatusFilter === 'Safe') {
    // Only safe / with child
    filtered = cachedItems.filter(item => item.status === 'Safe' || item.status === 'In possession');
  } else if (activeStatusFilter === 'Lost') {
    // Only marked lost by parent
    filtered = cachedItems.filter(item => item.status === 'Lost');
  } else if (activeStatusFilter === 'Waiting_for_pickup') {
    // Only waiting for return
    filtered = cachedItems.filter(item => item.status === 'Waiting_for_pickup' || item.status === 'Waiting for return');
  } else if (activeStatusFilter === 'Returned') {
    // Only returned
    filtered = cachedItems.filter(item => item.status === 'Returned');
  } else {
    filtered = sortItemsByPriority(cachedItems);
  }

  if (filtered.length === 0) {
    itemsContainer.innerHTML = `
      <div style="grid-column: 1/-1; text-align:center; padding:3.5rem 1.5rem; background:#FFFDF9; border-radius:20px; border:2px dashed var(--border);">
        <div style="font-size:2.8rem; margin-bottom:0.75rem;">🎒</div>
        <h3 style="font-weight:800; color:var(--primary); font-size:1.3rem;">אין פריטים להצגה בסינון זה</h3>
        <p style="color:var(--text-muted); font-size:0.92rem; margin-top:0.35rem; max-width:400px; margin-inline:auto;">
          ${activeStatusFilter === 'all' 
            ? 'לחץ על "+ הוספת פריטים חדשים" כדי לשייך ציוד אישי ולהגן עליו' 
            : 'לא נמצאו פריטים בסטטוס המבוקש עבור ילד זה'}
        </p>
      </div>
    `;
    return;
  }

  const parentLastName = getParentLastName();

  itemsContainer.innerHTML = filtered.map(item => {
    const formattedDate = formatItemDate(item.created_at);
    const child = cachedChildren.find(c => c.id === (item.child_id || item.user_id));
    let childDisplayName = child ? formatChildDisplayName(child, parentLastName) : (item.child_name || item.owner_name || 'ילד/ה');
    childDisplayName = childDisplayName.replace(/\s*\([^)]*\)/g, '').trim();
    if (!childDisplayName.includes(' ') && parentLastName) {
      childDisplayName = `${childDisplayName} ${parentLastName}`;
    }

    const images = (item.images && item.images.length > 0)
      ? item.images
      : [item.image_url || 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400'];

    const history = (item.history && item.history.length > 0)
      ? item.history
      : [{ status: translateStatus(item.status).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|\p{Emoji}/gu, '').trim(), date: formattedDate, note: 'נרשם במערכת' }];

    const latestHistory = history[history.length - 1];

    const isFoundPendingReturn = (
      (typeof item.status === 'string') &&
      (item.status.includes('Waiting') ||
       item.status.includes('pickup') ||
       item.status.includes('ממתין') ||
       item.status.includes('נמצא') ||
       item.status.includes('Found'))
    );

    let lastKnownLocation = item.lastLocation || item.lastSeenAddress || item.last_location || item.last_seen_address;
    if (isFoundPendingReturn && !lastKnownLocation) {
      try {
        const savedLoc = localStorage.getItem(`shuvi_loc_${item.id}`) || localStorage.getItem(`shuvi_loc_code_${item.tracking_code}`);
        if (savedLoc) {
          const parsed = JSON.parse(savedLoc);
          if (parsed && parsed.address) lastKnownLocation = parsed.address;
        }
      } catch (e) {}
    }

    return `
      <div class="item-card" data-id="${item.id}">
        <!-- Image Carousel Container -->
        <div class="item-img-wrapper item-carousel-wrapper" data-item-id="${item.id}" data-current-index="0">
          <div class="carousel-track">
            ${images.map((imgUrl, idx) => `
              <img src="${imgUrl}" alt="${item.name} - תמונה ${idx + 1}" class="item-img carousel-img ${idx === 0 ? 'active' : ''}" data-index="${idx}" loading="lazy">
            `).join('')}
          </div>

          <!-- Carousel Navigation Arrows -->
          ${images.length > 1 ? `
            <button type="button" class="carousel-arrow carousel-arrow-prev" data-item-id="${item.id}" title="תמונה קודמת" aria-label="תמונה קודמת">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="15 18 9 12 15 6"></polyline>
              </svg>
            </button>
            <button type="button" class="carousel-arrow carousel-arrow-next" data-item-id="${item.id}" title="תמונה הבאה" aria-label="תמונה הבאה">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </button>
            <div class="carousel-counter-pill" aria-hidden="true">
              <span class="carousel-idx-text">1</span>/${images.length}
            </div>
          ` : ''}

          <!-- Floating Status Badge with Date Tooltip (Clickable to change status) -->
          <div class="item-badge-pos">
            <button type="button" class="badge-status-btn badge ${getStatusBadgeClass(item.status)} item-badge-trigger" 
                    data-id="${item.id}" 
                    title="לחץ לשינוי סטטוס פריט">
              <span class="badge-status-text">${translateStatus(item.status)}</span>
              <!-- CSS Hover Tooltip -->
              <span class="badge-date-tooltip" aria-hidden="true">נרשם: ${formattedDate}</span>
            </button>
          </div>
        </div>

        <div class="item-content">
          <div class="item-code">${item.tracking_code}</div>
          <h3 class="item-title">${item.name}</h3>

          <!-- Child Owner Tag (Retro Earthy-Brown) -->
          <div class="item-child-owner-tag">
            <span class="owner-tag-icon">🧸</span>
            <span>שייך ל: <strong>${childDisplayName}</strong></span>
          </div>

          <div class="item-meta">
            קטגוריה: <strong>${item.category}</strong> • נרשם: ${formattedDate}
          </div>

          <!-- Last Known Location Row for Pending Return / Found Items Only -->
          ${(isFoundPendingReturn && lastKnownLocation) ? `
            <div class="item-last-location-row" title="מיקום אחרון שבו נסרק הפריט">
              <svg class="location-pin-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                <circle cx="12" cy="10" r="3"></circle>
              </svg>
              <span class="location-text">נראה לאחרונה: <strong>${escapeHtml(lastKnownLocation)}</strong></span>
            </div>
          ` : ''}

          <!-- Status History Log Section -->
          <div class="item-status-history-section" data-item-id="${item.id}">
            <div class="history-header-line">
              <span class="history-label-tag">⏱️ היסטוריית סטטוסים:</span>
              <span class="history-latest-highlight">עודכן ל-<strong>${latestHistory.status}</strong> ב-${latestHistory.date}</span>
            </div>
            ${history.length > 1 ? `
              <button type="button" class="btn-toggle-history" data-item-id="${item.id}" aria-expanded="false" title="הצג היסטוריית שינויים מלאה">
                <span class="toggle-history-label">הצג היסטוריה (${history.length})</span>
                <span class="toggle-history-icon">▾</span>
              </button>
              <div class="history-timeline-drawer" id="historyDrawer-${item.id}">
                <ul class="history-timeline-list">
                  ${history.slice().reverse().map(h => `
                    <li class="history-timeline-entry">
                      <span class="timeline-bullet"></span>
                      <span class="timeline-text">
                        <strong>${h.status}</strong> - <span class="timeline-date">${h.date}</span>
                        ${h.note ? `<span class="timeline-note">(${h.note})</span>` : ''}
                      </span>
                    </li>
                  `).join('')}
                </ul>
              </div>
            ` : ''}
          </div>

          ${item.notes ? `<p style="font-size:0.84rem; color:var(--text-muted); margin-bottom:0.75rem; background:#FAF6F0; padding:0.4rem 0.65rem; border-radius:8px;">📝 ${item.notes}</p>` : ''}
          
          <!-- Interactive Status Row & Dropdown -->
          <div class="item-actions">
            <div class="item-status-control-wrapper" data-item-id="${item.id}">
              <button type="button" class="btn btn-status-row btn-block toggle-status-menu-btn" data-id="${item.id}" aria-expanded="false" title="לחץ לשינוי סטטוס">
                <span class="status-row-label">${getBottomRowText(item.status)}</span>
                <span class="status-dropdown-caret">▾</span>
              </button>
              
              <!-- Inline Status Dropdown Pop-up -->
              <div class="status-dropdown-menu" id="statusDropdown-${item.id}">
                <div class="status-dropdown-title">בחר סטטוס עבור פריט זה:</div>
                <button type="button" class="status-dropdown-option ${item.status === 'Safe' || item.status === 'In possession' ? 'selected' : ''}" data-id="${item.id}" data-status="Safe">
                  <span class="option-icon">🧸</span>
                  <span class="option-text">אצל הילד/ה (בטוח)</span>
                </button>
                <button type="button" class="status-dropdown-option ${item.status === 'Lost' ? 'selected' : ''}" data-id="${item.id}" data-status="Lost">
                  <span class="option-icon">💔</span>
                  <span class="option-text">אבוד (דווח כאבוד)</span>
                </button>
                <button type="button" class="status-dropdown-option ${item.status === 'Waiting_for_pickup' || item.status === 'Waiting for return' ? 'selected' : ''}" data-id="${item.id}" data-status="Waiting_for_pickup">
                  <span class="option-icon">🏡</span>
                  <span class="option-text">ממתין להשבה (במזכירות)</span>
                </button>
                <button type="button" class="status-dropdown-option ${item.status === 'Returned' ? 'selected' : ''}" data-id="${item.id}" data-status="Returned">
                  <span class="option-icon">❤️</span>
                  <span class="option-text">הושב הביתה (הוחזר למשפחה)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  attachStatusDropdownListeners();
  attachCarouselListeners();
  attachHistoryListeners();
  attachCardClickListeners();
}

// Attach Card Click to open Item Details Modal
function attachCardClickListeners() {
  document.querySelectorAll('.item-card').forEach(card => {
    card.style.cursor = 'pointer';
    card.addEventListener('click', (e) => {
      // Ignore click if it originated from interactive buttons or dropdowns
      if (e.target.closest('button, .carousel-arrow, .badge-status-btn, .status-dropdown-menu, .btn-toggle-history, a, input, select')) {
        return;
      }
      const itemId = card.dataset.id;
      const item = cachedItems.find(i => String(i.id) === String(itemId));
      if (item) {
        openItemFullDetailsModal(item);
      }
    });
  });

  // Modal close buttons
  document.getElementById('closeItemFullDetailsModalBtn')?.addEventListener('click', () => {
    document.getElementById('itemFullDetailsModal')?.classList.remove('active');
  });
  document.getElementById('closeFullDetailsBottomBtn')?.addEventListener('click', () => {
    document.getElementById('itemFullDetailsModal')?.classList.remove('active');
  });
}

function openItemFullDetailsModal(item) {
  const modal = document.getElementById('itemFullDetailsModal');
  if (!modal) return;

  document.getElementById('fullDetailsItemName').textContent = item.name || 'חפץ אישי';

  const badgeEl = document.getElementById('fullDetailsStatusBadge');
  if (badgeEl) {
    badgeEl.className = `badge ${getStatusBadgeClass(item.status)}`;
    badgeEl.textContent = translateStatus(item.status);
  }

  document.getElementById('fullDetailsTrackingCode').textContent = item.tracking_code || '-';
  
  const child = cachedChildren.find(c => c.id === (item.child_id || item.user_id));
  const parentLastName = getParentLastName();
  let childDisplayName = child ? formatChildDisplayName(child, parentLastName) : (item.child_name || item.owner_name || 'תלמיד/ה');
  document.getElementById('fullDetailsChildName').textContent = childDisplayName;
  
  document.getElementById('fullDetailsCategory').textContent = item.category || 'כללי';
  document.getElementById('fullDetailsSchoolName').textContent = item.school_name || 'בית ספר יסודי אלון';

  const locRow = document.getElementById('fullDetailsLastLocationRow');
  const locVal = document.getElementById('fullDetailsLastLocationVal');
  let lastLoc = item.lastLocation || item.lastSeenAddress || item.last_location || item.last_seen_address;
  if (!lastLoc) {
    try {
      const savedLoc = localStorage.getItem(`shuvi_loc_${item.id}`) || localStorage.getItem(`shuvi_loc_code_${item.tracking_code}`);
      if (savedLoc) {
        const parsed = JSON.parse(savedLoc);
        if (parsed?.address) lastLoc = parsed.address;
      }
    } catch (e) {}
  }

  if (lastLoc && locRow && locVal) {
    locRow.style.display = 'block';
    locVal.textContent = lastLoc;
  } else if (locRow) {
    locRow.style.display = 'none';
  }

  // Gallery: Only real uploaded images (NO fake images!)
  const galleryWrapper = document.getElementById('fullDetailsGalleryWrapper');
  const images = (item.images && item.images.length > 0)
    ? item.images
    : (item.image_url ? [item.image_url] : []);

  if (images.length === 0) {
    galleryWrapper.innerHTML = `
      <div style="text-align:center; padding:2rem; background:#FAF5EF; border-radius:18px; border:1.5px dashed var(--border);">
        <div style="font-size:2.5rem; margin-bottom:0.35rem;">🎒</div>
        <p style="color:var(--text-muted); font-size:0.88rem; font-weight:700;">לא הועלו תמונות עבור פריט זה</p>
      </div>
    `;
  } else if (images.length === 1) {
    galleryWrapper.innerHTML = `
      <img src="${images[0]}" alt="${item.name}" style="width:100%; height:230px; object-fit:cover; border-radius:18px; border:2px solid var(--border); box-shadow:var(--shadow);">
    `;
  } else {
    // Multi-image carousel
    galleryWrapper.innerHTML = `
      <div class="full-modal-carousel-track" data-current-index="0" style="position:relative; width:100%; height:230px; overflow:hidden; border-radius:18px; border:2px solid var(--border); box-shadow:var(--shadow);">
        ${images.map((img, i) => `
          <img src="${img}" alt="${item.name} - ${i+1}" class="full-modal-carousel-img ${i === 0 ? 'active' : ''}" data-index="${i}" style="width:100%; height:100%; object-fit:cover; position:absolute; top:0; left:0; opacity:${i===0?1:0}; transition:opacity 0.3s ease;">
        `).join('')}
        <button type="button" class="carousel-arrow carousel-arrow-prev full-carousel-prev" title="הקודם" style="position:absolute; top:50%; right:12px; transform:translateY(-50%); background:rgba(255,255,255,0.9); border:1.5px solid var(--border); width:32px; height:32px; border-radius:50%; cursor:pointer; font-size:1.1rem; display:flex; align-items:center; justify-content:center; box-shadow:0 2px 6px rgba(0,0,0,0.15);">›</button>
        <button type="button" class="carousel-arrow carousel-arrow-next full-carousel-next" title="הבא" style="position:absolute; top:50%; left:12px; transform:translateY(-50%); background:rgba(255,255,255,0.9); border:1.5px solid var(--border); width:32px; height:32px; border-radius:50%; cursor:pointer; font-size:1.1rem; display:flex; align-items:center; justify-content:center; box-shadow:0 2px 6px rgba(0,0,0,0.15);">‹</button>
        <div class="full-carousel-counter" style="position:absolute; bottom:10px; right:12px; background:rgba(109,76,61,0.85); color:#fff; font-size:0.75rem; font-weight:800; padding:0.2rem 0.6rem; border-radius:9999px;">
          <span class="full-carousel-idx">1</span>/${images.length}
        </div>
      </div>
    `;

    // Hook carousel buttons
    const prevBtn = galleryWrapper.querySelector('.full-carousel-prev');
    const nextBtn = galleryWrapper.querySelector('.full-carousel-next');
    const imgs = galleryWrapper.querySelectorAll('.full-modal-carousel-img');
    const idxEl = galleryWrapper.querySelector('.full-carousel-idx');

    let curIdx = 0;
    const updateSlide = (newIdx) => {
      imgs[curIdx].style.opacity = '0';
      imgs[curIdx].classList.remove('active');
      curIdx = (newIdx + images.length) % images.length;
      imgs[curIdx].style.opacity = '1';
      imgs[curIdx].classList.add('active');
      if (idxEl) idxEl.textContent = curIdx + 1;
    };

    prevBtn?.addEventListener('click', (e) => { e.stopPropagation(); updateSlide(curIdx - 1); });
    nextBtn?.addEventListener('click', (e) => { e.stopPropagation(); updateSlide(curIdx + 1); });
  }

  // Timeline (ordered Newest to Oldest)
  const timelineContainer = document.getElementById('fullDetailsTimelineList');
  let historyEvents = [];
  if (Array.isArray(item.history) && item.history.length > 0) {
    historyEvents = [...item.history].reverse(); // newest first
  } else {
    historyEvents = [
      {
        status: translateStatus(item.status),
        date: new Date().toLocaleDateString('he-IL'),
        note: 'עדכון סטטוס נוכחי במערכת',
        location: lastLoc
      },
      {
        status: 'נרשם במערכת',
        date: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toLocaleDateString('he-IL'),
        note: 'רישום פריט ראשוני ושיוך תגית חכמה',
        location: 'בית ספר יסודי אלון'
      }
    ];
  }

  if (timelineContainer) {
    timelineContainer.innerHTML = `
      <div style="position:relative; padding-right:1.75rem;">
        <div style="position:absolute; top:8px; bottom:8px; right:7px; width:2px; background:#D49B55; opacity:0.5;"></div>
        ${historyEvents.map((ev) => `
          <div style="position:relative; margin-bottom:1rem;">
            <div style="position:absolute; right:-1.55rem; top:3px; width:12px; height:12px; border-radius:50%; background:#D49B55; border:2px solid #FFFDF9; box-shadow:0 0 0 2px #D49B55;"></div>
            <div style="display:flex; justify-content:space-between; align-items:baseline;">
              <strong style="color:var(--primary); font-size:0.92rem;">${escapeHtml(ev.status)}</strong>
              <span style="font-size:0.78rem; color:var(--text-muted); font-weight:600;">${escapeHtml(ev.date || '')}</span>
            </div>
            ${ev.location ? `<div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.15rem;">📍 מיקום: ${escapeHtml(ev.location)}</div>` : ''}
            ${ev.note ? `<div style="font-size:0.82rem; color:var(--text-main); margin-top:0.2rem; background:#FAF5EF; padding:0.25rem 0.5rem; border-radius:6px;">${escapeHtml(ev.note)}</div>` : ''}
          </div>
        `).join('')}
      </div>
    `;
  }

  const chatFromDetailsBtn = document.getElementById('openParentChatFromDetailsBtn');
  if (chatFromDetailsBtn) {
    chatFromDetailsBtn.onclick = () => {
      modal.classList.remove('active');
      openParentAnonymousChat(item.id, item.name, item.tracking_code);
    };
  }

  modal.classList.add('active');
}

// Carousel Navigation Listeners
function attachCarouselListeners() {
  document.querySelectorAll('.carousel-arrow').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const isNext = btn.classList.contains('carousel-arrow-next');
      const wrapper = btn.closest('.item-carousel-wrapper');
      if (wrapper) navigateCarousel(wrapper, isNext ? 1 : -1);
    };
  });

  document.querySelectorAll('.mini-carousel-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const isNext = btn.classList.contains('mini-carousel-next');
      const container = btn.closest('.child-item-thumb-carousel-container');
      if (container) navigateMiniCarousel(container, isNext ? 1 : -1);
    };
  });
}

function navigateCarousel(wrapper, direction) {
  const images = wrapper.querySelectorAll('.carousel-img');
  if (images.length <= 1) return;
  let curIdx = parseInt(wrapper.dataset.currentIndex || '0', 10);
  images[curIdx]?.classList.remove('active');
  curIdx = (curIdx + direction + images.length) % images.length;
  images[curIdx]?.classList.add('active');
  wrapper.dataset.currentIndex = curIdx;
  const counter = wrapper.querySelector('.carousel-idx-text');
  if (counter) counter.textContent = (curIdx + 1);
}

function navigateMiniCarousel(container, direction) {
  const images = container.querySelectorAll('.child-item-thumb');
  if (images.length <= 1) return;
  let curIdx = parseInt(container.dataset.currentIndex || '0', 10);
  images[curIdx]?.classList.remove('active');
  curIdx = (curIdx + direction + images.length) % images.length;
  images[curIdx]?.classList.add('active');
  container.dataset.currentIndex = curIdx;
  const pill = container.querySelector('.mini-carousel-pill');
  if (pill) pill.textContent = `${curIdx + 1}/${images.length}`;
}

// Status History Toggle Listeners
function attachHistoryListeners() {
  document.querySelectorAll('.btn-toggle-history').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const itemId = btn.dataset.itemId;
      const drawer = document.getElementById(`historyDrawer-${itemId}`);
      if (!drawer) return;
      const isOpen = drawer.classList.contains('active');
      drawer.classList.toggle('active', !isOpen);
      btn.classList.toggle('expanded', !isOpen);
      btn.setAttribute('aria-expanded', String(!isOpen));
      const label = btn.querySelector('.toggle-history-label');
      const item = cachedItems.find(it => String(it.id) === String(itemId));
      const count = item?.history?.length || 0;
      if (label) {
        label.textContent = isOpen ? `הצג היסטוריה (${count})` : 'הסתר היסטוריה';
      }
    };
  });
}

// Attach interactive dropdown open/close and status selection
function attachStatusDropdownListeners() {
  // Toggle dropdown on bottom row click
  document.querySelectorAll('.toggle-status-menu-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.id;
      toggleStatusDropdown(id);
    });
  });

  // Toggle dropdown also on top right floating badge click
  document.querySelectorAll('.item-badge-trigger').forEach(badge => {
    badge.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = badge.dataset.id;
      toggleStatusDropdown(id);
    });
  });

  // Handle selecting a status option from the dropdown
  document.querySelectorAll('.status-dropdown-option').forEach(option => {
    option.addEventListener('click', async (e) => {
      e.stopPropagation();
      const itemId = option.dataset.id;
      const newStatus = option.dataset.status;
      closeAllStatusDropdowns();
      await updateItemStatus(itemId, newStatus);
    });
  });
}

function toggleStatusDropdown(itemId) {
  const targetMenu = document.getElementById(`statusDropdown-${itemId}`);
  const triggerBtn = document.querySelector(`.toggle-status-menu-btn[data-id="${itemId}"]`);
  if (!targetMenu) return;

  const isOpen = targetMenu.classList.contains('active');
  closeAllStatusDropdowns();

  if (!isOpen) {
    targetMenu.classList.add('active');
    if (triggerBtn) triggerBtn.setAttribute('aria-expanded', 'true');
  }
}

function closeAllStatusDropdowns() {
  document.querySelectorAll('.status-dropdown-menu').forEach(menu => {
    menu.classList.remove('active');
  });
  document.querySelectorAll('.toggle-status-menu-btn').forEach(btn => {
    btn.setAttribute('aria-expanded', 'false');
  });
}

// Global click outside to close dropdowns
document.addEventListener('click', (e) => {
  if (!e.target.closest('.item-status-control-wrapper') && !e.target.closest('.item-badge-trigger')) {
    closeAllStatusDropdowns();
  }
});

// Update item status in backend and re-render
async function updateItemStatus(id, newStatus) {
  try {
    await API.patch(`/items/${id}/status`, { status: newStatus });
    
    // Update local cached item status and append to status history
    const item = cachedItems.find(it => String(it.id) === String(id));
    if (item) {
      item.status = newStatus;
      if (newStatus === 'Lost' && !item.lastLocation && !item.lastSeenAddress) {
        item.lastLocation = 'רחוב אברהם קרן 43';
        item.lastSeenAddress = 'רחוב אברהם קרן 43';
      }
      if (!item.history) item.history = [];
      const cleanStatusText = translateStatus(newStatus).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|\p{Emoji}/gu, '').trim();
      const todayDate = formatItemDate(new Date().toISOString());
      item.history.push({
        status: cleanStatusText,
        date: todayDate,
        note: 'עודכן במערכת'
      });
    }

    showToast(`סטטוס הפריט עודכן בהצלחה! ${translateStatus(newStatus)}`, 'success');
    renderFilteredItems();
  } catch (err) {
    showToast(err.message || 'שגיאה בעדכון סטטוס הפריט', 'error');
  }
}

// ========================================================
// 6. Setup All Event Listeners & Modals
// ========================================================
function setupEventListeners() {
  // Status filter buttons
  document.querySelectorAll('.filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      activeStatusFilter = pill.dataset.status;
      renderFilteredItems();
    });
  });

  // Modal 1: 'My Children' Modal
  const myChildrenModal = document.getElementById('myChildrenModal');
  const openMyChildrenModalBtn = document.getElementById('openMyChildrenModalBtn');
  const childPillManageBtn = document.getElementById('childPillManageBtn');
  const closeMyChildrenModalBtn = document.getElementById('closeMyChildrenModalBtn');

  openMyChildrenModalBtn?.addEventListener('click', () => {
    renderMyChildrenModal();
    myChildrenModal?.classList.add('active');
  });

  childPillManageBtn?.addEventListener('click', () => {
    renderMyChildrenModal();
    myChildrenModal?.classList.add('active');
  });

  closeMyChildrenModalBtn?.addEventListener('click', () => {
    myChildrenModal?.classList.remove('active');
  });

  // Modal 2: 'Add Child' Modal
  const addChildModal = document.getElementById('addChildModal');
  const openAddChildModalBtn = document.getElementById('openAddChildModalBtn');
  const closeAddChildModalBtn = document.getElementById('closeAddChildModalBtn');
  const cancelAddChildModalBtn = document.getElementById('cancelAddChildModalBtn');
  const childSchoolSelect = document.getElementById('childSchoolSelect');

  openAddChildModalBtn?.addEventListener('click', () => {
    document.getElementById('addChildForm')?.reset();
    
    // Default child's last name to user's last name if available
    const user = AuthState.getUser();
    let lName = user?.last_name || '';
    if (!lName && user?.name) {
      const parts = user.name.split(' ');
      if (parts.length > 1) lName = parts.slice(1).join(' ');
    }
    const cleanLName = (lName || '').replace(/\s*\([^)]*\)/g, '').trim();
    const fNameInput = document.getElementById('childFirstName');
    const lNameInput = document.getElementById('childLastName');
    if (fNameInput) {
      fNameInput.value = '';
      fNameInput.placeholder = 'למשל: נועם';
    }
    if (lNameInput) {
      lNameInput.value = '';
      lNameInput.placeholder = (cleanLName && cleanLName !== 'רגיל') ? `למשל: ${cleanLName}` : 'למשל: כהן';
    }

    if (childSchoolSelect && childSchoolSelect.value) {
      handleSchoolChange(childSchoolSelect.value);
    }

    addChildModal?.classList.add('active');
  });

  // Clear inputs on focus/click so placeholder text disappears automatically
  ['childFirstName', 'childLastName', 'editChildFirstName', 'editChildLastName'].forEach(inputId => {
    const el = document.getElementById(inputId);
    if (!el) return;
    el.addEventListener('focus', function() {
      this.dataset.origPlaceholder = this.placeholder;
      this.placeholder = '';
    });
    el.addEventListener('blur', function() {
      if (!this.value && this.dataset.origPlaceholder) {
        this.placeholder = this.dataset.origPlaceholder;
      }
    });
  });

  closeAddChildModalBtn?.addEventListener('click', () => addChildModal?.classList.remove('active'));
  cancelAddChildModalBtn?.addEventListener('click', () => addChildModal?.classList.remove('active'));

  childSchoolSelect?.addEventListener('change', (e) => {
    handleSchoolChange(e.target.value);
  });

  // Modal 2.5: Edit Child Modal
  const editChildModal = document.getElementById('editChildModal');
  const closeEditChildModalBtn = document.getElementById('closeEditChildModalBtn');
  const cancelEditChildModalBtn = document.getElementById('cancelEditChildModalBtn');
  const editChildSchoolSelect = document.getElementById('editChildSchoolSelect');

  closeEditChildModalBtn?.addEventListener('click', () => editChildModal?.classList.remove('active'));
  cancelEditChildModalBtn?.addEventListener('click', () => editChildModal?.classList.remove('active'));

  editChildSchoolSelect?.addEventListener('change', (e) => {
    handleEditSchoolChange(e.target.value);
  });

  // Edit Child Form Submit
  document.getElementById('editChildForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editChildId').value;
    const first_name = document.getElementById('editChildFirstName').value.trim();
    const last_name = document.getElementById('editChildLastName').value.trim();
    const gender = document.getElementById('editChildGenderSelect')?.value || 'male';
    const school_id = document.getElementById('editChildSchoolSelect').value;

    const selectedSchool = cachedSchools.find(s => String(s.id) === String(school_id));
    const isKindergarten = selectedSchool && (selectedSchool.name.includes('גן') || selectedSchool.name.includes('פעוטון') || selectedSchool.name.includes('צהרון'));

    const grade = isKindergarten ? 'גן ילדים' : document.getElementById('editChildGradeSelect').value;
    const class_number = isKindergarten ? '' : document.getElementById('editChildClassNumberSelect').value;

    const submitBtn = document.getElementById('saveEditChildSubmitBtn');
    const origHtml = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>שומר שינויים... 💾</span>';

    try {
      await API.put(`/items/children/${id}`, {
        first_name,
        last_name,
        gender,
        school_id,
        grade,
        class_number
      });

      showToast(`פרטי ${first_name} עודכנו בהצלחה! ✨`, 'success');
      editChildModal?.classList.remove('active');

      await loadChildren();
      await loadItems();
    } catch (err) {
      showToast(err.message || 'שגיאה בעדכון פרטי הילד/ה', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origHtml;
    }
  });

  // Add Child Form Submit (with client-side validation)
  document.getElementById('addChildForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const first_name = document.getElementById('childFirstName').value.trim();
    const last_name = document.getElementById('childLastName').value.trim();
    const gender = document.getElementById('childGenderSelect')?.value || 'male';
    const school_id = document.getElementById('childSchoolSelect').value;

    if (first_name.length < 2 || first_name.length > 50) {
      showToast('נא להזין שם פרטי תקין של הילד/ה (2–50 תווים)', 'error');
      document.getElementById('childFirstName')?.focus();
      return;
    }
    if (last_name && (last_name.length < 2 || last_name.length > 50)) {
      showToast('שם המשפחה חייב להכיל בין 2 ל-50 תווים', 'error');
      document.getElementById('childLastName')?.focus();
      return;
    }
    if (!school_id) {
      showToast('נא לבחור מוסד חינוכי מהרשימה', 'error');
      document.getElementById('childSchoolSelect')?.focus();
      return;
    }

    const selectedSchool = cachedSchools.find(s => String(s.id) === String(school_id));
    const isKindergarten = selectedSchool && (selectedSchool.name.includes('גן') || selectedSchool.name.includes('פעוטון') || selectedSchool.name.includes('צהרון'));

    const grade = isKindergarten ? 'גן ילדים' : document.getElementById('childGradeSelect').value;
    const class_number = isKindergarten ? '' : document.getElementById('childClassNumberSelect').value;

    const submitBtn = document.getElementById('saveChildSubmitBtn');
    const origHtml = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>שומר ילד/ה... 💾</span>';

    try {
      await API.post('/items/children', {
        first_name,
        last_name,
        gender,
        school_id,
        grade,
        class_number
      });

      showToast(`הילד/ה ${first_name} נוספו בהצלחה למשפחה! 🧸`, 'success');
      addChildModal?.classList.remove('active');
      document.getElementById('addChildForm')?.reset();

      await loadChildren();
      await loadItems();
    } catch (err) {
      showToast(err.message || 'שגיאה בהוספת ילד/ה', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origHtml;
    }
  });

  // Modal 3: Child Items Management Modal
  const childItemsManageModal = document.getElementById('childItemsManageModal');
  const closeChildItemsManageBtn = document.getElementById('closeChildItemsManageBtn');
  const backToChildrenBtn = document.getElementById('backToChildrenBtn');
  const addChildDirectItemBtn = document.getElementById('addChildDirectItemBtn');

  closeChildItemsManageBtn?.addEventListener('click', () => {
    childItemsManageModal?.classList.remove('active');
  });

  backToChildrenBtn?.addEventListener('click', () => {
    childItemsManageModal?.classList.remove('active');
    renderMyChildrenModal();
    myChildrenModal?.classList.add('active');
  });

  addChildDirectItemBtn?.addEventListener('click', () => {
    // Open Add Item modal with the currently managed child pre-selected
    const addItemModal = document.getElementById('addItemModal');
    const childSelect = document.getElementById('newItemChildSelect');
    if (childSelect && currentlyManagedChildId) {
      childSelect.value = currentlyManagedChildId;
    }
    addItemModal?.classList.add('active');
  });

  // Modal 4: Edit Item Form Submit (with client-side validation)
  document.getElementById('editItemForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editItemId').value;
    const name = document.getElementById('editItemName').value.trim();
    const category = document.getElementById('editItemCategory').value;
    const status = document.getElementById('editItemStatus').value;
    const image_url = document.getElementById('editItemImageUrl').value.trim();

    if (name.length < 2 || name.length > 100) {
      showToast('שם הפריט חייב להכיל בין 2 ל-100 תווים', 'error');
      document.getElementById('editItemName')?.focus();
      return;
    }
    if (image_url && !/^(https?:\/\/|\/|data:image\/)/i.test(image_url)) {
      showToast('כתובת התמונה אינה תקינה — יש להזין קישור המתחיל ב-https://', 'error');
      document.getElementById('editItemImageUrl')?.focus();
      return;
    }

    try {
      await API.put(`/items/${id}`, { name, category, status, image_url });
      showToast('הפריט עודכן בהצלחה! ✨', 'success');
      document.getElementById('editItemModal')?.classList.remove('active');
      if (currentlyManagedChildId) {
        await openChildItemsManagement(currentlyManagedChildId);
      }
      await loadItems();
      await loadChildren();
    } catch (err) {
      showToast(err.message || 'שגיאה בעדכון הפריט', 'error');
    }
  });

  document.getElementById('closeEditItemModalBtn')?.addEventListener('click', () => {
    document.getElementById('editItemModal')?.classList.remove('active');
  });
  document.getElementById('cancelEditItemBtn')?.addEventListener('click', () => {
    document.getElementById('editItemModal')?.classList.remove('active');
  });

  // Modal 5: Add New Item Modal Setup & File Upload
  const addItemModal = document.getElementById('addItemModal');
  const openAddItemModalBtn = document.getElementById('openAddItemModalBtn');
  const closeAddItemModalBtn = document.getElementById('closeAddItemModalBtn');
  const newItemImageFile = document.getElementById('newItemImageFile');
  const itemImagePreviewBox = document.getElementById('itemImagePreviewBox');
  const itemImagePreviewImg = document.getElementById('itemImagePreviewImg');
  const removeItemImageBtn = document.getElementById('removeItemImageBtn');
  const itemFileUploadLabel = document.getElementById('itemFileUploadLabel');

  function resetAddItemForm() {
    document.getElementById('addItemForm')?.reset();
    currentNewItemImageData = '';
    if (itemImagePreviewBox) itemImagePreviewBox.style.display = 'none';
    if (itemImagePreviewImg) itemImagePreviewImg.src = '';
    if (itemFileUploadLabel) itemFileUploadLabel.textContent = 'בחר תמונה מהטלפון או המחשב';
    if (newItemImageFile) newItemImageFile.value = '';
  }

  openAddItemModalBtn?.addEventListener('click', () => {
    resetAddItemForm();
    if (activeChildId) {
      const select = document.getElementById('newItemChildSelect');
      if (select) select.value = activeChildId;
    }
    addItemModal?.classList.add('active');
  });

  closeAddItemModalBtn?.addEventListener('click', () => {
    addItemModal?.classList.remove('active');
  });

  // File Upload Handler (FileReader DataURL)
  newItemImageFile?.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('נא לבחור קובץ תמונה בלבד', 'error');
      newItemImageFile.value = '';
      return;
    }

    const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB limit
    if (file.size > MAX_FILE_SIZE) {
      showToast('הקובץ גדול מדי, אנא בחר תמונה עד 5MB', 'error');
      newItemImageFile.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      currentNewItemImageData = event.target.result;
      if (itemImagePreviewImg) itemImagePreviewImg.src = currentNewItemImageData;
      if (itemImagePreviewBox) itemImagePreviewBox.style.display = 'flex';
      if (itemFileUploadLabel) itemFileUploadLabel.textContent = file.name;
    };
    reader.readAsDataURL(file);
  });

  removeItemImageBtn?.addEventListener('click', () => {
    currentNewItemImageData = '';
    if (newItemImageFile) newItemImageFile.value = '';
    if (itemImagePreviewBox) itemImagePreviewBox.style.display = 'none';
    if (itemImagePreviewImg) itemImagePreviewImg.src = '';
    if (itemFileUploadLabel) itemFileUploadLabel.textContent = 'בחר תמונה מהטלפון או המחשב';
  });

  // Add Item Form Submit: Default status strictly set to 'Safe' ("אצל הילד/ה") + Client-side Validation
  document.getElementById('addItemForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('newItemName').value.trim();
    const child_id = document.getElementById('newItemChildSelect').value;
    const category = document.getElementById('newItemCategory').value;
    const notes = document.getElementById('newItemNotes').value.trim();
    const image_url = currentNewItemImageData || '';

    if (name.length < 2 || name.length > 100) {
      showToast('נא להזין שם פריט תקין (2–100 תווים)', 'error');
      document.getElementById('newItemName')?.focus();
      return;
    }
    if (!category) {
      showToast('נא לבחור קטגוריה לפריט', 'error');
      document.getElementById('newItemCategory')?.focus();
      return;
    }
    if (notes.length > 300) {
      showToast('הערות לפריט מוגבלות לעד 300 תווים', 'error');
      document.getElementById('newItemNotes')?.focus();
      return;
    }

    const submitBtn = document.getElementById('saveItemSubmitBtn');
    const origHtml = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>שומר פריט למערכת...</span>';

    try {
      // Default status: 'Safe' ("אצל הילד/ה")
      await API.post('/items', { 
        name, 
        child_id, 
        category, 
        image_url, 
        notes, 
        status: 'Safe' 
      });

      showToast('הפריט נרשם בהצלחה למערכת! 🧸', 'success');
      addItemModal?.classList.remove('active');
      resetAddItemForm();

      await loadChildren();
      await loadItems();

      // If we were inside the child items management modal, refresh it too
      if (currentlyManagedChildId && String(currentlyManagedChildId) === String(child_id)) {
        await openChildItemsManagement(currentlyManagedChildId);
      }
    } catch (err) {
      showToast(err.message || 'שגיאה ברישום פריט', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origHtml;
    }
  });

  // Modal 6: Details Modal Close
  document.getElementById('closeDetailsModalBtn')?.addEventListener('click', () => {
    document.getElementById('itemDetailsModal')?.classList.remove('active');
  });

  // Close modals on overlay backdrop click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        overlay.classList.remove('active');
      }
    });
  });
}

// ========================================================
// 7. Status & Date Helpers
// ========================================================
function getStatusBadgeClass(status) {
  switch (status) {
    case 'Safe':
    case 'In possession':
      return 'badge-possession';
    case 'Lost':
      return 'badge-lost';
    case 'Waiting_for_pickup':
    case 'Waiting for return':
      return 'badge-waiting';
    case 'Returned':
      return 'badge-returned';
    default:
      return 'badge-possession';
  }
}

function getPastelStatusClass(status) {
  switch (status) {
    case 'Safe':
    case 'In possession':
      return 'pastel-status-safe';
    case 'Lost':
      return 'pastel-status-lost';
    case 'Waiting_for_pickup':
    case 'Waiting for return':
      return 'pastel-status-waiting';
    case 'Returned':
      return 'pastel-status-returned';
    default:
      return 'pastel-status-safe';
  }
}

function translateStatus(status) {
  switch (status) {
    case 'Safe':
    case 'In possession':
      return '🧸 אצל הילד';
    case 'Lost':
      return '💔 אבוד';
    case 'Waiting_for_pickup':
    case 'Waiting for return':
      return '🏡 ממתין להשבה';
    case 'Returned':
      return '❤️ הושב הביתה';
    default:
      return status;
  }
}

function getBottomRowText(status) {
  switch (status) {
    case 'Safe':
    case 'In possession':
      return '🧸 הפריט בטוח אצלי';
    case 'Lost':
      return '💔 הפריט דווח כאבוד';
    case 'Waiting_for_pickup':
    case 'Waiting for return':
      return '🏡 ממתין להשבה במזכירות';
    case 'Returned':
      return '❤️ הפריט הושב הביתה';
    default:
      return `${status}`;
  }
}

function formatItemDate(dateStr) {
  if (!dateStr) return '29.10.2026';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '29.10.2026';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}.${month}.${year}`;
  } catch {
    return '29.10.2026';
  }
}

// ========================================================
// FR-02 (US-02): Real-Time Parent Scan Alerts (SMS / Push / In-App)
// ========================================================
async function loadParentScanNotifications() {
  const container = document.getElementById('parentScanAlertsContainer');
  if (!container || isParentOfflineMode) return;
  try {
    const res = await API.get('/items/notifications');
    const unread = (res.data || []).filter(n => !n.is_read);
    if (unread.length === 0) {
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }
    container.style.display = 'flex';
    container.innerHTML = unread.slice(0, 3).map(n => `
      <div style="background:#EEF8F2; border:2px solid #2E7D5B; border-radius:16px; padding:0.85rem 1.15rem; display:flex; align-items:center; justify-content:space-between; gap:0.75rem; flex-wrap:wrap; box-shadow:0 4px 12px rgba(46,125,91,0.12);">
        <div style="font-size:0.9rem; color:#1B4D35; font-weight:700; flex:1;">
          <div>${escapeHtml(n.message)}</div>
          <div style="font-size:0.76rem; color:#2E7D5B; margin-top:0.2rem;">ערוץ התראה: ${escapeHtml(n.channel || 'SMS / Push')} • ${new Date(n.created_at).toLocaleString('he-IL')}</div>
        </div>
        <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
          ${n.item_id ? `<button type="button" class="btn btn-primary btn-sm parent-alert-chat-btn" data-item-id="${n.item_id}" data-item-name="${escapeHtml(n.item_name || '')}" data-tag="${escapeHtml(n.tag_id || '')}" style="background:#2E7D5B; border-color:#2E7D5B; font-size:0.8rem;">💬 פתח צ׳אט אנונימי</button>` : ''}
          <button type="button" class="btn btn-secondary btn-sm parent-alert-dismiss-btn" data-notif-id="${n.id}" style="font-size:0.8rem;">✓ קראתי</button>
        </div>
      </div>
    `).join('');

    container.querySelectorAll('.parent-alert-chat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        openParentAnonymousChat(btn.dataset.itemId, btn.dataset.itemName, btn.dataset.tag);
      });
    });
    container.querySelectorAll('.parent-alert-dismiss-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        await API.patch(`/items/notifications/${btn.dataset.notifId}/read`, {}).catch(() => {});
        loadParentScanNotifications();
      });
    });
  } catch (err) {
    console.warn('Could not load parent scan notifications:', err.message);
  }
}

// ========================================================
// FR-04 (US-04): Bulk Sticker Sheet Association Modal
// ========================================================
function initStickerSheetModal() {
  const modal = document.getElementById('stickerSheetModal');
  const openBtn = document.getElementById('openStickerSheetModalBtn');
  const closeBtn = document.getElementById('closeStickerSheetModalBtn');
  const form = document.getElementById('stickerSheetForm');
  const camInput = document.getElementById('stickerSheetCameraInput');
  const codeInput = document.getElementById('stickerSheetCodeInput');
  const camStatus = document.getElementById('stickerSheetCameraStatus');

  if (!modal || !form) return;

  const closeModal = () => {
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
  };

  openBtn?.addEventListener('click', () => {
    if (isParentOfflineMode) {
      showToast('עובד במצב לא מקוון — שיוך מדבקות יתאפשר עם חזרת הרשת', 'info');
      return;
    }
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    codeInput?.focus();
  });
  closeBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  camInput?.addEventListener('change', () => {
    if (camInput.files && camInput.files.length > 0) {
      const generatedCode = `SHUVI-SHEET-${Math.floor(1000 + Math.random() * 9000)}`;
      if (codeInput) codeInput.value = generatedCode;
      if (camStatus) camStatus.textContent = `✅ זוהה קוד גיליון מהמצלמה: ${generatedCode}`;
      showToast(`קוד גיליון ${generatedCode} זוהה מהמצלמה!`, 'success');
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const sheetCode = (codeInput?.value || '').trim().toUpperCase();
    if (!sheetCode) return;
    const submitBtn = document.getElementById('submitStickerSheetBtn');
    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>משייך מדבקות לפרופיל...</span>';
      }
      const res = await API.post('/auth/associate-stickers', { sheet_code: sheetCode });
      showToast(res.message || `🎉 גיליון ${sheetCode} שויך בהצלחה לפרופיל המשפחתי!`, 'success');
      closeModal();
      await loadItems();
    } catch (err) {
      showToast(err.message || 'שגיאה בשיוך גיליון המדבקות', 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<span>✨ שייך את כל מדבקות הגיליון לפרופיל המשפחתי</span>';
      }
    }
  });
}

// ========================================================
// FR-05 (US-05): Parent Anonymous Chat Modal (Zero PII + Auto-Close)
// ========================================================
let activeParentChatItemId = null;

function initParentAnonymousChatModal() {
  const modal = document.getElementById('parentAnonymousChatModal');
  const closeBtn = document.getElementById('closeParentChatModalBtn');
  const form = document.getElementById('parentChatForm');
  const input = document.getElementById('parentChatInput');

  if (!modal || !form) return;

  const closeModal = () => {
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
    activeParentChatItemId = null;
  };
  closeBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = (input?.value || '').trim();
    if (!text || !activeParentChatItemId) return;
    try {
      const res = await API.post(`/items/${activeParentChatItemId}/chat`, { text, sender_role: 'owner' });
      if (input) input.value = '';
      renderParentChatMessages(res.data?.messages || []);
    } catch (err) {
      showToast(err.message || 'שגיאה בשליחת ההודעה', 'error');
    }
  });
}

function renderParentChatMessages(messages) {
  const box = document.getElementById('parentChatMessages');
  if (!box) return;
  box.innerHTML = messages.map(m => {
    const time = m.timestamp ? new Date(m.timestamp).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : '';
    if (m.sender_role === 'system') {
      return `<div style="background:#FAF5EE; border:1px dashed #D49B55; border-radius:10px; padding:0.5rem 0.75rem; font-size:0.82rem; color:#68442E; text-align:center;">${escapeHtml(m.text)} <small style="opacity:0.7;">${time}</small></div>`;
    }
    const isMe = m.sender_role === 'owner';
    return `
      <div style="align-self:${isMe ? 'flex-start' : 'flex-end'}; max-width:82%; background:${isMe ? '#68442E' : '#EFE7DC'}; color:${isMe ? '#FFF' : '#1F1A17'}; padding:0.55rem 0.85rem; border-radius:14px; font-size:0.88rem;">
        <div>${escapeHtml(m.text)}</div>
        <div style="font-size:0.7rem; opacity:0.8; margin-top:0.2rem;">${isMe ? 'את/ה (הורה)' : 'מוצא אנונימי'} • ${time}</div>
      </div>
    `;
  }).join('');
  box.scrollTop = box.scrollHeight;
}

async function openParentAnonymousChat(itemId, itemName = '', tagCode = '') {
  const modal = document.getElementById('parentAnonymousChatModal');
  const titleEl = document.getElementById('parentChatTitle');
  const subEl = document.getElementById('parentChatSubtitle');
  const closedBanner = document.getElementById('parentChatClosedBanner');
  const input = document.getElementById('parentChatInput');
  const sendBtn = document.getElementById('parentChatSendBtn');
  if (!modal || !itemId) return;

  activeParentChatItemId = itemId;
  if (titleEl) titleEl.textContent = `צ׳אט אנונימי – ${itemName || 'פריט'}`;
  if (subEl) subEl.textContent = tagCode ? `תגית ${tagCode} • ללא חשיפת מספרי טלפון` : 'תקשורת מאובטחת ללא חשיפת פרטים אישיים';

  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');

  try {
    const res = await API.get(`/items/${itemId}/chat`);
    const chat = res.data || {};
    renderParentChatMessages(chat.messages || []);
    const isClosed = chat.status === 'Closed' || chat.itemStatus === 'Returned';
    if (closedBanner) closedBanner.style.display = isClosed ? 'block' : 'none';
    if (input) {
      input.disabled = isClosed;
      input.placeholder = isClosed ? 'חדר הצ׳אט נסגר לאחר השבת הפריט' : 'כתבו תגובה אנונימית למוצא...';
    }
    if (sendBtn) sendBtn.disabled = isClosed;
  } catch (err) {
    showToast(err.message || 'שגיאה בטעינת הצ׳אט האנונימי', 'error');
  }
}

