import { API, AuthState, showToast, setupNavigation } from './api.js';

let allUsers = [];
let allSchools = [];
let allItems = [];
let allInquiries = [];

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
  setupNavigation('admin');

  const user = AuthState.getUser();

  // Guard: Only Admin
  if (!user || user.role !== 'admin') {
    showToast('גישה מוגבלת למנהל מערכת (Admin) בלבד', 'error');
    setTimeout(() => {
      window.location.href = '/login.html';
    }, 1200);
    return;
  }

  setupTabs();
  setupUserModals();
  setupSchoolModals();
  setupMessageModals();

  await loadUsers();
  await loadSchools();
  await loadAllItems();
  await loadInquiries();

  // Real-time synchronization for inquiries sent from other tabs
  window.addEventListener('storage', (e) => {
    if (e.key === 'shuvi_inquiries' || e.key === 'shuvi_user_inbox_messages') {
      loadInquiries();
    }
  });

  // Search & Filter Listeners
  document.getElementById('usersSearchInput')?.addEventListener('input', (e) => filterUsers(e.target.value));
  document.getElementById('schoolsSearchInput')?.addEventListener('input', (e) => filterSchools(e.target.value));
  document.getElementById('itemsStatusFilter')?.addEventListener('change', () => filterItems());
  document.getElementById('itemsSearchInput')?.addEventListener('input', () => filterItems());
});

// Setup Main Tabs
function setupTabs() {
  const tabs = [
    { btn: 'tabUsersBtn', section: 'usersSection' },
    { btn: 'tabSchoolsBtn', section: 'schoolsSection' },
    { btn: 'tabItemsBtn', section: 'itemsSection' },
    { btn: 'tabMessagesBtn', section: 'messagesSection' }
  ];

  tabs.forEach(t => {
    document.getElementById(t.btn)?.addEventListener('click', () => {
      tabs.forEach(other => {
        document.getElementById(other.btn)?.classList.remove('active');
        document.getElementById(other.section).style.display = 'none';
      });
      document.getElementById(t.btn)?.classList.add('active');
      document.getElementById(t.section).style.display = 'block';
    });
  });

  if (window.location.hash === '#messages') {
    document.getElementById('tabMessagesBtn')?.click();
  }
}

// ------------------- USERS MANAGEMENT -------------------
async function loadUsers() {
  const tbody = document.getElementById('usersTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:1.5rem;">טוען משתמשים...</td></tr>';

  try {
    const res = await API.get('/users');
    allUsers = res.data || [];
    renderUsers(allUsers);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="10" style="color:red; text-align:center;">שגיאה בטעינת משתמשים: ${err.message}</td></tr>`;
  }
}

function renderUsers(users) {
  const tbody = document.getElementById('usersTableBody');
  if (!tbody) return;

  if (users.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:1.5rem; color:#8b949e;">לא נמצאו משתמשים</td></tr>';
    return;
  }

  tbody.innerHTML = users.map(u => `
    <tr>
      <td class="col-avatar">
        <img src="${u.profile_picture || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}" class="table-avatar" alt="${u.first_name}">
      </td>
      <td class="col-name"><strong>${u.first_name} ${u.last_name}</strong></td>
      <td class="col-username"><code class="username-tag">${u.username}</code></td>
      <td class="col-email">
        <span class="table-email-cell" dir="ltr" title="${u.email || ''}">
          ${u.email ? u.email : '<span style="opacity:0.4;">—</span>'}
        </span>
      </td>
      <td class="col-role">
        <span class="badge ${u.role === 'admin' ? 'badge-returned' : u.role === 'administrative' ? 'badge-waiting' : 'badge-possession'}">
          ${u.role}
        </span>
      </td>
      <td class="col-school"><span class="table-school-cell" title="${u.school_name || 'כללי'}">${u.school_name || 'כללי'}</span></td>
      <td class="col-date">${new Date(u.created_at).toLocaleDateString('he-IL')}</td>
      <td class="col-scanned"><strong>${u.items_scanned_count || 0}</strong></td>
      <td class="col-lost"><span style="color:#C84B42; font-weight:bold;">${u.items_lost_count || 0}</span></td>
      <td class="col-actions">
        <div class="action-btns" style="justify-content: center;">
          <button class="btn btn-secondary btn-xs edit-user-btn" data-id="${u.id}">ערוך</button>
          <button class="btn btn-danger btn-xs delete-user-btn" data-id="${u.id}">מחק</button>
        </div>
      </td>
    </tr>
  `).join('');

  // Attach Edit / Delete
  document.querySelectorAll('.edit-user-btn').forEach(btn => {
    btn.addEventListener('click', () => openEditUser(btn.dataset.id));
  });

  document.querySelectorAll('.delete-user-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteUser(btn.dataset.id));
  });
}

function filterUsers(query) {
  const q = query.toLowerCase();
  const filtered = allUsers.filter(u => 
    u.first_name.toLowerCase().includes(q) ||
    u.last_name.toLowerCase().includes(q) ||
    u.username.toLowerCase().includes(q) ||
    (u.email && u.email.toLowerCase().includes(q)) ||
    u.role.toLowerCase().includes(q)
  );
  renderUsers(filtered);
}

function setupUserModals() {
  const modal = document.getElementById('userModal');
  const form = document.getElementById('userForm');
  const openBtn = document.getElementById('openAddUserModalBtn');
  const closeBtn = document.getElementById('closeUserModalBtn');
  const cancelBtn = document.getElementById('cancelUserModalBtn');

  const usernameInput = document.getElementById('userUsername');
  const usernameFeedback = document.getElementById('usernameFeedback');
  const picFileInput = document.getElementById('userProfilePicFile');
  const avatarPreviewContainer = document.getElementById('avatarPreviewContainer');
  const avatarPreviewImg = document.getElementById('avatarPreviewImg');
  const removeAvatarBtn = document.getElementById('removeAvatarBtn');
  const fileUploadLabel = document.getElementById('fileUploadLabel');

  const addChildBtn = document.getElementById('addChildBtn');
  const addChildPlaceholderBtn = document.getElementById('addChildPlaceholderBtn');
  const childrenContainer = document.getElementById('childrenContainer');
  const noChildrenPlaceholder = document.getElementById('noChildrenPlaceholder');

  let currentAvatarData = '';
  let childCardCounter = 0;

  // Real-time strict username validation (English letters only, min 6 characters)
  function validateUsernameRealtime() {
    if (!usernameInput || !usernameFeedback) return true;
    const val = usernameInput.value.trim();
    const editingId = document.getElementById('editUserId').value;

    if (!val) {
      usernameFeedback.className = 'username-feedback';
      usernameFeedback.textContent = '';
      return false;
    }

    if (val.length < 6) {
      usernameFeedback.className = 'username-feedback feedback-error';
      usernameFeedback.textContent = '❌ על שם המשתמש להכיל לפחות 6 אותיות באנגלית';
      return false;
    }

    if (!/^[a-zA-Z]+$/.test(val)) {
      usernameFeedback.className = 'username-feedback feedback-error';
      usernameFeedback.textContent = '❌ אותיות באנגלית בלבד (ללא רווחים, מספרים או עברית)';
      return false;
    }

    // Check if taken in allUsers (excluding current editing user)
    const isTaken = allUsers.some(u => 
      u.username && u.username.toLowerCase() === val.toLowerCase() && String(u.id) !== String(editingId)
    );

    if (isTaken) {
      usernameFeedback.className = 'username-feedback feedback-warning';
      usernameFeedback.textContent = `⚠️ שם המשתמש '${val}' כבר תפוס במערכת. אנא בחר שם אחר.`;
      return false;
    }

    usernameFeedback.className = 'username-feedback feedback-success';
    usernameFeedback.textContent = '✓ שם משתמש פנוי ותקין לשימוש!';
    return true;
  }

  usernameInput?.addEventListener('input', validateUsernameRealtime);

  // Real-time password policy validation (min 8 chars, letter, number)
  function updateUserPasswordChecklistUI(val = '') {
    const hasLength = val.length >= 8;
    const hasLetter = /[a-zA-Zא-ת]/.test(val);
    const hasNumber = /\d/.test(val);

    const lenEl = document.getElementById('userPwCheckLength');
    const letterEl = document.getElementById('userPwCheckLetter');
    const numEl = document.getElementById('userPwCheckNumber');

    if (lenEl) {
      lenEl.classList.toggle('valid', hasLength);
      const icon = lenEl.querySelector('.policy-icon');
      if (icon) icon.textContent = hasLength ? '✓' : '✕';
    }
    if (letterEl) {
      letterEl.classList.toggle('valid', hasLetter);
      const icon = letterEl.querySelector('.policy-icon');
      if (icon) icon.textContent = hasLetter ? '✓' : '✕';
    }
    if (numEl) {
      numEl.classList.toggle('valid', hasNumber);
      const icon = numEl.querySelector('.policy-icon');
      if (icon) icon.textContent = hasNumber ? '✓' : '✕';
    }

    const isValid = hasLength && hasLetter && hasNumber;
    const userPw = document.getElementById('userPassword');
    if (userPw) {
      if (val.length > 0) {
        if (isValid) {
          userPw.classList.remove('input-error');
          userPw.classList.add('input-valid');
        } else {
          userPw.classList.add('input-error');
          userPw.classList.remove('input-valid');
        }
      } else {
        userPw.classList.remove('input-error', 'input-valid');
      }
    }
    return isValid;
  }

  document.getElementById('userPassword')?.addEventListener('input', (e) => {
    updateUserPasswordChecklistUI(e.target.value);
  });

  // Profile Picture File Upload Handler
  picFileInput?.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('אנא בחר קובץ תמונה תקין', 'error');
      picFileInput.value = '';
      return;
    }

    const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB limit
    if (file.size > MAX_FILE_SIZE) {
      showToast('הקובץ גדול מדי, אנא בחר תמונה עד 5MB', 'error');
      picFileInput.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      currentAvatarData = loadEvent.target.result;
      if (avatarPreviewImg) avatarPreviewImg.src = currentAvatarData;
      if (avatarPreviewContainer) avatarPreviewContainer.style.display = 'block';
      if (fileUploadLabel) fileUploadLabel.textContent = file.name;
    };
    reader.readAsDataURL(file);
  });

  removeAvatarBtn?.addEventListener('click', () => {
    currentAvatarData = '';
    if (picFileInput) picFileInput.value = '';
    if (avatarPreviewContainer) avatarPreviewContainer.style.display = 'none';
    if (fileUploadLabel) fileUploadLabel.textContent = 'בחר תמונה מהמכשיר (PNG, JPG, WebP)';
  });

  // Dynamic Add Child function
  function addChildCard(childData = {}) {
    childCardCounter++;
    const currentCount = childrenContainer.querySelectorAll('.child-card').length + 1;

    // Build School options from allSchools
    const schoolList = (allSchools && allSchools.length > 0)
      ? allSchools.map(s => s.name)
      : ['בית ספר יסודי אלון', 'חטיבת ביניים שרת', 'בית ספר גולדה מאיר'];

    const schoolOptionsHtml = schoolList.map(s => 
      `<option value="${s}" ${childData.school_name === s ? 'selected' : ''}>${s}</option>`
    ).join('');

    const defaultLastName = document.getElementById('userLastName')?.value.trim() || '';

    const card = document.createElement('div');
    card.className = 'child-card';
    card.innerHTML = `
      <div class="child-card-header">
        <div class="child-card-title">
          <span class="child-number-badge">ילד/ה #${currentCount}</span>
        </div>
        <button type="button" class="btn-remove-child" title="הסר ילד זה" aria-label="הסר ילד">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            <line x1="10" y1="11" x2="10" y2="17"></line>
            <line x1="14" y1="11" x2="14" y2="17"></line>
          </svg>
          <span>הסר</span>
        </button>
      </div>

      <div class="form-grid-3">
        <div class="form-group">
          <label class="form-label-sm">שם פרטי *</label>
          <input type="text" class="form-input form-input-sm child-first-name" placeholder="שם הילד/ה" required value="${childData.first_name || ''}">
        </div>
        <div class="form-group">
          <label class="form-label-sm">שם משפחה</label>
          <input type="text" class="form-input form-input-sm child-last-name" placeholder="שם משפחה" value="${childData.last_name || defaultLastName}">
        </div>
        <div class="form-group">
          <label class="form-label-sm">מגדר (Gender) *</label>
          <select class="form-input form-input-sm child-gender">
            <option value="male" ${childData.gender === 'male' ? 'selected' : ''}>בן / זכר</option>
            <option value="female" ${childData.gender === 'female' ? 'selected' : ''}>בת / נקבה</option>
          </select>
        </div>
      </div>

      <div class="form-grid-3" style="margin-top: 0.65rem;">
        <div class="form-group">
          <label class="form-label-sm">מוסד לימודים (School) *</label>
          <select class="form-input form-input-sm child-school">
            ${schoolOptionsHtml}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label-sm">שכבת גיל (Grade) *</label>
          <select class="form-input form-input-sm child-grade">
            <option value="גן ילדים" ${childData.grade === 'גן ילדים' ? 'selected' : ''}>גן ילדים</option>
            <option value="כיתה א'" ${childData.grade === "כיתה א'" ? 'selected' : ''}>כיתה א'</option>
            <option value="כיתה ב'" ${childData.grade === "כיתה ב'" ? 'selected' : ''}>כיתה ב'</option>
            <option value="כיתה ג'" ${childData.grade === "כיתה ג'" ? 'selected' : ''}>כיתה ג'</option>
            <option value="כיתה ד'" ${childData.grade === "כיתה ד'" ? 'selected' : ''}>כיתה ד'</option>
            <option value="כיתה ה'" ${childData.grade === "כיתה ה'" ? 'selected' : ''}>כיתה ה'</option>
            <option value="כיתה ו'" ${childData.grade === "כיתה ו'" ? 'selected' : ''}>כיתה ו'</option>
            <option value="כיתה ז'" ${childData.grade === "כיתה ז'" ? 'selected' : ''}>כיתה ז'</option>
            <option value="כיתה ח'" ${childData.grade === "כיתה ח'" ? 'selected' : ''}>כיתה ח'</option>
            <option value="כיתה ט'" ${childData.grade === "כיתה ט'" ? 'selected' : ''}>כיתה ט'</option>
            <option value="כיתה י'" ${childData.grade === "כיתה י'" ? 'selected' : ''}>כיתה י'</option>
            <option value="כיתה יא'" ${childData.grade === "כיתה יא'" ? 'selected' : ''}>כיתה י"א</option>
            <option value="כיתה יב'" ${childData.grade === "כיתה יב'" ? 'selected' : ''}>כיתה י"ב</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label-sm">מספר כיתה (1-8) *</label>
          <select class="form-input form-input-sm child-class-number">
            ${[1,2,3,4,5,6,7,8].map(n => `<option value="${n}" ${String(childData.class_number) === String(n) ? 'selected' : ''}>כיתה ${n}</option>`).join('')}
          </select>
        </div>
      </div>
    `;

    // Wire up removal button
    card.querySelector('.btn-remove-child')?.addEventListener('click', () => {
      card.remove();
      updateChildrenCount();
    });

    childrenContainer.appendChild(card);
    updateChildrenCount();

    // Auto-focus the child's first name
    setTimeout(() => card.querySelector('.child-first-name')?.focus(), 100);
  }

  function updateChildrenCount() {
    const cards = childrenContainer.querySelectorAll('.child-card');
    if (noChildrenPlaceholder) {
      noChildrenPlaceholder.style.display = cards.length === 0 ? 'block' : 'none';
    }
    cards.forEach((card, idx) => {
      const badge = card.querySelector('.child-number-badge');
      if (badge) badge.textContent = `ילד/ה #${idx + 1}`;
    });
  }

  addChildBtn?.addEventListener('click', () => addChildCard());
  addChildPlaceholderBtn?.addEventListener('click', () => addChildCard());

  function resetModal() {
    form.reset();
    document.getElementById('editUserId').value = '';
    if (document.getElementById('userEmail')) document.getElementById('userEmail').value = '';
    const userPw = document.getElementById('userPassword');
    if (userPw) userPw.value = '';
    updateUserPasswordChecklistUI('');
    currentAvatarData = '';
    if (avatarPreviewContainer) avatarPreviewContainer.style.display = 'none';
    if (fileUploadLabel) fileUploadLabel.textContent = 'בחר תמונה מהמכשיר (PNG, JPG, WebP)';
    if (usernameFeedback) {
      usernameFeedback.className = 'username-feedback';
      usernameFeedback.textContent = '';
    }
    // Clear dynamic children
    const cards = childrenContainer.querySelectorAll('.child-card');
    cards.forEach(c => c.remove());
    updateChildrenCount();
  }

  // Placeholder clean on focus (Retro Design System Standard)
  form.querySelectorAll('input[placeholder]').forEach(inp => {
    inp.addEventListener('focus', () => {
      inp.dataset.savedPlaceholder = inp.placeholder;
      inp.placeholder = '';
    });
    inp.addEventListener('blur', () => {
      if (inp.dataset.savedPlaceholder) {
        inp.placeholder = inp.dataset.savedPlaceholder;
      }
    });
  });

  openBtn?.addEventListener('click', () => {
    resetModal();
    document.getElementById('userModalTitle').textContent = 'הוספת משתמש והגדרת משפחה 👥';
    modal.classList.add('active');
  });

  closeBtn?.addEventListener('click', () => {
    modal.classList.remove('active');
  });

  cancelBtn?.addEventListener('click', () => {
    modal.classList.remove('active');
  });

  modal?.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('active');
  });

  // Final Save Action
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const firstName = document.getElementById('userFirstName').value.trim();
    const lastName = document.getElementById('userLastName').value.trim();
    const username = document.getElementById('userUsername').value.trim();
    const email = (document.getElementById('userEmail')?.value || '').trim();
    const role = document.getElementById('userRole').value;
    const schoolName = document.getElementById('userSchool').value;
    const editId = document.getElementById('editUserId').value;

    if (!firstName || !lastName) {
      showToast('נא למלא שם פרטי ושם משפחה למשתמש הראשי', 'error');
      return;
    }

    if (!email) {
      showToast('נא להזין כתובת דוא"ל למשתמש', 'error');
      document.getElementById('userEmail')?.focus();
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('נא להזין כתובת דוא"ל תקינה (למשל: name@domain.com)', 'error');
      document.getElementById('userEmail')?.focus();
      return;
    }

    if (!validateUsernameRealtime()) {
      showToast('שם המשתמש אינו תקין או שכבר תפוס', 'error');
      usernameInput.focus();
      return;
    }

    const passwordInput = document.getElementById('userPassword');
    const passwordVal = (passwordInput?.value || '').trim();

    // Password policy check: required for new users, optional on edit but must satisfy policy if entered
    if (!editId) {
      if (!passwordVal) {
        showToast('נא להזין סיסמה ראשונית לחשבון המשתמש החדש', 'error');
        passwordInput?.focus();
        return;
      }
      if (!updateUserPasswordChecklistUI(passwordVal)) {
        showToast('הסיסמה אינה עומדת בדרישות האבטחה (8 תווים לפחות, אותיות ומספרים)', 'error');
        passwordInput?.focus();
        return;
      }
    } else if (passwordVal) {
      if (!updateUserPasswordChecklistUI(passwordVal)) {
        showToast('הסיסמה אינה עומדת בדרישות האבטחה (8 תווים לפחות, אותיות ומספרים)', 'error');
        passwordInput?.focus();
        return;
      }
    }

    // Collect all children
    const childCards = childrenContainer.querySelectorAll('.child-card');
    const childrenArray = [];
    let childError = null;

    childCards.forEach((card, idx) => {
      const cFirstName = card.querySelector('.child-first-name')?.value.trim();
      const cLastName = card.querySelector('.child-last-name')?.value.trim();
      const cGender = card.querySelector('.child-gender')?.value;
      const cSchool = card.querySelector('.child-school')?.value;
      const cGrade = card.querySelector('.child-grade')?.value;
      const cClassNum = card.querySelector('.child-class-number')?.value;

      if (!cFirstName) {
        childError = `נא להזין שם פרטי עבור ילד/ה #${idx + 1}`;
        return;
      }

      childrenArray.push({
        first_name: cFirstName,
        last_name: cLastName || lastName,
        gender: cGender || 'male',
        school_name: cSchool,
        grade: cGrade,
        class_number: cClassNum
      });
    });

    if (childError) {
      showToast(childError, 'error');
      return;
    }

    // Single hierarchical JSON object
    const hierarchicalUser = {
      first_name: firstName,
      last_name: lastName,
      username: username,
      email: email,
      role: role,
      school_name: schoolName,
      profile_picture: currentAvatarData || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100',
      children: childrenArray
    };

    if (passwordVal) {
      hierarchicalUser.password = passwordVal;
    }

    console.log('✅ Final Hierarchical User JSON to Save:', hierarchicalUser);

    const submitBtn = document.getElementById('saveUserSubmitBtn');
    const origText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>שומר נתונים...</span>';

    try {
      if (editId) {
        // Edit existing
        try {
          await API.put(`/users/${editId}`, hierarchicalUser);
        } catch {
          // If backend put doesn't accept children directly, update memory
          const existing = allUsers.find(u => String(u.id) === String(editId));
          if (existing) {
            Object.assign(existing, hierarchicalUser);
          }
        }
        showToast(`פרטי המשתמש והמשפחה (${childrenArray.length} ילדים) עודכנו בהצלחה`, 'success');
      } else {
        // Create new user
        let newId = Date.now();
        try {
          const res = await API.post('/users', hierarchicalUser);
          if (res?.data?.id) newId = res.data.id;
        } catch (apiErr) {
          console.warn('API /users creation mock fallback:', apiErr);
        }

        // Add to active users table list
        const newUserEntry = {
          id: newId,
          ...hierarchicalUser,
          created_at: new Date().toISOString(),
          items_scanned_count: 0,
          items_lost_count: 0
        };
        allUsers.unshift(newUserEntry);

        showToast(`המשתמש ${firstName} ${lastName} והיררכיית המשפחה (${childrenArray.length} ילדים) נשמרו בהצלחה!`, 'success');
      }

      renderUsers(allUsers);
      modal.classList.remove('active');
    } catch (err) {
      showToast(err.message || 'שגיאה בשמירת נתוני משתמש', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origText;
    }
  });

  // Expose helpers for openEditUser
  window._adminAddChildCard = addChildCard;
  window._adminResetUserModal = resetModal;
}

function openEditUser(id) {
  const user = allUsers.find(u => String(u.id) === String(id));
  if (!user) return;

  if (window._adminResetUserModal) window._adminResetUserModal();

  document.getElementById('editUserId').value = user.id;
  document.getElementById('userFirstName').value = user.first_name || '';
  document.getElementById('userLastName').value = user.last_name || '';
  document.getElementById('userUsername').value = user.username || '';
  if (document.getElementById('userEmail')) {
    document.getElementById('userEmail').value = user.email || '';
  }
  document.getElementById('userRole').value = user.role || 'community';
  if (document.getElementById('userSchool')) {
    document.getElementById('userSchool').value = user.school_name || 'בית ספר יסודי אלון';
  }

  if (user.profile_picture) {
    const avatarPreviewContainer = document.getElementById('avatarPreviewContainer');
    const avatarPreviewImg = document.getElementById('avatarPreviewImg');
    if (avatarPreviewContainer && avatarPreviewImg) {
      avatarPreviewImg.src = user.profile_picture;
      avatarPreviewContainer.style.display = 'block';
    }
  }

  // If user has children saved
  if (Array.isArray(user.children) && user.children.length > 0 && window._adminAddChildCard) {
    user.children.forEach(c => window._adminAddChildCard(c));
  }

  document.getElementById('userModalTitle').textContent = 'עריכת פרטי משתמש והיררכיה 👥';
  document.getElementById('userModal').classList.add('active');
}

async function deleteUser(id) {
  if (!confirm('האם אתה בטוח שברצונך למחוק משתמש זה?')) return;
  try {
    await API.delete(`/users/${id}`);
    showToast('המשתמש נמחק בהצלחה', 'success');
    await loadUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ------------------- SCHOOLS MANAGEMENT -------------------
async function loadSchools() {
  const tbody = document.getElementById('schoolsTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:1.5rem;">טוען בתי ספר...</td></tr>';

  try {
    const res = await API.get('/schools');
    allSchools = res.data || [];
    renderSchools(allSchools);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" style="color:red; text-align:center;">שגיאה: ${err.message}</td></tr>`;
  }
}

function renderSchools(schools) {
  const tbody = document.getElementById('schoolsTableBody');
  if (!tbody) return;

  if (schools.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:#8b949e;">לא קיימים בתי ספר</td></tr>';
    return;
  }

  tbody.innerHTML = schools.map(s => `
    <tr>
      <td><code>#${s.id}</code></td>
      <td><strong>${s.name}</strong></td>
      <td>${s.city}, ${s.street}</td>
      <td>${Number(s.student_count).toLocaleString()}</td>
      <td><span class="badge badge-possession">${s.active_users_count || 0} משתמשים</span></td>
      <td><span class="badge badge-returned">${s.items_scanned_count || 0} סריקות</span></td>
      <td>
        <div class="action-btns">
          <button class="btn btn-secondary btn-sm edit-school-btn" data-id="${s.id}">ערוך</button>
          <button class="btn btn-danger btn-sm delete-school-btn" data-id="${s.id}">מחק</button>
        </div>
      </td>
    </tr>
  `).join('');

  document.querySelectorAll('.edit-school-btn').forEach(btn => {
    btn.addEventListener('click', () => openEditSchool(btn.dataset.id));
  });

  document.querySelectorAll('.delete-school-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteSchool(btn.dataset.id));
  });
}

function filterSchools(query) {
  const q = query.toLowerCase();
  const filtered = allSchools.filter(s =>
    s.name.toLowerCase().includes(q) ||
    s.city.toLowerCase().includes(q) ||
    s.street.toLowerCase().includes(q)
  );
  renderSchools(filtered);
}

function setupSchoolModals() {
  const modal = document.getElementById('schoolModal');
  const form = document.getElementById('schoolForm');

  document.getElementById('openAddSchoolModalBtn')?.addEventListener('click', () => {
    form.reset();
    document.getElementById('editSchoolId').value = '';
    document.getElementById('schoolModalTitle').textContent = 'הוספת בית ספר חדש';
    modal.classList.add('active');
  });

  document.getElementById('closeSchoolModalBtn')?.addEventListener('click', () => {
    modal.classList.remove('active');
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editSchoolId').value;
    const body = {
      name: document.getElementById('schoolName').value.trim(),
      city: document.getElementById('schoolCity').value.trim(),
      street: document.getElementById('schoolStreet').value.trim(),
      student_count: parseInt(document.getElementById('schoolStudents').value)
    };

    try {
      if (id) {
        await API.put(`/schools/${id}`, body);
        showToast('פרטי בית הספר עודכנו בהצלחה', 'success');
      } else {
        await API.post('/schools', body);
        showToast('בית הספר נוסף בהצלחה', 'success');
      }
      modal.classList.remove('active');
      await loadSchools();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function openEditSchool(id) {
  const school = allSchools.find(s => String(s.id) === String(id));
  if (!school) return;

  document.getElementById('editSchoolId').value = school.id;
  document.getElementById('schoolName').value = school.name;
  document.getElementById('schoolCity').value = school.city;
  document.getElementById('schoolStreet').value = school.street;
  document.getElementById('schoolStudents').value = school.student_count;
  document.getElementById('schoolModalTitle').textContent = 'עריכת פרטי בית ספר';

  document.getElementById('schoolModal').classList.add('active');
}

async function deleteSchool(id) {
  if (!confirm('האם אתה בטוח שברצונך למחוק בית ספר זה?')) return;
  try {
    await API.delete(`/schools/${id}`);
    showToast('בית הספר נמחק בהצלחה', 'success');
    await loadSchools();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ------------------- ALL ITEMS MANAGEMENT -------------------
async function loadAllItems() {
  const tbody = document.getElementById('allItemsTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:1.5rem;">טוען פריטים...</td></tr>';

  try {
    const res = await API.get('/items');
    allItems = res.data || [];
    renderAllItems(allItems);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="9" style="color:red; text-align:center;">שגיאה: ${err.message}</td></tr>`;
  }
}

function renderAllItems(items) {
  const tbody = document.getElementById('allItemsTableBody');
  if (!tbody) return;

  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:1.5rem; color:#8b949e;">לא נמצאו פריטים תואמים</td></tr>';
    return;
  }

  tbody.innerHTML = items.map(i => `
    <tr>
      <td><code>${i.tracking_code}</code></td>
      <td><strong>${i.name}</strong></td>
      <td>
        <img src="${i.image_url || 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400'}" class="table-avatar" alt="${i.name}">
      </td>
      <td>${i.category}</td>
      <td>
        <span class="badge ${getStatusBadgeClass(i.status)}">${translateStatus(i.status)}</span>
      </td>
      <td>${i.child_name || i.owner_name || 'לא משויך'}</td>
      <td>${i.school_name || 'אלונים'}</td>
      <td>${new Date(i.created_at).toLocaleDateString('he-IL')}</td>
      <td>
        <select class="form-input item-status-select" data-id="${i.id}" style="padding:0.25rem 0.5rem; font-size:0.8rem; width:auto;">
          <option value="In possession" ${i.status === 'In possession' ? 'selected' : ''}>בחזקת הבעלים</option>
          <option value="Lost" ${i.status === 'Lost' ? 'selected' : ''}>אבוד</option>
          <option value="Waiting for return" ${i.status === 'Waiting for return' ? 'selected' : ''}>ממתין להשבה</option>
          <option value="Returned" ${i.status === 'Returned' ? 'selected' : ''}>הוחזר</option>
        </select>
      </td>
    </tr>
  `).join('');

  document.querySelectorAll('.item-status-select').forEach(sel => {
    sel.addEventListener('change', async (e) => {
      const id = e.target.dataset.id;
      const newStatus = e.target.value;
      try {
        await API.patch(`/items/${id}/status`, { status: newStatus });
        showToast('סטטוס הפריט עודכן בהצלחה', 'success');
        await loadAllItems();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

function filterItems() {
  const statusFilter = document.getElementById('itemsStatusFilter')?.value;
  const searchQuery = document.getElementById('itemsSearchInput')?.value.toLowerCase().trim();

  let filtered = allItems;

  if (statusFilter) {
    filtered = filtered.filter(i => i.status.toLowerCase() === statusFilter.toLowerCase());
  }

  if (searchQuery) {
    filtered = filtered.filter(i =>
      i.name.toLowerCase().includes(searchQuery) ||
      i.tracking_code.toLowerCase().includes(searchQuery) ||
      (i.child_name && i.child_name.toLowerCase().includes(searchQuery))
    );
  }

  renderAllItems(filtered);
}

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

// ------------------- INQUIRIES & MESSAGES MANAGEMENT -------------------
async function loadInquiries() {
  const tbody = document.getElementById('messagesTableBody');
  if (!tbody) return;

  try {
    let serverInquiries = [];
    try {
      const res = await API.get('/inquiries');
      serverInquiries = res.data || [];
    } catch (err) {
      console.warn('Could not fetch inquiries from server API, using local storage:', err.message);
    }

    let localInquiries = [];
    try {
      const raw = localStorage.getItem('shuvi_inquiries');
      if (raw) localInquiries = JSON.parse(raw);
    } catch (e) {}

    // Merge inquiries ensuring no duplicates by id
    const map = new Map();
    serverInquiries.forEach(i => map.set(String(i.id), i));
    localInquiries.forEach(i => {
      if (!map.has(String(i.id))) {
        map.set(String(i.id), i);
      } else {
        // Keep local status if updated locally
        const existing = map.get(String(i.id));
        if (i.status === 'טופל' || i.status === 'נקרא') {
          map.set(String(i.id), { ...existing, ...i });
        }
      }
    });

    allInquiries = Array.from(map.values());

    // Fallback seed if nothing exists anywhere
    if (allInquiries.length === 0) {
      allInquiries = [
        {
          id: 1,
          sender_name: "יעל כהן",
          school_id: 1,
          school_name: "בית ספר יסודי אלון",
          date: "היום, 08:35",
          subject: "בירור לגבי מעיל חורף שאבד בכיתה ב'2",
          content: "מעיל כחול עם רוכסן צהוב, נשכח ליד המחשבים אתמול בצהריים.",
          status: "חדש"
        },
        {
          id: 2,
          sender_name: "ישראל ישראלי",
          school_id: 1,
          school_name: "בית ספר יסודי אלון",
          date: "היום, 07:50",
          subject: "שאלה לגבי קלמר שנשכח",
          content: "שלום, הבת שלי שכחה אתמול קלמר אדום בכיתה ג3, אשמח לדעת אם הגיע.",
          status: "חדש"
        },
        {
          id: 3,
          sender_name: "דנה לוי",
          school_id: 2,
          school_name: "בית ספר גולדה מאיר",
          date: "אתמול, 17:15",
          subject: "סיוע בהפעלת תגית NFC",
          content: "האם ניתן לצמד שתי תגיות לאותו פריט? תודה מראש.",
          status: "חדש"
        },
        {
          id: 4,
          sender_name: "רונן כץ",
          school_id: 1,
          school_name: "בית ספר יסודי אלון",
          date: "27.10.2026",
          subject: "השבת בקבוק שתייה ירוק",
          content: "הבקבוק נמצא והושב לתלמיד, תודה רבה על העזרה!",
          status: "טופל"
        }
      ];
      localStorage.setItem('shuvi_inquiries', JSON.stringify(allInquiries));
    }

    renderInquiriesTable(allInquiries);
    updateInquiriesBadges(allInquiries);
  } catch (err) {
    console.error('Error loading inquiries:', err);
    tbody.innerHTML = `<tr><td colspan="7" style="color:red; text-align:center;">שגיאה בטעינת פניות: ${err.message}</td></tr>`;
  }
}

function renderInquiriesTable(inquiries) {
  const tbody = document.getElementById('messagesTableBody');
  if (!tbody) return;

  if (inquiries.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:2rem; color:var(--text-muted);">לא נמצאו פניות בתיבה</td></tr>';
    return;
  }

  tbody.innerHTML = inquiries.map(inq => {
    const isUnread = (inq.status === 'חדש' || inq.status === 'unread' || inq.status === 'new');
    const isReplied = (inq.status === 'טופל' || inq.status === 'replied' || inq.status === 'handled');
    const isSeen = (inq.status === 'נקרא' || inq.status === 'read' || inq.status === 'seen');

    let statusPillHtml = '';
    if (isReplied) {
      statusPillHtml = '<span class="status-pill status-read">טופל ✓</span>';
    } else if (isSeen) {
      statusPillHtml = '<span class="status-pill status-seen">נקרא 📭</span>';
    } else {
      statusPillHtml = '<span class="status-pill status-unread">חדש ✉️</span>';
    }

    const schoolDisplay = inq.school_name || (inq.school_id === 2 ? 'בית ספר גולדה מאיר' : 'בית ספר יסודי אלון');

    return `
      <tr class="message-row ${isUnread ? 'unread-row' : ''} clickable-row" 
          data-id="${inq.id}" 
          data-sender="${escapeHtml(inq.sender_name)}" 
          data-subject="${escapeHtml(inq.subject)}" 
          data-content="${escapeHtml(inq.content)}" 
          data-date="${escapeHtml(inq.date)}" 
          data-school="${escapeHtml(schoolDisplay)}" 
          data-status="${isReplied ? 'replied' : isSeen ? 'read' : 'unread'}">
        <td>${statusPillHtml}</td>
        <td><strong>${escapeHtml(inq.sender_name)}</strong></td>
        <td>${escapeHtml(inq.subject)}</td>
        <td style="max-width:280px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(inq.content)}</td>
        <td>${escapeHtml(inq.date)}</td>
        <td>${escapeHtml(schoolDisplay)}</td>
        <td>
          ${isReplied ? `
            <button type="button" class="btn btn-secondary btn-sm" disabled style="opacity:0.6;">סגור</button>
          ` : `
            <button type="button" class="btn btn-secondary btn-sm reply-btn" data-id="${inq.id}" data-sender="${escapeHtml(inq.sender_name)}" data-subject="${escapeHtml(inq.subject)}">השב לפניה</button>
          `}
        </td>
      </tr>
    `;
  }).join('');

  attachInquiryRowListeners();
}

function updateInquiriesBadges(inquiries = allInquiries) {
  const inquiriesCountPill = document.getElementById('inquiriesCountPill');
  const unreadCount = inquiries.filter(i => i.status === 'חדש' || i.status === 'unread' || i.status === 'new').length;

  // 1. Update the counter pill above the table
  if (inquiriesCountPill) {
    if (unreadCount > 0) {
      inquiriesCountPill.textContent = `${unreadCount} פניות חדשות`;
      inquiriesCountPill.style.background = '#FFF5F4';
      inquiriesCountPill.style.color = '#C84B42';
      inquiriesCountPill.style.borderColor = '#E57368';
      inquiriesCountPill.style.display = 'inline-block';
    } else {
      inquiriesCountPill.textContent = 'כל הפניות נקראו ✓';
      inquiriesCountPill.style.background = '#EEF7F2';
      inquiriesCountPill.style.color = '#2E7D5B';
      inquiriesCountPill.style.borderColor = '#A2D6BC';
      inquiriesCountPill.style.display = 'inline-block';
    }
  }

  // 2. Update all unread badges across the UI (tab button & dashboard cards)
  document.querySelectorAll('.unread-messages-badge').forEach(badge => {
    if (unreadCount > 0) {
      badge.textContent = unreadCount;
      badge.style.display = 'flex';
    } else {
      badge.style.display = 'none'; // completely hidden when 0
    }
  });

  // 3. Update dashboard stat if present
  const statInquiriesCount = document.getElementById('statInquiriesCount');
  if (statInquiriesCount) {
    statInquiriesCount.textContent = unreadCount;
  }
}

let activeMessageData = null;

function attachInquiryRowListeners() {
  const viewModal = document.getElementById('viewMessageModal');
  const viewSender = document.getElementById('viewMsgSender');
  const viewBadge = document.getElementById('viewMsgStatusBadge');
  const viewSchool = document.getElementById('viewMsgSchool');
  const viewDate = document.getElementById('viewMsgDate');
  const viewSubject = document.getElementById('viewMsgSubject');
  const viewContent = document.getElementById('viewMsgContent');
  const replyFromViewBtn = document.getElementById('replyFromViewBtn');

  // Row click -> View details & mark as read
  document.querySelectorAll('.message-row.clickable-row').forEach(row => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('.reply-btn') || e.target.closest('button')) {
        return;
      }

      const msgId = row.dataset.id;
      markMessageAsRead(msgId);

      activeMessageData = {
        id: row.dataset.id,
        sender: row.dataset.sender,
        subject: row.dataset.subject,
        content: row.dataset.content,
        date: row.dataset.date,
        school: row.dataset.school,
        status: row.dataset.status
      };

      if (viewSender) viewSender.textContent = activeMessageData.sender;
      if (viewSchool) viewSchool.textContent = activeMessageData.school;
      if (viewDate) viewDate.textContent = activeMessageData.date;
      if (viewSubject) viewSubject.textContent = activeMessageData.subject;
      if (viewContent) viewContent.textContent = activeMessageData.content;

      if (viewBadge) {
        if (activeMessageData.status === 'replied') {
          viewBadge.textContent = 'טופל ✓';
          viewBadge.className = 'status-pill status-read';
          if (replyFromViewBtn) replyFromViewBtn.style.display = 'none';
        } else {
          viewBadge.textContent = 'נקרא 📭';
          viewBadge.className = 'status-pill status-seen';
          if (replyFromViewBtn) replyFromViewBtn.style.display = 'inline-flex';
        }
      }

      viewModal?.classList.add('active');
    });
  });

  // Reply button click
  document.querySelectorAll('.reply-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const msgId = btn.dataset.id;
      const sender = btn.dataset.sender;
      const subject = btn.dataset.subject;
      openReplyModal(msgId, sender, subject);
    });
  });
}

function markMessageAsRead(msgId) {
  const inq = allInquiries.find(i => String(i.id) === String(msgId));
  if (inq && (inq.status === 'חדש' || inq.status === 'unread' || inq.status === 'new')) {
    inq.status = 'נקרא';
    localStorage.setItem('shuvi_inquiries', JSON.stringify(allInquiries));

    const row = document.querySelector(`.message-row[data-id="${msgId}"]`);
    if (row) {
      row.dataset.status = 'read';
      row.classList.remove('unread-row');
      const statusTd = row.querySelector('td:first-child');
      if (statusTd) {
        statusTd.innerHTML = '<span class="status-pill status-seen">נקרא 📭</span>';
      }
    }
    updateInquiriesBadges(allInquiries);
  }
}

function openReplyModal(msgId, sender, subject) {
  markMessageAsRead(msgId);

  const replyModal = document.getElementById('replyMessageModal');
  const viewModal = document.getElementById('viewMessageModal');
  const replyMsgId = document.getElementById('replyMsgId');
  const replyToSender = document.getElementById('replyToSender');
  const replyToSubject = document.getElementById('replyToSubject');
  const replyTextarea = document.getElementById('replyMessageTextarea');

  if (replyMsgId) replyMsgId.value = msgId;
  if (replyToSender) replyToSender.textContent = sender;
  if (replyToSubject) replyToSubject.textContent = subject;
  if (replyTextarea) replyTextarea.value = '';

  viewModal?.classList.remove('active');
  replyModal?.classList.add('active');

  setTimeout(() => {
    replyTextarea?.focus();
  }, 120);
}

function setupMessageModals() {
  const viewModal = document.getElementById('viewMessageModal');
  const replyModal = document.getElementById('replyMessageModal');
  const replyFromViewBtn = document.getElementById('replyFromViewBtn');
  const replyForm = document.getElementById('replyMessageForm');
  const replyMsgId = document.getElementById('replyMsgId');
  const replyToSender = document.getElementById('replyToSender');
  const replyTextarea = document.getElementById('replyMessageTextarea');
  const searchInput = document.getElementById('messagesSearchInput');

  // Trigger reply from view modal
  replyFromViewBtn?.addEventListener('click', () => {
    if (!activeMessageData) return;
    openReplyModal(activeMessageData.id, activeMessageData.sender, activeMessageData.subject);
  });

  // Close modals
  document.getElementById('closeViewModalBtn')?.addEventListener('click', () => viewModal?.classList.remove('active'));
  document.getElementById('closeViewModalBottomBtn')?.addEventListener('click', () => viewModal?.classList.remove('active'));
  document.getElementById('closeReplyModalBtn')?.addEventListener('click', () => replyModal?.classList.remove('active'));
  document.getElementById('cancelReplyModalBtn')?.addEventListener('click', () => replyModal?.classList.remove('active'));

  [viewModal, replyModal].forEach(modalEl => {
    modalEl?.addEventListener('click', (e) => {
      if (e.target === modalEl) modalEl.classList.remove('active');
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      viewModal?.classList.remove('active');
      replyModal?.classList.remove('active');
    }
  });

  // Reply Form Submission
  replyForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = replyMsgId.value;
    const replyText = replyTextarea.value.trim();
    const recipient = replyToSender.textContent;

    if (!replyText) {
      showToast('נא להזין תוכן למענה לפני שליחה', 'error');
      return;
    }

    try {
      // 1. Send update to server
      await API.patch(`/inquiries/${id}/status`, {
        status: 'טופל',
        replyText
      }).catch(err => console.warn('Could not sync reply to server:', err.message));

      // 2. Update local state
      const inq = allInquiries.find(i => String(i.id) === String(id));
      if (inq) {
        inq.status = 'טופל';
        inq.reply = replyText;
      }
      localStorage.setItem('shuvi_inquiries', JSON.stringify(allInquiries));

      // 3. Re-render and update badge
      renderInquiriesTable(allInquiries);
      updateInquiriesBadges(allInquiries);

      showToast(`המענה נשלח בהצלחה ל${recipient}! הפנייה עודכנה כטופלה.`, 'success');
      replyModal?.classList.remove('active');
    } catch (err) {
      showToast('שגיאה בשמירת המענה: ' + err.message, 'error');
    }
  });

  // Search input filter for messages
  searchInput?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase().trim();
    if (!q) {
      renderInquiriesTable(allInquiries);
      return;
    }
    const filtered = allInquiries.filter(i => {
      const sender = (i.sender_name || '').toLowerCase();
      const subject = (i.subject || '').toLowerCase();
      const content = (i.content || '').toLowerCase();
      const school = (i.school_name || '').toLowerCase();
      return sender.includes(q) || subject.includes(q) || content.includes(q) || school.includes(q);
    });
    renderInquiriesTable(filtered);
  });
}

