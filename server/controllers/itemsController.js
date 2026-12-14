import { query } from '../config/db.js';
import { SYSTEM_ROLES } from '../config/roles.js';
import { sendItemScannedNotification, ensureNotificationsTable } from '../services/notificationService.js';

let anonymousChatsReady = false;
async function ensureAnonymousChatsTable() {
  if (anonymousChatsReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS anonymous_chats (
      chat_id SERIAL PRIMARY KEY,
      item_id INTEGER,
      tag_id VARCHAR(64),
      messages JSONB NOT NULL DEFAULT '[]'::jsonb,
      status VARCHAR(30) NOT NULL DEFAULT 'Open',
      closed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await query(`ALTER TABLE anonymous_chats ADD COLUMN IF NOT EXISTS item_id INTEGER`).catch(() => {});
  await query(`ALTER TABLE anonymous_chats ADD COLUMN IF NOT EXISTS tag_id VARCHAR(64)`).catch(() => {});
  await query(`ALTER TABLE anonymous_chats ADD COLUMN IF NOT EXISTS messages JSONB NOT NULL DEFAULT '[]'::jsonb`).catch(() => {});
  await query(`ALTER TABLE anonymous_chats ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'Open'`).catch(() => {});
  await query(`ALTER TABLE anonymous_chats ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ`).catch(() => {});
  await query(`ALTER TABLE anonymous_chats ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`).catch(() => {});
  anonymousChatsReady = true;
}

// Helper to normalize DB status to Client status representation
function normalizeItemStatus(dbStatus) {
  if (!dbStatus) return 'In possession';
  const s = dbStatus.toLowerCase();
  if (s === 'safe') return 'In possession';
  if (s === 'lost') return 'Lost';
  if (s.includes('waiting') || s.includes('pickup')) return 'Waiting for return';
  if (s === 'returned') return 'Returned';
  return dbStatus;
}

// Helper to convert Client status back to DB status
function toDbStatus(clientStatus) {
  if (!clientStatus) return 'Safe';
  const s = clientStatus.toLowerCase();
  if (s === 'in possession' || s === 'safe') return 'Safe';
  if (s === 'lost') return 'Lost';
  if (s.includes('waiting')) return 'Waiting_for_pickup';
  if (s === 'returned') return 'Returned';
  return clientStatus;
}

// Smart matching images based on item name and category
export function getSmartFallbackImage(name = '', category = '') {
  const text = `${name} ${category}`.toLowerCase();
  
  if (text.includes('אוזניות') || text.includes('headphone') || text.includes('airpod') || text.includes('earbud')) {
    return 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('מעיל') || text.includes('גשם') || text.includes('חורף')) {
    return 'https://images.unsplash.com/photo-1544022613-e87ca75a784a?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('סוודר') || text.includes('סווטשירט') || text.includes('קפוצ') || text.includes('פוקס')) {
    return 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('כובע') || text.includes('צמר')) {
    return 'https://images.unsplash.com/photo-1576871337622-98d48d1cf531?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('צעיף')) {
    return 'https://images.unsplash.com/photo-1608256246200-53e635b5b65f?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('כפפות')) {
    return 'https://images.unsplash.com/photo-1584285418504-0051b3d37704?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('בקבוק') || text.includes('תרמי') || text.includes('תרמוס')) {
    return 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('קלמר')) {
    return 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('מחשבון')) {
    return 'https://images.unsplash.com/photo-1594980596870-8aa52a78d8cd?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('טושים') || text.includes('מרקר') || text.includes('צבעים')) {
    return 'https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('מחברת') || text.includes('יומן') || text.includes('פנקס') || text.includes('קלסר')) {
    return 'https://images.unsplash.com/photo-1531346878377-a5be20888e57?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('תיק') || text.includes('ילקוט') || text.includes('פאוץ')) {
    return 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('מפתח') || text.includes('מפתחות')) {
    return 'https://images.unsplash.com/photo-1582139329536-e7284fece509?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('כדור') || text.includes('ספורט')) {
    return 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('משקפי')) {
    return 'https://images.unsplash.com/photo-1511499767150-a48a237f0083?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('דיסק') || text.includes('usb')) {
    return 'https://images.unsplash.com/photo-1617042375876-a13e36732a04?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('שעון')) {
    return 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('מטריה') || text.includes('מטרייה')) {
    return 'https://images.unsplash.com/photo-1517685352821-92cf88aee5a5?w=500&auto=format&fit=crop&q=80';
  }
  if (text.includes('אופניים') || text.includes('bike')) {
    return '/assets/images/אופניים.jpeg';
  }
  if (text.includes('טלפון') || text.includes('נייד') || text.includes('phone')) {
    return '/assets/images/טלפון נייד.jpeg';
  }
  if (text.includes('כדורגל') || text.includes('soccer')) {
    return '/assets/images/כדורגל ירוק כחול.jpeg';
  }
  if (text.includes('קורקינט שחור')) {
    return '/assets/images/קורקינט שחור.jpeg';
  }
  if (text.includes('קורקינט') || text.includes('scooter')) {
    return '/assets/images/קורקינט.jpeg';
  }
  if (text.includes('כוכבים') || text.includes('תיק גב כוכבים')) {
    return '/assets/images/תיק גב כוכבים.jpeg';
  }
  if (text.includes('אוכל') || text.includes('בנטו')) {
    return 'https://images.unsplash.com/photo-1590496793929-36417d3117de?w=500&auto=format&fit=crop&q=80';
  }

  return 'https://images.unsplash.com/photo-1544022613-e87ca75a784a?w=500&auto=format&fit=crop&q=80';
}

export function getItemImages(primaryImage, itemExplicitImages = null) {
  if (Array.isArray(itemExplicitImages) && itemExplicitImages.length > 0) {
    return itemExplicitImages.filter(Boolean);
  }
  if (primaryImage) {
    return [primaryImage];
  }
  return [];
}

export function getItemHistory(status, dateStr = '29.10.2026', itemId = 1) {
  const normStatus = normalizeItemStatus(status);

  if (normStatus === 'Lost') {
    return [
      { status: 'אצל הילד/ה', date: '25.10.2026', note: 'נרשם במערכת' },
      { status: 'אבוד', date: '29.10.2026', note: 'דווח כאבוד על ידי ההורה' }
    ];
  }

  if (normStatus === 'Waiting for return' || normStatus === 'Waiting_for_pickup') {
    return [
      { status: 'אצל הילד/ה', date: '20.10.2026', note: 'נרשם במערכת' },
      { status: 'אבוד', date: '26.10.2026', note: 'דווח כאבוד' },
      { status: 'ממתין להשבה', date: '29.10.2026', note: 'נסרק ונמצא במזכירות' }
    ];
  }

  if (normStatus === 'Returned') {
    return [
      { status: 'אצל הילד/ה', date: '18.10.2026', note: 'נרשם במערכת' },
      { status: 'אבוד', date: '24.10.2026', note: 'דווח כאבוד' },
      { status: 'ממתין להשבה', date: '27.10.2026', note: 'נמצא במזכירות' },
      { status: 'הושב הביתה', date: '29.10.2026', note: 'הושב בהצלחה למשפחה' }
    ];
  }

  return [
    { status: 'אצל הילד/ה', date: '29.10.2026', note: 'הפריט בטוח ומוגן במערכת' }
  ];
}

// -------------------------------------------------------------
// GET /api/items (Authenticated: Admin=all, Staff=own school, Parent=own/children)
// -------------------------------------------------------------
export const getItems = async (req, res, next) => {
  try {
    const userRole = req.user?.canonicalRole;
    const userId = req.user?.id;
    const userSchoolId = req.user?.school_id;

    if (userRole === SYSTEM_ROLES.GUEST) {
      return res.status(403).json({
        success: false,
        message: 'אורחים מורשים לפעולות סריקה ציבוריות בלבד'
      });
    }

    let queryText = `
      SELECT 
        i.item_id as id,
        i.name,
        i.category,
        i.picture_url,
        i.status as db_status,
        i.user_id,
        t.tag_id as tracking_code,
        u.name as owner_name,
        u.role as owner_role,
        u.school_id,
        s.name as school_name,
        loc.location as last_location,
        CURRENT_DATE as created_at
      FROM items i
      LEFT JOIN tags t ON i.item_id = t.item_id
      LEFT JOIN users u ON i.user_id = u.user_id
      LEFT JOIN schools s ON u.school_id = s.school_id
      LEFT JOIN LATERAL (
        SELECT location
        FROM found_incidents fi
        WHERE UPPER(fi.tag_id) = UPPER(t.tag_id) AND fi.location IS NOT NULL AND fi.location != ''
        ORDER BY fi.scan_date DESC LIMIT 1
      ) loc ON true
      WHERE 1=1
    `;
    const params = [];

    // Ownership & Authorization Scoping
    if (userRole === SYSTEM_ROLES.STAFF) {
      // Scope staff strictly to their own school_id
      params.push(userSchoolId);
      queryText += ` AND u.school_id = $${params.length}`;
    } else if (userRole === SYSTEM_ROLES.PARENT || userRole === SYSTEM_ROLES.STUDENT) {
      // Scope parents strictly to their own items or their children's items
      params.push(userId);
      queryText += ` AND (i.user_id = $${params.length} OR i.user_id IN (SELECT user_id FROM users WHERE parent_id = $${params.length}))`;
    }
    // Admin sees all items

    const { childId, status, search } = req.query;
    if (childId) {
      params.push(parseInt(childId, 10));
      queryText += ` AND i.user_id = $${params.length}`;
    }

    if (status) {
      const dbStatus = toDbStatus(status);
      params.push(dbStatus);
      queryText += ` AND LOWER(i.status) = LOWER($${params.length})`;
    }

    if (search) {
      params.push(`%${search.trim()}%`);
      queryText += ` AND (i.name ILIKE $${params.length} OR t.tag_id ILIKE $${params.length})`;
    }

    queryText += ' ORDER BY i.item_id DESC LIMIT 100';

    const result = await query(queryText, params);
    const items = result.rows.map(item => {
      const primaryImg = item.picture_url || getSmartFallbackImage(item.name, item.category);
      const normalizedStatus = normalizeItemStatus(item.db_status);
      const images = getItemImages(primaryImg, item.name, item.category);
      const history = getItemHistory(normalizedStatus, '29.10.2026', item.id);
      const resolvedLocation = item.last_location || (normalizedStatus === 'Lost' ? 'רחוב אברהם קרן 43' : null);

      return {
        ...item,
        image_url: primaryImg,
        images,
        history,
        status: normalizedStatus,
        lastLocation: resolvedLocation,
        lastSeenAddress: resolvedLocation,
        child_name: item.owner_name,
        child_id: item.user_id
      };
    });

    return res.json({ success: true, count: items.length, data: items });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// GET /api/items/code/:code (Public / Anonymous scan route)
// -------------------------------------------------------------
export const getItemByCode = async (req, res, next) => {
  try {
    const { code } = req.params;

    const result = await query(`
      SELECT 
        i.item_id as id,
        i.name,
        i.category,
        i.picture_url,
        i.status as db_status,
        i.user_id,
        t.tag_id as tracking_code,
        u.name as owner_name,
        s.name as school_name
      FROM tags t
      JOIN items i ON t.item_id = i.item_id
      LEFT JOIN users u ON i.user_id = u.user_id
      LEFT JOIN schools s ON u.school_id = s.school_id
      WHERE UPPER(t.tag_id) = UPPER($1) OR UPPER(CAST(i.item_id AS TEXT)) = UPPER($1)
      LIMIT 1
    `, [code.trim()]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'פריט לא נמצא במערכת' });
    }

    const item = result.rows[0];
    const primaryImg = item.picture_url || getSmartFallbackImage(item.name, item.category);
    const normalizedStatus = normalizeItemStatus(item.db_status);
    const images = getItemImages(primaryImg, item.name, item.category);
    const history = getItemHistory(normalizedStatus, '29.10.2026', item.id);

    const formatted = {
      ...item,
      image_url: primaryImg,
      images,
      history,
      status: normalizedStatus,
      child_name: item.owner_name
    };

    if (normalizedStatus !== 'Returned') {
      try {
        const locRes = await query(`
          SELECT location FROM found_incidents 
          WHERE UPPER(tag_id) = UPPER($1) AND location IS NOT NULL AND location != ''
          ORDER BY scan_date DESC LIMIT 1
        `, [item.tracking_code]);
        if (locRes.rows.length > 0 && locRes.rows[0].location) {
          formatted.last_location = locRes.rows[0].location;
        }
      } catch (locErr) {
        console.warn('Could not query last location:', locErr.message);
      }
    }

    return res.json({ success: true, data: formatted });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// POST /api/items (Register new item with ownership verification)
// -------------------------------------------------------------
export const createItem = async (req, res, next) => {
  try {
    const userRole = req.user?.canonicalRole;
    const userId = req.user?.id;
    const { name, category, image_url, child_id, status } = req.body;

    if (!name) {
      return res.status(400).json({ success: false, message: 'נא להזין שם פריט' });
    }

    let targetUserId = userId;

    if (child_id) {
      const childIdInt = parseInt(child_id, 10);
      // Ownership check for target child:
      if (userRole === SYSTEM_ROLES.PARENT) {
        const childCheck = await query(
          'SELECT user_id FROM users WHERE user_id = $1 AND (parent_id = $2 OR user_id = $2)',
          [childIdInt, userId]
        );
        if (childCheck.rows.length === 0) {
          return res.status(403).json({
            success: false,
            message: 'אינך מורשה לרשום פריט עבור ילד/ה שאינם משויכים לחשבונך'
          });
        }
        targetUserId = childIdInt;
      } else if (userRole === SYSTEM_ROLES.STAFF) {
        const staffCheck = await query(
          'SELECT user_id FROM users WHERE user_id = $1 AND school_id = $2',
          [childIdInt, req.user.school_id]
        );
        if (staffCheck.rows.length === 0) {
          return res.status(403).json({
            success: false,
            message: 'אינך מורשה לרשום פריט עבור תלמיד שאינו משויך לבית הספר שלך'
          });
        }
        targetUserId = childIdInt;
      } else {
        targetUserId = childIdInt;
      }
    }

    const dbStatus = toDbStatus(status || 'Safe');
    const finalImageUrl = image_url || getSmartFallbackImage(name, category);

    const itemResult = await query(`
      INSERT INTO items (user_id, name, category, picture_url, status)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [targetUserId, name.trim(), category || 'כללי', finalImageUrl, dbStatus]);

    const newItem = itemResult.rows[0];
    const tagCode = `SHUVI-${String(newItem.item_id).padStart(3, '0')}`;

    // Insert tag
    await query(`
      INSERT INTO tags (tag_id, item_id, status)
      VALUES ($1, $2, 'Active')
      ON CONFLICT (tag_id) DO NOTHING
    `, [tagCode, newItem.item_id]);

    return res.status(201).json({
      success: true,
      message: 'הפריט נרשם בהצלחה במערכת',
      data: {
        id: newItem.item_id,
        name: newItem.name,
        category: newItem.category,
        image_url: newItem.picture_url || finalImageUrl,
        status: normalizeItemStatus(newItem.status),
        tracking_code: tagCode
      }
    });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// PUT /api/items/:id (Update item details with ownership check)
// -------------------------------------------------------------
export const updateItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userRole = req.user?.canonicalRole;
    const userId = req.user?.id;

    // Check item existence and ownership
    const itemRes = await query(`
      SELECT i.*, u.school_id, u.parent_id
      FROM items i
      LEFT JOIN users u ON i.user_id = u.user_id
      WHERE i.item_id = $1
    `, [id]);

    if (itemRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'פריט לא נמצא' });
    }

    const item = itemRes.rows[0];

    // Ownership & Authorization enforcement
    if (userRole === SYSTEM_ROLES.PARENT) {
      const isOwner = (item.user_id === userId || item.parent_id === userId);
      if (!isOwner) {
        return res.status(403).json({
          success: false,
          message: 'גישה נדחתה: אינך מורשה לערוך פריט זה'
        });
      }
    } else if (userRole === SYSTEM_ROLES.STAFF) {
      if (item.school_id !== req.user?.school_id) {
        return res.status(403).json({
          success: false,
          message: 'גישה נדחתה: אינך מורשה לערוך פריט של בית ספר אחר'
        });
      }
    } else if (userRole !== SYSTEM_ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'גישה נדחתה' });
    }

    const { name, category, image_url, status } = req.body;
    const dbStatus = status ? toDbStatus(status) : null;
    const finalImg = image_url || (name ? getSmartFallbackImage(name, category) : null);

    const result = await query(`
      UPDATE items
      SET name = COALESCE($1, name),
          category = COALESCE($2, category),
          picture_url = COALESCE($3, picture_url),
          status = COALESCE($4, status)
      WHERE item_id = $5
      RETURNING *
    `, [name ? name.trim() : null, category || null, finalImg, dbStatus, id]);

    return res.json({
      success: true,
      message: 'הפריט עודכן בהצלחה',
      data: {
        ...result.rows[0],
        image_url: result.rows[0].picture_url,
        status: normalizeItemStatus(result.rows[0].status)
      }
    });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// DELETE /api/items/:id (Delete item with ownership check)
// -------------------------------------------------------------
export const deleteItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userRole = req.user?.canonicalRole;
    const userId = req.user?.id;

    // Check item existence and ownership
    const itemRes = await query(`
      SELECT i.*, u.school_id, u.parent_id
      FROM items i
      LEFT JOIN users u ON i.user_id = u.user_id
      WHERE i.item_id = $1
    `, [id]);

    if (itemRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'פריט לא נמצא' });
    }

    const item = itemRes.rows[0];

    // Ownership & Authorization enforcement
    if (userRole === SYSTEM_ROLES.PARENT) {
      const isOwner = (item.user_id === userId || item.parent_id === userId);
      if (!isOwner) {
        return res.status(403).json({
          success: false,
          message: 'גישה נדחתה: אינך מורשה למחוק פריט זה'
        });
      }
    } else if (userRole === SYSTEM_ROLES.STAFF) {
      if (item.school_id !== req.user?.school_id) {
        return res.status(403).json({
          success: false,
          message: 'גישה נדחתה: אינך מורשה למחוק פריט של בית ספר אחר'
        });
      }
    } else if (userRole !== SYSTEM_ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'גישה נדחתה' });
    }

    await query('DELETE FROM found_incidents WHERE tag_id IN (SELECT tag_id FROM tags WHERE item_id = $1)', [id]);
    await query('DELETE FROM tags WHERE item_id = $1', [id]);
    await query('DELETE FROM items WHERE item_id = $1', [id]);

    return res.json({ success: true, message: 'הפריט נמחק בהצלחה' });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// PATCH /api/items/:id/status (Update item status with role/ownership check)
// -------------------------------------------------------------
export const updateItemStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userRole = req.user?.canonicalRole;
    const userId = req.user?.id;
    const { status, location_details } = req.body;

    const itemRes = await query(`
      SELECT i.*, u.school_id, u.parent_id
      FROM items i
      LEFT JOIN users u ON i.user_id = u.user_id
      WHERE i.item_id = $1
    `, [id]);

    if (itemRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'פריט לא נמצא' });
    }

    const item = itemRes.rows[0];

    // Authorization checks:
    if (userRole === SYSTEM_ROLES.PARENT) {
      const isOwner = (item.user_id === userId || item.parent_id === userId);
      if (!isOwner) {
        return res.status(403).json({
          success: false,
          message: 'גישה נדחתה: אינך מורשה לעדכן סטטוס של פריט זה'
        });
      }
    } else if (userRole === SYSTEM_ROLES.STAFF) {
      if (item.school_id !== req.user?.school_id) {
        return res.status(403).json({
          success: false,
          message: 'גישה נדחתה: אינך מורשה לעדכן פריט של בית ספר אחר'
        });
      }
    } else if (userRole !== SYSTEM_ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'גישה נדחתה' });
    }

    const dbStatus = toDbStatus(status);

    const result = await query(`
      UPDATE items 
      SET status = $1
      WHERE item_id = $2
      RETURNING *
    `, [dbStatus, id]);

    const updatedStatus = normalizeItemStatus(result.rows[0].status);
    const updatedHistory = getItemHistory(updatedStatus, '29.10.2026', result.rows[0].item_id);

    let chatClosed = false;
    if (updatedStatus === 'Returned') {
      await query(`
        UPDATE found_incidents 
        SET status = 'Resolved'
        WHERE tag_id IN (SELECT tag_id FROM tags WHERE item_id = $1)
      `, [id]).catch(e => console.warn('Could not resolve incidents:', e.message));

      // FR-05 (US-05): Automatically close & reset anonymous chat room upon item return
      try {
        await ensureAnonymousChatsTable();
        const closureMsg = JSON.stringify([{
          sender_role: 'system',
          text: '❤️ הפריט הושב הביתה! חדר הצ׳אט האנונימי נסגר ואופס אוטומטית לשמירה על פרטיות.',
          timestamp: new Date().toISOString()
        }]);
        const closeRes = await query(`
          UPDATE anonymous_chats
          SET status = 'Closed',
              closed_at = CURRENT_TIMESTAMP,
              messages = COALESCE(messages, '[]'::jsonb) || $2::jsonb
          WHERE item_id = $1 AND status = 'Open'
          RETURNING chat_id
        `, [id, closureMsg]);
        chatClosed = closeRes.rows.length > 0;
      } catch (chatErr) {
        console.warn('Could not close anonymous chat room:', chatErr.message);
      }
    } else if (location_details) {
      const tagRes = await query('SELECT tag_id FROM tags WHERE item_id = $1 LIMIT 1', [id]);
      if (tagRes.rows.length > 0) {
        await query(`
          INSERT INTO found_incidents (tag_id, finder_user_id, scan_date, location, status)
          VALUES ($1, $2, CURRENT_TIMESTAMP, $3, 'Open')
        `, [tagRes.rows[0].tag_id, userId || 4, location_details]).catch(e => console.warn('Could not record incident location:', e.message));
      }
    }

    return res.json({
      success: true,
      message: chatClosed
        ? 'סטטוס הפריט עודכן להושב וחדר הצ׳אט האנונימי נסגר אוטומטית'
        : 'סטטוס הפריט עודכן בהצלחה',
      chatClosed,
      data: {
        id: result.rows[0].item_id,
        status: updatedStatus,
        lastLocation: updatedStatus === 'Lost' ? 'רחוב אברהם קרן 43' : null,
        history: updatedHistory
      }
    });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// POST /api/items/scan (Public scan route - open to all, FR-01 & FR-02)
// -------------------------------------------------------------
export const recordScan = async (req, res, next) => {
  try {
    const { tracking_code, location_details } = req.body;
    const finderId = req.user?.id || 4; // Default to 'מוצא אנונימי חיצוני'

    if (!tracking_code) {
      return res.status(400).json({ success: false, message: 'נא לספק קוד תגית' });
    }

    // Find tag + item + owner/parent contact info (internal only — NEVER returned to finder!)
    const tagRes = await query(`
      SELECT t.tag_id, t.item_id, i.name AS item_name, i.user_id,
             u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone, u.parent_id
      FROM tags t
      JOIN items i ON t.item_id = i.item_id
      LEFT JOIN users u ON i.user_id = u.user_id
      WHERE UPPER(t.tag_id) = UPPER($1)
      LIMIT 1
    `, [String(tracking_code).trim()]);

    if (tagRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'תגית לא קיימת במערכת' });
    }

    const tag = tagRes.rows[0];
    const cleanLocation = (location_details || '').trim() || 'מיקום לא צוין';

    // Insert into found_incidents
    await query(`
      INSERT INTO found_incidents (tag_id, finder_user_id, scan_date, location, status)
      VALUES ($1, $2, CURRENT_TIMESTAMP, $3, 'Open')
    `, [tag.tag_id, finderId, cleanLocation]);

    // Update item status to 'Waiting_for_pickup' for any scanned item not yet returned
    await query(`
      UPDATE items 
      SET status = 'Waiting_for_pickup'
      WHERE item_id = $1 AND status != 'Returned'
    `, [tag.item_id]);

    // FR-02 (US-02): Resolve parent user (owner or owner's parent_id) and send immediate SMS/Push/Email alert
    let parentUser = {
      user_id: tag.user_id,
      name: tag.owner_name,
      email: tag.owner_email,
      phone: tag.owner_phone
    };
    if (tag.parent_id) {
      const parentRes = await query(
        'SELECT user_id, name, email, phone FROM users WHERE user_id = $1 LIMIT 1',
        [tag.parent_id]
      );
      if (parentRes.rows.length > 0) {
        parentUser = parentRes.rows[0];
      }
    }

    let notificationResult = { sent: false, channels: [] };
    try {
      notificationResult = await sendItemScannedNotification({
        parentUser,
        itemId: tag.item_id,
        itemName: tag.item_name,
        tagCode: tag.tag_id,
        location: cleanLocation
      });
    } catch (notifyErr) {
      console.warn('[recordScan] Notification fallback:', notifyErr.message);
    }

    // Response strictly omits parent PII (phone/email) while confirming alert dispatch
    return res.json({
      success: true,
      message: 'הסריקה נקלטה בהצלחה והתראה מיידית נשלחה להורה!',
      notification: {
        sent: notificationResult.sent,
        channels: notificationResult.channels,
        sentAt: notificationResult.sentAt
      }
    });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// GET /api/items/history (Scan history with role scoping)
// -------------------------------------------------------------
export const getScanHistory = async (req, res, next) => {
  try {
    const userRole = req.user?.canonicalRole;
    const userId = req.user?.id;
    const userSchoolId = req.user?.school_id;

    let queryText = `
      SELECT 
        fi.incident_id as id,
        fi.tag_id,
        fi.scan_date as scanned_at,
        fi.location as location_details,
        fi.status,
        i.name as item_name,
        COALESCE(u.name, 'מוצא אנונימי') as scanned_by,
        CASE WHEN fi.tag_id LIKE '%NFC%' THEN 'nfc' ELSE 'camera' END as scanner_method
      FROM found_incidents fi
      LEFT JOIN tags t ON fi.tag_id = t.tag_id
      LEFT JOIN items i ON t.item_id = i.item_id
      LEFT JOIN users u ON fi.finder_user_id = u.user_id
      LEFT JOIN users item_owner ON i.user_id = item_owner.user_id
      WHERE 1=1
    `;
    const params = [];

    if (userRole === SYSTEM_ROLES.STAFF) {
      params.push(userSchoolId);
      queryText += ` AND item_owner.school_id = $${params.length}`;
    } else if (userRole === SYSTEM_ROLES.PARENT || userRole === SYSTEM_ROLES.STUDENT) {
      params.push(userId);
      queryText += ` AND (i.user_id = $${params.length} OR i.user_id IN (SELECT user_id FROM users WHERE parent_id = $${params.length}) OR fi.finder_user_id = $${params.length})`;
    } else if (userRole === SYSTEM_ROLES.GUEST) {
      params.push(userId || 4);
      queryText += ` AND fi.finder_user_id = $${params.length}`;
    }

    queryText += ' ORDER BY fi.scan_date DESC LIMIT 50';

    const result = await query(queryText, params);
    return res.json({ success: true, count: result.rows.length, data: result.rows });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// GET /api/items/children (Authenticated: Parents see own children, Staff sees school students, Admin sees all)
// -------------------------------------------------------------
export const getChildren = async (req, res, next) => {
  try {
    const userRole = req.user?.canonicalRole;
    const userId = req.user?.id;
    const userSchoolId = req.user?.school_id;

    let queryText = `
      SELECT 
        u.user_id as id,
        u.name,
        u.school_id,
        u.parent_id,
        COALESCE(s.name, 'מוסד חינוכי') as school_name,
        CASE 
          WHEN s.name ILIKE '%גן%' OR s.name ILIKE '%פעוטון%' OR s.name ILIKE '%צהרון%' THEN 
            CASE 
              WHEN s.name ILIKE '%גן חובה כלנית%' THEN 'גן כלנית'
              WHEN s.name ILIKE '%גן חובה%' THEN REPLACE(s.name, 'גן חובה ', 'גן ')
              WHEN s.name ILIKE '%גן טרום חובה%' THEN REPLACE(s.name, 'גן טרום חובה ', 'גן ')
              ELSE s.name
            END
          WHEN u.user_id = 3 OR u.name ILIKE '%עמית%' THEN 'ד''2'
          WHEN u.user_id = 7 OR u.name ILIKE '%נוגה%' THEN 'א''1'
          ELSE 'ב''2'
        END as grade_class,
        CASE 
          WHEN u.name ILIKE '%יעל%' OR u.name ILIKE '%שירה%' OR u.name ILIKE '%נועה%' OR u.name ILIKE '%תלמידה%' OR u.name ILIKE '%מאיה%' THEN 'female'
          ELSE 'male'
        END as gender,
        (SELECT COUNT(*) FROM items i WHERE i.user_id = u.user_id)::int as items_count
      FROM users u
      LEFT JOIN schools s ON u.school_id = s.school_id
      WHERE u.role = 'Student'
    `;
    const params = [];

    // Strict ownership & scoping
    if (userRole === SYSTEM_ROLES.PARENT) {
      params.push(userId);
      queryText += ` AND u.parent_id = $${params.length}`;
    } else if (userRole === SYSTEM_ROLES.STAFF) {
      params.push(userSchoolId);
      queryText += ` AND u.school_id = $${params.length}`;
    }
    // Admin sees all

    queryText += ' ORDER BY u.user_id ASC';

    const result = await query(queryText, params);
    return res.json({ success: true, data: result.rows });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// POST /api/items/children (Register child with parent_id linkage)
// -------------------------------------------------------------
export const createChild = async (req, res, next) => {
  try {
    const userRole = req.user?.canonicalRole;
    const userId = req.user?.id;
    const { first_name, last_name, school_id, grade, class_number, gender } = req.body;

    if (!first_name) {
      return res.status(400).json({ success: false, message: 'נא להזין שם פרטי לילד/ה' });
    }

    const fullName = `${first_name} ${last_name || ''}`.trim();
    const username = `student_${Date.now().toString(36)}`;
    const targetSchoolId = school_id ? parseInt(school_id, 10) : (req.user?.school_id || 1);
    const parentId = userRole === SYSTEM_ROLES.PARENT ? userId : null;

    const result = await query(`
      INSERT INTO users (name, username, role, school_id, status, parent_id)
      VALUES ($1, $2, 'Student', $3, 'Active', $4)
      RETURNING user_id as id, name, school_id, parent_id
    `, [fullName, username, targetSchoolId, parentId]);

    const newChild = result.rows[0];

    let schoolName = '';
    if (newChild.school_id) {
      const sRes = await query('SELECT name FROM schools WHERE school_id = $1', [newChild.school_id]);
      if (sRes.rows.length > 0) schoolName = sRes.rows[0].name;
    }

    const isKindergarten = schoolName.includes('גן') || schoolName.includes('פעוטון') || schoolName.includes('צהרון');
    let cleanKgName = schoolName;
    if (cleanKgName.includes('גן חובה כלנית')) cleanKgName = 'גן כלנית';
    else if (cleanKgName.includes('גן חובה ')) cleanKgName = cleanKgName.replace('גן חובה ', 'גן ');
    else if (cleanKgName.includes('גן טרום חובה ')) cleanKgName = cleanKgName.replace('גן טרום חובה ', 'גן ');

    const gradeClass = isKindergarten 
      ? (cleanKgName || 'גן ילדים') 
      : `${(grade || "ד'").replace(/^כיתה\s*/, '')}${class_number || '1'}`;

    return res.status(201).json({
      success: true,
      message: 'הילד/ה נוספו בהצלחה למשפחה 🧸',
      data: {
        id: newChild.id,
        name: newChild.name,
        gender: gender || 'male',
        school_id: newChild.school_id,
        school_name: schoolName,
        grade_class: gradeClass,
        items_count: 0
      }
    });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// PUT /api/items/children/:id (Update child with ownership check)
// -------------------------------------------------------------
export const updateChild = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userRole = req.user?.canonicalRole;
    const userId = req.user?.id;

    // Check ownership
    const childCheck = await query(
      'SELECT user_id, parent_id, school_id FROM users WHERE user_id = $1 AND role = \'Student\'',
      [id]
    );

    if (childCheck.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'הילד/ה לא נמצאו במערכת' });
    }

    const child = childCheck.rows[0];

    if (userRole === SYSTEM_ROLES.PARENT && child.parent_id !== userId) {
      return res.status(403).json({ success: false, message: 'גישה נדחתה: אינך מורשה לערוך ילד זה' });
    }
    if (userRole === SYSTEM_ROLES.STAFF && child.school_id !== req.user?.school_id) {
      return res.status(403).json({ success: false, message: 'גישה נדחתה: אינך מורשה לערוך תלמיד של בית ספר אחר' });
    }

    const { first_name, last_name, school_id, grade, class_number, gender } = req.body;
    let fullName = null;
    if (first_name || last_name) {
      fullName = `${(first_name || '').trim()} ${(last_name || '').trim()}`.trim();
    }

    const schoolIdInt = school_id ? parseInt(school_id, 10) : null;

    const result = await query(`
      UPDATE users
      SET name = COALESCE($1, name),
          school_id = COALESCE($2, school_id)
      WHERE user_id = $3 AND role = 'Student'
      RETURNING user_id as id, name, school_id
    `, [fullName, schoolIdInt, id]);

    const updatedChild = result.rows[0];

    let schoolName = '';
    if (updatedChild.school_id) {
      const sRes = await query('SELECT name FROM schools WHERE school_id = $1', [updatedChild.school_id]);
      if (sRes.rows.length > 0) schoolName = sRes.rows[0].name;
    }

    const isKindergarten = schoolName.includes('גן') || schoolName.includes('פעוטון') || schoolName.includes('צהרון');
    let cleanKgName = schoolName;
    if (cleanKgName.includes('גן חובה כלנית')) cleanKgName = 'גן כלנית';
    else if (cleanKgName.includes('גן חובה ')) cleanKgName = cleanKgName.replace('גן חובה ', 'גן ');
    else if (cleanKgName.includes('גן טרום חובה ')) cleanKgName = cleanKgName.replace('גן טרום חובה ', 'גן ');

    const gradeClass = isKindergarten 
      ? (cleanKgName || 'גן ילדים') 
      : `${(grade || "ד'").replace(/^כיתה\s*/, '')}${class_number || '2'}`;

    return res.json({
      success: true,
      message: 'פרטי הילד/ה עודכנו בהצלחה ✨',
      data: {
        id: updatedChild.id,
        name: updatedChild.name,
        gender: gender || 'male',
        school_id: updatedChild.school_id,
        school_name: schoolName,
        grade_class: gradeClass
      }
    });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// DELETE /api/items/children/:id (Delete child with ownership check)
// -------------------------------------------------------------
export const deleteChild = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userRole = req.user?.canonicalRole;
    const userId = req.user?.id;

    const childCheck = await query(
      'SELECT user_id, parent_id, school_id FROM users WHERE user_id = $1 AND role = \'Student\'',
      [id]
    );

    if (childCheck.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'הילד/ה לא נמצאו במערכת' });
    }

    const child = childCheck.rows[0];

    if (userRole === SYSTEM_ROLES.PARENT && child.parent_id !== userId) {
      return res.status(403).json({ success: false, message: 'גישה נדחתה: אינך מורשה למחוק ילד זה' });
    }
    if (userRole === SYSTEM_ROLES.STAFF && child.school_id !== req.user?.school_id) {
      return res.status(403).json({ success: false, message: 'גישה נדחתה: אינך מורשה למחוק תלמיד של בית ספר אחר' });
    }

    await query(`
      DELETE FROM found_incidents 
      WHERE tag_id IN (SELECT tag_id FROM tags WHERE item_id IN (SELECT item_id FROM items WHERE user_id = $1))
    `, [id]);
    await query(`
      DELETE FROM tags 
      WHERE item_id IN (SELECT item_id FROM items WHERE user_id = $1)
    `, [id]);
    await query('DELETE FROM items WHERE user_id = $1', [id]);
    await query('DELETE FROM users WHERE user_id = $1 AND role = \'Student\'', [id]);

    return res.json({ success: true, message: 'הילד/ה ופריטיהם הוסרו בהצלחה מהמערכת' });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// FR-02 (US-02): GET /api/items/notifications (Parent real-time scan alerts)
// -------------------------------------------------------------
export const getParentNotifications = async (req, res, next) => {
  try {
    await ensureNotificationsTable();
    const userId = req.user.id;
    const result = await query(`
      SELECT id, item_id, tag_id, item_name, location, channel, message, is_read, created_at
      FROM parent_notifications
      WHERE parent_user_id = $1
      ORDER BY created_at DESC
      LIMIT 20
    `, [userId]);

    return res.json({
      success: true,
      unreadCount: result.rows.filter(r => !r.is_read).length,
      data: result.rows
    });
  } catch (error) {
    next(error);
  }
};

export const markNotificationRead = async (req, res, next) => {
  try {
    await ensureNotificationsTable();
    const userId = req.user.id;
    const { id } = req.params;
    await query(
      'UPDATE parent_notifications SET is_read = TRUE WHERE id = $1 AND parent_user_id = $2',
      [id, userId]
    );
    return res.json({ success: true });
  } catch (error) {
    next(error);
  }
};

// -------------------------------------------------------------
// FR-05 (US-05): Persistent Anonymous Chat (Zero PII, Auto-Close on Return)
// GET /api/items/:id/chat & POST /api/items/:id/chat
// -------------------------------------------------------------
export const getItemAnonymousChat = async (req, res, next) => {
  try {
    await ensureAnonymousChatsTable();
    const itemId = parseInt(req.params.id, 10);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ success: false, message: 'מזהה פריט לא תקין' });
    }

    const itemRes = await query(`
      SELECT i.item_id, i.name, i.status, t.tag_id
      FROM items i
      LEFT JOIN tags t ON t.item_id = i.item_id
      WHERE i.item_id = $1
      LIMIT 1
    `, [itemId]);

    if (itemRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'פריט לא נמצא' });
    }

    const item = itemRes.rows[0];
    const normalizedStatus = normalizeItemStatus(item.status);

    let chatRes = await query(`
      SELECT chat_id, item_id, tag_id, messages, status, closed_at, created_at
      FROM anonymous_chats
      WHERE item_id = $1
      ORDER BY created_at DESC
      LIMIT 1
    `, [itemId]);

    if (chatRes.rows.length === 0) {
      const initialStatus = normalizedStatus === 'Returned' ? 'Closed' : 'Open';
      const closedAt = initialStatus === 'Closed' ? new Date() : null;
      const welcomeMsg = JSON.stringify([{
        sender_role: 'system',
        text: initialStatus === 'Closed'
          ? '❤️ הפריט הושב הביתה וחדר הצ׳אט סגור.'
          : '🔒 הצ׳אט האנונימי נפתח! מספרי טלפון ופרטים אישיים אינם נחשפים לאף צד.',
        timestamp: new Date().toISOString()
      }]);
      chatRes = await query(`
        INSERT INTO anonymous_chats (item_id, tag_id, messages, status, closed_at)
        VALUES ($1, $2, $3::jsonb, $4, $5)
        RETURNING chat_id, item_id, tag_id, messages, status, closed_at, created_at
      `, [itemId, item.tag_id || '', welcomeMsg, initialStatus, closedAt]);
    }

    const chat = chatRes.rows[0];
    return res.json({
      success: true,
      data: {
        chatId: chat.chat_id,
        itemId: chat.item_id,
        itemName: item.name,
        tagCode: chat.tag_id || item.tag_id || '',
        itemStatus: normalizedStatus,
        status: chat.status,
        closedAt: chat.closed_at,
        messages: Array.isArray(chat.messages) ? chat.messages : []
      }
    });
  } catch (error) {
    next(error);
  }
};

export const postItemAnonymousChat = async (req, res, next) => {
  try {
    await ensureAnonymousChatsTable();
    const itemId = parseInt(req.params.id, 10);
    const { text, sender_role } = req.body || {};
    const cleanText = String(text || '').trim().slice(0, 600);

    if (Number.isNaN(itemId) || !cleanText) {
      return res.status(400).json({ success: false, message: 'נא להזין הודעה תקינה' });
    }

    const itemRes = await query(`
      SELECT i.item_id, i.user_id, i.status, u.parent_id, t.tag_id
      FROM items i
      LEFT JOIN users u ON i.user_id = u.user_id
      LEFT JOIN tags t ON t.item_id = i.item_id
      WHERE i.item_id = $1
      LIMIT 1
    `, [itemId]);

    if (itemRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'פריט לא נמצא' });
    }

    const item = itemRes.rows[0];
    const normalizedStatus = normalizeItemStatus(item.status);

    let chatRes = await query(`
      SELECT chat_id, status, messages
      FROM anonymous_chats
      WHERE item_id = $1
      ORDER BY created_at DESC
      LIMIT 1
    `, [itemId]);

    if (chatRes.rows.length === 0) {
      const initStatus = normalizedStatus === 'Returned' ? 'Closed' : 'Open';
      chatRes = await query(`
        INSERT INTO anonymous_chats (item_id, tag_id, messages, status)
        VALUES ($1, $2, '[]'::jsonb, $3)
        RETURNING chat_id, status, messages
      `, [itemId, item.tag_id || '', initStatus]);
    }

    const chat = chatRes.rows[0];
    if (chat.status === 'Closed' || normalizedStatus === 'Returned') {
      return res.status(400).json({
        success: false,
        message: 'חדר הצ׳אט האנונימי נסגר לאחר השבת האבידה ואינו מקבל הודעות נוספות'
      });
    }

    // Determine anonymous role label (NEVER store/expose phone or email!)
    const reqUserId = req.user?.id;
    const isOwner = reqUserId && (reqUserId === item.user_id || reqUserId === item.parent_id);
    const resolvedRole = sender_role === 'owner' && isOwner
      ? 'owner'
      : (isOwner ? 'owner' : 'finder');

    const newMsg = {
      sender_role: resolvedRole,
      text: cleanText,
      timestamp: new Date().toISOString()
    };

    const updated = await query(`
      UPDATE anonymous_chats
      SET messages = COALESCE(messages, '[]'::jsonb) || $1::jsonb
      WHERE chat_id = $2
      RETURNING chat_id, status, messages
    `, [JSON.stringify([newMsg]), chat.chat_id]);

    return res.status(201).json({
      success: true,
      data: {
        chatId: updated.rows[0].chat_id,
        status: updated.rows[0].status,
        message: newMsg,
        messages: updated.rows[0].messages
      }
    });
  } catch (error) {
    next(error);
  }
};

