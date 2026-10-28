import pkg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pkg;

const connectionString = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;

// Configure connection pool with Neon SSL support
export const pool = new Pool({
  connectionString: connectionString || 'postgresql://localhost:5432/shuvi_db',
  ssl: connectionString && connectionString.includes('neon.tech') 
    ? { rejectUnauthorized: false } 
    : (process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false)
});

pool.on('error', (err) => {
  console.error('[DB Error] Unexpected error on idle client:', err);
});

export const query = (text, params) => pool.query(text, params);
