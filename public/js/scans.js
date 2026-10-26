import { API, AuthState, showToast, setupNavigation } from './api.js';

let activeChildId = null;
let cachedChildren = [];
let videoStream = null;

document.addEventListener('DOMContentLoaded', async () => {
  setupNavigation('scans');

  const user = AuthState.getUser();

  // If Anonymous, hide "My Items" section and show only scanning hub + history
  if (!user || user.role === 'anonymous') {
    const tabMyItemsBtn = document.getElementById('tabMyItemsBtn');
    if (tabMyItemsBtn) tabMyItemsBtn.style.display = 'none';
    switchTab('history');
  } else {
    await loadChildren();
    await loadItems();
  }

  setupEventListeners();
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

      cachedChildren.forEach((child, index) => {
        // Tab pill
        const btn = document.createElement('button');
        btn.className = `child-pill ${child.id === activeChildId ? 'active' : ''}`;
        btn.innerHTML = `👦 ${child.name} <span style="opacity:0.75; font-size:0.75rem;">(${child.grade_class || ''})</span>`;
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
      container.innerHTML = '<span style="font-size:0.85rem; color:var(--text-muted);">לא הוגדרו ילדים לפרופיל זה</span>';
    }
  } catch (err) {
    console.error('Error loading children:', err);
  }
}

// Load items for active child
async function loadItems() {
  const itemsContainer = document.getElementById('itemsList');
  if (!itemsContainer) return;

  itemsContainer.innerHTML = '<div style="grid-column: 1/-1; text-align:center; padding:2rem;">טוען פריטים...</div>';

  try {
    const url = activeChildId ? `/items?childId=${activeChildId}` : '/items';
    const res = await API.get(url);
    const items = res.data || [];

    if (items.length === 0) {
      itemsContainer.innerHTML = `
        <div style="grid-column: 1/-1; text-align:center; padding:3rem; background:white; border-radius:12px; border:1px dashed var(--border);">
          <div style="font-size:2rem; margin-bottom:0.5rem;">🎒</div>
          <h4 style="font-weight:700;">אין עדיין פריטים רשומים</h4>
          <p style="color:var(--text-muted); font-size:0.85rem; margin-top:0.25rem;">לחץ על 'הוספת פריט חדש' כדי להגן על הציוד של הילד</p>
        </div>
      `;
      return;
    }

    itemsContainer.innerHTML = items.map(item => `
      <div class="item-card">
        <div class="item-img-wrapper">
          <img src="${item.image_url || 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400'}" alt="${item.name}" class="item-img">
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
          ${item.notes ? `<p style="font-size:0.82rem; color:var(--text-muted); margin-bottom:0.75rem;">📝 ${item.notes}</p>` : ''}
          <div class="item-actions">
            ${item.status === 'In possession' ? `
              <button class="btn btn-secondary btn-sm btn-block toggle-status-btn" data-id="${item.id}" data-target="Lost">
                💔 דווח כאבוד
              </button>
            ` : `
              <button class="btn btn-primary btn-sm btn-block toggle-status-btn" data-id="${item.id}" data-target="In possession">
                🧸 הפריט אצלי בבית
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
  } catch (err) {
    itemsContainer.innerHTML = `<div style="grid-column: 1/-1; color:red; text-align:center;">שגיאה בטעינת פריטים: ${err.message}</div>`;
  }
}

// Update status
async function updateItemStatus(id, newStatus) {
  try {
    await API.patch(`/items/${id}/status`, { status: newStatus });
    showToast(`סטטוס הפריט עודכן ל: ${translateStatus(newStatus)}`, 'success');
    loadItems();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Load scan history
async function loadHistory() {
  const container = document.getElementById('historyList');
  if (!container) return;

  container.innerHTML = '<div style="text-align:center; padding:1.5rem;">טוען היסטוריית סריקות...</div>';

  try {
    const res = await API.get('/items/history');
    const history = res.data || [];

    if (history.length === 0) {
      container.innerHTML = '<div style="text-align:center; padding:2rem; color:var(--text-muted);">אין עדיין היסטוריית סריקות</div>';
      return;
    }

    container.innerHTML = history.map(log => `
      <div class="history-item">
        <div>
          <strong style="font-size:1rem; display:block;">${log.item_name || 'פריט מערכת'}</strong>
          <span style="font-size:0.8rem; color:var(--text-muted);">
            נסרק על ידי: <strong>${log.scanned_by}</strong> • מיקום: ${log.location_details || 'לא צוין'}
          </span>
        </div>
        <div style="display:flex; align-items:center; gap:0.75rem;">
          <span class="badge ${log.scanner_method === 'nfc' ? 'badge-returned' : 'badge-waiting'}">
            ${log.scanner_method === 'nfc' ? '📡 NFC' : '📷 מצלמה'}
          </span>
          <span style="font-size:0.8rem; color:var(--text-muted);">
            ${new Date(log.scanned_at).toLocaleString('he-IL')}
          </span>
        </div>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = `<div style="color:red; text-align:center;">שגיאה בטעינת היסטוריה: ${err.message}</div>`;
  }
}

// Switch between Tabs
function switchTab(tab) {
  const myItemsSection = document.getElementById('myItemsSection');
  const historySection = document.getElementById('historySection');
  const tabMyItemsBtn = document.getElementById('tabMyItemsBtn');
  const tabHistoryBtn = document.getElementById('tabHistoryBtn');

  if (tab === 'my-items') {
    myItemsSection.style.display = 'block';
    historySection.style.display = 'none';
    tabMyItemsBtn.classList.add('active');
    tabHistoryBtn.classList.remove('active');
    loadItems();
  } else {
    myItemsSection.style.display = 'none';
    historySection.style.display = 'block';
    tabHistoryBtn.classList.add('active');
    tabMyItemsBtn.classList.remove('active');
    loadHistory();
  }
}

// Event Listeners setup
function setupEventListeners() {
  // Tab clicks
  document.getElementById('tabMyItemsBtn')?.addEventListener('click', () => switchTab('my-items'));
  document.getElementById('tabHistoryBtn')?.addEventListener('click', () => switchTab('history'));

  // Camera Modal Open
  document.getElementById('openCameraBtn')?.addEventListener('click', startCamera);
  document.getElementById('closeCameraModalBtn')?.addEventListener('click', stopCamera);

  // Manual Code Lookup in Camera Modal
  document.getElementById('submitManualCodeBtn')?.addEventListener('click', () => {
    const code = document.getElementById('manualCodeInput').value.trim();
    if (code) {
      stopCamera();
      handleScannedCode(code, 'camera');
    }
  });

  // NFC Tap Handler
  document.getElementById('tapNfcBtn')?.addEventListener('click', handleNfcScan);

  // Add Item Modal
  const addItemModal = document.getElementById('addItemModal');
  document.getElementById('openAddItemModalBtn')?.addEventListener('click', () => {
    addItemModal.classList.add('active');
  });
  document.getElementById('closeAddItemModalBtn')?.addEventListener('click', () => {
    addItemModal.classList.remove('active');
  });

  // Details Modal Close
  document.getElementById('closeDetailsModalBtn')?.addEventListener('click', () => {
    document.getElementById('itemDetailsModal').classList.remove('active');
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
      showToast('הפריט נרשם בהצלחה!', 'success');
      addItemModal.classList.remove('active');
      document.getElementById('addItemForm').reset();
      loadItems();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// Camera Scanner Handling
async function startCamera() {
  const modal = document.getElementById('cameraModal');
  const video = document.getElementById('scannerVideo');
  modal.classList.add('active');

  try {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      videoStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      video.srcObject = videoStream;
      video.play();

      // Simulate a successful QR scan detection after 3.5 seconds of pointing
      setTimeout(() => {
        if (modal.classList.contains('active')) {
          stopCamera();
          handleScannedCode('SHUVI-A102', 'camera');
        }
      }, 3500);
    }
  } catch (err) {
    console.warn('Camera stream unavailable, using manual code mode:', err);
    showToast('מצלמה אינה זמינה במכשיר, ניתן להזין קוד ידנית', 'info');
  }
}

function stopCamera() {
  const modal = document.getElementById('cameraModal');
  modal.classList.remove('active');
  if (videoStream) {
    videoStream.getTracks().forEach(track => track.stop());
    videoStream = null;
  }
}

// NFC Scanning
async function handleNfcScan() {
  if ('NDEFReader' in window) {
    try {
      showToast('ממתין להצמדת תגית NFC...', 'info');
      const ndef = new window.NDEFReader();
      await ndef.scan();
      ndef.onreading = (event) => {
        const textDecoder = new TextDecoder();
        let payload = 'SHUVI-B201';
        for (const record of event.message.records) {
          payload = textDecoder.decode(record.data);
        }
        handleScannedCode(payload, 'nfc');
      };
    } catch (err) {
      console.warn('NFC read error or denied, falling back to simulated tap:', err);
      simulateNfcTap();
    }
  } else {
    simulateNfcTap();
  }
}

function simulateNfcTap() {
  showToast('מדמה קריאת תגית NFC סמוכה...', 'info');
  setTimeout(() => {
    handleScannedCode('SHUVI-B201', 'nfc');
  }, 1000);
}

// Handle Scanned Item Code (Camera or NFC)
async function handleScannedCode(code, method) {
  try {
    showToast(`בודק קוד: ${code}...`, 'info');
    const res = await API.get(`/items/code/${encodeURIComponent(code)}`);
    const item = res.data;

    // Record the scan in database
    await API.post('/items/scan', {
      tracking_code: item.tracking_code,
      scanner_method: method,
      scan_action: 'found',
      location_details: 'סריקה דרך ממשק Web'
    });

    // Display modal with item details
    const modal = document.getElementById('itemDetailsModal');
    const content = document.getElementById('scannedItemContent');

    content.innerHTML = `
      <div style="text-align:center; margin-bottom:1rem;">
        <img src="${item.image_url || 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400'}" 
             style="width:100%; height:180px; object-fit:cover; border-radius:10px; margin-bottom:0.75rem;">
        <span class="badge ${getStatusBadgeClass(item.status)}">${translateStatus(item.status)}</span>
        <h3 style="margin-top:0.5rem; font-size:1.3rem;">${item.name}</h3>
        <p style="color:var(--text-muted); font-size:0.85rem;">קוד פריט: <strong>${item.tracking_code}</strong></p>
      </div>

      <div style="background:#f8fafc; padding:1rem; border-radius:8px; border:1px solid var(--border); font-size:0.9rem; margin-bottom:1.25rem;">
        <p><strong>שייך ל:</strong> ${item.child_name || 'תלמיד בית ספר'}</p>
        <p><strong>מוסד לימודים:</strong> ${item.school_name || 'בית ספר יסודי אלונים'}</p>
        ${item.notes ? `<p><strong>הערות:</strong> ${item.notes}</p>` : ''}
      </div>

      <div style="display:flex; flex-direction:column; gap:0.5rem;">
        <button class="btn btn-primary btn-block" id="reportItemReturnedBtn">
          📬 סמן שנמסר למזכירות / מחסן אבדות
        </button>
        <button class="btn btn-secondary btn-block" onclick="document.getElementById('itemDetailsModal').classList.remove('active')">
          סגור
        </button>
      </div>
    `;

    document.getElementById('reportItemReturnedBtn')?.addEventListener('click', async () => {
      await updateItemStatus(item.id, 'Waiting for return');
      showToast('תודה רבה! המערכת עדכנה שהפריט ממתין להשבה', 'success');
      modal.classList.remove('active');
    });

    modal.classList.add('active');
  } catch (err) {
    showToast(err.message || 'פריט לא נמצא', 'error');
  }
}

// Helpers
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
