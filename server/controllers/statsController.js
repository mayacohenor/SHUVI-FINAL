import { query } from '../config/db.js';

export const getDashboardStats = async (req, res, next) => {
  try {
    // 1. Status breakdown
    const statusCountsQuery = await query(`
      SELECT 
        COUNT(*) FILTER (WHERE LOWER(status) = 'lost') as lost_count,
        COUNT(*) FILTER (WHERE LOWER(status) = 'returned') as returned_count,
        COUNT(*) FILTER (WHERE LOWER(status) = 'safe' OR LOWER(status) = 'in possession') as in_possession_count,
        COUNT(*) FILTER (WHERE LOWER(status) LIKE '%waiting%' OR LOWER(status) LIKE '%pickup%') as waiting_count,
        COUNT(*) as total_items
      FROM items
    `);

    // 2. Category breakdown
    const categoryQuery = await query(`
      SELECT category, COUNT(*) as count 
      FROM items 
      GROUP BY category 
      ORDER BY count DESC
    `);

    // 3. Overall system metrics
    const systemMetricsQuery = await query(`
      SELECT 
        (SELECT COUNT(*) FROM users) as total_users,
        (SELECT COUNT(*) FROM schools) as total_schools,
        (SELECT COUNT(*) FROM found_incidents) as total_scans
    `);

    // 4. Unregistered items metrics (Physical scanning attempts without registered tag)
    let unregisteredCount = 0;
    try {
      const unregQuery = await query('SELECT COUNT(*) as count FROM unregistered_items');
      unregisteredCount = parseInt(unregQuery.rows[0]?.count) || 0;
    } catch {
      unregisteredCount = 0;
    }

    const row = statusCountsQuery.rows[0];
    const metricsRow = systemMetricsQuery.rows[0];
    const registeredScans = parseInt(metricsRow.total_scans) || 0;
    const totalPhysicalScans = registeredScans + unregisteredCount;

    const stats = {
      statuses: {
        lost: parseInt(row.lost_count) || 0,
        returned: parseInt(row.returned_count) || 0,
        in_possession: parseInt(row.in_possession_count) || 0,
        waiting: parseInt(row.waiting_count) || 0,
        unregistered: unregisteredCount,
        total: (parseInt(row.total_items) || 0) + unregisteredCount,
        registered_total: parseInt(row.total_items) || 0
      },
      categories: categoryQuery.rows,
      metrics: {
        total_users: parseInt(metricsRow.total_users) || 0,
        total_schools: parseInt(metricsRow.total_schools) || 0,
        registered_scans: registeredScans,
        unregistered_scans: unregisteredCount,
        total_scans: totalPhysicalScans
      }
    };

    return res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};
