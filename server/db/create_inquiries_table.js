import { pool } from '../config/db.js';

export async function initInquiriesTable() {
  console.log('🔄 Initializing inquiries table in PostgreSQL...');
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS inquiries (
        inquiry_id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
        sender_name VARCHAR(150) NOT NULL,
        sender_email VARCHAR(150),
        school_id INTEGER REFERENCES schools(school_id) ON DELETE SET NULL,
        school_name VARCHAR(150),
        subject VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        status VARCHAR(50) DEFAULT 'חדש',
        reply_text TEXT,
        reply_user_id INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
        reply_date TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Ensure index on school_id and user_id
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_inquiries_school_id ON inquiries(school_id);
      CREATE INDEX IF NOT EXISTS idx_inquiries_user_id ON inquiries(user_id);
      CREATE INDEX IF NOT EXISTS idx_inquiries_status ON inquiries(status);
    `);

    // Seed initial demo data if empty
    const countRes = await pool.query('SELECT COUNT(*) FROM inquiries');
    if (parseInt(countRes.rows[0].count, 10) === 0) {
      console.log('🌱 Seeding initial inquiries into DB...');
      await pool.query(`
        INSERT INTO inquiries (sender_name, school_id, school_name, subject, content, status, reply_text, reply_date, created_at)
        VALUES 
          ('יעל כהן', 1, 'בית ספר יסודי אלון', 'בירור לגבי מעיל חורף שאבד בכיתה ב''2', 'מעיל כחול עם רוכסן צהוב, נשכח ליד המחשבים אתמול בצהריים.', 'חדש', NULL, NULL, NOW()),
          ('ישראל ישראלי', 1, 'בית ספר יסודי אלון', 'שאלה לגבי קלמר שנשכח', 'שלום, הבת שלי שכחה אתמול קלמר אדום בכיתה ג3, אשמח לדעת אם הגיע.', 'חדש', NULL, NULL, NOW() - INTERVAL '1 hour'),
          ('דנה לוי', 2, 'בית ספר גולדה מאיר', 'סיוע בהפעלת תגית NFC', 'האם ניתן לצמד שתי תגיות לאותו פריט? תודה מראש.', 'חדש', NULL, NULL, NOW() - INTERVAL '1 day'),
          ('רונן כץ', 1, 'בית ספר יסודי אלון', 'השבת בקבוק שתייה ירוק', 'הבקבוק נמצא והושב לתלמיד, תודה רבה על העזרה!', 'טופל', 'הבקבוק נמצא והושב לתלמיד, שמחנו לעזור!', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days');
      `);
      console.log('✅ Seeded 4 initial inquiries.');
    } else {
      console.log(`ℹ️ Inquiries table already contains ${countRes.rows[0].count} records.`);
    }
  } catch (err) {
    console.error('❌ Error initializing inquiries table:', err);
    throw err;
  }
}

if (process.argv[1]?.endsWith('create_inquiries_table.js')) {
  initInquiriesTable()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
