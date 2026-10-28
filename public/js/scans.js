import { API, AuthState, showToast, setupNavigation } from './api.js';

let activeChildId = null;
let cachedChildren = [];
let cachedItems = [];
let activeStatusFilter = 'all';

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

  setupEventListeners();
  await loadChildren();
  await loadItems();
});

// Load children for Community parent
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
      if (!activeChildId) activeChildId = cachedChildren[0].id;

      cachedChildren.forEach((child) => {
        // Child pill button
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `child-pill ${child.id === activeChildId ? 'active' : ''}`;
        btn.innerHTML = `👦 ${child.name} <span style="opacity:0.8; font-size:0.75rem;">(${child.grade_class || ''})</span>`;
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
          opt.textContent = `${child.name} (${child.grade_class || ''})`;
          select.appendChild(opt);
        }
      });
    } else {
      container.innerHTML = '<span style="font-size:0.88rem; color:var(--text-muted); font-weight:600;">לא הוגדרו ילדים לפרופיל זה</span>';
    }
  } catch (err) {
    console.error('Error loading children:', err);
  }
}

// Load items for active child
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

// Render items taking into account the active status filter
function renderFilteredItems() {
  const itemsContainer = document.getElementById('itemsList');
  if (!itemsContainer) return;

  let filtered = cachedItems;
  if (activeStatusFilter !== 'all') {
    filtered = cachedItems.filter(item => item.status === activeStatusFilter);
  }

  if (filtered.length === 0) {
    itemsContainer.innerHTML = `
      <div style="grid-column: 1/-1; text-align:center; padding:3.5rem 1.5rem; background:#FFFDF9; border-radius:20px; border:2px dashed var(--border);">
        <div style="font-size:2.8rem; margin-bottom:0.75rem;">🎒</div>
        <h3 style="font-weight:800; color:var(--primary); font-size:1.3rem;">אין פריטים להצגה בסינון זה</h3>
        <p style="color:var(--text-muted); font-size:0.92rem; margin-top:0.35rem; max-width:400px; margin-inline:auto;">
          ${activeStatusFilter === 'all' 
            ? 'לחץ על "+ רישום פריט חדש לילד" כדי לשייך ציוד אישי ולהגן עליו' 
            : 'לא נמצאו פריטים בסטטוס המבוקש עבור ילד זה'}
        </p>
      </div>
    `;
    return;
  }

  itemsContainer.innerHTML = filtered.map(item => `
    <div class="item-card">
      <div class="item-img-wrapper">
        <img src="${item.image_url || 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400'}" alt="${item.name}" class="item-img" loading="lazy">
        <div class="item-badge-pos">
          <span class="badge ${getStatusBadgeClass(item.status)}">${translateStatus(item.status)}</span>
        </div>
      </div>
      <div class="item-content">
        <div class="item-code">${item.tracking_code}</div>
        <h3 class="item-title">${item.name}</h3>
        <div class="item-meta">
          קטגוריה: <strong>${item.category}</strong> • נרשם: ${new Date(item.created_at).toLocaleDateString('he-IL')}
        </div>
        ${item.notes ? `<p style="font-size:0.84rem; color:var(--text-muted); margin-bottom:0.75rem; background:#FAF6F0; padding:0.4rem 0.65rem; border-radius:8px;">📝 ${item.notes}</p>` : ''}
        
        <div class="item-actions">
          ${item.status === 'In possession' || item.status === 'Safe' ? `
            <button type="button" class="btn btn-secondary btn-sm btn-block toggle-status-btn" data-id="${item.id}" data-target="Lost">
              💔 דווח כאבוד
            </button>
          ` : `
            <button type="button" class="btn btn-primary btn-sm btn-block toggle-status-btn" data-id="${item.id}" data-target="Safe">
              🧸 הפריט בטוח אצלי
            </button>
          `}
        </div>
      </div>
    </div>
  `).join('');

  // Attach status toggle listeners
  document.querySelectorAll('.toggle-status-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const target = btn.dataset.target;
      await updateItemStatus(id, target);
    });
  });
}

// Update item status
async function updateItemStatus(id, newStatus) {
  try {
    await API.patch(`/items/${id}/status`, { status: newStatus });
    showToast(`סטטוס הפריט עודכן בהצלחה! ${translateStatus(newStatus)}`, 'success');
    await loadItems();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Setup event listeners on the My Items page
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

  // Add Item Modal
  const addItemModal = document.getElementById('addItemModal');
  document.getElementById('openAddItemModalBtn')?.addEventListener('click', () => {
    addItemModal?.classList.add('active');
  });
  document.getElementById('closeAddItemModalBtn')?.addEventListener('click', () => {
    addItemModal?.classList.remove('active');
  });

  // Details Modal Close
  document.getElementById('closeDetailsModalBtn')?.addEventListener('click', () => {
    document.getElementById('itemDetailsModal')?.classList.remove('active');
  });

  // Add Item Form Submit
  document.getElementById('addItemForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('newItemName').value.trim();
    const child_id = document.getElementById('newItemChildSelect').value;
    const category = document.getElementById('newItemCategory').value;
    const image_url = document.getElementById('newItemImageUrl').value.trim();
    const notes = document.getElementById('newItemNotes').value.trim();

    try {
      await API.post('/items', { name, child_id, category, image_url, notes });
      showToast('הפריט נרשם בהצלחה למערכת! 🧸', 'success');
      addItemModal?.classList.remove('active');
      document.getElementById('addItemForm')?.reset();
      await loadItems();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// Status helpers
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
      return '🧸 בטוח אצל הילד';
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
