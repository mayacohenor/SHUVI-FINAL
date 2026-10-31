import { query } from '../config/db.js';
import { SYSTEM_ROLES } from '../config/roles.js';

// Pre-seeded fallback mock items for demonstration & offline resilience
let inMemoryUnregisteredItems = [
  {
    id: 701423,
    scanDate: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    location: 'רחוב הרצל 58, תל אביב',
    status: 'השארתי את הפריט היכן שמצאתי אותו',
    description: 'בקבוק שתייה כחול של שורש (750 מ״ל)',
    photo: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=300'
  },
  {
    id: 849201,
    scanDate: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
    location: 'עמדת שומר כניסה ראשית - בית ספר יסודי אלון',
    status: 'השארתי את הפריט בעמדת השומר בכניסה לבית הספר',
    description: 'קלמר פרוותי ורוד עם רוכסן כסוף',
    photo: 'https://images.unsplash.com/photo-1585336261026-6218d6e15967?w=300'
  },
  {
    id: 912384,
    scanDate: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    location: 'מזכירות בית ספר יסודי אלון, קומה 1',
    status: 'השארתי את הפריט אצל מזכירות בית הספר',
    description: 'סווטשירט בית ספר ירוק כהה מידה 12',
    photo: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=300'
  },
  {
    id: 632190,
    scanDate: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    location: 'פארק הירקון, סמוך לגשר העץ',
    status: 'השארתי את הפריט היכן שמצאתי אותו',
    description: 'מעיל רוח כחול כהה עם כובע',
    photo: 'https://images.unsplash.com/photo-1544441893-675973e31985?w=300'
  }
];

// Initialize PostgreSQL table
export async function initUnregisteredTable() {
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS unregistered_items (
        id SERIAL PRIMARY KEY,
        scan_date TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        location TEXT NOT NULL,
        status TEXT NOT NULL,
        description TEXT,
        photo TEXT
      );
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE unregistered_items ADD COLUMN IF NOT EXISTS photo TEXT;
    `);

    // Seed table if empty
    const countRes = await query('SELECT COUNT(*) FROM unregistered_items');
    if (parseInt(countRes.rows[0].count, 10) === 0) {
      for (const item of inMemoryUnregisteredItems) {
        await query(
          'INSERT INTO unregistered_items (id, scan_date, location, status, description, photo) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING',
          [item.id, item.scanDate, item.location, item.status, item.description, item.photo]
        );
      }
      console.log('Seed data inserted for unregistered_items');
    }
  } catch (err) {
    console.warn('Could not initialize unregistered_items DB table (using in-memory fallback):', err.message);
  }
}

/**
 * GET /api/unregistered-items
 * Accessible to Admin and Staff roles.
 * EXPLICITLY BYPASSES school_id filtering - displays ALL unregistered items globally.
 */
export const getUnregisteredItems = async (req, res, next) => {
  try {
    const userRole = req.user?.canonicalRole;

    // Check authorization: Admin or Staff only
    if (userRole !== SYSTEM_ROLES.ADMIN && userRole !== SYSTEM_ROLES.STAFF) {
      return res.status(403).json({
        success: false,
        message: 'גישה מוגבלת למנהלי מערכת וסגל בית ספר בלבד'
      });
    }

    try {
      const dbRes = await query(`
        SELECT 
          id, 
          scan_date as "scanDate", 
          location, 
          status,
          description,
          photo
        FROM unregistered_items 
        ORDER BY scan_date DESC
      `);

      if (dbRes.rows && dbRes.rows.length > 0) {
        return res.json({
          success: true,
          data: dbRes.rows
        });
      }
    } catch (dbErr) {
      console.warn('DB query error on unregistered_items, falling back to in-memory:', dbErr.message);
    }

    // Return in-memory fallback (without any school_id filtering)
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
 * Public / Guest accessible: records an incident when an unregistered tag is scanned.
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

    const newItem = {
      id: newId,
      scanDate: effectiveScanDate,
      location,
      status,
      description: description || 'פריט לא מזוהה',
      photo: photo || 'https://images.unsplash.com/photo-1544816155-12df9643f363?w=300'
    };

    // Update in-memory array
    inMemoryUnregisteredItems.unshift(newItem);

    // Persist to database if available
    try {
      const dbRes = await query(`
        INSERT INTO unregistered_items (scan_date, location, status, description, photo)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, scan_date as "scanDate", location, status, description, photo
      `, [effectiveScanDate, location, status, newItem.description, newItem.photo]);

      if (dbRes.rows.length > 0) {
        return res.status(201).json({
          success: true,
          message: 'הדיווח נקלט בהצלחה במאגר פריטים לא רשומים',
          data: dbRes.rows[0]
        });
      }
    } catch (dbErr) {
      console.warn('DB insert error on unregistered_items:', dbErr.message);
    }

    return res.status(201).json({
      success: true,
      message: 'הדיווח נקלט בהצלחה במאגר',
      data: newItem
    });
  } catch (error) {
    next(error);
  }
};
