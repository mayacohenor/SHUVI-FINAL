import { API, AuthState, showToast, setupNavigation } from './api.js';

let activeChildId = null;
let cachedChildren = [];
let cachedItems = [];
let cachedSchools = [];
let activeStatusFilter = 'all';
let currentlyManagedChildId = null;
let currentNewItemImageData = '';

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

  // Fetch initial data
  await loadSchools();
  await loadChildren();
  await loadItems();
});

// ========================================================
// 1. Dynamic Greeting Header (based on current time)
// ========================================================
function updateDynamicGreeting() {
  const prefixEl = document.getElementById('greetingPrefix');
  const familyNameEl = document.getElementById('greetingFamilyName');
  if (!prefixEl || !familyNameEl) return;

  const now = new Date();
  const hour = now.getHours();

  let greeting = 'ערב טוב';
  if (hour >= 6 && hour < 12) {
    greeting = 'בוקר טוב';
  } else if (hour >= 12 && hour < 17) {
    greeting = 'צהריים טובים';
  } else if (hour >= 17 && hour < 21) {
    greeting = 'ערב טוב';
  } else {
    greeting = 'לילה טוב';
  }

  prefixEl.textContent = greeting;

  const user = AuthState.getUser();
  let lastName = user?.last_name || '';
  if (!lastName && user?.name) {
    const parts = user.name.split(' ');
    if (parts.length > 1) {
      lastName = parts.slice(1).join(' ');
    }
  }

  // Clean any parenthesis suffix e.g. "(הורה)"
  lastName = (lastName || 'שלנו').replace(/\s*\([^)]*\)/g, '').trim();
  familyNameEl.textContent = `משפחה ${lastName}`;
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

  select.innerHTML = cachedSchools.map(s => 
    `<option value="${s.id}">${s.name}</option>`
  ).join('');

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

// ========================================================
// 4. Children Management
// ========================================================
async function loadChildren() {
  try {
    const res = await API.get('/items/children');
    cachedChildren = res.data || [];

    const container = document.getElementById('childrenPillsContainer');
    const select = document.getElementById('newItemChildSelect');
    if (!container) return;

    container.innerHTML = '';
    if (select) select.innerHTML = '';

    if (cachedChildren.length > 0) {
      if (!activeChildId || !cachedChildren.some(c => c.id === activeChildId)) {
        activeChildId = cachedChildren[0].id;
      }

      cachedChildren.forEach((child) => {
        const genderSvg = getGenderIconSvg(child.gender, child.name);

        // Child pill button with dynamic gender SVG
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `child-pill ${child.id === activeChildId ? 'active' : ''}`;
        btn.innerHTML = `${genderSvg} <span>${child.name}</span> <span style="opacity:0.85; font-size:0.75rem;">(${child.grade_class || child.school_name || ''})</span>`;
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
          opt.textContent = `${genderChar} ${child.name} (${child.grade_class || child.school_name || ''})`;
          select.appendChild(opt);
        }
      });
    } else {
      container.innerHTML = '<span style="font-size:0.88rem; color:var(--text-muted); font-weight:600;">לא הוגדרו ילדים לפרופיל זה</span>';
    }

    renderMyChildrenModal();
  } catch (err) {
    console.error('Error loading children:', err);
  }
}

// Render 'My Children' modal cards with dynamic gender SVG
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

  listContainer.innerHTML = cachedChildren.map(child => {
    const itemsCount = child.items_count !== undefined ? child.items_count : 0;
    const genderSvg = getGenderIconSvg(child.gender, child.name);
    const avatarBadgeEmoji = (child.gender === 'female' || (child.name || '').includes('יעל')) ? '👧' : '👦';

    return `
      <div class="child-mgmt-card">
        <div class="child-card-main-info">
          <div class="child-avatar-badge">${avatarBadgeEmoji}</div>
          <div class="child-details-col">
            <div class="child-card-name-row">
              ${genderSvg}
              <span class="child-card-name">${child.name}</span>
              <span class="child-id-tag">#${child.id}</span>
            </div>
            <div class="child-card-meta">
              <span>🏫 ${child.school_name || 'מוסד חינוכי'}</span>
              ${child.grade_class && child.grade_class !== 'תלמיד/ה' ? `<span>• 🎒 ${child.grade_class}</span>` : ''}
              <span class="child-items-count-badge">🎒 ${itemsCount} פריטים רשומים</span>
            </div>
          </div>
        </div>

        <div class="child-card-actions">
          <button type="button" class="btn-child-action btn-edit-child" data-id="${child.id}" title="ערוך ונהל פריטים של ${child.name}">
            <span>✏️ עריכת פריטים</span>
          </button>
          <button type="button" class="btn-child-action btn-delete-child" data-id="${child.id}" title="מחק ילד/ה">
            <span>🗑️</span>
          </button>
        </div>
      </div>
    `;
  }).join('');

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

// Open Child Items Management view
async function openChildItemsManagement(childId) {
  currentlyManagedChildId = childId;
  const child = cachedChildren.find(c => c.id === childId);
  const childName = child ? child.name : 'ילד/ה';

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

    list.innerHTML = items.map(item => `
      <div class="child-item-row" data-id="${item.id}">
        <div class="child-item-row-left">
          <img src="${item.image_url}" alt="${item.name}" class="child-item-thumb">
          <div class="child-item-title-info">
            <strong>${item.name}</strong>
            <span>${item.category} • קוד: <code>${item.tracking_code}</code></span>
          </div>
        </div>

        <div class="child-item-row-actions">
          <span class="badge ${getStatusBadgeClass(item.status)}">${translateStatus(item.status)}</span>
          <button type="button" class="btn btn-secondary btn-xs btn-edit-single-item" data-id="${item.id}" title="ערוך פריט">✏️ ערוך</button>
          <button type="button" class="btn btn-danger btn-xs btn-delete-single-item" data-id="${item.id}" title="מחק פריט">🗑️ מחק</button>
        </div>
      </div>
    `).join('');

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
    const url = activeChildId ? `/items?childId=${activeChildId}` : '/items';
    const res = await API.get(url);
    cachedItems = res.data || [];

    renderFilteredItems();
  } catch (err) {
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

  itemsContainer.innerHTML = filtered.map(item => {
    const formattedDate = formatItemDate(item.created_at);

    return `
      <div class="item-card" data-id="${item.id}">
        <div class="item-img-wrapper">
          <img src="${item.image_url || 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400'}" alt="${item.name}" class="item-img" loading="lazy">
          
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
          <div class="item-meta">
            קטגוריה: <strong>${item.category}</strong> • נרשם: ${formattedDate}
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
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  attachStatusDropdownListeners();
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
    
    // Update local cached item
    const item = cachedItems.find(it => String(it.id) === String(id));
    if (item) {
      item.status = newStatus;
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
  ['childFirstName', 'childLastName'].forEach(inputId => {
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

  // Add Child Form Submit
  document.getElementById('addChildForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const first_name = document.getElementById('childFirstName').value.trim();
    const last_name = document.getElementById('childLastName').value.trim();
    const gender = document.getElementById('childGenderSelect')?.value || 'male';
    const school_id = document.getElementById('childSchoolSelect').value;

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

  // Modal 4: Edit Item Form Submit
  document.getElementById('editItemForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editItemId').value;
    const name = document.getElementById('editItemName').value.trim();
    const category = document.getElementById('editItemCategory').value;
    const status = document.getElementById('editItemStatus').value;
    const image_url = document.getElementById('editItemImageUrl').value.trim();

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

  // Add Item Form Submit: Default status strictly set to 'Safe' ("אצל הילד/ה")
  document.getElementById('addItemForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('newItemName').value.trim();
    const child_id = document.getElementById('newItemChildSelect').value;
    const category = document.getElementById('newItemCategory').value;
    const notes = document.getElementById('newItemNotes').value.trim();
    const image_url = currentNewItemImageData || '';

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
