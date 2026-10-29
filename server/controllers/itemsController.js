import { query } from '../config/db.js';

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

// Helper to return an intelligent matching image based on item name and category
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

// Helper to return multiple image URLs for an item
export function getItemImages(primaryImage, name = '', category = '') {
  const images = [];
  if (primaryImage) images.push(primaryImage);

  const text = `${name} ${category}`.toLowerCase();

  if (text.includes('פיקאצ') || text.includes('pikachu') || text.includes('קלמר')) {
    images.push('https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?w=600&auto=format&fit=crop&q=80');
    images.push('https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?w=600&auto=format&fit=crop&q=80');
  } else if (text.includes('סווטשירט') || text.includes('גקט') || text.includes('מעיל') || text.includes('ביגוד')) {
    images.push('https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=600&auto=format&fit=crop&q=80');
    images.push('https://images.unsplash.com/photo-1544022613-e87ca75a784a?w=600&auto=format&fit=crop&q=80');
  } else if (text.includes('בקבוק') || text.includes('תרמוס')) {
    images.push('https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600&auto=format&fit=crop&q=80');
    images.push('https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=600&auto=format&fit=crop&q=80');
  } else if (text.includes('תיק') || text.includes('ילקוט')) {
    images.push('https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=600&auto=format&fit=crop&q=80');
    images.push('https://images.unsplash.com/photo-1622560480605-d83c853bc5c3?w=600&auto=format&fit=crop&q=80');
  } else if (text.includes('כובע')) {
    images.push('https://images.unsplash.com/photo-1576871337622-98d48d1cf531?w=600&auto=format&fit=crop&q=80');
    images.push('https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=600&auto=format&fit=crop&q=80');
  } else if (text.includes('אוזניות')) {
    images.push('https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600&auto=format&fit=crop&q=80');
    images.push('https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&auto=format&fit=crop&q=80');
  } else {
    images.push('https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?w=600&auto=format&fit=crop&q=80');
    images.push('https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?w=600&auto=format&fit=crop&q=80');
  }

  return [...new Set(images)];
}

// Helper to track localized status history log for each item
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

  // Safe / In possession
  return [
    { status: 'אצל הילד/ה', date: '29.10.2026', note: 'הפריט בטוח ומוגן במערכת' }
  ];
}

// Get items (with filter for user/child, status, search)
export const getItems = async (req, res, next) => {
  try {
    const { childId, status, search } = req.query;
    const userRole = req.user?.role;
    const userId = req.user?.id;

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

    // If specific child or owner is requested
    if (childId) {
      params.push(childId);
      queryText += ` AND i.user_id = $${params.length}`;
    } else if (userRole === 'community' && userId) {
      // Show items for parent or related students
      params.push(userId);
      queryText += ` AND (i.user_id = $${params.length} OR i.user_id IN (SELECT user_id FROM users WHERE role = 'Student'))`;
    }

    if (status) {
      const dbStatus = toDbStatus(status);
      params.push(dbStatus);
      queryText += ` AND LOWER(i.status) = LOWER($${params.length})`;
    }

    if (search) {
      params.push(`%${search}%`);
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

// Get item by QR/NFC tracking code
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
    `, [code]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'פריט לא נמצא במערכת' });
    }

    const item = result.rows[0];
    const primaryImg = item.picture_url || getSmartFallbackImage(item.name, item.category);
    const normalizedStatus = normalizeItemStatus(item.db_status);
    const images = getItemImages(primaryImg, item.name, item.category);
    const history = getItemHistory(normalizedStatus, '29.10.2026', item.item_id);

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

// Create / register new item
export const createItem = async (req, res, next) => {
  try {
    const { name, category, image_url, child_id, notes, status } = req.body;
    const targetUserId = child_id || req.user?.id || 1;
    const dbStatus = toDbStatus(status || 'Safe');
    const finalImageUrl = image_url || getSmartFallbackImage(name, category);

    const itemResult = await query(`
      INSERT INTO items (user_id, name, category, picture_url, status)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [targetUserId, name, category || 'כללי', finalImageUrl, dbStatus]);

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
      message: 'הפריט נרשם בהצלחה',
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

// Update item status
export const updateItemStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, location_details } = req.body;
    const dbStatus = toDbStatus(status);

    const result = await query(`
      UPDATE items 
      SET status = $1
      WHERE item_id = $2
      RETURNING *
    `, [dbStatus, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'פריט לא נמצא' });
    }

    const updatedStatus = normalizeItemStatus(result.rows[0].status);
    const updatedHistory = getItemHistory(updatedStatus, '29.10.2026', result.rows[0].item_id);

    // If returned, resolve active incidents so location is cleared
    if (updatedStatus === 'Returned') {
      await query(`
        UPDATE found_incidents 
        SET status = 'Resolved'
        WHERE tag_id IN (SELECT tag_id FROM tags WHERE item_id = $1)
      `, [id]).catch(e => console.warn('Could not resolve incidents:', e.message));
    } else if (location_details) {
      // Record new location if passed
      const tagRes = await query('SELECT tag_id FROM tags WHERE item_id = $1 LIMIT 1', [id]);
      if (tagRes.rows.length > 0) {
        await query(`
          INSERT INTO found_incidents (tag_id, finder_user_id, scan_date, location, status)
          VALUES ($1, $2, CURRENT_TIMESTAMP, $3, 'Open')
        `, [tagRes.rows[0].tag_id, req.user?.id || 4, location_details]).catch(e => console.warn('Could not record incident location:', e.message));
      }
    }

    return res.json({
      success: true,
      message: 'סטטוס עודכן בהצלחה',
      data: {
        id: result.rows[0].item_id,
        status: updatedStatus,
        lastLocation: updatedStatus === 'Lost' ? 'רחוב אברהם קרן 43' : null,
        lastSeenAddress: updatedStatus === 'Lost' ? 'רחוב אברהם קרן 43' : null,
        history: updatedHistory
      }
    });
  } catch (error) {
    next(error);
  }
};

// Record scan into found_incidents
export const recordScan = async (req, res, next) => {
  try {
    const { tracking_code, location_details } = req.body;
    const finderId = req.user?.id || 4; // Default to 'מוצא אנונימי חיצוני'

    // Find tag
    const tagRes = await query('SELECT * FROM tags WHERE UPPER(tag_id) = UPPER($1)', [tracking_code]);
    if (tagRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'תגית לא קיימת במערכת' });
    }

    const tag = tagRes.rows[0];

    // Insert into found_incidents
    await query(`
      INSERT INTO found_incidents (tag_id, finder_user_id, scan_date, location, status)
      VALUES ($1, $2, CURRENT_TIMESTAMP, $3, 'Open')
    `, [tag.tag_id, finderId, location_details || 'מיקום לא צוין']);

    // Update item status to 'Waiting_for_pickup' if it was lost
    await query(`
      UPDATE items 
      SET status = 'Waiting_for_pickup'
      WHERE item_id = $1 AND status = 'Lost'
    `, [tag.item_id]);

    return res.json({
      success: true,
      message: 'הסריקה נקלטה בהצלחה!'
    });
  } catch (error) {
    next(error);
  }
};

// Get scan history from found_incidents
export const getScanHistory = async (req, res, next) => {
  try {
    const result = await query(`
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
      ORDER BY fi.scan_date DESC
      LIMIT 50
    `);

    return res.json({ success: true, count: result.rows.length, data: result.rows });
  } catch (error) {
    next(error);
  }
};

// Get children (Students in school) for parent
export const getChildren = async (req, res, next) => {
  try {
    const result = await query(`
      SELECT 
        u.user_id as id,
        u.name,
        u.school_id,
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
      ORDER BY u.user_id ASC
    `);

    return res.json({ success: true, data: result.rows });
  } catch (error) {
    next(error);
  }
};

// Create / register new child for parent
export const createChild = async (req, res, next) => {
  try {
    const { first_name, last_name, school_id, grade, class_number, gender } = req.body;
    const fullName = `${first_name} ${last_name}`.trim();
    const username = `student_${Date.now().toString(36)}`;

    const result = await query(`
      INSERT INTO users (name, username, role, school_id, status)
      VALUES ($1, $2, 'Student', $3, 'Active')
      RETURNING user_id as id, name, school_id
    `, [fullName, username, school_id ? parseInt(school_id, 10) : 1]);

    const newChild = result.rows[0];

    let schoolName = '';
    if (newChild.school_id) {
      const sRes = await query('SELECT name FROM schools WHERE school_id = $1', [newChild.school_id]);
      if (sRes.rows.length > 0) schoolName = sRes.rows[0].name;
    }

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

// Update child personal details
export const updateChild = async (req, res, next) => {
  try {
    const { id } = req.params;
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

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'הילד/ה לא נמצאו במערכת' });
    }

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

// Delete child
export const deleteChild = async (req, res, next) => {
  try {
    const { id } = req.params;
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
    return res.json({ success: true, message: 'הילד/ה ופריטיהם הוסרו בהצלחה' });
  } catch (error) {
    next(error);
  }
};

// Update item details
export const updateItem = async (req, res, next) => {
  try {
    const { id } = req.params;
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
    `, [name, category, finalImg, dbStatus, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'פריט לא נמצא' });
    }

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

// Delete item
export const deleteItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    await query('DELETE FROM found_incidents WHERE tag_id IN (SELECT tag_id FROM tags WHERE item_id = $1)', [id]);
    await query('DELETE FROM tags WHERE item_id = $1', [id]);
    const result = await query('DELETE FROM items WHERE item_id = $1 RETURNING item_id', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'פריט לא נמצא' });
    }
    return res.json({ success: true, message: 'הפריט נמחק בהצלחה' });
  } catch (error) {
    next(error);
  }
};
