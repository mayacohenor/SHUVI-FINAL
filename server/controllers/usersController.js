import { query } from '../config/db.js';
import bcrypt from 'bcryptjs';
import { resolveRole } from '../config/roles.js';

// Get all users with stats (Admin Screen)
export const getAllUsers = async (req, res, next) => {
  try {
    const result = await query(`
      SELECT 
        u.user_id as id,
        u.name,
        COALESCE(u.username, u.email, 'user_' || u.user_id) as username,
        u.role,
        u.phone,
        u.email,
        u.status,
        u.school_id,
        COALESCE(u.profile_picture, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150') as profile_picture,
        s.name as school_name,
        CURRENT_DATE as created_at,
        (SELECT COUNT(*) FROM found_incidents fi WHERE fi.finder_user_id = u.user_id) as items_scanned_count,
        (SELECT COUNT(*) FROM items i WHERE i.user_id = u.user_id AND i.status = 'Lost') as items_lost_count
      FROM users u
      LEFT JOIN schools s ON u.school_id = s.school_id
      ORDER BY u.user_id ASC
    `);

    const users = result.rows.map(u => {
      const parts = (u.name || '').split(' ');
      return {
        ...u,
        first_name: parts[0] || u.name,
        last_name: parts.slice(1).join(' ') || ''
      };
    });

    return res.json({ success: true, count: users.length, data: users });
  } catch (error) {
    next(error);
  }
};

// Create new user (Admin CRUD)
export const createUser = async (req, res, next) => {
  try {
    const { first_name, last_name, username, email, role, school_id, profile_picture, password } = req.body;
    const fullName = `${first_name} ${last_name}`.trim();

    // Enforce strict role mapping - reject unknown roles
    let canonicalRole;
    try {
      canonicalRole = resolveRole(role || 'Parent');
    } catch {
      return res.status(400).json({ success: false, message: `תפקיד לא מורשה במערכת: "${role}"` });
    }

    let passwordHash;
    if (password) {
      if (password.length < 8 || !/[a-zA-Zא-ת]/.test(password) || !/\d/.test(password)) {
        return res.status(400).json({ success: false, message: 'הסיסמה חייבת להכיל לפחות 8 תווים, אותיות ומספרים' });
      }
      passwordHash = await bcrypt.hash(password, 10);
    } else {
      // Default initial password hashed securely with bcrypt (never a dummy plaintext string)
      passwordHash = await bcrypt.hash('123456', 10);
    }

    const result = await query(`
      INSERT INTO users (name, username, email, role, school_id, profile_picture, status, password_hash)
      VALUES ($1, $2, $3, $4, $5, $6, 'Active', $7)
      RETURNING user_id as id, name, username, email, role, school_id, profile_picture, status
    `, [fullName, username, email || null, canonicalRole, school_id || 1, profile_picture, passwordHash]);

    return res.status(201).json({
      success: true,
      message: 'משתמש נוצר בהצלחה',
      data: {
        ...result.rows[0],
        first_name,
        last_name,
        email: result.rows[0].email || email || '',
        items_scanned_count: 0,
        items_lost_count: 0
      }
    });
  } catch (error) {
    next(error);
  }
};

// Update user (Admin CRUD)
export const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { first_name, last_name, username, email, role, profile_picture, password } = req.body;
    const fullName = `${first_name} ${last_name}`.trim();

    // Enforce strict role mapping if role provided
    let canonicalRole = null;
    if (role) {
      try {
        canonicalRole = resolveRole(role);
      } catch {
        return res.status(400).json({ success: false, message: `תפקיד לא מורשה במערכת: "${role}"` });
      }
    }

    let passwordHash = null;
    if (password) {
      if (password.length < 8 || !/[a-zA-Zא-ת]/.test(password) || !/\d/.test(password)) {
        return res.status(400).json({ success: false, message: 'הסיסמה חייבת להכיל לפחות 8 תווים, אותיות ומספרים' });
      }
      passwordHash = await bcrypt.hash(password, 10);
    }

    const result = await query(`
      UPDATE users 
      SET name = $1, 
          username = $2, 
          email = $3, 
          role = COALESCE($4, role), 
          profile_picture = COALESCE($5, profile_picture),
          password_hash = COALESCE($6, password_hash)
      WHERE user_id = $7
      RETURNING user_id as id, name, username, email, role, profile_picture
    `, [fullName, username, email || null, canonicalRole, profile_picture, passwordHash, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'משתמש לא נמצא' });
    }

    return res.json({
      success: true,
      message: 'פרטי המשתמש עודכנו בהצלחה',
      data: {
        ...result.rows[0],
        first_name,
        last_name,
        email: result.rows[0].email || email || ''
      }
    });
  } catch (error) {
    next(error);
  }
};

// Delete user (Admin CRUD)
export const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await query('DELETE FROM users WHERE user_id = $1 RETURNING user_id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'משתמש לא נמצא' });
    }

    return res.json({ success: true, message: 'המשתמש נמחק בהצלחה' });
  } catch (error) {
    next(error);
  }
};
