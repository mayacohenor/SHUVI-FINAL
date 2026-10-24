import { query } from '../config/db.js';

// In-memory fallback dataset for seamless demo/testing without active DB connection
let mockItems = [
  {
    id: 1,
    tracking_code: 'SHUVI-A101',
    name: 'מעיל יוניקלו כחול',
    category: 'ביגוד',
    image_url: 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400',
    status: 'In possession',
    owner_id: 2,
    child_id: 1,
    child_name: 'איתי כהן',
    school_id: 1,
    notes: 'מידה 10 עם שם רקום בפנים',
    created_at: new Date(Date.now() - 86400000 * 5).toISOString()
  },
  {
    id: 2,
    tracking_code: 'SHUVI-A102',
    name: 'בקבוק מים נירוסטה שחור',
    category: 'בקבוקים',
    image_url: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=400',
    status: 'Lost',
    owner_id: 2,
    child_id: 1,
    child_name: 'איתי כהן',
    school_id: 1,
    notes: 'אבד כנראה במגרש הספורט',
    created_at: new Date(Date.now() - 86400000 * 3).toISOString()
  },
  {
    id: 3,
    tracking_code: 'SHUVI-B201',
    name: 'קלמר סגול פרוותי',
    category: 'ציוד לימודי',
    image_url: 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?w=400',
    status: 'Waiting for return',
    owner_id: 2,
    child_id: 2,
    child_name: 'נועה כהן',
    school_id: 1,
    notes: 'נמצא ליד חדר מחשבים והועבר למזכירות',
    created_at: new Date(Date.now() - 86400000 * 2).toISOString()
  },
  {
    id: 4,
    tracking_code: 'SHUVI-B202',
    name: 'סווטשירט בית ספר אפור',
    category: 'ביגוד',
    image_url: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=400',
    status: 'Returned',
    owner_id: 2,
    child_id: 2,
    child_name: 'נועה כהן',
    school_id: 1,
    notes: 'הוחזר בהצלחה בתאריך 15/10',
    created_at: new Date(Date.now() - 86400000 * 10).toISOString()
  }
];

let mockChildren = [
  { id: 1, parent_id: 2, name: 'איתי כהן', grade_class: 'ה-2' },
  { id: 2, parent_id: 2, name: 'נועה כהן', grade_class: 'ב-1' }
];

let mockScanLogs = [
  {
    id: 1,
    item_id: 2,
    item_name: 'בקבוק מים נירוסטה שחור',
    scanned_by: 'עובר אורח (אנונימי)',
    scanner_method: 'camera',
    scan_action: 'found',
    location_details: 'שער ראשי של בית הספר',
    scanned_at: new Date(Date.now() - 3600000 * 4).toISOString()
  },
  {
    id: 2,
    item_id: 3,
    item_name: 'קלמר סגול פרוותי',
    scanned_by: 'יוסי מזרחי (מזכירות)',
    scanner_method: 'nfc',
    scan_action: 'register',
    location_details: 'מחסן אבדות מזכירות',
    scanned_at: new Date(Date.now() - 3600000 * 12).toISOString()
  }
];

// Get items (filtered by role, child, or status)
export const getItems = async (req, res, next) => {
  try {
    const { childId, status, search } = req.query;
    const userRole = req.user?.role;
    const userId = req.user?.id;

    try {
      let queryText = `
        SELECT i.*, c.name as child_name, s.name as school_name,
               u.first_name || ' ' || u.last_name as owner_name
        FROM items i
        LEFT JOIN children c ON i.child_id = c.id
        LEFT JOIN schools s ON i.school_id = s.id
        LEFT JOIN users u ON i.owner_id = u.id
        WHERE 1=1
      `;
      const params = [];

      // If community user, restrict to their owned items
      if (userRole === 'community' && userId) {
        params.push(userId);
        queryText += ` AND i.owner_id = $${params.length}`;
      }

      if (childId) {
        params.push(childId);
        queryText += ` AND i.child_id = $${params.length}`;
      }

      if (status) {
        params.push(status);
        queryText += ` AND i.status = $${params.length}`;
      }

      if (search) {
        params.push(`%${search}%`);
        queryText += ` AND (i.name ILIKE $${params.length} OR i.tracking_code ILIKE $${params.length})`;
      }

      queryText += ' ORDER BY i.created_at DESC';

      const result = await query(queryText, params);
      return res.json({ success: true, count: result.rows.length, data: result.rows });
    } catch (dbErr) {
      // Fallback
      let filtered = [...mockItems];
      if (userRole === 'community' && userId) {
        filtered = filtered.filter(i => i.owner_id === userId);
      }
      if (childId) {
        filtered = filtered.filter(i => String(i.child_id) === String(childId));
      }
      if (status) {
        filtered = filtered.filter(i => i.status.toLowerCase() === status.toLowerCase());
      }
      if (search) {
        const s = search.toLowerCase();
        filtered = filtered.filter(i => i.name.toLowerCase().includes(s) || i.tracking_code.toLowerCase().includes(s));
      }
      return res.json({ success: true, count: filtered.length, data: filtered });
    }
  } catch (error) {
    next(error);
  }
};

// Get item by QR/NFC tracking code
export const getItemByCode = async (req, res, next) => {
  try {
    const { code } = req.params;

    try {
      const result = await query(`
        SELECT i.*, c.name as child_name, s.name as school_name,
               u.first_name || ' ' || u.last_name as owner_name
        FROM items i
        LEFT JOIN children c ON i.child_id = c.id
        LEFT JOIN schools s ON i.school_id = s.id
        LEFT JOIN users u ON i.owner_id = u.id
        WHERE UPPER(i.tracking_code) = UPPER($1)
      `, [code]);

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'פריט לא נמצא במערכת' });
      }

      return res.json({ success: true, data: result.rows[0] });
    } catch (dbErr) {
      const item = mockItems.find(i => i.tracking_code.toUpperCase() === code.toUpperCase());
      if (!item) {
        return res.status(404).json({ success: false, message: 'פריט לא נמצא במערכת' });
      }
      return res.json({ success: true, data: item });
    }
  } catch (error) {
    next(error);
  }
};

// Create / register new item
export const createItem = async (req, res, next) => {
  try {
    const { name, category, image_url, child_id, notes, status } = req.body;
    const tracking_code = req.body.tracking_code || `SHUVI-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const owner_id = req.user?.id || 2;
    const school_id = req.user?.school_id || 1;
    const itemStatus = status || 'In possession';

    try {
      const result = await query(`
        INSERT INTO items (tracking_code, name, category, image_url, status, owner_id, child_id, school_id, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *
      `, [tracking_code, name, category || 'כללי', image_url, itemStatus, owner_id, child_id, school_id, notes]);

      return res.status(201).json({ success: true, message: 'פריט נרשם בהצלחה', data: result.rows[0] });
    } catch (dbErr) {
      const newItem = {
        id: mockItems.length + 1,
        tracking_code,
        name,
        category: category || 'כללי',
        image_url: image_url || 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400',
        status: itemStatus,
        owner_id,
        child_id: Number(child_id) || 1,
        child_name: child_id === '2' ? 'נועה כהן' : 'איתי כהן',
        school_id,
        notes: notes || '',
        created_at: new Date().toISOString()
      };
      mockItems.unshift(newItem);
      return res.status(201).json({ success: true, message: 'פריט נרשם בהצלחה', data: newItem });
    }
  } catch (error) {
    next(error);
  }
};

// Update item status
export const updateItemStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;

    const validStatuses = ['In possession', 'Lost', 'Waiting for return', 'Returned'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'סטטוס פריט לא תקין' });
    }

    try {
      const result = await query(`
        UPDATE items 
        SET status = $1, notes = COALESCE($2, notes), updated_at = CURRENT_TIMESTAMP
        WHERE id = $3
        RETURNING *
      `, [status, notes, id]);

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'פריט לא נמצא' });
      }
      return res.json({ success: true, message: 'סטטוס עודכן בהצלחה', data: result.rows[0] });
    } catch (dbErr) {
      const item = mockItems.find(i => String(i.id) === String(id));
      if (!item) {
        return res.status(404).json({ success: false, message: 'פריט לא נמצא' });
      }
      item.status = status;
      if (notes) item.notes = notes;
      return res.json({ success: true, message: 'סטטוס עודכן בהצלחה', data: item });
    }
  } catch (error) {
    next(error);
  }
};

// Record a scan (Camera or NFC)
export const recordScan = async (req, res, next) => {
  try {
    const { tracking_code, scanner_method, location_details, scan_action } = req.body;
    const scanned_by_user_id = req.user?.id || null;

    try {
      const itemRes = await query('SELECT * FROM items WHERE UPPER(tracking_code) = UPPER($1)', [tracking_code]);
      if (itemRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'הפריט שנסרק אינו רשום במערכת' });
      }

      const item = itemRes.rows[0];

      // Insert log
      await query(`
        INSERT INTO scan_logs (item_id, scanned_by_user_id, scanner_method, scan_action, location_details)
        VALUES ($1, $2, $3, $4, $5)
      `, [item.id, scanned_by_user_id, scanner_method || 'camera', scan_action || 'found', location_details]);

      // If reported found by someone else, automatically set status to 'Waiting for return' if it was 'Lost'
      if (scan_action === 'found' && item.status === 'Lost') {
        await query("UPDATE items SET status = 'Waiting for return', updated_at = CURRENT_TIMESTAMP WHERE id = $1", [item.id]);
        item.status = 'Waiting for return';
      }

      return res.json({
        success: true,
        message: 'הסריקה נקלטה בהצלחה!',
        item
      });
    } catch (dbErr) {
      const item = mockItems.find(i => i.tracking_code.toUpperCase() === (tracking_code || '').toUpperCase());
      if (!item) {
        return res.status(404).json({ success: false, message: 'הפריט שנסרק אינו רשום במערכת' });
      }

      if (scan_action === 'found' && item.status === 'Lost') {
        item.status = 'Waiting for return';
      }

      const newLog = {
        id: mockScanLogs.length + 1,
        item_id: item.id,
        item_name: item.name,
        scanned_by: req.user?.first_name ? `${req.user.first_name} ${req.user.last_name}` : 'סורק אנונימי',
        scanner_method: scanner_method || 'camera',
        scan_action: scan_action || 'found',
        location_details: location_details || 'מיקום לא צוין',
        scanned_at: new Date().toISOString()
      };
      mockScanLogs.unshift(newLog);

      return res.json({
        success: true,
        message: 'הסריקה נקלטה בהצלחה!',
        item
      });
    }
  } catch (error) {
    next(error);
  }
};

// Get scan history
export const getScanHistory = async (req, res, next) => {
  try {
    try {
      const result = await query(`
        SELECT l.*, i.name as item_name, i.tracking_code,
               COALESCE(u.first_name || ' ' || u.last_name, 'אורח אנונימי') as scanned_by
        FROM scan_logs l
        JOIN items i ON l.item_id = i.id
        LEFT JOIN users u ON l.scanned_by_user_id = u.id
        ORDER BY l.scanned_at DESC
        LIMIT 50
      `);
      return res.json({ success: true, count: result.rows.length, data: result.rows });
    } catch (dbErr) {
      return res.json({ success: true, count: mockScanLogs.length, data: mockScanLogs });
    }
  } catch (error) {
    next(error);
  }
};

// Get children for community parent
export const getChildren = async (req, res, next) => {
  try {
    const parentId = req.user?.id || 2;
    try {
      const result = await query('SELECT * FROM children WHERE parent_id = $1 ORDER BY id ASC', [parentId]);
      return res.json({ success: true, data: result.rows });
    } catch (dbErr) {
      const children = mockChildren.filter(c => c.parent_id === parentId || parentId === 2);
      return res.json({ success: true, data: children });
    }
  } catch (error) {
    next(error);
  }
};
