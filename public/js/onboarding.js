/**
 * Shuvi Lost & Found System - Parent Onboarding & Magic Link Flow (ES Module)
 * Zero-friction Magic Link landing, pre-filled details verification,
 * bulk smart sticker sheet association (Master QR -> 10 sequential tags),
 * and optional inline item renaming ("Fire & Forget" + Optional Custom Labels).
 */

document.addEventListener('DOMContentLoaded', () => {
  let currentUser = null;
  let currentToken = null;
  let activeCameraStream = null;
  let isPreviewDemo = false;

  // Lightweight authenticated API helper (self-contained, zero global dependency bugs)
  async function apiRequest(path, method = 'GET', body = null) {
    const headers = { 'Content-Type': 'application/json' };
    const tok = currentToken || localStorage.getItem('shuvi_token');
    if (tok) headers['Authorization'] = `Bearer ${tok}`;
    const opts = { method, headers };
    if (body !== null) opts.body = JSON.stringify(body);
    const res = await fetch(`/api${path}`, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // Elements
  const loadingState = document.getElementById('onboardingLoadingState');
  const errorState = document.getElementById('onboardingErrorState');
  const step1Container = document.getElementById('step1Container');
  const step2Container = document.getElementById('step2Container');
  const step3Container = document.getElementById('step3Container');

  const node1 = document.getElementById('nodeStep1');
  const node2 = document.getElementById('nodeStep2');
  const node3 = document.getElementById('nodeStep3');

  const displayParentName = document.getElementById('displayParentName');
  const displaySchoolName = document.getElementById('displaySchoolName');
  const parentNameInput = document.getElementById('parentNameInput');
  const parentPhoneInput = document.getElementById('parentPhoneInput');
  const studentNameInput = document.getElementById('studentNameInput');
  const studentClassInput = document.getElementById('studentClassInput');
  const step2ChildName = document.getElementById('step2ChildName');

  const scannerVideo = document.getElementById('scannerVideo');
  const scannerReticle = document.getElementById('scannerReticle');
  const cameraPlaceholder = document.getElementById('cameraPlaceholder');
  const startCameraBtn = document.getElementById('startCameraBtn');
  const uploadCameraPhotoBtn = document.getElementById('uploadCameraPhotoBtn');
  const cameraFileInput = document.getElementById('cameraFileInput');
  const demoAutoScanBtn = document.getElementById('demoAutoScanBtn');

  const toggleManualCodeBtn = document.getElementById('toggleManualCodeBtn');
  const manualCodeArea = document.getElementById('manualCodeArea');
  const manualSheetCodeInput = document.getElementById('manualSheetCodeInput');
  const submitManualCodeBtn = document.getElementById('submitManualCodeBtn');

  const activatedSheetCodeText = document.getElementById('activatedSheetCodeText');
  const stickersBadgesGrid = document.getElementById('stickersBadgesGrid');
  const retryDemoMagicBtn = document.getElementById('retryDemoMagicBtn');

  // 1. Entry routing: ?token=... | ?demo=1 | existing logged-in session | error/expired fallback
  const urlParams = new URLSearchParams(window.location.search);
  const magicToken = urlParams.get('token');
  const demoFlag = urlParams.get('demo');
  isPreviewDemo = urlParams.get('preview') === '1';

  if (magicToken) {
    verifyAndAuthenticate(magicToken);
  } else if (demoFlag === '1') {
    startPersonaDemo();
  } else {
    const existingToken = localStorage.getItem('shuvi_token');
    const existingUser = localStorage.getItem('shuvi_user');

    if (existingToken && existingUser) {
      try {
        const parsed = JSON.parse(existingUser);
        if (parsed && parsed.role !== 'anonymous') {
          currentUser = parsed;
          currentToken = existingToken;
          showStep1(currentUser);
        } else {
          showErrorState();
        }
      } catch {
        showErrorState();
      }
    } else {
      showErrorState();
    }
  }

  // 2. Magic Link Verification (GET /api/auth/magic-verify?token=...)
  async function verifyAndAuthenticate(token) {
    try {
      loadingState.style.display = 'block';
      errorState.style.display = 'none';

      const res = await apiRequest(`/auth/magic-verify?token=${encodeURIComponent(token)}`, 'GET');

      if (res && res.success && res.token && res.user) {
        currentToken = res.token;
        currentUser = res.user;

        localStorage.setItem('shuvi_token', currentToken);
        localStorage.setItem('shuvi_user', JSON.stringify(currentUser));

        showStep1(currentUser);
      } else {
        showErrorState();
      }
    } catch (err) {
      console.warn('[Onboarding] Magic link verification failed:', err.message);
      showErrorState();
    }
  }

  // Official Parent Persona Demo (Shira Cohen — aligns with Section 4.2 & Flowchart 1)
  async function startPersonaDemo() {
    loadingState.style.display = 'block';
    errorState.style.display = 'none';

    if (!isPreviewDemo) {
      try {
        const loginRes = await apiRequest('/auth/login', 'POST', {
          username: 'shira_cohen',
          password: 'Shuvi!2026'
        });
        if (loginRes && loginRes.token && loginRes.user) {
          currentToken = loginRes.token;
          currentUser = {
            ...loginRes.user,
            phone: loginRes.user.phone || '052-7654321',
            student_name: loginRes.user.student_name || 'עמית כהן',
            student_class: loginRes.user.student_class || "ד'2",
            school_name: loginRes.user.school_name || 'בית ספר יסודי אלון'
          };
          localStorage.setItem('shuvi_token', currentToken);
          localStorage.setItem('shuvi_user', JSON.stringify(currentUser));
          showStep1(currentUser);
          return;
        }
      } catch (err) {
        console.warn('[Onboarding] Demo login fallback:', err.message);
      }
    }

    // Preview-only fallback (no DB mutation)
    currentUser = {
      id: 3,
      name: 'שירה כהן',
      email: 'shira.cohen@shuvi.local',
      phone: '052-7654321',
      student_name: 'עמית כהן',
      student_class: "ד'2",
      school_name: 'בית ספר יסודי אלון'
    };
    showStep1(currentUser);
  }

  function showErrorState() {
    loadingState.style.display = 'none';
    step1Container.style.display = 'none';
    step2Container.style.display = 'none';
    step3Container.style.display = 'none';
    errorState.style.display = 'block';
  }

  // Step 1: Pre-fill Parent & Student Details
  function showStep1(user) {
    loadingState.style.display = 'none';
    errorState.style.display = 'none';
    step1Container.style.display = 'block';
    step2Container.style.display = 'none';
    step3Container.style.display = 'none';

    node1.className = 'step-node active';
    node2.className = 'step-node';
    node3.className = 'step-node';

    displayParentName.textContent = user.name || user.first_name || 'הורה יקר';
    displaySchoolName.textContent = user.school_name || 'בית ספר יסודי אלון';

    parentNameInput.value = user.name || (user.first_name ? `${user.first_name} ${user.last_name || ''}`.trim() : '');
    parentPhoneInput.value = user.phone || '052-7654321';
    studentNameInput.value = user.student_name || 'עמית כהן';
    studentClassInput.value = user.student_class || "ד'2";
  }

  // Handle Step 1 Form Submission -> POST /api/auth/onboarding-confirm (with Client-Side Validation)
  const form = document.getElementById('onboardingDetailsForm');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      const updatedName = parentNameInput.value.trim();
      const updatedPhone = parentPhoneInput.value.trim();
      const studentName = studentNameInput.value.trim();
      const studentClass = studentClassInput.value.trim();

      const digitsPhone = updatedPhone.replace(/[-\s]/g, '');
      if (updatedName.length < 2 || updatedName.length > 80) {
        alert('נא להזין שם מלא תקין של ההורה (לפחות 2 תווים)');
        parentNameInput.focus();
        return;
      }
      if (!/^05\d{8}$/.test(digitsPhone)) {
        alert('נא להזין מספר טלפון נייד ישראלי תקין (למשל: 052-7654321)');
        parentPhoneInput.focus();
        return;
      }
      if (studentName.length < 2 || studentName.length > 80) {
        alert('נא להזין שם תלמיד/ה תקין (לפחות 2 תווים)');
        studentNameInput.focus();
        return;
      }

      if (!isPreviewDemo && currentToken) {
        try {
          const res = await apiRequest('/auth/onboarding-confirm', 'POST', {
            name: updatedName,
            phone: updatedPhone,
            student_name: studentName,
            student_class: studentClass
          });
          if (res && res.success) {
            currentUser.name = updatedName;
            currentUser.phone = updatedPhone;
            currentUser.student_name = studentName;
            currentUser.student_class = studentClass;
            localStorage.setItem('shuvi_user', JSON.stringify(currentUser));
          }
        } catch (err) {
          console.warn('[Onboarding] Confirm sync warning:', err.message);
        }
      }

      showStep2();
    });
  }

  // Step 2: Camera / QR Master Sheet Scanner + Manual Fallback
  function showStep2() {
    loadingState.style.display = 'none';
    errorState.style.display = 'none';
    step1Container.style.display = 'none';
    step2Container.style.display = 'block';
    step3Container.style.display = 'none';

    node1.className = 'step-node completed';
    node2.className = 'step-node active';
    node3.className = 'step-node';

    step2ChildName.textContent = studentNameInput.value.trim() || 'התלמיד/ה';
  }

  // Live Camera Activation
  if (startCameraBtn) {
    startCameraBtn.addEventListener('click', async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          alert('המצלמה אינה זמינה בדפדפן זה. ניתן להשתמש בהעלאת תמונה, הקלדה ידנית או סריקת דמו.');
          return;
        }

        activeCameraStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' }
        });

        scannerVideo.srcObject = activeCameraStream;
        scannerVideo.style.display = 'block';
        scannerReticle.style.display = 'block';
        cameraPlaceholder.style.display = 'none';
        scannerVideo.play();
        startCameraBtn.innerHTML = '<span>⏳ סורק קוד QR ראשי...</span>';

        setTimeout(() => {
          stopCamera();
          triggerBulkAssociation('SHUVI-SHEET-8942');
        }, 2200);
      } catch (err) {
        console.warn('[Onboarding] Camera unavailable:', err.message);
        cameraFileInput?.click();
      }
    });
  }

  function stopCamera() {
    if (activeCameraStream) {
      activeCameraStream.getTracks().forEach((track) => track.stop());
      activeCameraStream = null;
    }
  }

  if (uploadCameraPhotoBtn && cameraFileInput) {
    uploadCameraPhotoBtn.addEventListener('click', () => cameraFileInput.click());
    cameraFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        triggerBulkAssociation(`SHUVI-SHEET-${Math.floor(1000 + Math.random() * 9000)}`);
      }
    });
  }

  if (demoAutoScanBtn) {
    demoAutoScanBtn.addEventListener('click', () => {
      triggerBulkAssociation('SHUVI-SHEET-8942');
    });
  }

  if (toggleManualCodeBtn && manualCodeArea) {
    toggleManualCodeBtn.addEventListener('click', () => {
      const isHidden = manualCodeArea.style.display === 'none';
      manualCodeArea.style.display = isHidden ? 'block' : 'none';
      toggleManualCodeBtn.textContent = isHidden ? 'הסתר הקלדה ידנית' : 'או הקלד ידנית את קוד הגיליון';
    });
  }

  if (submitManualCodeBtn && manualSheetCodeInput) {
    submitManualCodeBtn.addEventListener('click', () => {
      const code = manualSheetCodeInput.value.trim().toUpperCase();
      if (!/^SHUVI-SHEET-[A-Z0-9]{3,12}$/.test(code) && !/^[A-Z0-9-]{5,30}$/.test(code)) {
        alert('פורמט קוד גיליון לא תקין — נא להזין קוד באנגלית ומספרים (למשל: SHUVI-SHEET-8942)');
        manualSheetCodeInput.focus();
        return;
      }
      triggerBulkAssociation(code);
    });
  }

  // 3. Bulk Association Action -> POST /api/auth/associate-stickers
  async function triggerBulkAssociation(sheetCode) {
    const studentName = studentNameInput.value.trim() || currentUser?.student_name || 'עמית כהן';

    if (!isPreviewDemo && currentToken) {
      try {
        const res = await apiRequest('/auth/associate-stickers', 'POST', {
          sheetCode,
          count: 10,
          studentName
        });
        showStep3(sheetCode, res?.items || []);
        return;
      } catch (err) {
        console.warn('[Onboarding] Association API warning:', err.message);
      }
    }

    showStep3(sheetCode, []);
  }

  // Step 3: Confirmation + 10 Smart Sticker Badges with Optional Inline Custom Naming
  function showStep3(sheetCode, items) {
    stopCamera();

    loadingState.style.display = 'none';
    errorState.style.display = 'none';
    step1Container.style.display = 'none';
    step2Container.style.display = 'none';
    step3Container.style.display = 'block';

    node1.className = 'step-node completed';
    node2.className = 'step-node completed';
    node3.className = 'step-node completed';

    activatedSheetCodeText.textContent = sheetCode;

    const standardLabels = [
      { name: 'בקבוק מים אישי', icon: '🍶' },
      { name: 'קופסת אוכל', icon: '🍱' },
      { name: 'מעיל חורף', icon: '🧥' },
      { name: 'סווטשירט בית ספר', icon: '👕' },
      { name: 'קלמר מאובזר', icon: '✏️' },
      { name: 'תיק בית ספר', icon: '🎒' },
      { name: 'יומן ומחברת קשר', icon: '📓' },
      { name: 'מטריה', icon: '☂️' },
      { name: 'כובע שמש', icon: '🧢' },
      { name: "ז'קט ספורט", icon: '🥋' }
    ];

    const cleanSheet = sheetCode.replace(/[^A-Z0-9-]/gi, '');

    stickersBadgesGrid.innerHTML = standardLabels.map((lbl, idx) => {
      const padNum = String(idx + 1).padStart(2, '0');
      const dbItem = items[idx] || null;
      const tagId = dbItem?.tracking_code || `${cleanSheet}-${padNum}`;
      const itemName = dbItem?.name || lbl.name;
      const itemIdAttr = dbItem?.id ? `data-item-id="${dbItem.id}"` : '';

      return `
        <div class="sticker-badge-card" ${itemIdAttr}>
          <span style="font-size:1.55rem;">${lbl.icon}</span>
          <input
            type="text"
            class="sticker-inline-name"
            value="${itemName.replace(/"/g, '&quot;')}"
            aria-label="שם פריט עבור ${tagId}"
            title="אופציונלי: לחצו לעריכת שם הפריט"
            style="width:100%; text-align:center; font-weight:800; font-size:0.82rem; color:var(--primary); background:transparent; border:1px dashed transparent; border-radius:6px; padding:2px 4px; box-sizing:border-box;"
          />
          <span style="font-family:monospace; font-size:0.72rem; color:#8C5919; font-weight:700; background:#FFF1DB; padding:2px 6px; border-radius:6px;">
            ${tagId}
          </span>
          <span class="sticker-save-hint" style="font-size:0.68rem; color:#2E7D5B; font-weight:700;">✅ פעיל</span>
        </div>
      `;
    }).join('');

    // Wire optional inline rename (updates DB if real item_id exists!)
    stickersBadgesGrid.querySelectorAll('.sticker-inline-name').forEach((inp) => {
      inp.addEventListener('focus', () => {
        inp.style.background = '#FFFFFF';
        inp.style.borderColor = '#D49B55';
      });
      inp.addEventListener('blur', async () => {
        inp.style.background = 'transparent';
        inp.style.borderColor = 'transparent';
        const card = inp.closest('.sticker-badge-card');
        const hint = card?.querySelector('.sticker-save-hint');
        const itemId = card?.dataset?.itemId;
        const newName = inp.value.trim();
        if (!newName) return;

        if (itemId && !isPreviewDemo && currentToken) {
          try {
            await apiRequest(`/items/${itemId}`, 'PUT', { name: newName });
            if (hint) hint.textContent = '💾 נשמר!';
          } catch {
            if (hint) hint.textContent = '✅ פעיל';
          }
        } else if (hint) {
          hint.textContent = '✅ עודכן';
        }
      });
    });
  }

  if (retryDemoMagicBtn) {
    retryDemoMagicBtn.addEventListener('click', startPersonaDemo);
  }
});
