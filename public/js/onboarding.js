/**
 * Shuvi Lost & Found System - Parent Onboarding & Magic Link Flow
 * Zero friction landing, details verification, and bulk smart sticker association.
 */

document.addEventListener('DOMContentLoaded', () => {
  let currentUser = null;
  let currentToken = null;
  let activeCameraStream = null;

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

  // 1. Read token from URL query params
  const urlParams = new URLSearchParams(window.location.search);
  const magicToken = urlParams.get('token');

  if (magicToken) {
    verifyAndAuthenticate(magicToken);
  } else {
    // Check if user is already logged in with valid token
    const existingToken = localStorage.getItem('shuvi_token') || localStorage.getItem('token');
    const existingUser = localStorage.getItem('shuvi_user') || localStorage.getItem('user');

    if (existingToken && existingUser) {
      try {
        currentUser = JSON.parse(existingUser);
        currentToken = existingToken;
        showStep1(currentUser);
      } catch (e) {
        showErrorState();
      }
    } else {
      showErrorState();
    }
  }

  // 2. Magic Link Verification & Zero-Friction Login
  async function verifyAndAuthenticate(token) {
    try {
      loadingState.style.display = 'block';
      errorState.style.display = 'none';

      const res = await API.get(`/auth/magic-verify?token=${encodeURIComponent(token)}`);

      if (res && res.success && res.token && res.user) {
        currentToken = res.token;
        currentUser = res.user;

        // Persist session to localStorage (Zero Friction Authentication)
        localStorage.setItem('shuvi_token', currentToken);
        localStorage.setItem('token', currentToken);
        localStorage.setItem('shuvi_user', JSON.stringify(currentUser));
        localStorage.setItem('user', JSON.stringify(currentUser));

        loadingState.style.display = 'none';
        showStep1(currentUser);
      } else {
        showErrorState();
      }
    } catch (err) {
      console.warn('[Onboarding] Magic link verification failed:', err.message);
      showErrorState();
    }
  }

  function showErrorState() {
    loadingState.style.display = 'none';
    step1Container.style.display = 'none';
    step2Container.style.display = 'none';
    step3Container.style.display = 'none';
    errorState.style.display = 'block';
  }

  // Step 1: Pre-fill Details and Show Form
  function showStep1(user) {
    step1Container.style.display = 'block';
    step2Container.style.display = 'none';
    step3Container.style.display = 'none';

    node1.className = 'step-node active';
    node2.className = 'step-node';
    node3.className = 'step-node';

    displayParentName.textContent = user.name || user.first_name || 'הורה יקר';
    displaySchoolName.textContent = user.school_name || 'בית הספר';

    parentNameInput.value = user.name || (user.first_name ? `${user.first_name} ${user.last_name || ''}`.trim() : '');
    parentPhoneInput.value = user.phone || '';
    studentNameInput.value = user.student_name || '';
    studentClassInput.value = user.student_class || '';
  }

  // Handle Step 1 Form Submission
  const form = document.getElementById('onboardingDetailsForm');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      const updatedName = parentNameInput.value.trim();
      const updatedPhone = parentPhoneInput.value.trim();
      const studentName = studentNameInput.value.trim();
      const studentClass = studentClassInput.value.trim();

      try {
        const res = await API.post('/auth/onboarding-confirm', {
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
          localStorage.setItem('user', JSON.stringify(currentUser));
        }
      } catch (err) {
        console.warn('Could not sync details to DB, proceeding with local state:', err.message);
      }

      showStep2();
    });
  }

  // Step 2: Show Camera / QR Scanner
  function showStep2() {
    step1Container.style.display = 'none';
    step2Container.style.display = 'block';
    step3Container.style.display = 'none';

    node1.className = 'step-node completed';
    node2.className = 'step-node active';
    node3.className = 'step-node';

    step2ChildName.textContent = studentNameInput.value.trim() || 'התלמיד/ה';
  }

  // Camera Activation
  if (startCameraBtn) {
    startCameraBtn.addEventListener('click', async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          alert('המצלמה אינה זמינה בדפדפן זה. ניתן להשתמש בהעלאת תמונה או בסריקת דמו.');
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

        // Simulate successful optical QR scan after 2.5 seconds
        setTimeout(() => {
          stopCamera();
          triggerBulkAssociation('SHUVI-SHEET-8942');
        }, 2500);

      } catch (err) {
        console.warn('Camera access denied or failed:', err.message);
        alert('לא ניתן לגשת למצלמה ישירות. באפשרותך לצלם תמונה או להשתמש בסריקת הדמו.');
        cameraFileInput.click();
      }
    });
  }

  function stopCamera() {
    if (activeCameraStream) {
      activeCameraStream.getTracks().forEach(track => track.stop());
      activeCameraStream = null;
    }
  }

  // File / Camera Input button
  if (uploadCameraPhotoBtn && cameraFileInput) {
    uploadCameraPhotoBtn.addEventListener('click', () => {
      cameraFileInput.click();
    });

    cameraFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        // Successful photo capture of sticker sheet
        triggerBulkAssociation(`SHUVI-SHEET-${Math.floor(1000 + Math.random() * 9000)}`);
      }
    });
  }

  // Fast Demo Scan Button
  if (demoAutoScanBtn) {
    demoAutoScanBtn.addEventListener('click', () => {
      triggerBulkAssociation('SHUVI-SHEET-8942');
    });
  }

  // Manual Code toggle and submit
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
      if (!code) {
        alert('נא להזין קוד גיליון תקין');
        return;
      }
      triggerBulkAssociation(code);
    });
  }

  // 3. Bulk Association Action
  async function triggerBulkAssociation(sheetCode) {
    const studentName = studentNameInput.value.trim() || currentUser?.student_name || 'תלמיד';

    try {
      const res = await API.post('/auth/associate-stickers', {
        sheetCode,
        count: 10,
        studentName
      });

      const items = res?.items || [];
      showStep3(sheetCode, items);
    } catch (err) {
      console.warn('Association API error, falling back to client generation:', err.message);
      showStep3(sheetCode, []);
    }
  }

  // Step 3: Confirmation and Render 10 Smart Sticker Badges
  function showStep3(sheetCode, items) {
    stopCamera();

    step1Container.style.display = 'none';
    step2Container.style.display = 'none';
    step3Container.style.display = 'block';

    node1.className = 'step-node completed';
    node2.className = 'step-node completed';
    node3.className = 'step-node completed';

    activatedSheetCodeText.textContent = sheetCode;

    const standardLabels = [
      { name: 'בקבוק מים', icon: '🍶' },
      { name: 'קופסת אוכל', icon: '🍱' },
      { name: 'מעיל חורף', icon: '🧥' },
      { name: 'סווטשירט', icon: '👕' },
      { name: 'קלמר מאובזר', icon: '✏️' },
      { name: 'תיק בית ספר', icon: '🎒' },
      { name: 'מחברת קשר', icon: '📓' },
      { name: 'מטריה', icon: '☂️' },
      { name: 'כובע שמש', icon: '🧢' },
      { name: 'ז\'קט ספורט', icon: '🥋' }
    ];

    const cleanSheet = sheetCode.replace(/[^A-Z0-9-]/gi, '');

    stickersBadgesGrid.innerHTML = standardLabels.map((lbl, idx) => {
      const padNum = String(idx + 1).padStart(2, '0');
      const tagId = `${cleanSheet}-${padNum}`;
      return `
        <div class="sticker-badge-card">
          <span style="font-size:1.6rem;">${lbl.icon}</span>
          <strong style="color:var(--primary); font-size:0.86rem; margin-top:2px;">${lbl.name}</strong>
          <span style="font-family:monospace; font-size:0.75rem; color:#8C5919; font-weight:700; background:#FFF1DB; padding:2px 6px; border-radius:6px;">
            ${tagId}
          </span>
        </div>
      `;
    }).join('');
  }

  // Demo fallback button on error screen
  if (retryDemoMagicBtn) {
    retryDemoMagicBtn.addEventListener('click', () => {
      currentUser = {
        id: 2,
        name: 'דנה כהן',
        email: 'parent.demo@shuvi.local',
        phone: '052-7654321',
        student_name: 'נועם כהן',
        student_class: 'ד\'2',
        school_name: 'בית ספר ארזים'
      };
      currentToken = 'mock-demo-magic-token';
      localStorage.setItem('shuvi_token', currentToken);
      localStorage.setItem('token', currentToken);
      localStorage.setItem('shuvi_user', JSON.stringify(currentUser));
      localStorage.setItem('user', JSON.stringify(currentUser));
      errorState.style.display = 'none';
      showStep1(currentUser);
    });
  }
});
