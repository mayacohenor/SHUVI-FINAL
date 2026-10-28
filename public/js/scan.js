import { API, AuthState, showToast, setupNavigation } from './api.js';

let videoStream = null;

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
  document.getElementById('modalManualSubmitBtn')?.addEventListener('click', () => {
    const code = document.getElementById('modalManualInput').value.trim();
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
  document.getElementById('modalManualInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('modalManualSubmitBtn')?.click();
  });

  // Details Modal Close
  document.getElementById('closeDetailsModalBtn')?.addEventListener('click', () => {
    document.getElementById('itemDetailsModal')?.classList.remove('active');
  });
}

// Camera Scanner Handling
async function startCamera() {
  const modal = document.getElementById('cameraModal');
  const video = document.getElementById('scannerVideo');
  modal?.classList.add('active');

  try {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      videoStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      video.srcObject = videoStream;
      video.play();

      // Simulate QR detection after 3.5s of camera pointing
      setTimeout(() => {
        if (modal?.classList.contains('active')) {
          stopCamera();
          handleScannedCode('SHUVI-001', 'camera');
        }
      }, 3500);
    }
  } catch (err) {
    console.warn('Camera stream unavailable, manual code mode active:', err);
    showToast('מצלמה אינה זמינה, ניתן להזין קוד תגית ידנית', 'info');
  }
}

function stopCamera() {
  const modal = document.getElementById('cameraModal');
  modal?.classList.remove('active');
  if (videoStream) {
    videoStream.getTracks().forEach(track => track.stop());
    videoStream = null;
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
        let payload = 'SHUVI-044';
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
    handleScannedCode('SHUVI-044', 'nfc');
  }, 1000);
}

// Handle Scanned Item Code (Camera, NFC or Manual)
async function handleScannedCode(code, method) {
  try {
    showToast(`בודק תגית: ${code}...`, 'info');
    const res = await API.get(`/items/code/${encodeURIComponent(code)}`);
    const item = res.data;

    // Record the scan in database
    await API.post('/items/scan', {
      tracking_code: item.tracking_code,
      scanner_method: method,
      scan_action: 'found',
      location_details: 'סריקה דרך מרכז סריקות שובי'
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
             style="width:100%; height:200px; object-fit:cover; border-radius:14px; border:2px solid var(--border); margin-bottom:0.85rem; box-shadow:var(--shadow);">
        <span class="badge ${getStatusBadgeClass(item.status)}">${translateStatus(item.status)}</span>
        <h3 style="margin-top:0.65rem; font-size:1.35rem; color:var(--primary); font-weight:800;">${item.name}</h3>
        <p style="color:var(--text-muted); font-size:0.88rem; font-weight:600;">קוד תגית: <strong>${item.tracking_code}</strong> • קטגוריה: ${item.category || 'כללי'}</p>
      </div>

      <div style="background:#FFFDF9; padding:1.1rem; border-radius:14px; border:1.5px dashed var(--secondary); font-size:0.92rem; margin-bottom:1.25rem; line-height:1.6;">
        <p><strong>👦 שייך ל:</strong> ${item.child_name || 'תלמיד בית ספר'}</p>
        <p><strong>🏫 מוסד לימודים:</strong> ${item.school_name || 'בית ספר יסודי אלונים'}</p>
        ${item.notes ? `<p><strong>📝 סימני זיהוי:</strong> ${item.notes}</p>` : ''}
      </div>

      <div style="display:flex; flex-direction:column; gap:0.65rem;">
        <button type="button" class="btn btn-primary btn-block" id="reportItemReturnedBtn">
          📬 סמן שנמסר למזכירות / מחסן אבדות
        </button>
        <button type="button" class="btn btn-secondary btn-block" id="closeScannedModalActionBtn">
          סגור
        </button>
      </div>
    `;

    document.getElementById('reportItemReturnedBtn')?.addEventListener('click', async () => {
      try {
        await API.patch(`/items/${item.id}/status`, { status: 'Waiting for return' });
        showToast('תודה רבה! המערכת עדכנה שהפריט ממתין להשבה במזכירות 🏡', 'success');
        modal?.classList.remove('active');
        loadHistory();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('closeScannedModalActionBtn')?.addEventListener('click', () => {
      modal?.classList.remove('active');
    });

    modal?.classList.add('active');
  } catch (err) {
    showToast(err.message || 'פריט עם קוד זה לא נמצא במערכת', 'error');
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
