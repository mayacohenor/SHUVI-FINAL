import { query } from '../config/db.js';

export const getDashboardStats = async (req, res, next) => {
  try {
    // Output Stored Procedure #2: sp_get_dashboard_kpis (aggregates statuses, users, schools & 100% physical scans)
    const kpiRes = await query('SELECT * FROM sp_get_dashboard_kpis()');
    const row = kpiRes.rows[0] || {};

    // Category breakdown
    const categoryQuery = await query(`
      SELECT category, COUNT(*) as count
      FROM items
      GROUP BY category
      ORDER BY count DESC
    `);

    const registeredScans = parseInt(row.registered_scans, 10) || 0;
    const unregisteredCount = parseInt(row.unregistered_scans, 10) || 0;
    const totalPhysicalScans = parseInt(row.total_physical_scans, 10) || (registeredScans + unregisteredCount);
    const registeredTotal = parseInt(row.total_items, 10) || 0;

    const stats = {
      statuses: {
        lost: parseInt(row.lost_count, 10) || 0,
        returned: parseInt(row.returned_count, 10) || 0,
        in_possession: parseInt(row.in_possession_count, 10) || 0,
        waiting: parseInt(row.waiting_count, 10) || 0,
        unregistered: unregisteredCount,
        total: registeredTotal + unregisteredCount,
        registered_total: registeredTotal
      },
      categories: categoryQuery.rows,
      metrics: {
        total_users: parseInt(row.total_users, 10) || 0,
        total_schools: parseInt(row.total_schools, 10) || 0,
        registered_scans: registeredScans,
        unregistered_scans: unregisteredCount,
        total_scans: totalPhysicalScans
      },
      source: 'sp_get_dashboard_kpis'
    };

    return res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};
