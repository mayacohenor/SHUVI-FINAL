import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';

export async function syncPasswordHashes() {
  console.log('🔐 Generating secure bcrypt hash for Shuvi!2026 according to security standards...');

  const secureHash = await bcrypt.hash('Shuvi!2026', 10);

  // Update all users in the database with the secure hash of 'Shuvi!2026'
  const result = await pool.query(`
    UPDATE users 
    SET password_hash = $1 
    WHERE username != 'anonymous_guest' AND LOWER(role) != 'anonymous'
  `, [secureHash]);

  console.log(`✅ Secure bcrypt password "Shuvi!2026" applied successfully to ${result.rowCount} database users.`);
}

if (process.argv[1]?.endsWith('sync_password_hashes.js')) {
  syncPasswordHashes()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
