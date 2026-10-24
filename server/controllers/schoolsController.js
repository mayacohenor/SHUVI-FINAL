import { query } from '../config/db.js';

// Get all schools with metrics (Admin Screen)
export const getSchools = async (req, res, next) => {
  try {
    const result = await query(`
      SELECT 
        s.school_id as id,
        s.name,
        s.city,
        s.address as street,
        s.collection_points,
        s.status,
        650 as student_count,
        (SELECT COUNT(*) FROM users u WHERE u.school_id = s.school_id) as active_users_count,
        (SELECT COUNT(*) FROM items i JOIN users u ON i.user_id = u.user_id WHERE u.school_id = s.school_id) as items_scanned_count
      FROM schools s
      ORDER BY s.school_id ASC
    `);

    return res.json({ success: true, count: result.rows.length, data: result.rows });
  } catch (error) {
    next(error);
  }
};

// Create School
export const createSchool = async (req, res, next) => {
  try {
    const { name, city, street, student_count } = req.body;

    const result = await query(`
      INSERT INTO schools (name, city, address, collection_points, status)
      VALUES ($1, $2, $3, 'מזכירות ועמדת שומר', 'Active')
      RETURNING school_id as id, name, city, address as street, status
    `, [name, city, street]);

    return res.status(201).json({
      success: true,
      message: 'בית ספר נוסף בהצלחה',
      data: {
        ...result.rows[0],
        student_count: student_count || 500,
        active_users_count: 0,
        items_scanned_count: 0
      }
    });
  } catch (error) {
    next(error);
  }
};

// Update School
export const updateSchool = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, city, street } = req.body;

    const result = await query(`
      UPDATE schools
      SET name = $1, city = $2, address = $3
      WHERE school_id = $4
      RETURNING school_id as id, name, city, address as street, status
    `, [name, city, street, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'בית ספר לא נמצא' });
    }

    return res.json({
      success: true,
      message: 'פרטי בית הספר עודכנו בהצלחה',
      data: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
};

// Delete School
export const deleteSchool = async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await query('DELETE FROM schools WHERE school_id = $1 RETURNING school_id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'בית ספר לא נמצא' });
    }

    return res.json({ success: true, message: 'בית הספר נמחק בהצלחה' });
  } catch (error) {
    next(error);
  }
};
