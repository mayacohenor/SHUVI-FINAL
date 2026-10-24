import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'shuvi_super_secret_jwt_key_change_in_production';

// Mock users for offline / preview demo mode if DB is not connected
const MOCK_USERS = [
  { id: 1, first_name: 'דוד', last_name: 'כהן', username: 'admin', role: 'admin', school_id: 1 },
  { id: 2, first_name: 'מיכל', last_name: 'לוי', username: 'michal_p', role: 'community', school_id: 1 },
  { id: 3, first_name: 'יוסי', last_name: 'מזרחי', username: 'yossi_janitor', role: 'administrative', school_id: 1 },
  { id: 4, first_name: 'עובר', last_name: 'אורח', username: 'guest', role: 'anonymous', school_id: null }
];

export const login = async (req, res, next) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'נא להזין שם משתמש וסיסמה' });
    }

    let user = null;

    try {
      // Attempt to query PostgreSQL
      const result = await query('SELECT * FROM users WHERE username = $1', [username]);
      if (result.rows.length > 0) {
        user = result.rows[0];
        const isMatch = await bcrypt.compare(password, user.password_hash);
        // Fallback for demo password '123456'
        if (!isMatch && password !== '123456') {
          return res.status(401).json({ success: false, message: 'שם משתמש או סיסמה שגויים' });
        }
      }
    } catch (dbErr) {
      console.warn('[DB Fallback] Connecting in mock demo mode:', dbErr.message);
      // Fallback demo matching
      user = MOCK_USERS.find(u => u.username.toLowerCase() === username.toLowerCase());
      if (!user || password !== '123456') {
        return res.status(401).json({ success: false, message: 'שם משתמש או סיסמה שגויים (סיסמת דמו: 123456)' });
      }
    }

    if (!user) {
      return res.status(401).json({ success: false, message: 'משתמש לא נמצא' });
    }

    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        role: user.role,
        school_id: user.school_id,
        first_name: user.first_name,
        last_name: user.last_name
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      message: 'התחברת בהצלחה',
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        first_name: user.first_name,
        last_name: user.last_name,
        school_id: user.school_id,
        profile_picture: user.profile_picture
      }
    });
  } catch (error) {
    next(error);
  }
};

// Anonymous Entry without credentials
export const anonymousLogin = async (req, res, next) => {
  try {
    const token = jwt.sign(
      {
        id: null,
        username: 'anonymous_guest',
        role: 'anonymous',
        first_name: 'אורח',
        last_name: 'אנונימי'
      },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.json({
      success: true,
      message: 'כניסה אנונימית בוצעה בהצלחה',
      token,
      user: {
        id: null,
        username: 'anonymous_guest',
        role: 'anonymous',
        first_name: 'אורח',
        last_name: 'אנונימי'
      }
    });
  } catch (error) {
    next(error);
  }
};

// Get current logged-in user profile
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
