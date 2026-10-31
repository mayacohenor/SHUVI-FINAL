import { query } from '../config/db.js';
import { SYSTEM_ROLES } from '../config/roles.js';

/**
 * Format DB inquiry row for consistent frontend consumption
 */
function formatInquiry(row) {
  const d = new Date(row.created_at || Date.now());
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const timeStr = d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
  const dateStr = isToday ? `היום, ${timeStr}` : d.toLocaleDateString('he-IL');

  return {
    id: row.inquiry_id,
    inquiry_id: row.inquiry_id,
    sender_name: row.sender_name,
    sender_email: row.sender_email || '',
    user_id: row.user_id,
    school_id: row.school_id || 1,
    school_name: row.school_name || 'בית ספר יסודי אלון',
    subject: row.subject,
    content: row.content,
    status: row.status || 'חדש',
    reply: row.reply_text || null,
    reply_text: row.reply_text || null,
    reply_user_id: row.reply_user_id,
    reply_date: row.reply_date,
    date: dateStr,
    timestamp: row.created_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

// GET /api/inquiries (Authenticated: Admin = all, Staff = their school_id, Parent = own)
export const getInquiries = async (req, res, next) => {
  try {
    const userRole = req.user?.canonicalRole;
    const userId = req.user?.id;
    const userSchoolId = req.user?.school_id;

    // Reject Guest from accessing inbox
    if (userRole === SYSTEM_ROLES.GUEST) {
      return res.status(403).json({
        success: false,
        message: 'גישה נדחתה: אורחים מורשים לפעולות סריקה ציבוריות בלבד'
      });
    }

    let sql = `
      SELECT inq.*, COALESCE(s.name, inq.school_name, 'בית ספר יסודי אלון') as school_name
      FROM inquiries inq
      LEFT JOIN schools s ON inq.school_id = s.school_id
      WHERE 1=1
    `;
    const params = [];

    // Authorization & Scoping
    if (userRole === SYSTEM_ROLES.STAFF) {
      // Scope staff strictly to their own school_id
      if (!userSchoolId) {
        return res.status(403).json({ success: false, message: 'איש סגל אינו משויך לבית ספר תקין' });
      }
      params.push(userSchoolId);
      sql += ` AND inq.school_id = $${params.length}`;
    } else if (userRole === SYSTEM_ROLES.PARENT || userRole === SYSTEM_ROLES.STUDENT) {
      // Scope parent/student to their own inquiries
      params.push(userId);
      sql += ` AND inq.user_id = $${params.length}`;
    }
    // Admin has access to all schools

    const { status, school_id, search } = req.query;
    if (status) {
      params.push(status);
      sql += ` AND inq.status = $${params.length}`;
    }
    if (school_id && userRole === SYSTEM_ROLES.ADMIN) {
      params.push(parseInt(school_id, 10));
      sql += ` AND inq.school_id = $${params.length}`;
    }
    if (search) {
      params.push(`%${search.trim()}%`);
      sql += ` AND (inq.sender_name ILIKE $${params.length} OR inq.subject ILIKE $${params.length} OR inq.content ILIKE $${params.length})`;
    }

    sql += ' ORDER BY inq.inquiry_id DESC LIMIT 100';

    const result = await query(sql, params);
    const data = result.rows.map(formatInquiry);

    return res.json({
      success: true,
      count: data.length,
      data
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/inquiries (Submit new inquiry)
export const createInquiry = async (req, res, next) => {
  try {
    const { name, sender_name, subject, message, content, schoolId, school_id, email, sender_email } = req.body;
    const finalName = (sender_name || name || req.user?.username || 'פונה').trim();
    const finalContent = (content || message || '').trim();
    const finalSubject = (subject || 'פנייה ללא נושא').trim();
    const finalEmail = sender_email || email || req.user?.email || null;

    if (!finalName || !finalSubject || !finalContent) {
      return res.status(400).json({ success: false, message: 'נא למלא את כל שדות החובה (שם, נושא, תוכן)' });
    }

    const resolvedSchoolId = school_id || schoolId || req.user?.school_id || 1;
    let resolvedSchoolName = 'בית ספר יסודי אלון';
    const sRes = await query('SELECT name FROM schools WHERE school_id = $1', [resolvedSchoolId]);
    if (sRes.rows.length > 0) resolvedSchoolName = sRes.rows[0].name;

    const loggedInUserId = req.user?.id && req.user?.canonicalRole !== SYSTEM_ROLES.GUEST ? req.user.id : null;

    const result = await query(`
      INSERT INTO inquiries (
        user_id, sender_name, sender_email, school_id, school_name, subject, content, status, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'חדש', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      RETURNING *
    `, [loggedInUserId, finalName, finalEmail, resolvedSchoolId, resolvedSchoolName, finalSubject, finalContent]);

    const created = formatInquiry(result.rows[0]);
    console.log(`[Inquiry Created in DB] ID: ${created.id} | From: ${created.sender_name} | School: ${resolvedSchoolName}`);

    return res.status(201).json({
      success: true,
      message: 'פנייתך נקלטה בהצלחה במערכת ותטופל בהקדם',
      data: created
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/inquiries/:id/status (Authenticated: Admin or Staff of that school)
export const updateInquiryStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, replyText, reply } = req.body;
    const userRole = req.user?.canonicalRole;
    const userSchoolId = req.user?.school_id;
    const replyContent = (replyText || reply || '').trim() || null;

    // Check if inquiry exists
    const checkRes = await query('SELECT * FROM inquiries WHERE inquiry_id = $1', [id]);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'פנייה לא נמצאה' });
    }

    const inq = checkRes.rows[0];

    // Authorization: Staff can ONLY reply/modify inquiries in their school!
    if (userRole === SYSTEM_ROLES.STAFF) {
      if (inq.school_id !== userSchoolId) {
        return res.status(403).json({
          success: false,
          message: 'גישה נדחתה: אינך מורשה לטפל בפניות השייכות לבית ספר אחר'
        });
      }
    } else if (userRole !== SYSTEM_ROLES.ADMIN) {
      return res.status(403).json({
        success: false,
        message: 'גישה נדחתה: אין לך הרשאה למענה או שינוי סטטוס פניות'
      });
    }

    const newStatus = status || (replyContent ? 'טופל' : inq.status);

    const updateRes = await query(`
      UPDATE inquiries
      SET status = $1,
          reply_text = COALESCE($2, reply_text),
          reply_user_id = CASE WHEN $2 IS NOT NULL THEN $3 ELSE reply_user_id END,
          reply_date = CASE WHEN $2 IS NOT NULL THEN CURRENT_TIMESTAMP ELSE reply_date END,
          updated_at = CURRENT_TIMESTAMP
      WHERE inquiry_id = $4
      RETURNING *
    `, [newStatus, replyContent, req.user?.id || null, id]);

    const updated = formatInquiry(updateRes.rows[0]);
    console.log(`[Inquiry Updated in DB] ID: ${id} -> Status: ${updated.status} | By User: ${req.user?.id}`);

    return res.json({
      success: true,
      message: 'סטטוס הפנייה עודכן בהצלחה',
      data: updated
    });
  } catch (error) {
    next(error);
  }
};
