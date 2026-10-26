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
    { btn: 'tabItemsBtn', section: 'itemsSection' }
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
