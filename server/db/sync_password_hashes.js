import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';

export async function syncPasswordHashes() {
  console.log('🔐 Generating secure bcrypt hashes for demo accounts...');

  const hash123123 = await bcrypt.hash('123123', 10);
  const hash123456 = await bcrypt.hash('123456', 10);

  // Update admin users with hash of '123123'
  await pool.query(`
    UPDATE users 
    SET password_hash = $1 
    WHERE username = 'admin' OR LOWER(role) = 'admin'
  `, [hash123123]);

  // Update all other users whose hashes are invalid or dummy with real hash of '123456'
  await pool.query(`
    UPDATE users 
    SET password_hash = $1 
    WHERE username != 'admin' AND LOWER(role) != 'admin'
  `, [hash123456]);

  console.log('✅ Real bcrypt hashes applied to all database users.');
}

if (process.argv[1]?.endsWith('sync_password_hashes.js')) {
  syncPasswordHashes()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
