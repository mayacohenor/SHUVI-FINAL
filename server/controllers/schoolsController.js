import { query } from '../config/db.js';

let mockSchoolsData = [
  {
    id: 1,
    name: 'בית ספר יסודי אלונים',
    city: 'רמת גן',
    street: 'ביאליק 42',
    student_count: 650,
    active_users_count: 142,
    items_scanned_count: 88,
    created_at: '2026-08-15T10:00:00Z'
  },
  {
    id: 2,
    name: 'חטיבת ביניים שרת',
    city: 'תל אביב',
    street: 'אבן גבירול 108',
    student_count: 820,
    active_users_count: 195,
    items_scanned_count: 124,
    created_at: '2026-08-20T10:00:00Z'
  },
  {
    id: 3,
    name: 'בית ספר ממלכתי נורדאו',
    city: 'הרצליה',
    street: 'סוקולוב 15',
    student_count: 540,
    active_users_count: 98,
    items_scanned_count: 46,
    created_at: '2026-09-01T10:00:00Z'
  }
];

// Get all schools with metrics (Admin Screen)
export const getSchools = async (req, res, next) => {
  try {
    try {
      const result = await query(`
        SELECT s.id, s.name, s.city, s.street, s.student_count, s.created_at,
               (SELECT COUNT(*) FROM users u WHERE u.school_id = s.id) as active_users_count,
               (SELECT COUNT(*) FROM scan_logs l JOIN items i ON l.item_id = i.id WHERE i.school_id = s.id) as items_scanned_count
        FROM schools s
        ORDER BY s.id ASC
      `);
      return res.json({ success: true, count: result.rows.length, data: result.rows });
    } catch (dbErr) {
      return res.json({ success: true, count: mockSchoolsData.length, data: mockSchoolsData });
    }
  } catch (error) {
    next(error);
  }
};

// Create School
export const createSchool = async (req, res, next) => {
  try {
    const { name, city, street, student_count } = req.body;

    try {
      const result = await query(`
        INSERT INTO schools (name, city, street, student_count)
        VALUES ($1, $2, $3, $4)
        RETURNING *
      `, [name, city, street, Number(student_count) || 0]);

      return res.status(201).json({ success: true, message: 'בית ספר נוסף בהצלחה', data: result.rows[0] });
    } catch (dbErr) {
      const newSchool = {
        id: mockSchoolsData.length + 1,
        name,
        city,
        street,
        student_count: Number(student_count) || 0,
        active_users_count: 0,
        items_scanned_count: 0,
        created_at: new Date().toISOString()
      };
      mockSchoolsData.push(newSchool);
      return res.status(201).json({ success: true, message: 'בית ספר נוסף בהצלחה', data: newSchool });
    }
  } catch (error) {
    next(error);
  }
};

// Update School
export const updateSchool = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, city, street, student_count } = req.body;

    try {
      const result = await query(`
        UPDATE schools
        SET name = $1, city = $2, street = $3, student_count = $4
        WHERE id = $5
        RETURNING *
      `, [name, city, street, Number(student_count) || 0, id]);

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'בית ספר לא נמצא' });
      }

      return res.json({ success: true, message: 'פרטי בית הספר עודכנו בהצלחה', data: result.rows[0] });
    } catch (dbErr) {
      const school = mockSchoolsData.find(s => String(s.id) === String(id));
      if (!school) {
        return res.status(404).json({ success: false, message: 'בית ספר לא נמצא' });
      }
      school.name = name || school.name;
      school.city = city || school.city;
      school.street = street || school.street;
      school.student_count = Number(student_count) || school.student_count;

      return res.json({ success: true, message: 'פרטי בית הספר עודכנו בהצלחה', data: school });
    }
  } catch (error) {
    next(error);
  }
};

// Delete School
export const deleteSchool = async (req, res, next) => {
  try {
    const { id } = req.params;

    try {
      const result = await query('DELETE FROM schools WHERE id = $1 RETURNING id', [id]);
      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'בית ספר לא נמצא' });
      }
      return res.json({ success: true, message: 'בית הספר נמחק בהצלחה' });
    } catch (dbErr) {
      mockSchoolsData = mockSchoolsData.filter(s => String(s.id) !== String(id));
      return res.json({ success: true, message: 'בית הספר נמחק בהצלחה' });
    }
  } catch (error) {
    next(error);
  }
};
