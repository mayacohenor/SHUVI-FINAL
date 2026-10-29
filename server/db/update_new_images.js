import { pool, query } from '../config/db.js';

export async function updateNewImagesAndScans() {
  console.log('🔄 Updating database with new authentic scanned item images...');

  const newItems = [
    {
      id: 45,
      name: 'אופניים',
      picture_url: '/assets/images/אופניים.jpeg',
      category: 'שונות/אחר',
      status: 'Waiting_for_pickup'
    },
    {
      id: 46,
      name: 'טלפון נייד',
      picture_url: '/assets/images/טלפון נייד.jpeg',
      category: 'אלקטרוניקה',
      status: 'Lost'
    },
    {
      id: 47,
      name: 'כדורגל ירוק כחול',
      picture_url: '/assets/images/כדורגל ירוק כחול.jpeg',
      category: 'ציוד ספורט',
      status: 'Waiting_for_pickup'
    },
    {
      id: 48,
      name: 'קורקינט שחור',
      picture_url: '/assets/images/קורקינט שחור.jpeg',
      category: 'שונות/אחר',
      status: 'Safe'
    },
    {
      id: 49,
      name: 'קורקינט',
      picture_url: '/assets/images/קורקינט.jpeg',
      category: 'שונות/אחר',
      status: 'Lost'
    },
    {
      id: 50,
      name: 'תיק גב כוכבים',
      picture_url: '/assets/images/תיק גב כוכבים.jpeg',
      category: 'תיקים',
      status: 'Waiting_for_pickup'
    }
  ];

  try {
    // 1. Update items table
    for (const item of newItems) {
      await query(`
        UPDATE items 
        SET name = $1, picture_url = $2, category = $3, status = $4
        WHERE item_id = $5
      `, [item.name, item.picture_url, item.category, item.status, item.id]);
      console.log(`✓ Updated item #${item.id}: ${item.name} -> ${item.picture_url}`);
    }

    // 2. Add scan incidents in found_incidents for scanned items
    console.log('📦 Updating scanned items history in found_incidents...');
    const scanIncidents = [
      {
        tag_id: 'SHUVI-046',
        finder_id: 4,
        location: 'ספריית בית הספר קומה 2',
        status: 'Open'
      },
      {
        tag_id: 'SHUVI-047',
        finder_id: 2,
        location: 'מגרש ספורט מרכזי ליד השער',
        status: 'Pending_pickup'
      },
      {
        tag_id: 'SHUVI-049',
        finder_id: 4,
        location: 'חניית אופניים וקורקינטים שער ראשי',
        status: 'Open'
      },
      {
        tag_id: 'SHUVI-050',
        finder_id: 2,
        location: 'מזכירות בית ספר יסודי אלון',
        status: 'Pending_pickup'
      },
      {
        tag_id: 'SHUVI-045',
        finder_id: 4,
        location: 'שער דרומי בית ספר גולדה מאיר',
        status: 'Pending_pickup'
      }
    ];

    for (const inc of scanIncidents) {
      // Check if already exists
      const existing = await query(`
        SELECT incident_id FROM found_incidents 
        WHERE tag_id = $1 AND location = $2
      `, [inc.tag_id, inc.location]);

      if (existing.rows.length === 0) {
        await query(`
          INSERT INTO found_incidents (tag_id, finder_user_id, scan_date, location, status)
          VALUES ($1, $2, CURRENT_TIMESTAMP - (random() * interval '1 day'), $3, $4)
        `, [inc.tag_id, inc.finder_id, inc.location, inc.status]);
        console.log(`✓ Added scan record for tag ${inc.tag_id} at ${inc.location}`);
      }
    }

    console.log('🎉 Successfully updated database and scanned items history!');
  } catch (err) {
    console.error('❌ Error updating database:', err);
    throw err;
  }
}

if (process.argv[1]?.endsWith('update_new_images.js')) {
  updateNewImagesAndScans().then(() => pool.end());
}
