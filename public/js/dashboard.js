import { API, AuthState, showToast, setupNavigation } from './api.js';

document.addEventListener('DOMContentLoaded', async () => {
  setupNavigation('dashboard');

  const user = AuthState.getUser();

  // Guard: Only Admin and Administrative can view this screen
  if (!user || (user.role !== 'admin' && user.role !== 'administrative')) {
    showToast('גישה חסומה: נדרשות הרשאות מנהל או סגל בית ספר', 'error');
    setTimeout(() => {
      window.location.href = '/login.html';
    }, 1200);
    return;
  }

  await loadDashboardData();

  document.getElementById('refreshDashboardBtn')?.addEventListener('click', async () => {
    await loadDashboardData();
    showToast('הנתונים עודכנו בהצלחה', 'info');
  });
});

async function loadDashboardData() {
  try {
    const res = await API.get('/stats/dashboard');
    const data = res.data;

    // Update 4 status metrics
    document.getElementById('statLostCount').textContent = data.statuses.lost;
    document.getElementById('statWaitingCount').textContent = data.statuses.waiting;
    document.getElementById('statPossessionCount').textContent = data.statuses.in_possession;
    document.getElementById('statReturnedCount').textContent = data.statuses.returned;

    // Overall metrics
    document.getElementById('statTotalItems').textContent = data.statuses.total;
    document.getElementById('statTotalScans').textContent = data.metrics.total_scans;
    document.getElementById('statTotalUsers').textContent = data.metrics.total_users;
    document.getElementById('statTotalSchools').textContent = data.metrics.total_schools;

    // Render Category distribution bars
    const barList = document.getElementById('categoryBarsList');
    if (barList) {
      const categories = data.categories || [];
      const totalItems = data.statuses.total || 1;

      if (categories.length === 0) {
        barList.innerHTML = '<div style="color:#8b949e; text-align:center;">אין נתוני קטגוריות זמינים</div>';
      } else {
        barList.innerHTML = categories.map(cat => {
          const pct = Math.round((cat.count / totalItems) * 100);
          return `
            <div>
              <div class="bar-item-info">
                <span style="font-weight:600; color:#f0f6fc;">${cat.category}</span>
                <span style="color:#8b949e;">${cat.count} פריטים (${pct}%)</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width: ${pct}%;"></div>
              </div>
            </div>
          `;
        }).join('');
      }
    }
  } catch (err) {
    showToast(`שגיאה בטעינת לוח הבקרה: ${err.message}`, 'error');
  }
}
