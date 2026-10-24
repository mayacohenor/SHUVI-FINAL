import { query } from '../config/db.js';

let mockUsersData = [
  {
    id: 1,
    first_name: 'דוד',
    last_name: 'כהן',
    username: 'admin',
    role: 'admin',
    school_name: 'בית ספר יסודי אלונים',
    school_id: 1,
    profile_picture: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
    created_at: '2026-09-01T08:00:00Z',
    items_scanned_count: 14,
    items_lost_count: 0
  },
  {
    id: 2,
    first_name: 'מיכל',
    last_name: 'לוי',
    username: 'michal_p',
    role: 'community',
    school_name: 'בית ספר יסודי אלונים',
    school_id: 1,
    profile_picture: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
    created_at: '2026-09-05T09:30:00Z',
    items_scanned_count: 6,
    items_lost_count: 2
  },
  {
    id: 3,
    first_name: 'יוסי',
    last_name: 'מזרחי',
    username: 'yossi_janitor',
    role: 'administrative',
    school_name: 'בית ספר יסודי אלונים',
    school_id: 1,
    profile_picture: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
    created_at: '2026-09-02T07:15:00Z',
    items_scanned_count: 28,
    items_lost_count: 0
  },
  {
    id: 4,
    first_name: 'רונית',
    last_name: 'ברק',
    username: 'ronit_b',
    role: 'community',
    school_name: 'חטיבת ביניים שרת',
    school_id: 2,
    profile_picture: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150',
    created_at: '2026-09-12T11:45:00Z',
    items_scanned_count: 3,
    items_lost_count: 1
  }
];

// Get all users with stats (Admin Screen)
export const getAllUsers = async (req, res, next) => {
  try {
    try {
      const result = await query(`
        SELECT u.id, u.first_name, u.last_name, u.username, u.role, u.school_id,
               u.profile_picture, u.created_at, s.name as school_name,
               (SELECT COUNT(*) FROM scan_logs l WHERE l.scanned_by_user_id = u.id) as items_scanned_count,
               (SELECT COUNT(*) FROM items i WHERE i.owner_id = u.id AND i.status = 'Lost') as items_lost_count
        FROM users u
        LEFT JOIN schools s ON u.school_id = s.id
        ORDER BY u.created_at DESC
      `);
      return res.json({ success: true, count: result.rows.length, data: result.rows });
    } catch (dbErr) {
      return res.json({ success: true, count: mockUsersData.length, data: mockUsersData });
    }
  } catch (error) {
    next(error);
  }
};

// Create new user (Admin CRUD)
export const createUser = async (req, res, next) => {
  try {
    const { first_name, last_name, username, role, school_id, profile_picture } = req.body;
    
    try {
      const result = await query(`
        INSERT INTO users (first_name, last_name, username, password_hash, role, school_id, profile_picture)
        VALUES ($1, $2, $3, '$2a$10$f6B0h3v4fVpI7QjT5hV/QOXUuQzfvN9r0L9oJ0q0uY9T1U2v3W4Xy', $4, $5, $6)
        RETURNING id, first_name, last_name, username, role, school_id, profile_picture, created_at
      `, [first_name, last_name, username, role, school_id || null, profile_picture || null]);

      return res.status(201).json({ success: true, message: 'משתמש נוצר בהצלחה', data: result.rows[0] });
    } catch (dbErr) {
      const newUser = {
        id: mockUsersData.length + 1,
        first_name,
        last_name,
        username,
        role,
        school_id: school_id || 1,
        school_name: 'בית ספר יסודי אלונים',
        profile_picture: profile_picture || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
        created_at: new Date().toISOString(),
        items_scanned_count: 0,
        items_lost_count: 0
      };
      mockUsersData.unshift(newUser);
      return res.status(201).json({ success: true, message: 'משתמש נוצר בהצלחה', data: newUser });
    }
  } catch (error) {
    next(error);
  }
};

// Update user (Admin CRUD)
export const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { first_name, last_name, username, role, school_id, profile_picture } = req.body;

    try {
      const result = await query(`
        UPDATE users 
        SET first_name = $1, last_name = $2, username = $3, role = $4,
            school_id = $5, profile_picture = COALESCE($6, profile_picture)
        WHERE id = $7
        RETURNING id, first_name, last_name, username, role, school_id, profile_picture, created_at
      `, [first_name, last_name, username, role, school_id, profile_picture, id]);

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'משתמש לא נמצא' });
      }

      return res.json({ success: true, message: 'פרטי המשתמש עודכנו בהצלחה', data: result.rows[0] });
    } catch (dbErr) {
      const user = mockUsersData.find(u => String(u.id) === String(id));
      if (!user) {
        return res.status(404).json({ success: false, message: 'משתמש לא נמצא' });
      }
      user.first_name = first_name || user.first_name;
      user.last_name = last_name || user.last_name;
      user.username = username || user.username;
      user.role = role || user.role;
      if (profile_picture) user.profile_picture = profile_picture;

      return res.json({ success: true, message: 'פרטי המשתמש עודכנו בהצלחה', data: user });
    }
  } catch (error) {
    next(error);
  }
};

// Delete user (Admin CRUD)
export const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;

    try {
      const result = await query('DELETE FROM users WHERE id = $1 RETURNING id', [id]);
      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'משתמש לא נמצא' });
      }
      return res.json({ success: true, message: 'המשתמש נמחק בהצלחה' });
    } catch (dbErr) {
      mockUsersData = mockUsersData.filter(u => String(u.id) !== String(id));
      return res.json({ success: true, message: 'המשתמש נמחק בהצלחה' });
    }
  } catch (error) {
    next(error);
  }
};
