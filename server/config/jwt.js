import dotenv from 'dotenv';
dotenv.config();

const secret = process.env.JWT_SECRET;

// Enforce strict check: If JWT_SECRET is missing or empty on startup, halt immediately
if (!secret || typeof secret !== 'string' || secret.trim() === '') {
  throw new Error('FATAL SECURITY ERROR: JWT_SECRET environment variable is missing or empty. Server initialization halted.');
}

export const JWT_SECRET = secret.trim();
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

export default {
  JWT_SECRET,
  JWT_EXPIRES_IN
};
