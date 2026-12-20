import { API, AuthState, showToast, setupNavigation } from './api.js';

let videoStream = null;
let cameraScanTimeout = null;

// Unrecognized tag & abandonment tracking state
let unrecognizedCapturedLocation = 'רחוב הרצל 58, תל אביב';
let hasResolvedUnrecognizedIncident = false;
let unrecognizedScanTimestamp = null;
let unrecognizedCapturedPhoto = null;
let selectedDropoffStatus = 'השארתי את הפריט היכן שמצאתי אותו';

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
  // Setup global RTL navigation and off-canvas drawer with 'scan' active
  setupNavigation('scan');

  setupScanEventListeners();
  initSecretaryBatchScanMode();
  await loadHistory();
});

// Setup event listeners for the Scanning Center
function setupScanEventListeners() {
  // Camera Modal Open & Close
  document.getElementById('openCameraBtn')?.addEventListener('click', startCamera);
  document.getElementById('closeCameraModalBtn')?.addEventListener('click', stopCamera);

  // NFC Tap Handler
  document.getElementById('tapNfcBtn')?.addEventListener('click', handleNfcScan);

  // Client-side Tag Code Validation helper (prevents invalid/empty server calls)
  function validateTagCodeClient(rawCode) {
    const code = (rawCode || '').trim();
    if (!code) {
      return { valid: false, message: 'נא להקליד קוד תגית (למשל: SHUVI-001)' };
    }
    if (code.length < 3 || code.length > 40) {
      return { valid: false, message: 'קוד התגית חייב להכיל בין 3 ל-40 תווים' };
    }
    if (!/^[A-Za-z0-9_-]+$/.test(code)) {
      return { valid: false, message: 'פורמט קוד לא תקין — יש להזין אותיות באנגלית, ספרות ומקף בלבד (למשל SHUVI-001)' };
    }
    return { valid: true, code: code.toUpperCase() };
  }

  // Manual Code Lookup (Page input)
  document.getElementById('submitManualCodeBtn')?.addEventListener('click', () => {
    const inputEl = document.getElementById('manualCodeInput');
    const check = validateTagCodeClient(inputEl?.value);
    if (!check.valid) {
      inputEl?.focus();
      showToast(check.message, 'error');
      return;
    }
    handleScannedCode(check.code, 'manual');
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
    const check = validateTagCodeClient(modalManualInput?.value);
    if (!check.valid) {
      modalManualInput?.focus();
      showToast(check.message, 'error');
      return;
    }
    stopCamera();
    handleScannedCode(check.code, 'camera');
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

  // Camera / Photo Trigger and File Upload
  const cameraBtn = document.getElementById('unrecognizedCameraBtn');
  const photoInput = document.getElementById('unrecognizedPhotoInput');
  const preview = document.getElementById('unrecognizedPhotoPreview');
  const previewContainer = document.getElementById('unrecognizedPhotoPreviewContainer');
  const removePhotoBtn = document.getElementById('removeUnrecognizedPhotoBtn');
  const cameraBtnText = document.getElementById('unrecognizedCameraBtnText');

  cameraBtn?.addEventListener('click', () => {
    photoInput?.click();
  });

  photoInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (loadEvent) => {
        unrecognizedCapturedPhoto = loadEvent.target.result;
        if (preview) preview.src = unrecognizedCapturedPhoto;
        if (previewContainer) previewContainer.style.display = 'block';
        if (cameraBtnText) cameraBtnText.textContent = 'החלף תמונה 🔄';
      };
      reader.readAsDataURL(file);
    }
  });

  removePhotoBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    unrecognizedCapturedPhoto = null;
    if (photoInput) photoInput.value = '';
    if (previewContainer) previewContainer.style.display = 'none';
    if (cameraBtnText) cameraBtnText.textContent = 'צלם את הפריט';
  });

  // Dropoff option choices selection
  document.querySelectorAll('#dropoffChoicesContainer .btn-dropoff-option').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#dropoffChoicesContainer .btn-dropoff-option').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedDropoffStatus = btn.dataset.status;
    });
  });

  // Submit Report to Admin
  document.getElementById('submitUnrecognizedReportBtn')?.addEventListener('click', () => {
    const descInput = document.getElementById('unrecognizedDescriptionInput');
    const description = (descInput?.value || '').trim() || 'פריט לא מזוהה שנמצא בסריקה';
    const photo = unrecognizedCapturedPhoto || getSmartFallbackUnregisteredImage(description);
    const status = selectedDropoffStatus || 'השארתי את הפריט היכן שמצאתי אותו';

    hasResolvedUnrecognizedIncident = true;
    recordUnregisteredItemIncident(status, unrecognizedCapturedLocation, false, description, photo);

    const successBox = document.getElementById('unrecognizedReportedSuccessBox');
    const formEl = document.querySelector('.unrecognized-inputs-form');
    if (successBox) successBox.style.display = 'block';
    if (formEl) formEl.style.display = 'none';

    // Award +10 Karma points and display reward celebration
    const reward = awardKarmaPoints({ schoolId: 1, classGrade: "ד'2" });
    setTimeout(() => {
      closeScanErrorModal();
      showGamifiedRewardModal(reward);
    }, 850);
  });

  // Gamified Reward Modal Close
  document.getElementById('closeRewardModalBtn')?.addEventListener('click', () => {
    document.getElementById('gamifiedRewardModal')?.classList.remove('active');
  });

  // Item Full Details Modal Close
  document.getElementById('closeItemFullDetailsModalBtn')?.addEventListener('click', () => {
    document.getElementById('itemFullDetailsModal')?.classList.remove('active');
  });
  document.getElementById('closeFullDetailsBottomBtn')?.addEventListener('click', () => {
    document.getElementById('itemFullDetailsModal')?.classList.remove('active');
  });

  // Auto-abandonment event listeners (beforeunload & visibilitychange)
  window.addEventListener('beforeunload', () => handleUnrecognizedAbandonment(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      handleUnrecognizedAbandonment(false);
    }
  });

  // Chat Inactivity Timeout Resolution Action (Left at Guard)
  document.getElementById('chatTimeoutLeftWithGuardBtn')?.addEventListener('click', async () => {
    if (!currentScannedItem) return;

    // Update item's status in mock DB / LocalStorage to 'Left at Guard'
    localStorage.setItem(`shuvi_status_${currentScannedItem.id}`, 'Left at Guard');
    localStorage.setItem(`shuvi_status_code_${currentScannedItem.tracking_code}`, 'Left at Guard');

    try {
      if (AuthState.getToken()) {
        await API.patch(`/items/${currentScannedItem.id}/status`, {
          status: 'Waiting for return',
          location_details: 'עמדת שומר בית הספר'
        }).catch(e => console.warn('Patch item status fallback:', e.message));
      }

      await API.post('/items/scan', {
        tracking_code: currentScannedItem.tracking_code,
        scanner_method: 'chat',
        scan_action: 'waiting',
        location_details: 'עמדת שומר בית הספר'
      }).catch(e => console.warn('Scan log fallback:', e.message));
    } catch (e) {
      console.warn('Backend update error:', e);
    }

    if (chatInactivityTimer) {
      clearTimeout(chatInactivityTimer);
      chatInactivityTimer = null;
    }

    document.getElementById('anonymousChatModal')?.classList.remove('active');
    const banner = document.getElementById('chatTimeoutStickyBanner');
    if (banner) banner.style.display = 'none';

    showToast('תודה רבה! הפריט עודכן שהושאר בעמדת השומר בכניסה למוסד 🛡️', 'success');

    const reward = awardKarmaPoints({ schoolId: currentScannedItem.school_id, classGrade: currentScannedItem.class_grade || "ד'2" });
    showGamifiedRewardModal(reward);

    loadHistory();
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

// ========================================================
// 1. UNRECOGNIZED TAGS & AUTO-ABANDONMENT (UNHAPPY PATH)
// ========================================================
function showScanErrorModal(message = 'פריט לא קיים במאגר - אנא מסור אותו למזכירות בית הספר או השאר בעמדת השומר') {
  const modal = document.getElementById('scanErrorModal');
  if (!modal) return;

  hasResolvedUnrecognizedIncident = false;
  unrecognizedScanTimestamp = new Date().toISOString();
  unrecognizedCapturedPhoto = null;
  selectedDropoffStatus = 'השארתי את הפריט היכן שמצאתי אותו';

  // Reset inputs & preview
  const descInput = document.getElementById('unrecognizedDescriptionInput');
  if (descInput) descInput.value = '';

  const photoInput = document.getElementById('unrecognizedPhotoInput');
  if (photoInput) photoInput.value = '';

  const previewContainer = document.getElementById('unrecognizedPhotoPreviewContainer');
  if (previewContainer) previewContainer.style.display = 'none';

  const preview = document.getElementById('unrecognizedPhotoPreview');
  if (preview) preview.src = '';

  const cameraBtnText = document.getElementById('unrecognizedCameraBtnText');
  if (cameraBtnText) cameraBtnText.textContent = 'צלם את הפריט';

  // Reset drop-off options selection
  document.querySelectorAll('#dropoffChoicesContainer .btn-dropoff-option').forEach(btn => {
    if (btn.classList.contains('btn-left-as-is')) {
      btn.classList.add('selected');
    } else {
      btn.classList.remove('selected');
    }
  });

  // Reset UI within modal
  const formEl = document.querySelector('.unrecognized-inputs-form');
  const successBox = document.getElementById('unrecognizedReportedSuccessBox');
  const locText = document.getElementById('unrecognizedLocationText');

  if (formEl) formEl.style.display = 'block';
  if (successBox) successBox.style.display = 'none';
  if (locText) locText.textContent = 'מאתר מיקום נוכחי... ⏳';

  modal.classList.add('active');
  showToast(message, 'error');

  // Immediately capture user's geolocation & reverse geocode to address
  captureGeolocationForUnrecognized();
}

function getSmartFallbackUnregisteredImage(description = '') {
  const d = (description || '').toLowerCase();
  if (d.includes('בקבוק') || d.includes('מים') || d.includes('שתייה') || d.includes('תרמוס')) {
    return 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=300';
  }
  if (d.includes('קלמר') || d.includes('עט') || d.includes('טושים') || d.includes('צבעים')) {
    return 'https://images.unsplash.com/photo-1585336261026-6218d6e15967?w=300';
  }
  if (d.includes('מעיל') || d.includes('סוודר') || d.includes('סווטשירט') || d.includes('קפוצ') || d.includes('חולצה') || d.includes('בגד')) {
    return 'https://images.unsplash.com/photo-1544441893-675973e31985?w=300';
  }
  if (d.includes('תיק') || d.includes('ילקוט') || d.includes('תרמיל')) {
    return 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=300';
  }
  if (d.includes('מפתחות') || d.includes('צרור')) {
    return 'https://images.unsplash.com/photo-1582139329536-e7284fece509?w=300';
  }
  // Default placeholder
  return 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=300';
}

function captureGeolocationForUnrecognized() {
  const locText = document.getElementById('unrecognizedLocationText');
  const fallback = 'רחוב הרצל 58, תל אביב';

  if (!navigator.geolocation) {
    unrecognizedCapturedLocation = fallback;
    if (locText) locText.textContent = fallback;
    return;
  }

  let resolved = false;
  const timer = setTimeout(() => {
    if (!resolved) {
      resolved = true;
      unrecognizedCapturedLocation = fallback;
      if (locText) locText.textContent = fallback;
    }
  }, 2200);

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timer);
      const address = reverseGeocodeCoords(pos.coords.latitude, pos.coords.longitude) || fallback;
      unrecognizedCapturedLocation = address;
      if (locText) locText.textContent = address;
    },
    (err) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timer);
      unrecognizedCapturedLocation = fallback;
      if (locText) locText.textContent = fallback;
    },
    { timeout: 2200, maximumAge: 60000, enableHighAccuracy: false }
  );
}

function recordUnregisteredItemIncident(status, location, isBeacon = false, description = '', photo = '') {
  const effectiveLoc = location || unrecognizedCapturedLocation || 'רחוב הרצל 58, תל אביב';
  const effectiveDate = unrecognizedScanTimestamp || new Date().toISOString();
  const descInput = document.getElementById('unrecognizedDescriptionInput');
  const effectiveDesc = (description || descInput?.value || '').trim() || 'פריט לא מזוהה שנמצא בסריקה';
  const effectivePhoto = photo || unrecognizedCapturedPhoto || getSmartFallbackUnregisteredImage(effectiveDesc);
  const id = Math.floor(Math.random() * 900000) + 100000;

  const record = {
    id,
    scanDate: effectiveDate,
    location: effectiveLoc,
    status,
    description: effectiveDesc,
    photo: effectivePhoto
  };

  try {
    let items = [];
    const raw = localStorage.getItem('shuvi_unregistered_items');
    if (raw) items = JSON.parse(raw);
    items.unshift(record);
    localStorage.setItem('shuvi_unregistered_items', JSON.stringify(items));
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'shuvi_unregistered_items',
      newValue: JSON.stringify(items)
    }));
  } catch (e) {
    console.warn('LocalStorage error on unregistered items:', e);
  }

  const payload = {
    location: effectiveLoc,
    status,
    scanDate: effectiveDate,
    description: effectiveDesc,
    photo: effectivePhoto
  };

  if (isBeacon && navigator.sendBeacon) {
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    navigator.sendBeacon('/api/unregistered-items', blob);
  } else {
    API.post('/unregistered-items', payload).catch(e => console.warn('Sync unregistered item error:', e.message));
  }

  return record;
}

function handleUnrecognizedAbandonment(isUnload = false) {
  const modal = document.getElementById('scanErrorModal');
  if (modal && modal.classList.contains('active') && !hasResolvedUnrecognizedIncident) {
    hasResolvedUnrecognizedIncident = true;
    console.log('Unrecognized scan modal abandoned: auto-recording as "השארתי את הפריט היכן שמצאתי אותו"');
    const descInput = document.getElementById('unrecognizedDescriptionInput');
    const description = (descInput?.value || '').trim() || 'פריט לא מזוהה שנמצא בסריקה';
    const photo = unrecognizedCapturedPhoto || getSmartFallbackUnregisteredImage(description);
    recordUnregisteredItemIncident('השארתי את הפריט היכן שמצאתי אותו', unrecognizedCapturedLocation, isUnload, description, photo);
  }
}

function closeScanErrorModal() {
  document.getElementById('scanErrorModal')?.classList.remove('active');
}

// ========================================================
// 2. GAMIFICATION & KARMA REWARDS (+10 Points)
// ========================================================
function awardKarmaPoints({ schoolId = 1, classGrade = "ד'2" } = {}) {
  const user = AuthState.getUser();
  const isGuest = !user || user.role === 'anonymous' || user.role === 'Guest';
  const POINTS = 10;

  if (isGuest) {
    const current = parseInt(localStorage.getItem('shuvi_guest_karma') || '0', 10);
    const updated = current + POINTS;
    localStorage.setItem('shuvi_guest_karma', updated);
    window._shuviUpdateKarmaBadge?.();
    window.dispatchEvent(new CustomEvent('shuvi_karma_updated', { detail: { points: updated } }));
    return {
      isGuest: true,
      added: POINTS,
      total: updated,
      classGrade
    };
  } else {
    const current = parseInt(user.karma_points || user.points || '0', 10);
    const updated = current + POINTS;
    user.karma_points = updated;
    user.points = updated;
    AuthState.setUser(user);
    localStorage.setItem('shuvi_user', JSON.stringify(user));

    const effectiveClass = user.grade_class || user.class_grade || classGrade || "כיתה ד'2";
    let scores = {};
    try {
      scores = JSON.parse(localStorage.getItem('shuvi_class_scores') || '{}');
    } catch (e) {}
    scores[effectiveClass] = (scores[effectiveClass] || 0) + POINTS;
    localStorage.setItem('shuvi_class_scores', JSON.stringify(scores));

    window._shuviUpdateKarmaBadge?.();
    window.dispatchEvent(new CustomEvent('shuvi_karma_updated', { detail: { points: updated } }));

    return {
      isGuest: false,
      added: POINTS,
      total: updated,
      classGrade: effectiveClass
    };
  }
}

function showGamifiedRewardModal(reward) {
  const modal = document.getElementById('gamifiedRewardModal');
  const ctaText = document.getElementById('rewardCtaText');
  const totalVal = document.getElementById('rewardTotalScoreVal');
  if (!modal) return;

  if (totalVal) {
    totalVal.textContent = `${reward.total} נקודות`;
  }

  if (ctaText) {
    if (reward.isGuest) {
      ctaText.innerHTML = `הנקודות שלך נשמרות במכשיר. רוצה לתרום אותן לשכבה? <a href="/login.html" class="reward-login-link" style="color:#C0392B; font-weight:800; text-decoration:underline;">התחבר עכשיו ➔</a>`;
    } else {
      ctaText.innerHTML = `הנקודות שלך נתרמו בהצלחה ל<strong>${reward.classGrade}</strong>! תודה על שותפות בהשבה הביתה ❤️`;
    }
  }

  modal.classList.add('active');
  showToast('+10 נקודות קארמה נוספו לחשבונך! 🌟', 'success');
}

// Chat Inactivity Timer for Finder Timeout Edge-case
// Production requirement: 1 hour (3,600,000 milliseconds)
// Development/Testing requirement: 15 seconds (15,000 milliseconds)
const CHAT_INACTIVITY_TIMEOUT_MS = 15000; // 15 seconds for verification (Production: 3600000 = 1 hour)
let chatInactivityTimer = null;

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

  // Reset and start chat inactivity timer (1 hour in production, 15s in testing)
  if (chatInactivityTimer) {
    clearTimeout(chatInactivityTimer);
    chatInactivityTimer = null;
  }
  const timeoutBanner = document.getElementById('chatTimeoutStickyBanner');
  if (timeoutBanner) timeoutBanner.style.display = 'none';

  // Inactivity Condition: Start timer if no incoming message from item owner
  const hasOwnerReplied = messages.some(m => m.sender === 'owner');
  if (!hasOwnerReplied) {
    console.log(`[Chat Timeout] Starting timer (${CHAT_INACTIVITY_TIMEOUT_MS / 1000}s) waiting for owner reply...`);
    chatInactivityTimer = setTimeout(() => {
      const chatModal = document.getElementById('anonymousChatModal');
      if (chatModal && chatModal.classList.contains('active')) {
        const currentMsgs = JSON.parse(localStorage.getItem(storageKey) || '[]');
        if (!currentMsgs.some(m => m.sender === 'owner')) {
          if (timeoutBanner) {
            timeoutBanner.style.display = 'block';
            timeoutBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
          showToast('בשל חוסר תגובה מבעל הפריט למעלה משעה, נודה על השארת הפריט בעמדת השומר', 'info');
        }
      }
    }, CHAT_INACTIVITY_TIMEOUT_MS);
  }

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

  // FR-05: Persist anonymous chat message to backend (Zero PII)
  if (currentScannedItem.id) {
    API.post(`/items/${currentScannedItem.id}/chat`, { text, sender_role: 'finder' })
      .catch(err => console.warn('Anonymous chat backend sync notice:', err.message));
  }

  // Simulate realistic parent response after 25 seconds (giving the 15s timeout room to fire if waiting)
  setTimeout(() => {
    if (chatInactivityTimer) {
      clearTimeout(chatInactivityTimer);
      chatInactivityTimer = null;
    }
    const banner = document.getElementById('chatTimeoutStickyBanner');
    if (banner) banner.style.display = 'none';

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
  }, 25000);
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
        await API.post('/items/scan', {
          tracking_code: item.tracking_code,
          scanner_method: 'camera',
          scan_action: 'waiting',
          location_details: 'מזכירות בית הספר'
        }).catch(e => console.warn('Scan log fallback:', e.message));

        await API.patch(`/items/${item.id}/status`, { 
          status: 'Waiting for return',
          location_details: 'מזכירות בית הספר'
        }).catch(e => console.warn('Item status patch fallback:', e.message));

        modal?.classList.remove('active');
        loadHistory();

        // Award +10 Karma points and display gamified reward celebration
        const reward = awardKarmaPoints({ schoolId: item.school_id, classGrade: item.class_grade || "ד'2" });
        showGamifiedRewardModal(reward);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // 2. Mark as left at school guard
    document.getElementById('reportLeftWithGuardBtn')?.addEventListener('click', async () => {
      try {
        await API.post('/items/scan', {
          tracking_code: item.tracking_code,
          scanner_method: 'camera',
          scan_action: 'waiting',
          location_details: 'עמדת שומר בית הספר'
        }).catch(e => console.warn('Scan log fallback:', e.message));

        saveItemLocationRecord(item.id, item.tracking_code, 'עמדת שומר בית הספר', 'Waiting for return');

        await API.patch(`/items/${item.id}/status`, { 
          status: 'Waiting for return',
          location_details: 'עמדת שומר בית הספר'
        }).catch(e => console.warn('Item status patch fallback:', e.message));

        modal?.classList.remove('active');
        loadHistory();

        // Award +10 Karma points and display gamified reward celebration
        const reward = awardKarmaPoints({ schoolId: item.school_id, classGrade: item.class_grade || "ד'2" });
        showGamifiedRewardModal(reward);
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
      <div class="history-item clickable-history-card" data-code="${log.tag_id || log.tracking_code || ''}" role="button" tabindex="0" title="לחץ לצפייה בפרטי הפריט המלאים">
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

    // Attach click listener to history cards to open Item Full Details Modal
    container.querySelectorAll('.clickable-history-card').forEach(card => {
      card.addEventListener('click', async () => {
        const code = card.dataset.code;
        if (!code) return;
        try {
          showToast(`טוען פרטי פריט ${code}...`, 'info');
          const res = await API.get(`/items/code/${encodeURIComponent(code)}`);
          if (res.data) {
            openItemFullDetailsModal(res.data);
          }
        } catch (e) {
          console.warn('Could not load full item from code:', e);
        }
      });
    });
  } catch (err) {
    container.innerHTML = `<div style="color:red; text-align:center;">שגיאה בטעינת היסטוריה: ${err.message}</div>`;
  }
}

// ========================================================
// 3. ITEM FULL DETAILS MODAL (גלריה, היסטוריה וצ'אט)
// ========================================================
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
  document.getElementById('fullDetailsChildName').textContent = item.child_name || item.owner_name || 'תלמיד/ה';
  document.getElementById('fullDetailsCategory').textContent = item.category || 'כללי';
  document.getElementById('fullDetailsSchoolName').textContent = item.school_name || 'בית ספר יסודי אלון';

  const locRow = document.getElementById('fullDetailsLastLocationRow');
  const locVal = document.getElementById('fullDetailsLastLocationVal');
  const lastLoc = item.last_location || item.lastLocation || item.last_seen_address;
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

  // Chat button
  const chatBtn = document.getElementById('fullDetailsChatBtn');
  if (chatBtn) {
    chatBtn.onclick = () => {
      modal.classList.remove('active');
      openAnonymousChatModal(item, lastLoc);
    };
  }

  modal.classList.add('active');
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

// ========================================================
// UC-04 & UC-08: Institutional Batch Scan Mode + Offline Queue & Bulk Sync
// ========================================================
const OFFLINE_SCAN_QUEUE_KEY = 'shuvi_offline_scan_queue';
let simulatedInstitutionOffline = false;
let currentBatchSessionLog = [];

function getOfflineScanQueue() {
  try {
    const raw = JSON.parse(localStorage.getItem(OFFLINE_SCAN_QUEUE_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveOfflineScanQueue(queue) {
  try {
    localStorage.setItem(OFFLINE_SCAN_QUEUE_KEY, JSON.stringify(queue));
  } catch {}
}

function initSecretaryBatchScanMode() {
  const section = document.getElementById('secretaryBatchScanSection');
  if (!section) return;

  const user = AuthState.getUser();
  const role = String(user?.canonical_role || user?.role || '').toLowerCase();
  const isStaffOrAdmin = ['admin', 'administrator', 'staff', 'administrative'].includes(role);

  if (!isStaffOrAdmin) {
    section.style.display = 'none';
    return;
  }

  section.style.display = 'block';

  const input = document.getElementById('batchTagCodeInput');
  const locSelect = document.getElementById('batchLocationSelect');
  const addBtn = document.getElementById('addBatchScanBtn');
  const simBtn = document.getElementById('toggleSimulateOfflineBtn');
  const syncBtn = document.getElementById('manualBulkSyncBtn');

  function isEffectivelyOffline() {
    return simulatedInstitutionOffline || !navigator.onLine;
  }

  function refreshBatchUI() {
    const badge = document.getElementById('batchNetworkStatusBadge');
    const banner = document.getElementById('offlineQueueBanner');
    const bannerText = document.getElementById('offlineQueueBannerText');
    const listEl = document.getElementById('batchScanList');
    const offline = isEffectivelyOffline();
    const queue = getOfflineScanQueue();

    if (badge) {
      if (offline) {
        badge.textContent = '🔴 לא מקוון (Local Storage)';
        badge.style.background = '#FDEDEC';
        badge.style.color = '#C0392B';
        badge.style.borderColor = '#E6B0AA';
      } else {
        badge.textContent = '🟢 מחובר לענן';
        badge.style.background = '#E8F6F0';
        badge.style.color = '#1B5E3F';
        badge.style.borderColor = '#2E7D5B';
      }
    }

    if (simBtn) {
      simBtn.textContent = simulatedInstitutionOffline ? '📶 חדש חיבור Wi-Fi (סנכרן)' : '🧪 הדמיית נפילת Wi-Fi';
    }

    if (banner && bannerText) {
      if (queue.length > 0) {
        banner.style.display = 'flex';
        bannerText.textContent = `סריקות שמורות מקומית – ממתין לסנכרון (${queue.length} תגים בתור)`;
      } else {
        banner.style.display = 'none';
      }
    }

    if (listEl) {
      const filterTerm = (document.getElementById('batchFilterInput')?.value || '').trim().toLowerCase();
      const mergedAll = [
        ...queue.map(q => ({ ...q, synced: false })),
        ...currentBatchSessionLog
      ];
      const merged = filterTerm
        ? mergedAll.filter(entry =>
            String(entry.tag_id || '').toLowerCase().includes(filterTerm) ||
            String(entry.location || '').toLowerCase().includes(filterTerm) ||
            (entry.synced ? 'ממתין במזכירות' : 'שמור מקומית').includes(filterTerm)
          )
        : mergedAll;

      if (merged.length === 0) {
        listEl.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:0.65rem; background:#FAF5EE; border-radius:10px;">${filterTerm ? 'לא נמצאו פריטים תואמים לסינון' : 'טרם נסרקו פריטים בסשן הנוכחי — הקלד או סרוק קוד תגית ברצף'}</div>`;
      } else {
        listEl.innerHTML = merged.slice(0, 30).map(entry => {
          const timeStr = new Date(entry.timestamp).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          const badgeHtml = entry.synced
            ? `<span style="background:#E8F6F0; color:#1B5E3F; padding:2px 8px; border-radius:999px; font-weight:700; font-size:0.74rem;">✅ ממתין במזכירות (התראה נשלחה)</span>`
            : `<span style="background:#FFF3CD; color:#8C5919; padding:2px 8px; border-radius:999px; font-weight:700; font-size:0.74rem;">⏳ שמור מקומית – ממתין לסנכרון</span>`;
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap; background:#FAF5EE; border:1px solid #E6D7C3; border-radius:10px; padding:0.45rem 0.75rem;">
              <div>
                <strong style="font-family:monospace; color:#68442E;">${escapeHtml(entry.tag_id)}</strong>
                <span style="color:var(--text-muted); margin-right:0.45rem;">• ${escapeHtml(entry.location)} (${timeStr})</span>
              </div>
              ${badgeHtml}
            </div>
          `;
        }).join('');
      }
    }
  }

  async function processSingleBatchScan(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return;

    const location = locSelect?.value || 'מזכירות בית הספר';
    const timestamp = new Date().toISOString();

    if (isEffectivelyOffline()) {
      const queue = getOfflineScanQueue();
      queue.unshift({ tag_id: code, location, timestamp });
      saveOfflineScanQueue(queue);
      showToast(`📡 ${code} נשמר מקומית (Local Storage) — יסונכרן אוטומטית עם חזרת הרשת`, 'info');
      refreshBatchUI();
      return;
    }

    try {
      await API.post('/items/scan', {
        tracking_code: code,
        scanner_method: 'secretary_batch',
        scan_action: 'found',
        location_details: location
      });
      currentBatchSessionLog.unshift({ tag_id: code, location, timestamp, synced: true });
      showToast(`✅ ${code} נקלט במחסן האבדות — סטטוס עודכן ל"ממתין במזכירות" ונשלחה התראה להורה`, 'success');
      refreshBatchUI();
      await loadHistory();
    } catch (err) {
      // Network drop fallback during scan -> queue locally (UC-08)
      if (!navigator.onLine || String(err.message || '').toLowerCase().includes('fetch') || String(err.message || '').toLowerCase().includes('network')) {
        const queue = getOfflineScanQueue();
        queue.unshift({ tag_id: code, location, timestamp });
        saveOfflineScanQueue(queue);
        showToast(`📡 נפילת תקשורת זוהתה — ${code} נשמר מקומית ויסונכרן בהמשך`, 'info');
        refreshBatchUI();
      } else {
        // Unregistered tag -> record in unregistered_items gracefully
        showToast(`⚠️ התג ${code} לא נמצא במאגר — ניתן לתעד כפריט ללא תג`, 'error');
      }
    }
  }

  async function syncOfflineScanQueue() {
    if (isEffectivelyOffline()) {
      showToast('אין עדיין חיבור לרשת — לא ניתן לסנכרן כעת', 'error');
      return;
    }

    const queue = getOfflineScanQueue();
    if (queue.length === 0) {
      refreshBatchUI();
      return;
    }

    let syncedCount = 0;
    const remaining = [];

    for (const item of queue) {
      try {
        await API.post('/items/scan', {
          tracking_code: item.tag_id,
          scanner_method: 'offline_bulk_sync',
          scan_action: 'found',
          location_details: item.location
        });
        currentBatchSessionLog.unshift({ ...item, synced: true });
        syncedCount++;
      } catch (err) {
        if (!navigator.onLine) {
          remaining.push(item);
        } else {
          // Unknown tag during bulk sync -> gracefully log to unregistered_items
          try {
            await API.post('/unregistered-items', {
              location: item.location,
              status: 'השארתי את הפריט אצל מזכירות בית הספר',
              description: `תג לא מזוהה מסריקה מרוכזת (${item.tag_id})`,
              scanDate: item.timestamp
            });
            syncedCount++;
          } catch {
            remaining.push(item);
          }
        }
      }
    }

    saveOfflineScanQueue(remaining);
    if (syncedCount > 0) {
      showToast(`🔄 Bulk Sync הושלם! ${syncedCount} סריקות אופליין סונכרנו לענן ונשלחו התראות להורים`, 'success');
      await loadHistory();
    }
    refreshBatchUI();
  }

  addBtn?.addEventListener('click', () => {
    if (!input?.value.trim()) return;
    const val = input.value.trim();
    input.value = '';
    input.focus();
    processSingleBatchScan(val);
  });

  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addBtn?.click();
    }
  });

  simBtn?.addEventListener('click', async () => {
    simulatedInstitutionOffline = !simulatedInstitutionOffline;
    refreshBatchUI();
    if (simulatedInstitutionOffline) {
      showToast('🧪 מצב הדמיית נפילת Wi-Fi הופעל — סריקות יישמרו ב-Local Storage', 'info');
    } else {
      showToast('📶 חיבור ה-Wi-Fi חודש! מפעיל Bulk Sync אוטומטי...', 'success');
      await syncOfflineScanQueue();
    }
  });

  syncBtn?.addEventListener('click', syncOfflineScanQueue);
  document.getElementById('batchFilterInput')?.addEventListener('input', refreshBatchUI);

  window.addEventListener('offline', () => {
    refreshBatchUI();
    showToast('📡 זוהתה נפילת רשת — סריקות המזכירות יישמרו מקומית', 'info');
  });

  window.addEventListener('online', async () => {
    refreshBatchUI();
    if (!simulatedInstitutionOffline && getOfflineScanQueue().length > 0) {
      await syncOfflineScanQueue();
    }
  });

  refreshBatchUI();
  // Auto-sync any pending items left from an earlier offline session
  if (!isEffectivelyOffline() && getOfflineScanQueue().length > 0) {
    syncOfflineScanQueue();
  }
}

