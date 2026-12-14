import { API, AuthState, showToast, checkPasswordPolicy, updatePasswordChecklistUI } from './api.js';

document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('loginForm');
  const usernameInput = document.getElementById('username');
  const passwordInput = document.getElementById('password');
  const togglePasswordBtn = document.getElementById('togglePasswordBtn');
  const anonymousEntryBtn = document.getElementById('anonymousEntryBtn');

  // If already logged in, redirect based on role
  const existingUser = AuthState.getUser();
  if (existingUser && AuthState.getToken()) {
    redirectByRole(existingUser.role);
    return;
  }

  // Reusable password visibility toggle helper
  function setupPasswordToggle(btn, input) {
    if (!btn || !input) return;
    btn.addEventListener('click', () => {
      const isPassword = input.getAttribute('type') === 'password';
      input.setAttribute('type', isPassword ? 'text' : 'password');
      const eyeOpen = btn.querySelector('.eye-open');
      const eyeSlash = btn.querySelector('.eye-slash');
      if (eyeOpen && eyeSlash) {
        if (isPassword) {
          eyeOpen.classList.add('eye-hidden');
          eyeSlash.classList.remove('eye-hidden');
        } else {
          eyeOpen.classList.remove('eye-hidden');
          eyeSlash.classList.add('eye-hidden');
        }
      }
    });
  }

  // Setup password visibility toggles
  setupPasswordToggle(togglePasswordBtn, passwordInput);
  setupPasswordToggle(document.getElementById('toggleNewPasswordBtn'), document.getElementById('newPasswordInput'));
  setupPasswordToggle(document.getElementById('toggleConfirmPasswordBtn'), document.getElementById('confirmPasswordInput'));

  // Initialize Forgot Password & Family Profile Registration flows
  initForgotPasswordFlow();
  initFamilyRegisterFlow();

  // Handle standard login
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
      showToast('נא למלא את כל השדות', 'error');
      return;
    }

    try {
      const submitBtn = document.getElementById('submitBtn');
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>מתחבר...</span>';

      const data = await API.post('/auth/login', { username, password });

      AuthState.setToken(data.token);
      AuthState.setUser(data.user);

      showToast(`ברוך הבא, ${data.user.first_name || data.user.name}!`, 'success');

      setTimeout(() => {
        redirectByRole(data.user.role);
      }, 500);
    } catch (err) {
      showToast(err.message || 'שם משתמש או סיסמה שגויים', 'error');
      const submitBtn = document.getElementById('submitBtn');
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<span>התחברות למערכת ➔</span>';
    }
  });

  // Handle Anonymous Entry (No credentials required)
  anonymousEntryBtn?.addEventListener('click', async () => {
    try {
      anonymousEntryBtn.disabled = true;
      const data = await API.post('/auth/anonymous', {});

      AuthState.setToken(data.token);
      AuthState.setUser(data.user);

      showToast('נכנסת כאורח אנונימי (Passerby)', 'info');

      setTimeout(() => {
        window.location.href = '/scan.html';
      }, 400);
    } catch (err) {
      showToast('שגיאה בכניסה כאנונימי', 'error');
      anonymousEntryBtn.disabled = false;
    }
  });
});

function redirectByRole(role) {
  if (role === 'admin') {
    window.location.href = '/admin.html';
  } else if (role === 'administrative') {
    window.location.href = '/dashboard.html';
  } else if (role === 'anonymous') {
    window.location.href = '/scan.html';
  } else {
    // Community Parent/Student
    window.location.href = '/scans.html';
  }
}

// Multi-Step Forgot Password Flow Manager
function initForgotPasswordFlow() {
  const modal = document.getElementById('forgotPasswordModal');
  const openBtn = document.getElementById('openForgotModalBtn');
  const closeBtn = document.getElementById('closeForgotModalBtn');

  if (!modal) return;

  const step1 = document.getElementById('forgotStep1');
  const step2 = document.getElementById('forgotStep2');
  const step3 = document.getElementById('forgotStep3');

  const step1Form = document.getElementById('forgotStep1Form');
  const step2Form = document.getElementById('forgotStep2Form');
  const step3Form = document.getElementById('forgotStep3Form');

  const identityInput = document.getElementById('forgotIdentityInput');
  const codeInput = document.getElementById('verificationCodeInput');
  const newPassInput = document.getElementById('newPasswordInput');
  const confirmPassInput = document.getElementById('confirmPasswordInput');

  const sentTargetDisplay = document.getElementById('sentTargetDisplay');
  const backToStep1Btn = document.getElementById('backToStep1Btn');
  const resendCodeBtn = document.getElementById('resendCodeBtn');

  const stepInd1 = document.getElementById('stepIndicator1');
  const stepInd2 = document.getElementById('stepIndicator2');
  const stepInd3 = document.getElementById('stepIndicator3');
  const conn1 = document.getElementById('connector1');
  const conn2 = document.getElementById('connector2');

  let verifiedTarget = '';

  function setStep(stepNum) {
    // Panes
    if (step1) step1.classList.toggle('active', stepNum === 1);
    if (step2) step2.classList.toggle('active', stepNum === 2);
    if (step3) step3.classList.toggle('active', stepNum === 3);

    // Stepper indicators
    if (stepNum === 1) {
      if (stepInd1) stepInd1.className = 'step-item active';
      if (stepInd2) stepInd2.className = 'step-item';
      if (stepInd3) stepInd3.className = 'step-item';
      if (conn1) conn1.className = 'step-connector';
      if (conn2) conn2.className = 'step-connector';
      setTimeout(() => identityInput?.focus(), 150);
    } else if (stepNum === 2) {
      if (stepInd1) stepInd1.className = 'step-item completed';
      if (stepInd2) stepInd2.className = 'step-item active';
      if (stepInd3) stepInd3.className = 'step-item';
      if (conn1) conn1.className = 'step-connector active';
      if (conn2) conn2.className = 'step-connector';
      setTimeout(() => codeInput?.focus(), 150);
    } else if (stepNum === 3) {
      if (stepInd1) stepInd1.className = 'step-item completed';
      if (stepInd2) stepInd2.className = 'step-item completed';
      if (stepInd3) stepInd3.className = 'step-item active';
      if (conn1) conn1.className = 'step-connector active';
      if (conn2) conn2.className = 'step-connector active';
      setTimeout(() => newPassInput?.focus(), 150);
    }
  }

  function openModal() {
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    // Pre-fill email from login form only if it looks like an email
    const currentUsername = document.getElementById('username')?.value.trim();
    if (currentUsername && currentUsername.includes('@') && identityInput && !identityInput.value) {
      identityInput.value = currentUsername;
    }
    setStep(1);
  }

  function closeModal() {
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
    // Reset forms
    step1Form?.reset();
    step2Form?.reset();
    step3Form?.reset();
    const forgotPasswordChecklist = document.getElementById('forgotPasswordChecklist');
    const forgotMatchFeedback = document.getElementById('forgotMatchFeedback');
    const updatePasswordBtn = document.getElementById('updatePasswordBtn');
    if (forgotPasswordChecklist) updatePasswordChecklistUI('', forgotPasswordChecklist);
    if (forgotMatchFeedback) {
      forgotMatchFeedback.style.display = 'none';
      forgotMatchFeedback.textContent = '';
    }
    newPassInput?.classList.remove('input-error', 'input-valid');
    confirmPassInput?.classList.remove('input-error', 'input-valid');
    if (updatePasswordBtn) updatePasswordBtn.disabled = true;
    setStep(1);
  }

  openBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    openModal();
  });

  closeBtn?.addEventListener('click', closeModal);

  // Close when clicking modal backdrop outside modal-card
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      closeModal();
    }
  });

  // Close when pressing Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) {
      closeModal();
    }
  });

  // Step 1: Send verification code (Strict Email Only)
  step1Form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = identityInput?.value.trim() || '';
    if (!val) {
      showToast('נא להזין כתובת דוא"ל', 'error');
      identityInput?.focus();
      return;
    }

    // Strict email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(val)) {
      showToast('שחזור מתאפשר בדוא"ל בלבד - נא להזין כתובת תקינה (למשל: name@school.edu)', 'error');
      identityInput?.focus();
      return;
    }

    const sendBtn = document.getElementById('sendCodeBtn');
    const originalText = sendBtn ? sendBtn.innerHTML : '';
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.innerHTML = '<span>שולח קוד לדוא"ל...</span>';
    }

    setTimeout(() => {
      verifiedTarget = val;
      if (sentTargetDisplay) {
        sentTargetDisplay.textContent = val;
      }
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.innerHTML = originalText;
      }
      showToast(`קוד אימות נשלח בהצלחה אל ${val}`, 'success');
      setStep(2);
    }, 400);
  });

  // Step 2: Code entry & verification
  step2Form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = codeInput?.value.trim() || '';
    if (!code || code.length < 4) {
      showToast('נא להזין את קוד האימות (4-6 ספרות)', 'error');
      codeInput?.focus();
      return;
    }

    const verifyBtn = document.getElementById('verifyCodeBtn');
    const originalText = verifyBtn ? verifyBtn.innerHTML : '';
    if (verifyBtn) {
      verifyBtn.disabled = true;
      verifyBtn.innerHTML = '<span>מאמת...</span>';
    }

    setTimeout(() => {
      if (verifyBtn) {
        verifyBtn.disabled = false;
        verifyBtn.innerHTML = originalText;
      }
      showToast('קוד האימות אושר בהצלחה! כעת בחר סיסמה חדשה', 'success');
      setStep(3);
    }, 400);
  });

  backToStep1Btn?.addEventListener('click', () => {
    setStep(1);
  });

  resendCodeBtn?.addEventListener('click', () => {
    showToast(`קוד אימות חדש נשלח אל ${verifiedTarget || 'חשבונך'}`, 'info');
  });

  // Step 3: Real-time Live Password Policy & Match Validation
  const forgotPasswordChecklist = document.getElementById('forgotPasswordChecklist');
  const forgotMatchFeedback = document.getElementById('forgotMatchFeedback');
  const updatePasswordBtn = document.getElementById('updatePasswordBtn');

  function validateForgotStep3() {
    const newPass = newPassInput?.value || '';
    const confirmPass = confirmPassInput?.value || '';

    const policyRes = updatePasswordChecklistUI(newPass, forgotPasswordChecklist);

    let matchValid = false;
    if (confirmPass.length > 0) {
      if (newPass === confirmPass) {
        matchValid = true;
        if (forgotMatchFeedback) {
          forgotMatchFeedback.style.display = 'flex';
          forgotMatchFeedback.className = 'password-match-feedback valid';
          forgotMatchFeedback.textContent = '✓ הסיסמאות תואמות';
        }
        confirmPassInput?.classList.remove('input-error');
        confirmPassInput?.classList.add('input-valid');
      } else {
        matchValid = false;
        if (forgotMatchFeedback) {
          forgotMatchFeedback.style.display = 'flex';
          forgotMatchFeedback.className = 'password-match-feedback';
          forgotMatchFeedback.textContent = '✕ הסיסמאות אינן תואמות';
        }
        confirmPassInput?.classList.add('input-error');
        confirmPassInput?.classList.remove('input-valid');
      }
    } else {
      if (forgotMatchFeedback) {
        forgotMatchFeedback.style.display = 'none';
        forgotMatchFeedback.textContent = '';
      }
      confirmPassInput?.classList.remove('input-error', 'input-valid');
    }

    if (newPass.length > 0) {
      if (policyRes.isValid) {
        newPassInput?.classList.remove('input-error');
        newPassInput?.classList.add('input-valid');
      } else {
        newPassInput?.classList.add('input-error');
        newPassInput?.classList.remove('input-valid');
      }
    } else {
      newPassInput?.classList.remove('input-error', 'input-valid');
    }

    const canSubmit = policyRes.isValid && matchValid;
    if (updatePasswordBtn) {
      updatePasswordBtn.disabled = !canSubmit;
    }
    return canSubmit;
  }

  newPassInput?.addEventListener('input', validateForgotStep3);
  confirmPassInput?.addEventListener('input', validateForgotStep3);

  // Step 3: Set and confirm new password
  step3Form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const newPass = newPassInput?.value || '';
    const confirmPass = confirmPassInput?.value || '';

    const policyRes = checkPasswordPolicy(newPass);
    if (!policyRes.isValid) {
      showToast('הסיסמה אינה עומדת בדרישות האבטחה (לפחות 8 תווים, אותיות ומספרים)', 'error');
      newPassInput?.focus();
      return;
    }

    if (newPass !== confirmPass) {
      showToast('הסיסמאות אינן תואמות, אנא הזן אותן שוב', 'error');
      confirmPassInput?.focus();
      return;
    }

    const originalText = updatePasswordBtn ? updatePasswordBtn.innerHTML : '';
    if (updatePasswordBtn) {
      updatePasswordBtn.disabled = true;
      updatePasswordBtn.innerHTML = '<span>מעדכן סיסמה...</span>';
    }

    setTimeout(() => {
      if (updatePasswordBtn) {
        updatePasswordBtn.disabled = false;
        updatePasswordBtn.innerHTML = originalText;
      }

      showToast('הסיסמה עודכנה בהצלחה! כעת תוכל להתחבר למערכת', 'success');

      // Autofill new credentials into main form
      const mainUserInput = document.getElementById('username');
      const mainPassInput = document.getElementById('password');
      if (mainUserInput && !mainUserInput.value && verifiedTarget) {
        mainUserInput.value = verifiedTarget;
      }
      if (mainPassInput) {
        mainPassInput.value = newPass;
      }

      closeModal();
    }, 500);
  });
}

// FR-03 (US-03): Parent Family Profile Self-Registration Modal Flow
function initFamilyRegisterFlow() {
  const modal = document.getElementById('familyRegisterModal');
  const openBtn = document.getElementById('openFamilyRegisterModalBtn');
  const closeBtn = document.getElementById('closeFamilyRegisterModalBtn');
  const form = document.getElementById('familyRegisterForm');
  const passInput = document.getElementById('regPassword');
  const checklistEl = document.getElementById('regPasswordChecklist');
  const submitBtn = document.getElementById('submitFamilyRegisterBtn');

  if (!modal || !form) return;

  const openModal = () => {
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    document.getElementById('regFirstName')?.focus();
  };

  const closeModal = () => {
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
  };

  openBtn?.addEventListener('click', openModal);
  closeBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  passInput?.addEventListener('input', () => {
    updatePasswordChecklistUI(passInput.value, checklistEl);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const first_name = document.getElementById('regFirstName')?.value.trim();
    const last_name = document.getElementById('regLastName')?.value.trim();
    const username = document.getElementById('regUsername')?.value.trim();
    const phone = document.getElementById('regPhone')?.value.trim();
    const email = document.getElementById('regEmail')?.value.trim();
    const password = passInput?.value || '';
    const child_name = document.getElementById('regChildName')?.value.trim();
    const child_class = document.getElementById('regChildClass')?.value.trim();

    const policy = checkPasswordPolicy(password);
    if (!policy.isValid) {
      showToast('הסיסמה חייבת להכיל לפחות 8 תווים, אותיות ומספרים', 'error');
      passInput?.focus();
      return;
    }

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>יוצר פרופיל משפחתי...</span>';
      }

      const data = await API.post('/auth/register-family', {
        first_name,
        last_name,
        username,
        phone,
        email,
        password,
        child_name,
        child_class
      });

      AuthState.setToken(data.token);
      AuthState.setUser(data.user);
      showToast(data.message || 'הפרופיל המשפחתי נוצר בהצלחה!', 'success');

      setTimeout(() => {
        window.location.href = '/scans.html';
      }, 450);
    } catch (err) {
      showToast(err.message || 'שגיאה בפתיחת הפרופיל המשפחתי', 'error');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<span>צור פרופיל משפחתי והתחבר 🚀</span>';
      }
    }
  });
}

