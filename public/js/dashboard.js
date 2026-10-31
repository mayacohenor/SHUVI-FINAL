import { API, AuthState, showToast, setupNavigation } from './api.js';

const DEFAULT_CLASS_SCORES = {
  "כיתה ד'2": 140,
  "כיתה ב'1": 120,
  "כיתה ה'3": 110,
  "כיתה ג'2": 90,
  "כיתה א'1": 80,
  "כיתה ו'1": 70
};

// Global state for Dashboard data, drill-down, and trend analysis
let allRegisteredItems = [];
let allUnregisteredItems = [];
let currentDrillDownStatus = null;
let currentDrillDownItems = [];
let trendTimeframe = 'monthly';

// Seasonal trend data
const SEASONAL_TRENDS = {
  monthly: [
    { label: 'ינואר', lost: 38, returned: 32, note: 'פיק חורף - מעילים ומטריות' },
    { label: 'פברואר', lost: 34, returned: 30, note: 'ימי גשם וציוד חם' },
    { label: 'מרץ', lost: 28, returned: 25, note: 'עונת טיולי אביב' },
    { label: 'אפריל', lost: 18, returned: 16, note: 'חופשת פסח' },
    { label: 'מאי', lost: 32, returned: 28, note: 'הכנות לסוף שנה' },
    { label: 'יוני', lost: 42, returned: 35, note: 'סיום שנת לימודים ומסיבות' },
    { label: 'יולי', lost: 15, returned: 12, note: 'קייטנות ומחנות קיץ' },
    { label: 'אוגוסט', lost: 10, returned: 8, note: 'חופש גדול' },
    { label: 'ספטמבר', lost: 48, returned: 39, note: 'פיק פתיחת שנת הלימודים 🎒' },
    { label: 'אוקטובר', lost: 22, returned: 19, note: 'תקופת חגי תשרי' },
    { label: 'נובמבר', lost: 35, returned: 29, note: 'מעבר לשעון חורף' },
    { label: 'דצמבר', lost: 40, returned: 34, note: 'שיא עונת חורף ומעילים' }
  ],
  weekly: [
    { label: 'שבוע 1', lost: 9, returned: 8, note: 'שבוע רגוע' },
    { label: 'שבוע 2', lost: 14, returned: 11, note: 'יום ספורט בית ספרי' },
    { label: 'שבוע 3', lost: 16, returned: 12, note: 'שבוע גשום' },
    { label: 'שבוע 4', lost: 12, returned: 11, note: 'חזרה משבת' },
    { label: 'שבוע 5', lost: 10, returned: 9, note: 'אמצע שבוע' },
    { label: 'שבוע 6', lost: 8, returned: 8, note: 'שגרה מלאה' },
    { label: 'שבוע 7', lost: 18, returned: 15, note: 'טיול שכבתי 🌲' },
    { label: 'שבוע 8', lost: 13, returned: 12, note: 'השבוע הנוכחי' }
  ]
};

document.addEventListener('DOMContentLoaded', async () => {
  setupNavigation('dashboard');

  const user = AuthState.getUser();

  // Guard: Only Admin and Staff (Administrative) can view this screen
  const isAuthorized = user && (user.role === 'admin' || user.role === 'administrative' || user.role === 'staff');
  if (!isAuthorized) {
    showToast('גישה חסומה: נדרשות הרשאות מנהל או סגל בית ספר', 'error');
    setTimeout(() => {
      window.location.href = '/login.html';
    }, 1200);
    return;
  }

  setupEventListeners();

  await loadDashboardData();
  await loadInquiriesCount();
  renderMiniLeaderboard();
  renderTrendChart('monthly');

  // Real-time synchronization
  window.addEventListener('storage', (e) => {
    if (e.key === 'shuvi_class_scores') {
      renderMiniLeaderboard();
    }
    if (e.key === 'shuvi_unregistered_items' || e.key === 'shuvi_items') {
      loadDashboardData();
    }
    if (e.key === 'shuvi_inquiries') {
      loadInquiriesCount();
    }
  });
});

function setupEventListeners() {
  // Refresh button
  document.getElementById('refreshDashboardBtn')?.addEventListener('click', async () => {
    await loadDashboardData();
    await loadInquiriesCount();
    renderMiniLeaderboard();
    renderTrendChart(trendTimeframe);
    showToast('הנתונים עודכנו בהצלחה', 'info');
  });

  // Export CSV button (Header: full or active filtered export)
  document.getElementById('exportCsvBtn')?.addEventListener('click', () => {
    const itemsToExport = currentDrillDownItems.length > 0 ? currentDrillDownItems : getAllCombinedItems();
    const prefix = currentDrillDownStatus ? `shuvi_${currentDrillDownStatus}_items` : 'shuvi_all_items';
    exportItemsToCsv(itemsToExport, prefix);
  });

  // Export Drill-Down CSV button
  document.getElementById('exportDrillDownCsvBtn')?.addEventListener('click', () => {
    const itemsToExport = currentDrillDownItems.length > 0 ? currentDrillDownItems : getAllCombinedItems();
    exportItemsToCsv(itemsToExport, `shuvi_${currentDrillDownStatus || 'drilldown'}_items`);
  });

  // Close Drill-Down button
  document.getElementById('closeDrillDownBtn')?.addEventListener('click', closeDrillDown);

  // Clickable KPI cards for dynamic drill-down
  document.querySelectorAll('.clickable-kpi-card').forEach(card => {
    card.addEventListener('click', () => {
      const statusKey = card.dataset.status;
      if (!statusKey) return;

      if (currentDrillDownStatus === statusKey) {
        closeDrillDown();
      } else {
        openDrillDown(statusKey);
      }
    });
  });

  // Time-Series timeframe select (monthly / weekly)
  document.getElementById('trendTimeframeSelect')?.addEventListener('change', (e) => {
    trendTimeframe = e.target.value;
    renderTrendChart(trendTimeframe);
  });
}

// ========================================================
// 1. DATA AGGREGATION & DASHBOARD LOADING
// ========================================================
async function loadDashboardData() {
  try {
    // 1. Fetch Registered Items
    try {
      const resItems = await API.get('/items');
      allRegisteredItems = resItems.data || [];
    } catch (e) {
      console.warn('Backend /items fetch fallback:', e.message);
      if (allRegisteredItems.length === 0) {
        allRegisteredItems = getFallbackRegisteredItems();
      }
    }

    // 2. Fetch Unregistered Items
    try {
      const resUnreg = await API.get('/unregistered-items');
      allUnregisteredItems = resUnreg.data || [];
    } catch (e) {
      console.warn('Backend /unregistered-items fetch fallback:', e.message);
    }

    // Merge with LocalStorage unregistered items
    try {
      const local = JSON.parse(localStorage.getItem('shuvi_unregistered_items') || '[]');
      local.forEach(loc => {
        if (!allUnregisteredItems.some(i => String(i.id) === String(loc.id))) {
          allUnregisteredItems.push(loc);
        }
      });
    } catch (e) {}

    const unregCount = allUnregisteredItems.length;

    // 3. Fetch Dashboard stats from backend
    let data = null;
    try {
      const res = await API.get('/stats/dashboard');
      data = res.data;
    } catch (e) {
      console.warn('Could not fetch /stats/dashboard, calculating from items:', e.message);
    }

    const lost = data?.statuses?.lost ?? allRegisteredItems.filter(i => i.status === 'Lost').length;
    const waiting = data?.statuses?.waiting ?? allRegisteredItems.filter(i => i.status === 'Waiting for return' || i.status === 'Waiting_for_pickup').length;
    const possession = data?.statuses?.in_possession ?? allRegisteredItems.filter(i => i.status === 'In possession' || i.status === 'Safe').length;
    const returned = data?.statuses?.returned ?? allRegisteredItems.filter(i => i.status === 'Returned').length;
    
    // 4. Calculate "נסרקו ולא הושבו" (Scanned but Not Returned / Open Process Bottlenecks)
    const openProcessItems = calculateScannedNotReturnedItems(allRegisteredItems, allUnregisteredItems);
    const openProcessCount = openProcessItems.length;

    const totalItems = lost + waiting + possession + returned + unregCount;
    const registeredScans = data?.metrics?.registered_scans ?? data?.metrics?.total_scans ?? allRegisteredItems.length;
    const totalPhysicalScans = registeredScans + unregCount;

    // 5. Update Status Metric Cards
    updateText('statLostCount', lost);
    updateText('statWaitingCount', waiting);
    updateText('statScannedNotReturnedCount', openProcessCount);
    updateText('statPossessionCount', possession);
    updateText('statReturnedCount', returned);
    updateText('statUnregisteredCount', unregCount);

    // Update Overall System Health
    updateText('statTotalItems', totalItems);
    updateText('statTotalScans', totalPhysicalScans);
    updateText('statTotalUsers', data?.metrics?.total_users || 12);
    updateText('statTotalSchools', data?.metrics?.total_schools || 3);

    // 6. Render Visual Donut/Pie Chart with Unregistered as distinct data category
    renderDashboardDonutChart({
      possession,
      waiting,
      lost,
      returned,
      unregistered: unregCount,
      total: totalItems
    });

    // 7. Render Category distribution bars (including Unregistered as distinct category)
    const categories = data?.categories || getFallbackCategories(allRegisteredItems);
    renderDashboardCategoryBars(categories, unregCount, totalItems);

    // 8. If a drill-down view is currently open, refresh its contents
    if (currentDrillDownStatus) {
      openDrillDown(currentDrillDownStatus, false);
    }

  } catch (err) {
    showToast(`שגיאה בטעינת לוח הבקרה: ${err.message}`, 'error');
  }
}

// ========================================================
// 2. "נסרקו ולא הושבו" (SCANNED BUT NOT RETURNED) LOGIC
// Finds items where scan/found happened but return cycle is open
// ========================================================
function calculateScannedNotReturnedItems(registeredItems, unregItems) {
  const registeredMatches = registeredItems.filter(item => {
    const st = (item.status || '').toLowerCase();
    const isScannedOrWaiting = (
      st.includes('waiting') ||
      st.includes('pickup') ||
      st.includes('guard') ||
      st.includes('found') ||
      st.includes('ממתין') ||
      st.includes('שומר') ||
      st.includes('נמצא')
    );
    const isClosed = (st === 'returned' || st === 'safe' || st === 'in possession' || st.includes('הושב'));
    return isScannedOrWaiting && !isClosed;
  });

  const unregMatches = unregItems.map(u => ({
    id: u.id,
    tracking_code: `UNREG-${u.id}`,
    name: u.description || `סריקה ללא תגית במאגר (#${u.id})`,
    image_url: u.photo || null,
    category: 'פריט שאינו במאגר',
    status: u.status || 'הושאר בעמדת השומר',
    date: u.scanDate,
    location: u.location || 'עמדת שומר הכניסה',
    isUnregistered: true
  }));

  return [...registeredMatches, ...unregMatches];
}

// ========================================================
// 3. DYNAMIC KPI DRILL-DOWN (פירוט פריטים דינמי)
// ========================================================
function openDrillDown(statusKey, smoothScroll = true) {
  currentDrillDownStatus = statusKey;

  // Highlight active KPI card
  document.querySelectorAll('.clickable-kpi-card').forEach(c => {
    c.classList.toggle('active-kpi', c.dataset.status === statusKey);
  });

  const section = document.getElementById('drillDownSection');
  const titleIcon = document.getElementById('drillDownTitleIcon');
  const titleText = document.getElementById('drillDownTitleText');
  const countBadge = document.getElementById('drillDownCountBadge');
  const tbody = document.getElementById('drillDownTableBody');

  if (!section || !tbody) return;

  let filtered = [];
  let icon = '🔍';
  let title = 'פירוט פריטים';

  switch (statusKey) {
    case 'Lost':
      icon = '💔';
      title = 'פריטים אבודים הממתינים לאיתור (Lost)';
      filtered = allRegisteredItems.filter(i => (i.status || '').toLowerCase() === 'lost');
      break;
    case 'Waiting':
      icon = '🏡';
      title = 'פריטים שנמצאו וממתינים להשבה במזכירות (Waiting for return)';
      filtered = allRegisteredItems.filter(i => {
        const s = (i.status || '').toLowerCase();
        return s.includes('waiting') || s.includes('pickup');
      });
      break;
    case 'OpenProcess':
      icon = '⏳';
      title = 'צוואר בקבוק: פריטים שנסרקו וטרם הושבו לבעליהם (Open Process)';
      filtered = calculateScannedNotReturnedItems(allRegisteredItems, allUnregisteredItems);
      break;
    case 'In possession':
      icon = '🧸';
      title = 'פריטים מאובטחים בחזקת הילדים (In possession / Safe)';
      filtered = allRegisteredItems.filter(i => {
        const s = (i.status || '').toLowerCase();
        return s === 'in possession' || s === 'safe' || s.includes('בטוח');
      });
      break;
    case 'Returned':
      icon = '🎉';
      title = 'פריטים שהושבו בהצלחה לבעליהם (Returned)';
      filtered = allRegisteredItems.filter(i => (i.status || '').toLowerCase() === 'returned');
      break;
    case 'Unregistered':
      icon = '❓';
      title = 'סריקות של פריטים שאינם רשומים במאגר (Unregistered)';
      filtered = allUnregisteredItems.map(u => ({
        id: u.id,
        tracking_code: `UNREG-${u.id}`,
        name: u.description || `פריט שאינו במאגר (#${u.id})`,
        image_url: u.photo || null,
        category: 'ללא תגית רשומה',
        status: u.status || 'הושאר בעמדת השומר',
        created_at: u.scanDate,
        date: u.scanDate,
        location: u.location,
        isUnregistered: true
      }));
      break;
    default:
      filtered = allRegisteredItems;
  }

  currentDrillDownItems = filtered;

  if (titleIcon) titleIcon.textContent = icon;
  if (titleText) titleText.textContent = title;
  if (countBadge) countBadge.textContent = `${filtered.length} פריטים בתצוגה`;

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align:center; padding:2.5rem; color:var(--text-muted);">
          <div style="font-size:2rem; margin-bottom:0.35rem;">✨</div>
          <strong style="color:var(--primary);">אין פריטים בסטטוס זה כרגע</strong>
        </td>
      </tr>
    `;
  } else {
    tbody.innerHTML = filtered.map(item => {
      const code = item.tracking_code || (item.tag_id ? item.tag_id : `SHUVI-${String(item.id).padStart(3, '0')}`);
      const imgUrl = item.image_url || item.picture_url || getSmartFallbackImage(item.name, item.category);
      const childName = item.child_name || item.owner_name || (item.isUnregistered ? 'מוצא חיצוני' : 'תלמיד/ה');
      const location = item.lastLocation || item.location || (item.status === 'Lost' ? 'רחוב הרצל 58' : 'מוסד לימודי אלון');
      const dateStr = formatDateTime(item.date || item.created_at || item.scanDate);

      let badgeClass = 'badge-possession';
      if (item.status === 'Lost') badgeClass = 'badge-lost';
      else if (item.status?.includes('Waiting') || item.status?.includes('pickup') || item.status?.includes('מזכירות')) badgeClass = 'badge-waiting';
      else if (item.status?.includes('שומר') || item.status?.includes('Guard')) badgeClass = 'badge-possession';
      else if (item.status === 'Returned') badgeClass = 'badge-returned';

      return `
        <tr>
          <td data-label="תמונה">
            <img src="${imgUrl}" alt="${escapeHtml(item.name)}" class="drilldown-item-img" onerror="this.src='https://images.unsplash.com/photo-1544816155-12df9643f363?w=120'">
          </td>
          <td data-label="שם הפריט">
            <div>
              <strong style="display:block; color:var(--primary); font-size:0.95rem; font-weight:800;">${escapeHtml(item.name)}</strong>
              <span style="font-size:0.78rem; color:var(--text-muted); font-family:monospace;">${escapeHtml(code)}</span>
            </div>
          </td>
          <td data-label="קטגוריה">
            <span style="font-weight:700; color:var(--primary); font-size:0.86rem;">${escapeHtml(item.category || 'ציוד')}</span>
          </td>
          <td data-label="תאריך / שעת סריקה">
            <span style="font-size:0.84rem; color:var(--text-muted); font-weight:600;">${dateStr}</span>
          </td>
          <td data-label="סטטוס נוכחי">
            <span class="badge ${badgeClass}" style="font-size:0.8rem; padding:0.3rem 0.75rem;">
              ${escapeHtml(translateStatus(item.status))}
            </span>
          </td>
          <td data-label="שייך לילד / מיקום">
            <div style="font-size:0.85rem;">
              <strong style="color:var(--primary);">${escapeHtml(childName)}</strong>
              <div style="font-size:0.78rem; color:var(--text-muted); margin-top:0.15rem;">📍 ${escapeHtml(location)}</div>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  section.style.display = 'block';
  if (smoothScroll) {
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function closeDrillDown() {
  currentDrillDownStatus = null;
  currentDrillDownItems = [];
  document.querySelectorAll('.clickable-kpi-card').forEach(c => c.classList.remove('active-kpi'));
  const section = document.getElementById('drillDownSection');
  if (section) section.style.display = 'none';
}

// ========================================================
// 4. DATA EXPORT TO EXCEL / CSV (ייצוא נתונים מובנה)
// ========================================================
function exportItemsToCsv(items, filenamePrefix = 'shuvi_items_export') {
  if (!items || items.length === 0) {
    showToast('אין נתונים לייצוא עבור סינון זה', 'warning');
    return;
  }

  // Define headers for Excel
  const headers = [
    'מזהה/קוד מעקב',
    'שם הפריט',
    'קטגוריה',
    'סטטוס נוכחי',
    'שייך לילד/בעלים',
    'מוסד לימודים',
    'תאריך ושעת סריקה',
    'מיקום אחרון'
  ];

  const rows = items.map(item => {
    const code = item.tracking_code || (item.tag_id ? item.tag_id : `SHUVI-${String(item.id).padStart(3, '0')}`);
    const name = item.name || '';
    const cat = item.category || 'כללי';
    const st = translateStatus(item.status);
    const owner = item.child_name || item.owner_name || (item.isUnregistered ? 'מוצא אנונימי' : '');
    const school = item.school_name || 'בית ספר יסודי אלון';
    const date = formatDateTime(item.date || item.created_at || item.scanDate);
    const loc = item.lastLocation || item.location || '';

    return [code, name, cat, st, owner, school, date, loc].map(val => {
      const clean = String(val || '').replace(/"/g, '""');
      return `"${clean}"`;
    }).join(',');
  });

  // UTF-8 BOM (\uFEFF) ensures Hebrew characters render properly in Excel
  const csvContent = '\uFEFF' + [headers.map(h => `"${h}"`).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.setAttribute('href', url);
  const dateTag = new Date().toISOString().slice(0, 10);
  link.setAttribute('download', `${filenamePrefix}_${dateTag}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  showToast(`הקובץ יוצא בהצלחה! הורדו ${items.length} רשומות 📥`, 'success');
}

function getAllCombinedItems() {
  const unreg = allUnregisteredItems.map(u => ({
    id: u.id,
    tracking_code: `UNREG-${u.id}`,
    name: `פריט שאינו במאגר (#${u.id})`,
    category: 'ללא תגית רשומה',
    status: u.status || 'הושאר בעמדת השומר',
    date: u.scanDate,
    location: u.location,
    isUnregistered: true
  }));
  return [...allRegisteredItems, ...unreg];
}

// ========================================================
// 5. TIME-SERIES CHART (SEASONALITY TREND ANALYSIS)
// ========================================================
function renderTrendChart(timeframe = 'monthly') {
  const container = document.getElementById('trendChartContainer');
  if (!container) return;

  const dataset = SEASONAL_TRENDS[timeframe] || SEASONAL_TRENDS.monthly;
  const maxVal = Math.max(...dataset.map(d => Math.max(d.lost, d.returned))) || 50;

  container.innerHTML = `
    <div class="trend-bars-wrapper">
      ${dataset.map(item => {
        const lostHeightPct = Math.round((item.lost / maxVal) * 100);
        const retHeightPct = Math.round((item.returned / maxVal) * 100);

        return `
          <div class="trend-col" title="${escapeHtml(item.note)}">
            <div class="trend-bars-pair">
              <!-- Lost Bar -->
              <div class="trend-bar trend-bar-lost" style="height: ${lostHeightPct}%;">
                <span class="trend-val-tooltip">💔 ${item.lost}</span>
              </div>
              <!-- Returned Bar -->
              <div class="trend-bar trend-bar-returned" style="height: ${retHeightPct}%;">
                <span class="trend-val-tooltip">❤️ ${item.returned}</span>
              </div>
            </div>
            <span class="trend-col-label">${escapeHtml(item.label)}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

// ========================================================
// 6. CHARTS & VISUALIZATIONS
// ========================================================
function renderDashboardDonutChart(data) {
  const container = document.getElementById('dashDonutChartContainer');
  const legend = document.getElementById('dashChartLegend');
  if (!container || !legend) return;

  const slices = [
    { name: 'בטוח אצל הילד', count: data.possession, color: '#2E7D32' },
    { name: 'ממתין להשבה', count: data.waiting, color: '#D49B55' },
    { name: 'אבוד', count: data.lost, color: '#E74C3C' },
    { name: 'הושב הביתה', count: data.returned, color: '#2980B9' },
    { name: 'סריקות לא מזוהות', count: data.unregistered, color: '#C0392B' }
  ];

  const total = data.total || 1;
  const r = 45;
  const c = 2 * Math.PI * r;
  let offset = 0;

  const circles = slices.map(s => {
    if (s.count === 0) return '';
    const sliceLen = (s.count / total) * c;
    const currentOffset = offset;
    offset += sliceLen;
    return `
      <circle class="donut-slice"
        cx="60" cy="60" r="${r}"
        fill="transparent"
        stroke="${s.color}"
        stroke-width="24"
        stroke-dasharray="${sliceLen.toFixed(2)} ${(c - sliceLen).toFixed(2)}"
        stroke-dashoffset="-${currentOffset.toFixed(2)}">
        <title>${s.name}: ${s.count} (${Math.round((s.count / total) * 100)}%)</title>
      </circle>
    `;
  }).join('');

  container.innerHTML = `
    <svg class="donut-chart-svg" width="100%" height="100%" viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="${r}" fill="transparent" stroke="#FAF5EF" stroke-width="24" />
      ${circles}
    </svg>
    <div style="position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); text-align:center; pointer-events:none;">
      <span style="font-size:1.35rem; font-weight:900; color:var(--primary); line-height:1; display:block;">${data.total}</span>
      <span style="font-size:0.72rem; font-weight:700; color:var(--text-muted);">סך הכל</span>
    </div>
  `;

  legend.innerHTML = slices.map(s => {
    const pct = total > 0 ? Math.round((s.count / total) * 100) : 0;
    return `
      <div class="chart-legend-item">
        <div style="display:flex; align-items:center; gap:0.5rem;">
          <span class="legend-color-dot" style="background:${s.color};"></span>
          <span style="color:var(--primary); font-size:0.84rem;">${s.name}</span>
        </div>
        <div style="display:flex; align-items:center; gap:0.4rem;">
          <strong style="color:var(--primary); font-size:0.86rem;">${s.count}</strong>
          <span style="color:var(--text-muted); font-size:0.75rem;">(${pct}%)</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderDashboardCategoryBars(dbCategories, unregCount, totalItems) {
  const barList = document.getElementById('categoryBarsList');
  if (!barList) return;

  const categories = dbCategories.map(c => ({
    category: c.category,
    count: parseInt(c.count) || 0
  }));

  if (unregCount > 0 || categories.length === 0) {
    categories.push({
      category: '❓ סריקות לא מזוהות (שאינן במאגר)',
      count: unregCount,
      isUnregistered: true
    });
  }

  const grandTotal = totalItems || 1;

  barList.innerHTML = categories.map(cat => {
    const pct = Math.round((cat.count / grandTotal) * 100);
    const barGradient = cat.isUnregistered
      ? 'linear-gradient(90deg, #E74C3C, #C0392B)'
      : 'linear-gradient(90deg, #D49B55, #6D4C3D)';

    return `
      <div style="margin-bottom:0.75rem;">
        <div class="bar-item-info" style="display:flex; justify-content:space-between; margin-bottom:0.35rem;">
          <span style="font-weight:700; color:${cat.isUnregistered ? '#C0392B' : 'var(--primary)'}; font-size:0.9rem;">
            ${escapeHtml(cat.category)}
          </span>
          <span style="color:var(--text-muted); font-size:0.84rem; font-weight:700;">${cat.count} פריטים (${pct}%)</span>
        </div>
        <div class="progress-track" style="height:9px; background:#FAF5EF; border:1px solid var(--border); border-radius:9999px; overflow:hidden;">
          <div class="progress-fill" style="width: ${pct}%; height:100%; background:${barGradient}; border-radius:9999px; transition:width 0.4s ease;"></div>
        </div>
      </div>
    `;
  }).join('');
}

async function loadInquiriesCount() {
  const statEl = document.getElementById('statInquiriesCount');
  const badgeEl = document.querySelector('.unread-messages-badge');
  if (!statEl) return;

  let count = 0;
  try {
    const res = await API.get('/inquiries');
    const list = res.data || [];
    count = list.filter(i => i.status !== 'resolved').length;
  } catch (err) {
    try {
      const local = JSON.parse(localStorage.getItem('shuvi_inquiries') || '[]');
      count = local.filter(i => i.status !== 'resolved').length;
    } catch (e) {
      count = 0;
    }
  }

  statEl.textContent = count;
  if (badgeEl) {
    badgeEl.textContent = count;
    badgeEl.style.display = count > 0 ? 'inline-flex' : 'none';
  }
}

function renderMiniLeaderboard() {
  const container = document.getElementById('dashLeaderboardList');
  if (!container) return;

  let scores = DEFAULT_CLASS_SCORES;
  try {
    const raw = localStorage.getItem('shuvi_class_scores');
    if (raw) scores = JSON.parse(raw);
  } catch (e) {}

  const sortedClasses = Object.keys(scores).map(name => ({
    name,
    points: parseInt(scores[name], 10) || 0
  })).sort((a, b) => b.points - a.points);

  const topClasses = sortedClasses.slice(0, 4);
  const GOAL_POINTS = 200;

  container.innerHTML = topClasses.map((item, idx) => {
    let medal = '⭐';
    let borderColor = 'var(--border)';
    let bg = '#FFFDF9';

    if (idx === 0) {
      medal = '👑 🥇 מקום 1';
      borderColor = '#F59E0B';
      bg = 'linear-gradient(135deg, #FFFDF4 0%, #FEF3C7 100%)';
    } else if (idx === 1) {
      medal = '🥈 מקום 2';
      borderColor = '#94A3B8';
      bg = '#F8FAFC';
    } else if (idx === 2) {
      medal = '🥉 מקום 3';
      borderColor = '#EA580C';
      bg = '#FFF7ED';
    } else {
      medal = `⭐ מקום ${idx + 1}`;
    }

    const pct = Math.min(100, Math.round((item.points / GOAL_POINTS) * 100));

    return `
      <div style="background:${bg}; border:2px solid ${borderColor}; border-radius:18px; padding:1.15rem; box-shadow:0 4px 12px rgba(109,76,61,0.06); display:flex; flex-direction:column; justify-content:space-between; gap:0.75rem;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-weight:900; font-size:0.85rem; color:var(--primary);">${medal}</span>
          <span class="badge badge-possession" style="font-size:0.82rem; font-weight:800; background:#FFF; border:1px solid var(--border);">${item.points} נק'</span>
        </div>
        <div>
          <strong style="font-size:1.18rem; color:var(--primary); font-weight:800; display:block; margin-bottom:0.25rem;">${escapeHtml(item.name)}</strong>
          <span style="font-size:0.82rem; color:var(--text-muted);">מובילים בהשבת פריטים 🌟</span>
        </div>
        <div>
          <div style="display:flex; justify-content:space-between; font-size:0.78rem; font-weight:700; color:var(--text-muted); margin-bottom:0.35rem;">
            <span>התקדמות ליעד שכבתי</span>
            <span>${pct}%</span>
          </div>
          <div style="height:8px; background:#FAF5EF; border:1px solid var(--border); border-radius:9999px; overflow:hidden;">
            <div style="width:${pct}%; height:100%; background:linear-gradient(90deg, #D49B55, #2E7D32); border-radius:9999px;"></div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// ========================================================
// 7. HELPERS & FORMATTING
// ========================================================
function updateText(elementId, value) {
  const el = document.getElementById(elementId);
  if (el) el.textContent = value;
}

function translateStatus(status) {
  if (!status) return 'בטוח אצל הילד';
  const s = String(status).toLowerCase();
  if (s === 'lost' || s.includes('אבוד')) return '💔 אבוד';
  if (s.includes('waiting') || s.includes('pickup') || s.includes('מזכירות')) return '🏡 ממתין להשבה';
  if (s.includes('guard') || s.includes('שומר')) return '🛡️ הושאר אצל השומר';
  if (s === 'returned' || s.includes('הושב') || s.includes('הוחזר')) return '❤️ הושב הביתה';
  if (s === 'in possession' || s === 'safe' || s.includes('בטוח')) return '🧸 בטוח אצל הילד';
  return status;
}

function formatDateTime(dateStr) {
  if (!dateStr) return 'היום';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleString('he-IL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return String(dateStr);
  }
}

function getSmartFallbackImage(name, category) {
  const n = (name || '').toLowerCase();
  const c = (category || '').toLowerCase();

  if (n.includes('מעיל') || c.includes('ביגוד') || n.includes('קפוצ')) {
    return 'https://images.unsplash.com/photo-1544816155-12df9643f363?w=300';
  }
  if (n.includes('בקבוק') || n.includes('שתייה')) {
    return 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=300';
  }
  if (n.includes('קלמר') || n.includes('עטים')) {
    return 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?w=300';
  }
  if (n.includes('תיק') || n.includes('ילקוט')) {
    return 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=300';
  }
  return 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=300';
}

function getFallbackCategories(items) {
  const map = {};
  items.forEach(i => {
    const cat = i.category || 'ציוד אישי';
    map[cat] = (map[cat] || 0) + 1;
  });
  return Object.keys(map).map(category => ({ category, count: map[category] }));
}

function getFallbackRegisteredItems() {
  return [
    { id: 1, name: 'מעיל שחור מידה 10', tracking_code: 'SHUVI-001', category: 'ביגוד', status: 'Waiting for return', child_name: 'מאיה כהן אור', lastLocation: 'עמדת שומר בית הספר', created_at: new Date().toISOString() },
    { id: 2, name: 'בקבוק שתייה נירוסטה תכלת', tracking_code: 'SHUVI-002', category: 'בקבוקים', status: 'Lost', child_name: 'איתי כהן אור', lastLocation: 'רחוב הרצל 58', created_at: new Date(Date.now() - 3600000).toISOString() },
    { id: 3, name: 'קלמר כחול פוקימון', tracking_code: 'SHUVI-003', category: 'קלמרים', status: 'In possession', child_name: 'דניאל ישראלי', lastLocation: 'כיתה ב׳1', created_at: new Date(Date.now() - 7200000).toISOString() },
    { id: 4, name: 'סווטשירט בית ספר ירוק', tracking_code: 'SHUVI-004', category: 'ביגוד', status: 'Returned', child_name: 'רונן מנהלי', lastLocation: 'הושב הביתה', created_at: new Date(Date.now() - 14400000).toISOString() }
  ];
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
