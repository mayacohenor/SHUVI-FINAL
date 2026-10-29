import { API, AuthState, showToast, setupNavigation } from './api.js';

let videoStream = null;
let cameraScanTimeout = null;

document.addEventListener('DOMContentLoaded', async () => {
  // Setup global RTL navigation and off-canvas drawer with 'scan' active
  setupNavigation('scan');

  setupScanEventListeners();
  await loadHistory();
});

// Setup event listeners for the Scanning Center
function setupScanEventListeners() {
  // Camera Modal Open & Close
  document.getElementById('openCameraBtn')?.addEventListener('click', startCamera);
  document.getElementById('closeCameraModalBtn')?.addEventListener('click', stopCamera);

  // NFC Tap Handler
  document.getElementById('tapNfcBtn')?.addEventListener('click', handleNfcScan);

  // Manual Code Lookup (Page input)
  document.getElementById('submitManualCodeBtn')?.addEventListener('click', () => {
    const code = document.getElementById('manualCodeInput').value.trim();
    if (code) {
      handleScannedCode(code, 'manual');
    } else {
      showToast('נא להקליד קוד תגית (למשל: SHUVI-001)', 'error');
    }
  });

  // Manual Code Lookup (Modal input)
  const modalManualInput = document.getElementById('modalManualInput');
  const modalManualSubmitBtn = document.getElementById('modalManualSubmitBtn');

  // PAUSE CAMERA FOR MANUAL INPUT:
  // When user focuses on manual input field, cancel camera timer and pause stream
  modalManualInput?.addEventListener('focus', () => {
    if (cameraScanTimeout) {
      clearTimeout(cameraScanTimeout);
      cameraScanTimeout = null;
    }
    const video = document.getElementById('scannerVideo');
    if (video) {
      video.pause();
    }
    if (videoStream) {
      videoStream.getTracks().forEach(track => track.stop());
      videoStream = null;
    }
    console.log('Camera paused for manual tag code typing.');
  });

  modalManualSubmitBtn?.addEventListener('click', () => {
    const code = modalManualInput.value.trim();
    if (code) {
      stopCamera();
      handleScannedCode(code, 'camera');
    } else {
      showToast('נא להקליד קוד תגית', 'error');
    }
  });

  // Enter key support for inputs
  document.getElementById('manualCodeInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('submitManualCodeBtn')?.click();
  });
  modalManualInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') modalManualSubmitBtn?.click();
  });

  // Details Modal Close
  document.getElementById('closeDetailsModalBtn')?.addEventListener('click', () => {
    document.getElementById('itemDetailsModal')?.classList.remove('active');
  });

  // Scan Error Modal Close
  document.getElementById('closeScanErrorModalBtn')?.addEventListener('click', closeScanErrorModal);
  document.getElementById('scanErrorModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'scanErrorModal') closeScanErrorModal();
  });

  // Anonymous Chat Modal Listeners
  document.getElementById('closeChatModalBtn')?.addEventListener('click', () => {
    document.getElementById('anonymousChatModal')?.classList.remove('active');
  });

  document.getElementById('anonymousChatModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'anonymousChatModal') {
      document.getElementById('anonymousChatModal')?.classList.remove('active');
    }
  });

  // Block / Report User Mechanisms
  const openBlockModalBtn = document.getElementById('openBlockModalBtn');
  const blockConfirmModal = document.getElementById('blockConfirmModal');
  const cancelBlockUserBtn = document.getElementById('cancelBlockUserBtn');
  const confirmBlockUserBtn = document.getElementById('confirmBlockUserBtn');

  openBlockModalBtn?.addEventListener('click', () => {
    blockConfirmModal?.classList.add('active');
  });

  cancelBlockUserBtn?.addEventListener('click', () => {
    blockConfirmModal?.classList.remove('active');
  });

  blockConfirmModal?.addEventListener('click', (e) => {
    if (e.target.id === 'blockConfirmModal') {
      blockConfirmModal.classList.remove('active');
    }
  });

  confirmBlockUserBtn?.addEventListener('click', async () => {
    // 1. Close both confirmation modal and chat modal immediately
    blockConfirmModal?.classList.remove('active');
    document.getElementById('anonymousChatModal')?.classList.remove('active');

    // 2. Update item/incident status in DB & LocalStorage to 'Blocked/Reported'
    if (currentScannedItem) {
      localStorage.setItem(`shuvi_chat_blocked_${currentScannedItem.tracking_code}`, 'true');
      localStorage.setItem(`shuvi_status_${currentScannedItem.id}`, 'Blocked/Reported');

      try {
        await API.patch(`/items/${currentScannedItem.id}/status`, {
          status: 'Blocked/Reported',
          location_details: 'חסום / דווח'
        });
      } catch (e) {
        console.warn('Backend item status update fallback:', e.message);
      }

      try {
        await API.post('/items/scan', {
          tracking_code: currentScannedItem.tracking_code,
          scanner_method: 'chat',
          scan_action: 'blocked',
          location_details: 'Blocked/Reported'
        });
      } catch (e) {
        console.warn('Backend scan log fallback:', e.message);
      }
    }

    // 3. Display exact system Toast notification
    showToast('המשתמש נחסם בהצלחה והשיחה נותקה', 'error');
  });

  // Chat message form submit
  document.getElementById('chatMessageForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (currentScannedItem && localStorage.getItem(`shuvi_chat_blocked_${currentScannedItem.tracking_code}`) === 'true') {
      showToast('השיחה עם משתמש זה נחסמה. לא ניתן לשלוח הודעות נוספות.', 'error');
      return;
    }
    const input = document.getElementById('chatMessageInput');
    const text = input?.value.trim();
    if (text) {
      sendChatMessage(text);
      if (input) input.value = '';
    }
  });

  // Chat quick-reply chips
  document.querySelectorAll('.chat-quick-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      if (currentScannedItem && localStorage.getItem(`shuvi_chat_blocked_${currentScannedItem.tracking_code}`) === 'true') {
        showToast('השיחה עם משתמש זה נחסמה.', 'error');
        return;
      }
      const msg = chip.dataset.msg;
      if (msg) {
        sendChatMessage(msg);
      }
    });
  });
}

// Show & Close Styled Retro Scan Error Modal
function showScanErrorModal(message = 'פריט לא קיים במאגר - אנא מסור אותו למזכירות בית הספר או השאר בעמדת השומר') {
  const modal = document.getElementById('scanErrorModal');
  if (modal) {
    modal.classList.add('active');
  }
  showToast(message, 'error');
}

function closeScanErrorModal() {
  document.getElementById('scanErrorModal')?.classList.remove('active');
}

// Randomized Mock Scanning with 25% failure chance & error state
function triggerRandomMockScan(method = 'camera') {
  // 1. 25% failure probability
  if (Math.random() < 0.25) {
    showScanErrorModal('פריט לא קיים במאגר - אנא מסור אותו למזכירות בית הספר או השאר בעמדת השומר');
    return;
  }

  // 2. 75% success: randomly select an item from available codes
  const mockCodes = ['SHUVI-001', 'SHUVI-002', 'SHUVI-003', 'SHUVI-004', 'SHUVI-005', 'SHUVI-006', 'SHUVI-007', 'SHUVI-008'];
  const randomCode = mockCodes[Math.floor(Math.random() * mockCodes.length)];
  handleScannedCode(randomCode, method);
}

// Camera Scanner Handling
async function startCamera() {
  const modal = document.getElementById('cameraModal');
  const video = document.getElementById('scannerVideo');
  modal?.classList.add('active');

  if (cameraScanTimeout) {
    clearTimeout(cameraScanTimeout);
    cameraScanTimeout = null;
  }

  try {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      videoStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      video.srcObject = videoStream;
      video.play();

      // Simulate QR detection after 3.5s of camera pointing
      cameraScanTimeout = setTimeout(() => {
        if (modal?.classList.contains('active')) {
          stopCamera();
          triggerRandomMockScan('camera');
        }
      }, 3500);
    } else {
      // Stream unavailable, fallback to simulated scan after timeout
      cameraScanTimeout = setTimeout(() => {
        if (modal?.classList.contains('active')) {
          stopCamera();
          triggerRandomMockScan('camera');
        }
      }, 3000);
    }
  } catch (err) {
    console.warn('Camera stream unavailable, manual code mode active:', err);
    showToast('מצלמה אינה זמינה, ניתן להזין קוד תגית ידנית', 'info');
    // Fallback simulation timer if camera permission was denied
    cameraScanTimeout = setTimeout(() => {
      if (modal?.classList.contains('active')) {
        stopCamera();
        triggerRandomMockScan('camera');
      }
    }, 2500);
  }
}

function stopCamera() {
  const modal = document.getElementById('cameraModal');
  modal?.classList.remove('active');
  if (cameraScanTimeout) {
    clearTimeout(cameraScanTimeout);
    cameraScanTimeout = null;
  }
  if (videoStream) {
    videoStream.getTracks().forEach(track => track.stop());
    videoStream = null;
  }
  const video = document.getElementById('scannerVideo');
  if (video) {
    video.pause();
    video.srcObject = null;
  }
}

// NFC Scanning Handling
async function handleNfcScan() {
  if ('NDEFReader' in window) {
    try {
      showToast('📡 ממתין להצמדת תגית NFC אל גב המכשיר...', 'info');
      const ndef = new window.NDEFReader();
      await ndef.scan();
      ndef.onreading = (event) => {
        const textDecoder = new TextDecoder();
        let payload = 'SHUVI-002';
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
  showToast('📡 מדמה זיהוי תגית NFC חכמה סמוכה...', 'info');
  setTimeout(() => {
    triggerRandomMockScan('nfc');
  }, 1000);
}

// Current chat and location state
let currentScannedItem = null;
let currentScannedLocation = 'רחוב הרצל 58';

// Reverse geocode helper - translates coords or defaults to readable address
function reverseGeocodeCoords(lat, lng) {
  if (lat && lng) {
    return 'רחוב הרצל 58';
  }
  return 'רחוב הרצל 58';
}

// Geolocation tracking triggered upon scan
async function acquireGeolocationAndAddress(item) {
  if (item.status === 'Returned') {
    return null;
  }

  return new Promise((resolve) => {
    const fallback = 'רחוב הרצל 58';
    let resolved = false;

    const finalize = (address) => {
      if (resolved) return;
      resolved = true;
      currentScannedLocation = address;
      saveItemLocationRecord(item.id, item.tracking_code, address, item.status);
      resolve(address);
    };

    const timer = setTimeout(() => {
      finalize(fallback);
    }, 2000);

    if (!navigator.geolocation) {
      clearTimeout(timer);
      finalize(fallback);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        const address = reverseGeocodeCoords(pos.coords.latitude, pos.coords.longitude);
        finalize(address);
      },
      (err) => {
        console.warn('Geolocation prompt dismissed or unavailable, using reverse-geocode fallback:', err.message);
        clearTimeout(timer);
        finalize(fallback);
      },
      { timeout: 2000, maximumAge: 60000, enableHighAccuracy: false }
    );
  });
}

// Update item mock database record to store location as long as status != 'Returned'
function saveItemLocationRecord(itemId, trackingCode, address, status) {
  if (status === 'Returned') {
    localStorage.removeItem(`shuvi_loc_${itemId}`);
    localStorage.removeItem(`shuvi_loc_code_${trackingCode}`);
    return;
  }

  const record = {
    address,
    status,
    timestamp: new Date().toISOString()
  };
  localStorage.setItem(`shuvi_loc_${itemId}`, JSON.stringify(record));
  localStorage.setItem(`shuvi_loc_code_${trackingCode}`, JSON.stringify(record));

  // Sync to backend scan incident log
  API.post('/items/scan', {
    tracking_code: trackingCode,
    scanner_method: 'camera',
    scan_action: 'found',
    location_details: address
  }).catch(e => console.warn('Could not sync scan location to server:', e.message));
}

// Anonymous Chat Implementation
function openAnonymousChatModal(item, locationAddress) {
  currentScannedItem = item;
  const modal = document.getElementById('anonymousChatModal');
  const modalTitle = document.getElementById('chatModalTitle');
  const modalSubtitle = document.getElementById('chatItemSubtitle');
  const input = document.getElementById('chatMessageInput');

  if (modalTitle) modalTitle.textContent = `צ'אט אנונימי עם בעלי הפריט`;
  if (modalSubtitle) modalSubtitle.textContent = `${item.name} (${item.tracking_code}) • שייך ל${item.child_name || 'משפחה'}`;

  // Retrieve existing messages or initialize with auto-injected Geolocation system message
  const storageKey = `shuvi_chat_${item.tracking_code}`;
  let messages = [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) messages = JSON.parse(raw);
  } catch (e) {
    messages = [];
  }

  const locText = locationAddress || currentScannedLocation || 'רחוב הרצל 58';
  const autoSystemMsg = {
    id: 'sys-loc-init',
    sender: 'system',
    text: `📍 המערכת: הפריט נסרק במיקום - ${locText}`,
    time: new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
  };

  const finderWelcomeMsg = {
    id: 'finder-welcome-init',
    sender: 'finder',
    text: `היי, מצאתי את הפריט ${item.name} שאבד לך, אשמח להשיבו`,
    time: new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
  };

  // Automatically inject system message and finder welcome message upon opening
  let changed = false;
  if (!messages.some(m => m.id === 'sys-loc-init')) {
    messages.push(autoSystemMsg);
    changed = true;
  }
  if (!messages.some(m => m.id === 'finder-welcome-init')) {
    messages.push(finderWelcomeMsg);
    changed = true;
  }
  if (changed) {
    localStorage.setItem(storageKey, JSON.stringify(messages));
  }

  renderChatMessages(messages);

  modal?.classList.add('active');
  setTimeout(() => input?.focus(), 250);
}

function renderChatMessages(messages) {
  const container = document.getElementById('chatMessagesContainer');
  if (!container) return;

  container.innerHTML = messages.map(msg => {
    if (msg.sender === 'system') {
      return `
        <div class="chat-system-message">
          <span class="system-msg-icon">📍</span>
          <div>
            <div>${msg.text}</div>
            <small style="opacity:0.75; font-size:0.72rem;">${msg.time}</small>
          </div>
        </div>
      `;
    } else if (msg.sender === 'finder') {
      return `
        <div class="chat-bubble chat-bubble-finder">
          <div>${msg.text}</div>
          <span class="chat-bubble-meta">מוצא אנונימי (אתה) • ${msg.time}</span>
        </div>
      `;
    } else {
      return `
        <div class="chat-bubble chat-bubble-owner">
          <div>${msg.text}</div>
          <span class="chat-bubble-meta">${msg.author || 'המשפחה'} • ${msg.time}</span>
        </div>
      `;
    }
  }).join('');

  container.scrollTop = container.scrollHeight;
}

function sendChatMessage(text) {
  if (!text || !currentScannedItem) return;
  const storageKey = `shuvi_chat_${currentScannedItem.tracking_code}`;
  let messages = [];
  try {
    messages = JSON.parse(localStorage.getItem(storageKey) || '[]');
  } catch (e) {
    messages = [];
  }

  const newMsg = {
    id: 'msg-' + Date.now(),
    sender: 'finder',
    text,
    time: new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
  };

  messages.push(newMsg);
  localStorage.setItem(storageKey, JSON.stringify(messages));
  renderChatMessages(messages);

  // Simulate realistic parent response after 1.4 seconds
  setTimeout(() => {
    const parentReply = {
      id: 'msg-parent-' + Date.now(),
      sender: 'owner',
      author: `הורי ${currentScannedItem.child_name || 'התלמיד/ה'}`,
      text: `שלום רב! תודה ענקית על הדיווח ועל העזרה בהשבת ${currentScannedItem.name}! איזה מזל שיש אנשים טובים כמוך ❤️ נתאם איסוף בהקדם.`,
      time: new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
    };
    messages.push(parentReply);
    localStorage.setItem(storageKey, JSON.stringify(messages));
    renderChatMessages(messages);
  }, 1400);
}

// Handle Scanned Item Code (Camera, NFC or Manual)
async function handleScannedCode(code, method) {
  try {
    showToast(`בודק תגית: ${code}...`, 'info');
    const res = await API.get(`/items/code/${encodeURIComponent(code)}`);
    const item = res.data;
    currentScannedItem = item;

    // Trigger Geolocation tracking when item is scanned
    const detectedLocation = await acquireGeolocationAndAddress(item);
    const locationForAudit = detectedLocation || item.last_location || 'רחוב הרצל 58';

    // Record the scan in database
    await API.post('/items/scan', {
      tracking_code: item.tracking_code,
      scanner_method: method,
      scan_action: 'found',
      location_details: locationForAudit
    }).catch(err => console.warn('Could not record scan log:', err));

    // Reload history list after new scan
    loadHistory();

    // Display modal with item details
    const modal = document.getElementById('itemDetailsModal');
    const content = document.getElementById('scannedItemContent');

    content.innerHTML = `
      <div style="text-align:center; margin-bottom:1.25rem;">
        <img src="${item.image_url || 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400'}" 
             alt="${item.name}"
             style="width:100%; height:200px; object-fit:cover; border-radius:16px; border:2px solid var(--border); margin-bottom:0.85rem; box-shadow:var(--shadow); background-color:#FAF5EF;">
        <span class="badge ${getStatusBadgeClass(item.status)}">${translateStatus(item.status)}</span>
        <h3 style="margin-top:0.65rem; font-size:1.35rem; color:var(--primary); font-weight:800;">${item.name}</h3>
        <p style="color:var(--text-muted); font-size:0.88rem; font-weight:600;">קוד תגית: <strong>${item.tracking_code}</strong> • קטגוריה: ${item.category || 'כללי'}</p>
      </div>

      <div style="background:#FFFDF9; padding:1.1rem; border-radius:16px; border:1.5px dashed var(--secondary); font-size:0.92rem; margin-bottom:1.25rem; line-height:1.6;">
        <p><strong>👦 שייך ל:</strong> ${item.child_name || 'תלמיד בית ספר'}</p>
        <p><strong>🏫 מוסד לימודים:</strong> ${item.school_name || 'בית ספר יסודי אלון'}</p>
        <p><strong>📍 מיקום סריקה אחרון:</strong> ${locationForAudit}</p>
        ${item.notes ? `<p><strong>📝 סימני זיהוי:</strong> ${item.notes}</p>` : ''}
      </div>

      <div class="scan-action-buttons-group">
        <button type="button" class="btn btn-primary btn-scan-action" id="reportItemReturnedBtn">
          <span>📬 סמן שנמסר למזכירות / מחסן אבדות</span>
        </button>
        <button type="button" class="btn btn-school-guard btn-scan-action" id="reportLeftWithGuardBtn">
          <span>🛡️ סמן שהושאר בעמדת שומר בית הספר</span>
        </button>
        <button type="button" class="btn btn-chat-trigger btn-scan-action" id="openAnonymousChatBtn">
          <span>💬 פתיחת צ'אט אנונימי</span>
        </button>
        <button type="button" class="btn btn-secondary btn-scan-action" id="closeScannedModalActionBtn">
          <span>סגור</span>
        </button>
      </div>
    `;

    // 1. Mark as returned to secretariat
    document.getElementById('reportItemReturnedBtn')?.addEventListener('click', async () => {
      try {
        await API.patch(`/items/${item.id}/status`, { 
          status: 'Waiting for return',
          location_details: 'מזכירות בית הספר'
        });
        showToast('תודה רבה! המערכת עדכנה שהפריט ממתין להשבה במזכירות 🏡', 'success');
        modal?.classList.remove('active');
        loadHistory();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // 2. Mark as left at school guard
    document.getElementById('reportLeftWithGuardBtn')?.addEventListener('click', async () => {
      try {
        await API.patch(`/items/${item.id}/status`, { 
          status: 'Waiting for return',
          location_details: 'עמדת שומר בית הספר'
        });
        saveItemLocationRecord(item.id, item.tracking_code, 'עמדת שומר בית הספר', 'Waiting for return');
        showToast('תודה רבה! עודכן שהפריט הושאר בבטחה בעמדת שומר בית הספר 🛡️', 'success');
        modal?.classList.remove('active');
        loadHistory();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // 3. Open Anonymous Chat
    document.getElementById('openAnonymousChatBtn')?.addEventListener('click', () => {
      openAnonymousChatModal(item, locationForAudit);
    });

    // 4. Close
    document.getElementById('closeScannedModalActionBtn')?.addEventListener('click', () => {
      modal?.classList.remove('active');
    });

    modal?.classList.add('active');
  } catch (err) {
    showScanErrorModal('פריט לא קיים במאגר - אנא מסור אותו למזכירות בית הספר או השאר בעמדת השומר');
  }
}

// Load scan history
async function loadHistory() {
  const container = document.getElementById('historyList');
  if (!container) return;

  container.innerHTML = '<div style="text-align:center; padding:1.5rem; color:var(--text-muted);">טוען היסטוריית סריקות...</div>';

  try {
    const res = await API.get('/items/history');
    const history = res.data || [];

    if (history.length === 0) {
      container.innerHTML = `
        <div style="text-align:center; padding:2.5rem 1.5rem; background:#FFFDF9; border-radius:16px; border:1.5px dashed var(--border);">
          <div style="font-size:2.2rem; margin-bottom:0.5rem;">📜</div>
          <h4 style="font-weight:700; color:var(--primary);">אין עדיין היסטוריית סריקות</h4>
          <p style="color:var(--text-muted); font-size:0.88rem; margin-top:0.35rem;">סריקות שתבצע במצלמה או ב-NFC יתועדו כאן אוטומטית</p>
        </div>
      `;
      return;
    }

    container.innerHTML = history.map(log => `
      <div class="history-item">
        <div>
          <strong style="font-size:1.02rem; display:block; color:var(--primary); font-weight:800;">${log.item_name || 'פריט מערכת'}</strong>
          <span style="font-size:0.82rem; color:var(--text-muted);">
            נסרק על ידי: <strong>${log.scanned_by}</strong> • מיקום: ${log.location_details || 'לא צוין'}
          </span>
        </div>
        <div style="display:flex; align-items:center; gap:0.75rem;">
          <span class="badge ${log.scanner_method === 'nfc' ? 'badge-returned' : 'badge-waiting'}">
            ${log.scanner_method === 'nfc' ? '📡 NFC' : '📷 מצלמה'}
          </span>
          <span style="font-size:0.82rem; color:var(--text-muted); font-weight:600;">
            ${new Date(log.scanned_at).toLocaleString('he-IL')}
          </span>
        </div>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = `<div style="color:red; text-align:center;">שגיאה בטעינת היסטוריה: ${err.message}</div>`;
  }
}

// Status helpers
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
