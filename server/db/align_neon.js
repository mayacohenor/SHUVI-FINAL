import { pool } from '../config/db.js';

export async function alignNeonDatabase() {
  console.log('🔄 Connecting to Neon PostgreSQL and aligning schema...');

  try {
    // 1. Ensure password_hash and username columns exist on users
    await pool.query(`
      ALTER TABLE users 
      ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255) DEFAULT '$2a$10$f6B0h3v4fVpI7QjT5hV/QOXUuQzfvN9r0L9oJ0q0uY9T1U2v3W4Xy',
      ADD COLUMN IF NOT EXISTS username VARCHAR(100),
      ADD COLUMN IF NOT EXISTS profile_picture TEXT;
    `);

    // 2. Set readable usernames for existing users if null
    await pool.query(`
      UPDATE users SET username = 'shira' WHERE user_id = 1 AND username IS NULL;
      UPDATE users SET username = 'ronen_staff' WHERE user_id = 2 AND username IS NULL;
      UPDATE users SET username = 'yael' WHERE user_id = 3 AND username IS NULL;
      UPDATE users SET username = 'guest' WHERE user_id = 4 AND username IS NULL;
      UPDATE users SET username = 'bad_user' WHERE user_id = 5 AND username IS NULL;
      UPDATE users SET username = 'daniel' WHERE user_id = 6 AND username IS NULL;
      UPDATE users SET username = 'itay' WHERE user_id = 7 AND username IS NULL;
    `);

    // 3. Ensure Admin user exists with role 'Admin' and username 'admin'
    const adminCheck = await pool.query("SELECT * FROM users WHERE LOWER(role) = 'admin' OR username = 'admin'");
    if (adminCheck.rows.length === 0) {
      console.log('➕ Creating initial Admin user...');
      await pool.query(`
        INSERT INTO users (school_id, name, phone, email, role, status, username, password_hash, profile_picture)
        VALUES (1, 'דוד כהן (מנהל מערכת)', '050-9999999', 'admin@shuvi.edu', 'Admin', 'Active', 'admin', 
                '$2a$10$f6B0h3v4fVpI7QjT5hV/QOXUuQzfvN9r0L9oJ0q0uY9T1U2v3W4Xy', 
                'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150')
      `);
    }

    // 4. Ensure each of the 50 items has a corresponding tag in 'tags' for QR/NFC scanning
    const untaggedItems = await pool.query(`
      SELECT item_id FROM items 
      WHERE item_id NOT IN (SELECT item_id FROM tags WHERE item_id IS NOT NULL)
    `);

    if (untaggedItems.rows.length > 0) {
      console.log(`🏷️ Generating tags for ${untaggedItems.rows.length} items...`);
      for (const row of untaggedItems.rows) {
        const tagCode = `SHUVI-${String(row.item_id).padStart(3, '0')}`;
        await pool.query(`
          INSERT INTO tags (tag_id, item_id, status)
          VALUES ($1, $2, 'Active')
          ON CONFLICT (tag_id) DO NOTHING
        `, [tagCode, row.item_id]);
      }
    }

    // 5. Ensure sample scan incidents exist in found_incidents for lost/waiting items
    const incidentsCount = await pool.query('SELECT COUNT(*) FROM found_incidents');
    if (parseInt(incidentsCount.rows[0].count) === 0) {
      console.log('📦 Seeding sample found incidents...');
      await pool.query(`
        INSERT INTO found_incidents (tag_id, finder_user_id, scan_date, location, status)
        VALUES 
          ('SHUVI-001', 4, CURRENT_TIMESTAMP - INTERVAL '3 hours', 'שער ראשי בית ספר אלון', 'Open'),
          ('SHUVI-006', 2, CURRENT_TIMESTAMP - INTERVAL '1 day', 'מחסן אבדות מזכירות', 'Pending_pickup'),
          ('SHUVI-010', 4, CURRENT_TIMESTAMP - INTERVAL '2 days', 'חצר מגרש ספורט', 'Open');
      `);
    }

    console.log('✅ Neon database schema alignment completed successfully!');
  } catch (err) {
    console.error('❌ Error aligning Neon database:', err);
    throw err;
  }
}

// Allow direct CLI execution
if (process.argv[1]?.endsWith('align_neon.js')) {
  alignNeonDatabase().then(() => pool.end());
}
