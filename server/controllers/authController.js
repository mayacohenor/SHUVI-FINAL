import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { JWT_SECRET, JWT_EXPIRES_IN } from '../config/jwt.js';
import { resolveRole, toClientRole, SYSTEM_ROLES } from '../config/roles.js';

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
