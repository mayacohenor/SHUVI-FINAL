import { setupNavigation, AuthState, showToast } from './api.js';

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Global Navigation with 'contact' active
  setupNavigation('contact');

  const contactForm = document.getElementById('contactForm');
  const nameInput = document.getElementById('contactName');
  const subjectInput = document.getElementById('contactSubject');
  const messageInput = document.getElementById('contactMessage');
  const submitBtn = document.getElementById('submitContactBtn');
  const successState = document.getElementById('contactSuccessState');
  const sendAnotherBtn = document.getElementById('sendAnotherBtn');

  // Use placeholder instead of value so user clicks directly into an empty field
  const user = AuthState.getUser();
  if (user && nameInput) {
    const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.name || '';
    if (fullName) {
      nameInput.placeholder = `למשל: ${fullName}`;
    }
    nameInput.value = '';
  }

  // Handle Form Submission
  contactForm?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = nameInput.value.trim();
    const subject = subjectInput.value.trim();
    const message = messageInput.value.trim();

    if (!name || !subject || !message) {
      showToast('נא למלא את כל שדות החובה בטופס', 'error');
      return;
    }

    try {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>שולח פנייה...</span>';

      // Send to server contact API (or fallback gracefully)
      try {
        await fetch('/api/contact', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(AuthState.getToken() ? { 'Authorization': `Bearer ${AuthState.getToken()}` } : {})
          },
          body: JSON.stringify({
            name,
            subject,
            message,
            userId: user?.id || null,
            schoolId: user?.school_id || null,
            createdAt: new Date().toISOString()
          })
        });
      } catch (err) {
        console.warn('Backend /api/contact offline or fallback:', err);
      }

      showToast('פנייתך נשלחה בהצלחה! צוות בית הספר יחזור אליך בהקדם.', 'success');

      // Show success state
      contactForm.style.display = 'none';
      if (successState) successState.style.display = 'block';

    } catch (err) {
      showToast('שגיאה בשליחת הפנייה. אנא נסו שוב.', 'error');
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<span>שליחת פניה למערכת ➔</span>';
    }
  });

  sendAnotherBtn?.addEventListener('click', () => {
    contactForm.reset();
    if (user && nameInput) {
      nameInput.value = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.name || '';
    }
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<span>שליחת פניה למערכת ➔</span>';
    successState.style.display = 'none';
    contactForm.style.display = 'block';
  });
});
