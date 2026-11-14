import { query } from '../config/db.js';

/**
 * Course JWT Repository (myRepository.js)
 * Implements exact course specifications for database access using PostgreSQL.
 */

export async function getUserByUsername(username) {
  if (!username) return null;
  const clean = String(username).trim();
  const result = await query(`
    SELECT 
      u.*,
      u.password_hash as password
    FROM users u
    WHERE LOWER(u.username) = LOWER($1) OR LOWER(u.email) = LOWER($1)
    LIMIT 1
  `, [clean]);
  
  return result.rows[0] || null;
}

export async function addUser(username, hashedPassword) {
  const clean = String(username).trim();
  const email = clean.includes('@') ? clean : `${clean}@shuvi.edu`;
  const name = clean;

  const result = await query(`
    INSERT INTO users (name, username, email, password_hash, role, status, school_id)
    VALUES ($1, $2, $3, $4, 'community', 'Active', 1)
    RETURNING user_id, name, username, email, role, status
  `, [name, clean, email, hashedPassword]);

  return result.rows[0];
}

export default {
  getUserByUsername,
  addUser
};
