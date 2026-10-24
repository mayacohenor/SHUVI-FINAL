import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from '../config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigration() {
  console.log('🔄 Starting database migration for Shuvi...');
  try {
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
    await pool.query(schemaSql);
    console.log('✅ Schema tables created successfully!');

    // Check if seed argument is provided or can run seed
    const shouldSeed = process.argv.includes('--seed');
    if (shouldSeed) {
      console.log('🌱 Seeding initial mock data...');
      const seedSql = fs.readFileSync(path.join(__dirname, 'seed.sql'), 'utf-8');
      await pool.query(seedSql);
      console.log('✅ Seed data inserted successfully!');
    }

    console.log('🚀 Migration process completed!');
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
  } finally {
    await pool.end();
  }
}

runMigration();
