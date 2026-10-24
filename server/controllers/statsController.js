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

    const row = statusCountsQuery.rows[0];
    const metricsRow = systemMetricsQuery.rows[0];

    const stats = {
      statuses: {
        lost: parseInt(row.lost_count) || 0,
        returned: parseInt(row.returned_count) || 0,
        in_possession: parseInt(row.in_possession_count) || 0,
        waiting: parseInt(row.waiting_count) || 0,
        total: parseInt(row.total_items) || 0
      },
      categories: categoryQuery.rows,
      metrics: {
        total_users: parseInt(metricsRow.total_users) || 0,
        total_schools: parseInt(metricsRow.total_schools) || 0,
        total_scans: parseInt(metricsRow.total_scans) || 0
      }
    };

    return res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};
