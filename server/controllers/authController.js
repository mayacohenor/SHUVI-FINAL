import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { JWT_SECRET, JWT_EXPIRES_IN } from '../config/jwt.js';
import { resolveRole, toClientRole, SYSTEM_ROLES } from '../config/roles.js';
import MyRepository from '../db/myRepository.js';

export const login = async (req, res, next) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'נא להזין שם משתמש וסיסמה' });
    }

    // Query user by username or email from PostgreSQL
    const userResult = await query(`
      SELECT u.*, s.name as school_name 
      FROM users u
      LEFT JOIN schools s ON u.school_id = s.school_id
      WHERE LOWER(u.username) = LOWER($1) 
         OR LOWER(u.email) = LOWER($1)
      LIMIT 1
    `, [username.trim()]);

    if (userResult.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'שם משתמש או סיסמה שגויים' });
    }

    const user = userResult.rows[0];

    // Strictly authenticate password using bcrypt against database hash (NO password bypass)
    if (!user.password_hash) {
      return res.status(401).json({ success: false, message: 'שם משתמש או סיסמה שגויים' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash).catch(() => false);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'שם משתמש או סיסמה שגויים' });
    }

    // Explicit strict role mapping - reject unknown roles
    let canonicalRole;
    try {
      canonicalRole = resolveRole(user.role);
    } catch {
      return res.status(403).json({ success: false, message: 'תפקיד משתמש אינו מורשה במערכת (Unknown role)' });
    }

    const clientRole = toClientRole(canonicalRole);
    const nameParts = (user.name || 'משתמש').split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    // Issue centralized JWT token
    const token = jwt.sign(
      {
        id: user.user_id,
        username: user.username || user.email || `user_${user.user_id}`,
        email: user.email || '',
        role: canonicalRole,
        client_role: clientRole,
        original_role: user.role,
        school_id: user.school_id,
        first_name: firstName,
        last_name: lastName
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    return res.json({
      success: true,
      message: 'התחברת בהצלחה',
      token,
      user: {
        id: user.user_id,
        username: user.username || user.email,
        email: user.email || '',
        role: clientRole,
        canonical_role: canonicalRole,
        original_role: user.role,
        first_name: firstName,
        last_name: lastName,
        name: user.name,
        school_id: user.school_id,
        school_name: user.school_name,
        karma_points: 85,
        profile_picture: user.profile_picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
      }
    });
  } catch (error) {
    next(error);
  }
};

// Anonymous Entry (Restricted to public scan actions)
export const anonymousLogin = async (req, res, next) => {
  try {
    const token = jwt.sign(
      {
        id: 4, // Maps to 'מוצא אנונימי חיצוני' in DB
        username: 'anonymous_guest',
        email: '',
        role: SYSTEM_ROLES.GUEST,
        client_role: 'anonymous',
        first_name: 'עובר',
        last_name: 'אורח',
        school_id: null
      },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    return res.json({
      success: true,
      message: 'כניסה אנונימית בוצעה בהצלחה',
      token,
      user: {
        id: 4,
        username: 'anonymous_guest',
        email: '',
        role: 'anonymous',
        canonical_role: SYSTEM_ROLES.GUEST,
        first_name: 'עובר',
        last_name: 'אורח',
        karma_points: 10
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req, res, next) => {
  try {
    res.json({
      success: true,
      user: req.user
    });
  } catch (error) {
    next(error);
  }
};

// User Profile Update (Self-service from Sidebar)
export const updateProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { first_name, last_name, username, email, profile_picture, password } = req.body;

    if (!first_name || !last_name) {
      return res.status(400).json({ success: false, message: 'נא להזין שם פרטי ושם משפחה' });
    }

    let hashedPassword = null;
    if (password) {
      if (password.length < 8 || !/[a-zA-Zא-ת]/.test(password) || !/\d/.test(password)) {
        return res.status(400).json({ success: false, message: 'הסיסמה חייבת להכיל לפחות 8 תווים, אותיות ומספרים' });
      }
      hashedPassword = await bcrypt.hash(password, 10);
    }

    const fullName = `${first_name} ${last_name}`.trim();

    // Check if username is taken by another user
    if (username) {
      const existingUser = await query(
        'SELECT user_id FROM users WHERE LOWER(username) = LOWER($1) AND user_id != $2',
        [username, userId]
      );
      if (existingUser.rows.length > 0) {
        return res.status(400).json({ success: false, message: 'שם המשתמש כבר תפוס במערכת' });
      }
    }

    // Check if email is taken by another user
    if (email) {
      const existingEmail = await query(
        'SELECT user_id FROM users WHERE LOWER(email) = LOWER($1) AND user_id != $2',
        [email, userId]
      );
      if (existingEmail.rows.length > 0) {
        return res.status(400).json({ success: false, message: 'כתובת הדוא"ל כבר קיימת במערכת עבור משתמש אחר' });
      }
    }

    const updateRes = await query(`
      UPDATE users
      SET name = $1,
          username = COALESCE($2, username),
          email = COALESCE($3, email),
          profile_picture = COALESCE($4, profile_picture),
          password_hash = COALESCE($5, password_hash)
      WHERE user_id = $6
      RETURNING user_id, name, username, email, role, school_id, profile_picture
    `, [fullName, username || null, email || null, profile_picture || null, hashedPassword, userId]);

    if (updateRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'משתמש לא נמצא' });
    }

    const updated = updateRes.rows[0];
    const canonicalRole = resolveRole(updated.role);
    const clientRole = toClientRole(canonicalRole);

    let schoolName = '';
    if (updated.school_id) {
      const sRes = await query('SELECT name FROM schools WHERE school_id = $1', [updated.school_id]);
      if (sRes.rows.length > 0) schoolName = sRes.rows[0].name;
    }

    const token = jwt.sign(
      {
        id: updated.user_id,
        username: updated.username,
        email: updated.email || '',
        role: canonicalRole,
        client_role: clientRole,
        original_role: updated.role,
        school_id: updated.school_id,
        first_name,
        last_name
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    return res.json({
      success: true,
      message: 'הפרופיל עודכן בהצלחה',
      token,
      user: {
        id: updated.user_id,
        username: updated.username,
        email: updated.email || '',
        role: clientRole,
        canonical_role: canonicalRole,
        original_role: updated.role,
        first_name,
        last_name,
        name: updated.name,
        school_id: updated.school_id,
        school_name: schoolName,
        profile_picture: updated.profile_picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Verify Magic Link Token and instantly log in parent (Zero Friction)
 * GET or POST /api/auth/magic-verify
 */
export const magicVerify = async (req, res, next) => {
  try {
    const token = req.query.token || req.body.token;

    if (!token) {
      return res.status(400).json({ success: false, message: 'קישור הקסם אינו תקף: חסר טוקן אימות' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ success: false, message: 'פג תוקפו של קישור הכניסה או שהטוקן אינו תקין' });
    }

    const userId = decoded.id || decoded.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'טוקן אימות לא תקין' });
    }

    // Retrieve user and their school details
    const userRes = await query(`
      SELECT u.*, s.name as school_name 
      FROM users u
      LEFT JOIN schools s ON u.school_id = s.school_id
      WHERE u.user_id = $1
      LIMIT 1
    `, [userId]);

    if (userRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'משתמש לא נמצא במערכת' });
    }

    const user = userRes.rows[0];

    // Automatically activate user if Pending
    if (user.status === 'Pending') {
      await query("UPDATE users SET status = 'Active' WHERE user_id = $1", [userId]);
      user.status = 'Active';
    }

    // Fetch child info if exists
    let studentName = user.student_name || '';
    let studentClass = user.student_class || '';

    try {
      const childRes = await query("SELECT name, grade_class FROM children WHERE parent_id = $1 ORDER BY id DESC LIMIT 1", [userId]);
      if (childRes.rows.length > 0) {
        studentName = studentName || childRes.rows[0].name;
        studentClass = studentClass || childRes.rows[0].grade_class;
      }
    } catch (e) {}

    const canonicalRole = resolveRole(user.role || 'Parent');
    const clientRole = toClientRole(canonicalRole);
    const nameParts = (user.name || '').split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    // Issue fresh persistent session JWT
    const sessionToken = jwt.sign(
      {
        id: user.user_id,
        username: user.username || user.email || `user_${user.user_id}`,
        email: user.email || '',
        role: canonicalRole,
        client_role: clientRole,
        original_role: user.role,
        school_id: user.school_id,
        first_name: firstName,
        last_name: lastName
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    return res.json({
      success: true,
      message: 'התחברת בהצלחה באמצעות קישור הקסם!',
      token: sessionToken,
      user: {
        id: user.user_id,
        username: user.username || user.email,
        email: user.email || '',
        phone: user.phone || '',
        role: clientRole,
        canonical_role: canonicalRole,
        name: user.name,
        first_name: firstName,
        last_name: lastName,
        student_name: studentName,
        student_class: studentClass,
        school_id: user.school_id,
        school_name: user.school_name || 'בית הספר',
        sticker_sheet_code: user.sticker_sheet_code || '',
        profile_picture: user.profile_picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Confirm / update parent pre-filled details during onboarding
 * POST /api/auth/onboarding-confirm
 */
export const confirmOnboarding = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { name, phone, student_name, student_class } = req.body;

    const updateRes = await query(`
      UPDATE users
      SET name = COALESCE($1, name),
          phone = COALESCE($2, phone),
          student_name = COALESCE($3, student_name),
          student_class = COALESCE($4, student_class),
          status = 'Active'
      WHERE user_id = $5
      RETURNING user_id, name, phone, email, student_name, student_class, school_id
    `, [name, phone, student_name, student_class, userId]);

    if (updateRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'משתמש לא נמצא' });
    }

    const updated = updateRes.rows[0];

    // Ensure child record is saved
    if (student_name) {
      try {
        await query(`
          INSERT INTO children (parent_id, name, grade_class, school_id)
          VALUES ($1, $2, $3, $4)
        `, [userId, student_name, student_class || '', updated.school_id || 1]);
      } catch (e) {
        console.warn('Child record insert notice:', e.message);
      }
    }

    return res.json({
      success: true,
      message: 'פרטי ההורה והתלמיד אושרו בהצלחה',
      data: updated
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Bulk Associate smart stickers from master QR code scan
 * POST /api/auth/associate-stickers
 */
export const associateStickers = async (req, res, next) => {
  try {
    const userId = req.user.id;
    let { sheetCode, count = 10, studentName } = req.body;

    if (!sheetCode) {
      sheetCode = `SHUVI-SHEET-${Math.floor(1000 + Math.random() * 9000)}`;
    }

    // Standardize sheet code
    sheetCode = String(sheetCode).trim().toUpperCase();

    // 1. Update user's sticker_sheet_code
    await query(`
      UPDATE users
      SET sticker_sheet_code = $1
      WHERE user_id = $2
    `, [sheetCode, userId]);

    // 2. Generate 10 standard items/stickers linked to user (each with a realistic matching kid-school photo)
    const stickerPresets = [
      { name: 'בקבוק מים אישי', category: 'בקבוקים', pictureUrl: '/assets/images/sheet-bottle.jpg' },
      { name: 'קופסת אוכל', category: 'ציוד בית ספר', pictureUrl: '/assets/images/sheet-lunchbox.jpg' },
      { name: 'מעיל חורף', category: 'ביגוד', pictureUrl: '/assets/images/sheet-coat.jpg' },
      { name: 'סווטשירט בית ספר', category: 'ביגוד', pictureUrl: '/assets/images/sheet-sweatshirt.jpg' },
      { name: 'קלמר מאובזר', category: 'קלמרים ותכולתם', pictureUrl: '/assets/images/sheet-pencilcase.jpg' },
      { name: 'תיק בית ספר', category: 'תיקים', pictureUrl: '/assets/images/sheet-backpack.jpg' },
      { name: 'יומן ומחברת קשר', category: 'מחברות', pictureUrl: '/assets/images/sheet-notebook.jpg' },
      { name: 'מטריה', category: 'שונות/אחר', pictureUrl: '/assets/images/sheet-umbrella.jpg' },
      { name: 'כובע שמש', category: 'ביגוד', pictureUrl: '/assets/images/sheet-sunhat.jpg' },
      { name: 'ז\'קט ספורט', category: 'ביגוד', pictureUrl: '/assets/images/sheet-sportjacket.jpg' }
    ];

    const cleanSheet = sheetCode.replace(/[^A-Z0-9-]/gi, '');
    const associatedItems = [];

    for (let i = 1; i <= count; i++) {
      const padNum = String(i).padStart(2, '0');
      const trackingCode = `${cleanSheet}-${padNum}`;
      const preset = stickerPresets[i - 1] || {
        name: `חפץ אישי ${i}`,
        category: 'ציוד בית ספר',
        pictureUrl: '/assets/images/sheet-backpack.jpg'
      };
      const defaultName = preset.name;

      try {
        // Idempotent check: if this sheet tag already exists for this user, reuse it instead of duplicating
        const existingTag = await query(
          `SELECT t.item_id, i.name, i.status, i.user_id
           FROM tags t
           JOIN items i ON t.item_id = i.item_id
           WHERE t.tag_id = $1
           LIMIT 1`,
          [trackingCode]
        );

        if (existingTag.rows.length > 0 && Number(existingTag.rows[0].user_id) === Number(userId)) {
          associatedItems.push({
            id: existingTag.rows[0].item_id,
            tracking_code: trackingCode,
            name: existingTag.rows[0].name,
            status: existingTag.rows[0].status
          });
          continue;
        }

        const itemRes = await query(`
          INSERT INTO items (user_id, name, category, status, picture_url)
          VALUES ($1, $2, $3, 'In possession', $4)
          RETURNING item_id, user_id, name, category, status
        `, [userId, defaultName, preset.category, preset.pictureUrl]);

        if (itemRes.rows.length > 0) {
          const inserted = itemRes.rows[0];
          try {
            await query(`
              INSERT INTO tags (tag_id, item_id, status)
              VALUES ($1, $2, 'Active')
              ON CONFLICT (tag_id) DO UPDATE SET item_id = EXCLUDED.item_id
            `, [trackingCode, inserted.item_id]);
          } catch (te) {}

          associatedItems.push({
            id: inserted.item_id,
            tracking_code: trackingCode,
            name: defaultName,
            status: 'In possession'
          });
        }
      } catch (ie) {
        console.warn('Item insert notice:', ie.message);
      }
    }

    return res.json({
      success: true,
      message: `🎉 גיליון המדבקות ${sheetCode} שוייך בהצלחה! הופעלו ${associatedItems.length || count} מדבקות חכמות`,
      sheetCode,
      itemsCount: associatedItems.length || count,
      items: associatedItems
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================================
// Course JWT Handlers (התאמה מדויקת לחומר הנלמד בקורס: signup, signin, protected)
// ============================================================================

/**
 * Course Signup Handler
 * POST /signup or /api/auth/signup
 */
export const courseSignup = async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }
  try {
    const existing = await MyRepository.getUserByUsername(username);
    if (existing) {
      return res.status(400).json({ error: 'Username already exists' });
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    await MyRepository.addUser(username, hashedPassword);
    res.status(201).json({ message: 'User created' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * Course Signin Handler
 * POST /signin or /api/auth/signin
 */
export const courseSignin = async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }
  try {
    const user = await MyRepository.getUserByUsername(username);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const validPassword = await bcrypt.compare(password, user.password || user.password_hash);
    if (!validPassword) return res.status(401).json({ message: 'Invalid credentials' });

    const token = jwt.sign(
      { 
        id: user.user_id,
        username: user.username,
        role: user.role || 'community',
        school_id: user.school_id
      }, 
      JWT_SECRET, 
      { expiresIn: '1h' }
    );
    res.json({ 
      token, 
      message: 'התחברת בהצלחה', 
      user: { 
        id: user.user_id, 
        username: user.username, 
        role: user.role 
      } 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * Course Protected Handler
 * GET /protected or /api/auth/protected
 */
export const courseProtected = (req, res) => {
  res.json({ message: 'Protected resource', user: req.user });
};

/**
 * FR-03 (US-03): Parent Family Profile Self-Registration
 * POST /api/auth/register-family
 */
export const registerFamily = async (req, res, next) => {
  try {
    const {
      first_name,
      last_name,
      username,
      email,
      phone,
      password,
      school_id,
      child_name,
      child_class
    } = req.body || {};

    if (!first_name || !last_name || !username || !password) {
      return res.status(400).json({
        success: false,
        message: 'נא למלא שם פרטי, שם משפחה, שם משתמש וסיסמה'
      });
    }

    if (password.length < 8 || !/[a-zA-Zא-ת]/.test(password) || !/\d/.test(password)) {
      return res.status(400).json({
        success: false,
        message: 'הסיסמה חייבת להכיל לפחות 8 תווים, אותיות ומספרים'
      });
    }

    const cleanUsername = String(username).trim();
    const cleanEmail = email ? String(email).trim() : null;
    const cleanPhone = phone ? String(phone).trim() : '';
    const fullName = `${String(first_name).trim()} ${String(last_name).trim()}`.trim();
    const targetSchoolId = school_id ? parseInt(school_id, 10) : 1;

    const existing = await query(
      'SELECT user_id FROM users WHERE LOWER(username) = LOWER($1) OR ($2::text IS NOT NULL AND LOWER(email) = LOWER($2)) LIMIT 1',
      [cleanUsername, cleanEmail]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'שם המשתמש או כתובת הדוא"ל כבר קיימים במערכת'
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const parentInsert = await query(`
      INSERT INTO users (school_id, name, username, email, phone, role, status, password_hash)
      VALUES ($1, $2, $3, $4, $5, 'Parent', 'Active', $6)
      RETURNING user_id, name, username, email, phone, role, school_id, profile_picture
    `, [targetSchoolId, fullName, cleanUsername, cleanEmail, cleanPhone, passwordHash]);

    const newParent = parentInsert.rows[0];
    let createdChild = null;

    // Optional initial child inside the family profile
    if (child_name && String(child_name).trim()) {
      const cleanChildName = String(child_name).trim();
      const childUsername = `child_${newParent.user_id}_${Date.now().toString(36)}`;
      try {
        const childRes = await query(`
          INSERT INTO users (school_id, name, username, role, status, parent_id, student_class)
          VALUES ($1, $2, $3, 'Student', 'Active', $4, $5)
          RETURNING user_id, name, student_class
        `, [targetSchoolId, cleanChildName, childUsername, newParent.user_id, (child_class || '').trim() || "כיתה א'1"]);
        createdChild = childRes.rows[0];
      } catch (childErr) {
        console.warn('[registerFamily] Optional child insert notice:', childErr.message);
      }
    }

    let schoolName = 'בית ספר יסודי אלון';
    try {
      const sRes = await query('SELECT name FROM schools WHERE school_id = $1', [targetSchoolId]);
      if (sRes.rows.length > 0) schoolName = sRes.rows[0].name;
    } catch {}

    const canonicalRole = SYSTEM_ROLES.PARENT;
    const clientRole = toClientRole(canonicalRole);

    const token = jwt.sign(
      {
        id: newParent.user_id,
        username: newParent.username,
        email: newParent.email || '',
        role: canonicalRole,
        client_role: clientRole,
        original_role: 'Parent',
        school_id: newParent.school_id,
        first_name: String(first_name).trim(),
        last_name: String(last_name).trim()
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    return res.status(201).json({
      success: true,
      message: '🎉 הפרופיל המשפחתי נוצר בהצלחה! ברוכים הבאים לשובי',
      token,
      user: {
        id: newParent.user_id,
        username: newParent.username,
        email: newParent.email || '',
        phone: newParent.phone || '',
        role: clientRole,
        canonical_role: canonicalRole,
        original_role: 'Parent',
        first_name: String(first_name).trim(),
        last_name: String(last_name).trim(),
        name: newParent.name,
        school_id: newParent.school_id,
        school_name: schoolName,
        karma_points: 20,
        profile_picture: newParent.profile_picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
      },
      child: createdChild
    });
  } catch (error) {
    next(error);
  }
};


