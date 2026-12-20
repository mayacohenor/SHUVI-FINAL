import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

async function applyStoredProcedures() {
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    const sqlPath = path.join(__dirname, 'stored_procedures.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    await client.query(sql);

    const routines = await client.query(
      "SELECT routine_name, routine_type FROM information_schema.routines WHERE routine_schema = 'public' ORDER BY routine_name"
    );
    console.log('✅ Installed PostgreSQL Stored Procedures/Functions:');
    routines.rows.forEach((r) => console.log(`   - ${r.routine_name} (${r.routine_type})`));

    const kpi = await client.query('SELECT * FROM sp_get_dashboard_kpis()');
    console.log('✅ Live sp_get_dashboard_kpis():', kpi.rows[0]);

    const items = await client.query(
      "SELECT id, name, tracking_code, db_status FROM sp_get_items_by_scope('ADMIN', 1, 1, NULL, NULL, NULL) LIMIT 3"
    );
    console.log('✅ Live sp_get_items_by_scope(ADMIN) sample:', items.rows);
  } finally {
    await client.end().catch(() => {});
  }
}

applyStoredProcedures().catch((err) => {
  console.error('❌ Failed applying stored procedures:', err);
  process.exit(1);
});
