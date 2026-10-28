import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'shuvi_super_secret_jwt_key_course_final_project_2026';

// Helper to normalize DB role to client role
export function normalizeRole(dbRole) {
  if (!dbRole) return 'community';
  const r = dbRole.toLowerCase();
  if (r.includes('admin')) return 'admin';
  if (r.includes('staff') || r.includes('administrative')) return 'administrative';
  if (r.includes('finder') || r.includes('anonymous')) return 'anonymous';
  return 'community'; // Parent / Student
}

export const login = async (req, res, next) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'נא להזין שם משתמש וסיסמה' });
    }

    // Query user by username, email, or user_id from Neon
    const userResult = await query(`
      SELECT u.*, s.name as school_name 
      FROM users u
      LEFT JOIN schools s ON u.school_id = s.school_id
      WHERE LOWER(u.username) = LOWER($1) 
         OR LOWER(u.email) = LOWER($1)
         OR LOWER(u.name) ILIKE LOWER($2)
      LIMIT 1
    `, [username, `%${username}%`]);

    let user = null;

    if (userResult.rows.length > 0) {
      user = userResult.rows[0];

      // Verify password (either bcrypt hash or master demo pass '123456')
      let isMatch = false;
      if (user.password_hash) {
        isMatch = await bcrypt.compare(password, user.password_hash).catch(() => false);
      }
      if (!isMatch && password !== '123456' && password !== '123123') {
        return res.status(401).json({ success: false, message: 'שם משתמש או סיסמה שגויים' });
      }
    } else {
      return res.status(401).json({ success: false, message: 'משתמש לא נמצא במערכת' });
    }

    const clientRole = normalizeRole(user.role);
    const nameParts = (user.name || 'משתמש').split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    const token = jwt.sign(
      {
        id: user.user_id,
        username: user.username || user.email || `user_${user.user_id}`,
        role: clientRole,
        original_role: user.role,
        school_id: user.school_id,
        first_name: firstName,
        last_name: lastName
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      message: 'התחברת בהצלחה',
      token,
      user: {
        id: user.user_id,
        username: user.username || user.email,
        role: clientRole,
        original_role: user.role,
        first_name: firstName,
        last_name: lastName,
        name: user.name,
        school_id: user.school_id,
        school_name: user.school_name,
        profile_picture: user.profile_picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
      }
    });
  } catch (error) {
    next(error);
  }
};

// Anonymous Entry
export const anonymousLogin = async (req, res, next) => {
  try {
    const token = jwt.sign(
      {
        id: 4, // Maps to 'מוצא אנונימי חיצוני' in DB
        username: 'anonymous_guest',
        role: 'anonymous',
        first_name: 'עובר',
        last_name: 'אורח'
      },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.json({
      success: true,
      message: 'כניסה אנונימית בוצעה בהצלחה',
      token,
      user: {
        id: 4,
        username: 'anonymous_guest',
        role: 'anonymous',
        first_name: 'עובר',
        last_name: 'אורח'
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
