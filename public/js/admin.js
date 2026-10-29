import { API, AuthState, showToast, setupNavigation } from './api.js';

let allUsers = [];
let allSchools = [];
let allItems = [];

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
  tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:1.5rem;">טוען משתמשים...</td></tr>';

  try {
    const res = await API.get('/users');
    allUsers = res.data || [];
    renderUsers(allUsers);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="9" style="color:red; text-align:center;">שגיאה בטעינת משתמשים: ${err.message}</td></tr>`;
  }
}

function renderUsers(users) {
  const tbody = document.getElementById('usersTableBody');
  if (!tbody) return;

  if (users.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:1.5rem; color:#8b949e;">לא נמצאו משתמשים</td></tr>';
    return;
  }

  tbody.innerHTML = users.map(u => `
    <tr>
      <td>
        <img src="${u.profile_picture || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}" class="table-avatar" alt="${u.first_name}">
      </td>
      <td><strong>${u.first_name} ${u.last_name}</strong></td>
      <td><code>${u.username}</code></td>
      <td>
        <span class="badge ${u.role === 'admin' ? 'badge-returned' : u.role === 'administrative' ? 'badge-waiting' : 'badge-possession'}">
          ${u.role}
        </span>
      </td>
      <td>${u.school_name || 'כללי'}</td>
      <td>${new Date(u.created_at).toLocaleDateString('he-IL')}</td>
      <td><strong>${u.items_scanned_count || 0}</strong></td>
      <td><span style="color:#f85149; font-weight:bold;">${u.items_lost_count || 0}</span></td>
      <td>
        <div class="action-btns">
          <button class="btn btn-secondary btn-sm edit-user-btn" data-id="${u.id}">ערוך</button>
          <button class="btn btn-danger btn-sm delete-user-btn" data-id="${u.id}">מחק</button>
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
    u.role.toLowerCase().includes(q)
  );
  renderUsers(filtered);
}

function setupUserModals() {
  const modal = document.getElementById('userModal');
  const form = document.getElementById('userForm');

  document.getElementById('openAddUserModalBtn')?.addEventListener('click', () => {
    form.reset();
    document.getElementById('editUserId').value = '';
    document.getElementById('userModalTitle').textContent = 'הוספת משתמש חדש';
    modal.classList.add('active');
  });

  document.getElementById('closeUserModalBtn')?.addEventListener('click', () => {
    modal.classList.remove('active');
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editUserId').value;
    const body = {
      first_name: document.getElementById('userFirstName').value.trim(),
      last_name: document.getElementById('userLastName').value.trim(),
      username: document.getElementById('userUsername').value.trim(),
      role: document.getElementById('userRole').value,
      profile_picture: document.getElementById('userProfilePic').value.trim()
    };

    try {
      if (id) {
        await API.put(`/users/${id}`, body);
        showToast('פרטי המשתמש עודכנו בהצלחה', 'success');
      } else {
        await API.post('/users', body);
        showToast('המשתמש נוסף בהצלחה', 'success');
      }
      modal.classList.remove('active');
      await loadUsers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function openEditUser(id) {
  const user = allUsers.find(u => String(u.id) === String(id));
  if (!user) return;

  document.getElementById('editUserId').value = user.id;
  document.getElementById('userFirstName').value = user.first_name;
  document.getElementById('userLastName').value = user.last_name;
  document.getElementById('userUsername').value = user.username;
  document.getElementById('userRole').value = user.role;
  document.getElementById('userProfilePic').value = user.profile_picture || '';
  document.getElementById('userModalTitle').textContent = 'עריכת פרטי משתמש';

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

// ------------------- INQUIRIES & MESSAGES MODALS -------------------
function setupMessageModals() {
  const viewModal = document.getElementById('viewMessageModal');
  const replyModal = document.getElementById('replyMessageModal');
  const viewSender = document.getElementById('viewMsgSender');
  const viewBadge = document.getElementById('viewMsgStatusBadge');
  const viewSchool = document.getElementById('viewMsgSchool');
  const viewDate = document.getElementById('viewMsgDate');
  const viewSubject = document.getElementById('viewMsgSubject');
  const viewContent = document.getElementById('viewMsgContent');
  const replyFromViewBtn = document.getElementById('replyFromViewBtn');

  const replyForm = document.getElementById('replyMessageForm');
  const replyMsgId = document.getElementById('replyMsgId');
  const replyToSender = document.getElementById('replyToSender');
  const replyToSubject = document.getElementById('replyToSubject');
  const replyTextarea = document.getElementById('replyMessageTextarea');
  const inquiriesCountPill = document.getElementById('inquiriesCountPill');
  const searchInput = document.getElementById('messagesSearchInput');

  let activeMessageData = null;

  // Recalculate remaining unread messages and update badges dynamically
  function updateUnreadBadges() {
    const unreadRows = document.querySelectorAll('.message-row[data-status="unread"]');
    const remainingUnread = unreadRows.length;

    // 1. Update the counter pill above the table
    if (inquiriesCountPill) {
      if (remainingUnread > 0) {
        inquiriesCountPill.textContent = `${remainingUnread} פניות חדשות`;
        inquiriesCountPill.style.background = '#FFF5F4';
        inquiriesCountPill.style.color = '#C84B42';
        inquiriesCountPill.style.borderColor = '#E57368';
      } else {
        inquiriesCountPill.textContent = 'כל הפניות נקראו ✓';
        inquiriesCountPill.style.background = '#EEF7F2';
        inquiriesCountPill.style.color = '#2E7D5B';
        inquiriesCountPill.style.borderColor = '#A2D6BC';
      }
    }

    // 2. Update all unread badges across the UI (tab button & dashboard cards)
    document.querySelectorAll('.unread-messages-badge').forEach(badge => {
      if (remainingUnread > 0) {
        badge.textContent = remainingUnread;
        badge.style.display = 'flex';
      } else {
        badge.style.display = 'none';
      }
    });

    // 3. Update dashboard stat if present
    const statInquiriesCount = document.getElementById('statInquiriesCount');
    if (statInquiriesCount) {
      statInquiriesCount.textContent = remainingUnread;
    }
  }

  // Instantly mark a message as read in UI and decrement badge
  function markMessageAsRead(msgId) {
    const row = document.querySelector(`.message-row[data-id="${msgId}"]`);
    if (!row) return;

    if (row.dataset.status === 'unread') {
      // 1. Update internal state
      row.dataset.status = 'read';

      // 2. Remove visual unread indicator (remove bold, change background)
      row.classList.remove('unread-row');

      // 3. Update the envelope status pill to open envelope / read
      const statusTd = row.querySelector('td:first-child');
      if (statusTd) {
        statusTd.innerHTML = '<span class="status-pill status-seen">נקרא 📭</span>';
      }

      // 4. Update View Modal badge if open
      if (viewBadge) {
        viewBadge.textContent = 'נקרא 📭';
        viewBadge.className = 'status-pill status-seen';
      }

      // 5. Decrement and update badges
      updateUnreadBadges();
    }
  }

  // 1. Open View Modal on Row Click & Mark as Read
  document.querySelectorAll('.message-row.clickable-row').forEach(row => {
    row.addEventListener('click', (e) => {
      // If clicked on reply button or disabled button, handle via button handler
      if (e.target.closest('.reply-btn') || e.target.closest('button')) {
        return;
      }

      const msgId = row.dataset.id;
      // Mark as read immediately on interaction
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

  // 2. Open Reply Modal Function (and also mark as read)
  function openReplyModal(msgId, sender, subject) {
    markMessageAsRead(msgId);

    if (replyMsgId) replyMsgId.value = msgId;
    if (replyToSender) replyToSender.textContent = sender;
    if (replyToSubject) replyToSubject.textContent = subject;
    if (replyTextarea) {
      replyTextarea.value = '';
    }

    viewModal?.classList.remove('active');
    replyModal?.classList.add('active');

    setTimeout(() => {
      replyTextarea?.focus();
    }, 120);
  }

  // 3. Trigger Reply Modal from table row buttons
  document.querySelectorAll('.reply-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const msgId = btn.dataset.id;
      const sender = btn.dataset.sender;
      const subject = btn.dataset.subject;
      openReplyModal(msgId, sender, subject);
    });
  });

  // 4. Trigger Reply Modal from inside View Modal
  replyFromViewBtn?.addEventListener('click', () => {
    if (!activeMessageData) return;
    openReplyModal(activeMessageData.id, activeMessageData.sender, activeMessageData.subject);
  });

  // 5. Close Buttons
  document.getElementById('closeViewModalBtn')?.addEventListener('click', () => {
    viewModal?.classList.remove('active');
  });
  document.getElementById('closeViewModalBottomBtn')?.addEventListener('click', () => {
    viewModal?.classList.remove('active');
  });

  document.getElementById('closeReplyModalBtn')?.addEventListener('click', () => {
    replyModal?.classList.remove('active');
  });
  document.getElementById('cancelReplyModalBtn')?.addEventListener('click', () => {
    replyModal?.classList.remove('active');
  });

  // 6. Close on backdrop click & Escape key
  [viewModal, replyModal].forEach(modalEl => {
    modalEl?.addEventListener('click', (e) => {
      if (e.target === modalEl) {
        modalEl.classList.remove('active');
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      viewModal?.classList.remove('active');
      replyModal?.classList.remove('active');
    }
  });

  // 7. Handle Reply Form Submission
  replyForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = replyMsgId.value;
    const replyText = replyTextarea.value.trim();
    const recipient = replyToSender.textContent;

    if (!replyText) {
      showToast('נא להזין תוכן למענה לפני שליחה', 'error');
      return;
    }

    // Mock flow: Log reply details
    console.log(`[Admin Inquiry Reply] Message ID: ${id} | Recipient: ${recipient} | Reply: "${replyText}"`);

    // Show pleasant user feedback toast
    showToast(`המענה נשלח בהצלחה ל${recipient}! הפנייה עודכנה כטופלה.`, 'success');

    // Update row in DOM as handled/replied
    const row = document.querySelector(`.message-row[data-id="${id}"]`);
    if (row) {
      row.dataset.status = 'replied';
      row.classList.remove('unread-row');

      // Update status column to 'טופל'
      const statusTd = row.querySelector('td:first-child');
      if (statusTd) {
        statusTd.innerHTML = '<span class="status-pill status-read">טופל ✓</span>';
      }

      // Update action column
      const actionTd = row.querySelector('td:last-child');
      if (actionTd) {
        actionTd.innerHTML = '<button type="button" class="btn btn-secondary btn-sm" disabled style="opacity:0.6;">סגור</button>';
      }
    }

    // Update badges
    updateUnreadBadges();

    // Close modal
    replyModal?.classList.remove('active');
  });

  // 8. Search input filter for messages
  searchInput?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase().trim();
    document.querySelectorAll('.message-row').forEach(row => {
      const sender = (row.dataset.sender || '').toLowerCase();
      const subject = (row.dataset.subject || '').toLowerCase();
      const content = (row.dataset.content || '').toLowerCase();
      const school = (row.dataset.school || '').toLowerCase();
      const match = sender.includes(q) || subject.includes(q) || content.includes(q) || school.includes(q);
      row.style.display = match ? '' : 'none';
    });
  });
}

