import { query } from '../config/db.js';
import { SYSTEM_ROLES } from '../config/roles.js';
import { analyzeUnregisteredWithAI } from '../services/aiVisionAgent.js';
import { sendAiMatchNotificationEmail } from '../services/emailService.js';

// Pre-seeded fallback mock items for demonstration & offline resilience
let inMemoryUnregisteredItems = [
  {
    id: 701423,
    scanDate: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    location: 'רחוב הרצל 58, תל אביב',
    status: 'השארתי את הפריט היכן שמצאתי אותו',
    description: 'בקבוק שתייה כחול של שורש (750 מ״ל)',
    photo: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=300',
    aiCategory: 'בקבוקים',
    aiDescription: null,
    aiMatchedItemId: null,
    aiMatchedItemName: null,
    aiMatchedOwnerName: null,
    aiConfidence: null,
    aiReasoning: null,
    aiStatus: 'pending',
    aiSource: null
  },
  {
    id: 849201,
    scanDate: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
    location: 'עמדת שומר כניסה ראשית - בית ספר יסודי אלון',
    status: 'השארתי את הפריט בעמדת השומר בכניסה לבית הספר',
    description: 'קלמר פרוותי ורוד עם רוכסן כסוף',
    photo: 'https://images.unsplash.com/photo-1585336261026-6218d6e15967?w=300',
    aiCategory: 'ציוד לימודי',
    aiDescription: null,
    aiMatchedItemId: null,
    aiMatchedItemName: null,
    aiMatchedOwnerName: null,
    aiConfidence: null,
    aiReasoning: null,
    aiStatus: 'pending',
    aiSource: null
  },
  {
    id: 912384,
    scanDate: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    location: 'מזכירות בית ספר יסודי אלון, קומה 1',
    status: 'השארתי את הפריט אצל מזכירות בית הספר',
    description: 'סווטשירט בית ספר ירוק כהה מידה 12',
    photo: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=300',
    aiCategory: 'ביגוד',
    aiDescription: null,
    aiMatchedItemId: null,
    aiMatchedItemName: null,
    aiMatchedOwnerName: null,
    aiConfidence: null,
    aiReasoning: null,
    aiStatus: 'pending',
    aiSource: null
  },
  {
    id: 632190,
    scanDate: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    location: 'פארק הירקון, סמוך לגשר העץ',
    status: 'השארתי את הפריט היכן שמצאתי אותו',
    description: 'מעיל רוח כחול כהה עם כובע',
    photo: 'https://images.unsplash.com/photo-1544441893-675973e31985?w=300',
    aiCategory: 'ביגוד',
    aiDescription: null,
    aiMatchedItemId: null,
    aiMatchedItemName: null,
    aiMatchedOwnerName: null,
    aiConfidence: null,
    aiReasoning: null,
    aiStatus: 'pending',
    aiSource: null
  }
];

const UNREGISTERED_SELECT_SQL = `
  SELECT 
    id, 
    scan_date as "scanDate", 
    location, 
    status,
    description,
    photo,
    ai_category as "aiCategory",
    ai_description as "aiDescription",
    ai_matched_item_id as "aiMatchedItemId",
    ai_matched_item_name as "aiMatchedItemName",
    ai_matched_owner_name as "aiMatchedOwnerName",
    ai_matched_owner_email as "aiMatchedOwnerEmail",
    ai_confidence as "aiConfidence",
    ai_reasoning as "aiReasoning",
    COALESCE(ai_status, 'pending') as "aiStatus",
    ai_source as "aiSource"
  FROM unregistered_items
`;

// Initialize PostgreSQL table (including AI Vision Agent columns)
export async function initUnregisteredTable() {
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS unregistered_items (
        id SERIAL PRIMARY KEY,
        scan_date TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        location TEXT NOT NULL,
        status TEXT NOT NULL,
        description TEXT,
        photo TEXT,
        ai_category TEXT,
        ai_description TEXT,
        ai_matched_item_id INTEGER,
        ai_matched_item_name TEXT,
        ai_matched_owner_name TEXT,
        ai_matched_owner_email TEXT,
        ai_confidence NUMERIC(5,2),
        ai_reasoning TEXT,
        ai_status TEXT DEFAULT 'pending',
        ai_source TEXT
      );
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS photo TEXT;
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS ai_category TEXT;
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS ai_description TEXT;
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS ai_matched_item_id INTEGER;
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS ai_matched_item_name TEXT;
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS ai_matched_owner_name TEXT;
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS ai_matched_owner_email TEXT;
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS ai_confidence NUMERIC(5,2);
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS ai_reasoning TEXT;
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS ai_status TEXT DEFAULT 'pending';
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS ai_source TEXT;
    `);

    // Seed table if empty
    const countRes = await query('SELECT COUNT(*) FROM unregistered_items');
    if (parseInt(countRes.rows[0].count, 10) === 0) {
      for (const item of inMemoryUnregisteredItems) {
        await query(
          'INSERT INTO unregistered_items (id, scan_date, location, status, description, photo, ai_status) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING',
          [item.id, item.scanDate, item.location, item.status, item.description, item.photo, 'pending']
        );
      }
      console.log('Seed data inserted for unregistered_items');
    }
  } catch (err) {
    console.warn('Could not initialize unregistered_items DB table (using in-memory fallback):', err.message);
  }
}

/**
 * Fetch active Lost items from DB (or safe demo fallback) as candidates for AI Vision matching
 */
async function fetchLostItemCandidates() {
  try {
    const lostRes = await query(`
      SELECT 
        i.item_id as id,
        i.name,
        i.category,
        i.status,
        u.user_id as owner_id,
        u.name as owner_name,
        u.email as owner_email,
        u.school_id,
        s.name as school_name
      FROM items i
      LEFT JOIN users u ON i.user_id = u.user_id
      LEFT JOIN schools s ON u.school_id = s.school_id
      WHERE LOWER(i.status) = 'lost'
      ORDER BY i.item_id DESC
      LIMIT 40
    `);
    if (lostRes.rows.length > 0) {
      return lostRes.rows;
    }

    // If no items are currently marked Lost, widen search to non-Returned items for demo richness
    const fallbackRes = await query(`
      SELECT 
        i.item_id as id,
        i.name,
        i.category,
        i.status,
        u.user_id as owner_id,
        u.name as owner_name,
        u.email as owner_email,
        u.school_id,
        s.name as school_name
      FROM items i
      LEFT JOIN users u ON i.user_id = u.user_id
      LEFT JOIN schools s ON u.school_id = s.school_id
      WHERE LOWER(i.status) != 'returned'
      ORDER BY i.item_id DESC
      LIMIT 30
    `);
    return fallbackRes.rows;
  } catch (err) {
    console.warn('[ShuviVisionAgent] Could not fetch DB candidates, using fallback list:', err.message);
    return [
      { id: 2, name: 'בקבוק שתייה כחול של שורש', category: 'בקבוקים', owner_id: 1, owner_name: 'שירה כהן', owner_email: 'shira@shuvi.edu', school_id: 1, school_name: 'בית ספר יסודי אלון' },
      { id: 1, name: 'מעיל חורף כחול כהה', category: 'ביגוד', owner_id: 1, owner_name: 'שירה כהן', owner_email: 'shira@shuvi.edu', school_id: 1, school_name: 'בית ספר יסודי אלון' }
    ];
  }
}

/**
 * Run Shuvi Vision AI Agent on an unregistered item and persist results to DB & memory
 */
async function executeAiAnalysisForItem(itemRecord) {
  const candidates = await fetchLostItemCandidates();
  const aiResult = await analyzeUnregisteredWithAI(itemRecord, candidates);

  const confidencePercent = Math.round((aiResult.confidence_score || 0) * 100);

  // Update in-memory copy
  const memItem = inMemoryUnregisteredItems.find(i => Number(i.id) === Number(itemRecord.id));
  if (memItem) {
    memItem.aiCategory = aiResult.category;
    memItem.aiDescription = aiResult.detected_item_he;
    memItem.aiMatchedItemId = aiResult.matched_item_id;
    memItem.aiMatchedItemName = aiResult.matched_item_name;
    memItem.aiMatchedOwnerName = aiResult.matched_owner_name;
    memItem.aiMatchedOwnerEmail = aiResult.matched_owner_email;
    memItem.aiConfidence = confidencePercent;
    memItem.aiReasoning = aiResult.reasoning;
    memItem.aiStatus = aiResult.ai_status;
    memItem.aiSource = aiResult.source;
  }

  // Persist to PostgreSQL
  try {
    const dbRes = await query(`
      UPDATE unregistered_items
      SET ai_category = $1,
          ai_description = $2,
          ai_matched_item_id = $3,
          ai_matched_item_name = $4,
          ai_matched_owner_name = $5,
          ai_matched_owner_email = $6,
          ai_confidence = $7,
          ai_reasoning = $8,
          ai_status = $9,
          ai_source = $10
      WHERE id = $11
      RETURNING
        id,
        scan_date as "scanDate",
        location,
        status,
        description,
        photo,
        ai_category as "aiCategory",
        ai_description as "aiDescription",
        ai_matched_item_id as "aiMatchedItemId",
        ai_matched_item_name as "aiMatchedItemName",
        ai_matched_owner_name as "aiMatchedOwnerName",
        ai_matched_owner_email as "aiMatchedOwnerEmail",
        ai_confidence as "aiConfidence",
        ai_reasoning as "aiReasoning",
        ai_status as "aiStatus",
        ai_source as "aiSource"
    `, [
      aiResult.category,
      aiResult.detected_item_he,
      aiResult.matched_item_id,
      aiResult.matched_item_name,
      aiResult.matched_owner_name,
      aiResult.matched_owner_email,
      confidencePercent,
      aiResult.reasoning,
      aiResult.ai_status,
      aiResult.source,
      itemRecord.id
    ]);

    if (dbRes.rows.length > 0) {
      return { item: dbRes.rows[0], aiResult };
    }
  } catch (err) {
    console.warn('[ShuviVisionAgent] DB update notice:', err.message);
  }

  return {
    item: {
      ...itemRecord,
      aiCategory: aiResult.category,
      aiDescription: aiResult.detected_item_he,
      aiMatchedItemId: aiResult.matched_item_id,
      aiMatchedItemName: aiResult.matched_item_name,
      aiMatchedOwnerName: aiResult.matched_owner_name,
      aiMatchedOwnerEmail: aiResult.matched_owner_email,
      aiConfidence: confidencePercent,
      aiReasoning: aiResult.reasoning,
      aiStatus: aiResult.ai_status,
      aiSource: aiResult.source
    },
    aiResult
  };
}

/**
 * GET /api/unregistered-items
 * Accessible to Admin and Staff roles.
 * EXPLICITLY BYPASSES school_id filtering - displays ALL unregistered items globally.
 */
export const getUnregisteredItems = async (req, res, next) => {
  try {
    const userRole = req.user?.canonicalRole;

    if (userRole !== SYSTEM_ROLES.ADMIN && userRole !== SYSTEM_ROLES.STAFF) {
      return res.status(403).json({
        success: false,
        message: 'גישה מוגבלת למנהלי מערכת וסגל בית ספר בלבד'
      });
    }

    try {
      const dbRes = await query(`${UNREGISTERED_SELECT_SQL} ORDER BY scan_date DESC`);
      if (dbRes.rows && dbRes.rows.length > 0) {
        return res.json({
          success: true,
          data: dbRes.rows
        });
      }
    } catch (dbErr) {
      console.warn('DB query error on unregistered_items, falling back to in-memory:', dbErr.message);
    }

    return res.json({
      success: true,
      data: inMemoryUnregisteredItems
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/unregistered-items
 * Public / Guest accessible: records an incident when an unregistered tag is scanned,
 * responds immediately (Zero Latency), and triggers Shuvi Vision AI Agent asynchronously.
 */
export const createUnregisteredItem = async (req, res, next) => {
  try {
    const { location, status, scanDate, description, photo } = req.body;

    if (!location || !status) {
      return res.status(400).json({
        success: false,
        message: 'נא לספק מיקום וסטטוס השארה'
      });
    }

    const effectiveScanDate = scanDate || new Date().toISOString();
    const newId = Math.floor(Math.random() * 900000) + 100000;

    let savedItem = {
      id: newId,
      scanDate: effectiveScanDate,
      location,
      status,
      description: description || 'פריט לא מזוהה',
      photo: photo || 'https://images.unsplash.com/photo-1544816155-12df9643f363?w=300',
      aiStatus: 'pending'
    };

    inMemoryUnregisteredItems.unshift(savedItem);

    try {
      const dbRes = await query(`
        INSERT INTO unregistered_items (scan_date, location, status, description, photo, ai_status)
        VALUES ($1, $2, $3, $4, $5, 'pending')
        RETURNING id, scan_date as "scanDate", location, status, description, photo, ai_status as "aiStatus"
      `, [effectiveScanDate, location, status, savedItem.description, savedItem.photo]);

      if (dbRes.rows.length > 0) {
        savedItem = dbRes.rows[0];
        // Sync in-memory ID with DB SERIAL ID
        inMemoryUnregisteredItems[0] = { ...savedItem };
      }
    } catch (dbErr) {
      console.warn('DB insert error on unregistered_items:', dbErr.message);
    }

    // Fire-and-forget asynchronous AI analysis (Non-blocking for finder UX)
    setImmediate(() => {
      executeAiAnalysisForItem(savedItem).catch(err => {
        console.warn(`[ShuviVisionAgent] Background analysis notice for #${savedItem.id}:`, err.message);
      });
    });

    return res.status(201).json({
      success: true,
      message: 'הדיווח נקלט בהצלחה במאגר פריטים לא רשומים ונשלח לניתוח AI ברקע',
      data: savedItem
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/unregistered-items/:id/ai-analyze
 * Admin / Staff on-demand trigger for Shuvi Vision AI Agent
 */
export const analyzeUnregisteredItem = async (req, res, next) => {
  try {
    const userRole = req.user?.canonicalRole;
    if (userRole !== SYSTEM_ROLES.ADMIN && userRole !== SYSTEM_ROLES.STAFF) {
      return res.status(403).json({ success: false, message: 'פעולה מותרת למנהלים וסגל בלבד' });
    }

    const { id } = req.params;
    let targetItem = null;

    try {
      const dbRes = await query(`${UNREGISTERED_SELECT_SQL} WHERE id = $1 LIMIT 1`, [id]);
      if (dbRes.rows.length > 0) targetItem = dbRes.rows[0];
    } catch (err) {
      console.warn('[ShuviVisionAgent] Lookup notice:', err.message);
    }

    if (!targetItem) {
      targetItem = inMemoryUnregisteredItems.find(i => String(i.id) === String(id));
    }

    if (!targetItem) {
      return res.status(404).json({ success: false, message: 'הדיווח לא נמצא במאגר' });
    }

    const { item, aiResult } = await executeAiAnalysisForItem(targetItem);

    return res.json({
      success: true,
      message: item.aiMatchedItemId
        ? `✨ סוכן ה-AI זיהה התאמה (${item.aiConfidence}%): ${item.aiMatchedItemName}`
        : 'ניתוח ה-AI הושלם — לא נמצאה התאמה ודאית מעל סף 75% (מועבר לטיפול ידני)',
      data: item,
      meta: {
        source: aiResult.source,
        latency_ms: aiResult.latency_ms
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/unregistered-items/:id/ai-approve
 * Human-in-the-Loop approval/rejection by Admin or Staff before notifying the parent
 */
export const approveAiMatch = async (req, res, next) => {
  try {
    const userRole = req.user?.canonicalRole;
    if (userRole !== SYSTEM_ROLES.ADMIN && userRole !== SYSTEM_ROLES.STAFF) {
      return res.status(403).json({ success: false, message: 'פעולה מותרת למנהלים וסגל בלבד' });
    }

    const { id } = req.params;
    const { action = 'approve' } = req.body || {};

    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'פעולה לא חוקית (approve או reject בלבד)' });
    }

    let targetItem = null;
    try {
      const dbRes = await query(`${UNREGISTERED_SELECT_SQL} WHERE id = $1 LIMIT 1`, [id]);
      if (dbRes.rows.length > 0) targetItem = dbRes.rows[0];
    } catch {}

    if (!targetItem) {
      targetItem = inMemoryUnregisteredItems.find(i => String(i.id) === String(id));
    }

    if (!targetItem) {
      return res.status(404).json({ success: false, message: 'הדיווח לא נמצא במאגר' });
    }

    if (action === 'reject') {
      try {
        await query(
          `UPDATE unregistered_items SET ai_status = 'rejected', ai_matched_item_id = NULL, ai_matched_item_name = NULL WHERE id = $1`,
          [id]
        );
      } catch {}
      const mem = inMemoryUnregisteredItems.find(i => String(i.id) === String(id));
      if (mem) {
        mem.aiStatus = 'rejected';
        mem.aiMatchedItemId = null;
        mem.aiMatchedItemName = null;
      }

      return res.json({
        success: true,
        message: 'הצעת ההתאמה נדחתה והפריט הוחזר לטיפול ידני',
        data: { ...targetItem, aiStatus: 'rejected', aiMatchedItemId: null, aiMatchedItemName: null }
      });
    }

    // Action === 'approve' (Human-in-the-Loop confirmed!)
    if (!targetItem.aiMatchedItemId) {
      return res.status(400).json({ success: false, message: 'לא קיימת התאמת AI לאישור עבור פריט זה' });
    }

    // 1. Mark unregistered item as approved
    try {
      await query(`UPDATE unregistered_items SET ai_status = 'approved' WHERE id = $1`, [id]);
    } catch {}

    // 2. Update matched lost item status to Waiting_for_pickup
    let ownerEmail = targetItem.aiMatchedOwnerEmail;
    let ownerName = targetItem.aiMatchedOwnerName || 'הורה יקר/ה';
    let ownerId = null;
    let schoolId = 1;

    try {
      const itemUpdate = await query(`
        UPDATE items SET status = 'Waiting_for_pickup'
        WHERE item_id = $1
        RETURNING item_id, user_id, name
      `, [targetItem.aiMatchedItemId]);

      if (itemUpdate.rows.length > 0) {
        ownerId = itemUpdate.rows[0].user_id;
        const uRes = await query('SELECT name, email, school_id FROM users WHERE user_id = $1', [ownerId]);
        if (uRes.rows.length > 0) {
          ownerName = uRes.rows[0].name || ownerName;
          ownerEmail = uRes.rows[0].email || ownerEmail;
          schoolId = uRes.rows[0].school_id || 1;
        }
      }
    } catch (err) {
      console.warn('[ShuviVisionAgent] Item status update notice:', err.message);
    }

    // 3. Log notification in inquiries so parent sees it in their inbox
    try {
      await query(`
        INSERT INTO inquiries (user_id, sender_name, sender_email, school_id, school_name, subject, content, status, reply_text, reply_date)
        VALUES ($1, $2, $3, $4, 'מערכת שובי AI', $5, $6, 'טופל', $7, NOW())
      `, [
        ownerId,
        ownerName,
        ownerEmail,
        schoolId,
        `✨ התאמת AI אושרה: ${targetItem.aiMatchedItemName}`,
        `סוכן Shuvi Vision זיהה פריט ללא תגית התואם ל-${targetItem.aiMatchedItemName} (${targetItem.aiConfidence}%).`,
        `אישור צוות המוסד: הפריט נמצא במיקום "${targetItem.location}" (${targetItem.status}) וממתין לאיסוף!`
      ]);
    } catch (inqErr) {
      console.warn('[ShuviVisionAgent] Inquiry notification notice:', inqErr.message);
    }

    // 4. Send Email Alert to Parent
    const emailRes = await sendAiMatchNotificationEmail({
      email: ownerEmail,
      parentName: ownerName,
      itemName: targetItem.aiMatchedItemName,
      location: targetItem.location,
      dropoffStatus: targetItem.status,
      confidencePercent: Math.round(Number(targetItem.aiConfidence || 90))
    });

    const mem = inMemoryUnregisteredItems.find(i => String(i.id) === String(id));
    if (mem) mem.aiStatus = 'approved';

    return res.json({
      success: true,
      message: `✅ ההתאמה אושרה! סטטוס הפריט עודכן ל-"ממתין להשבה" ונשלחה התראה ל-${ownerName}`,
      emailSent: emailRes.success,
      data: {
        ...targetItem,
        aiStatus: 'approved'
      }
    });
  } catch (error) {
    next(error);
  }
};
