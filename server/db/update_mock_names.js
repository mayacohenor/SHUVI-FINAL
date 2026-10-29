import { query } from '../config/db.js';

async function updateNames() {
  try {
    await query("UPDATE users SET name = 'מאיה כהן-אור' WHERE user_id IN (1, 9)");
    await query("UPDATE users SET name = 'יעל כהן-אור', school_id = 1 WHERE user_id = 3");
    await query("UPDATE users SET name = 'איתי כהן-אור', school_id = 4 WHERE user_id = 7");
    console.log('Users updated successfully in Neon DB');
    process.exit(0);
  } catch (err) {
    console.error('Error updating users:', err);
    process.exit(1);
  }
}

updateNames();
