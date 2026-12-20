-- ============================================================================
-- SHUVI (שובי) — PostgreSQL Stored Procedures & Functions (PL/pgSQL)
-- Technion Final Project — Mandatory Input & Output Stored Procedures Layer
-- ============================================================================

-- 1. INPUT SP #1: Atomic Create Item + Smart Tag (POST /api/items)
CREATE OR REPLACE FUNCTION sp_create_item_with_tag(
  p_user_id INTEGER,
  p_name TEXT,
  p_category TEXT,
  p_picture_url TEXT,
  p_status TEXT
)
RETURNS TABLE (
  item_id INTEGER,
  user_id INTEGER,
  name VARCHAR,
  category VARCHAR,
  picture_url TEXT,
  status VARCHAR,
  tracking_code VARCHAR
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_item_id INTEGER;
  v_tag_code VARCHAR;
BEGIN
  INSERT INTO items (user_id, name, category, picture_url, status)
  VALUES (
    p_user_id,
    TRIM(p_name),
    COALESCE(NULLIF(TRIM(p_category), ''), 'כללי'),
    p_picture_url,
    COALESCE(NULLIF(TRIM(p_status), ''), 'Safe')
  )
  RETURNING items.item_id INTO v_item_id;

  v_tag_code := 'SHUVI-' || LPAD(v_item_id::TEXT, 3, '0');

  INSERT INTO tags (tag_id, item_id, status)
  VALUES (v_tag_code, v_item_id, 'Active')
  ON CONFLICT (tag_id) DO NOTHING;

  RETURN QUERY
  SELECT
    i.item_id,
    i.user_id,
    i.name::VARCHAR,
    i.category::VARCHAR,
    i.picture_url::TEXT,
    i.status::VARCHAR,
    v_tag_code::VARCHAR
  FROM items i
  WHERE i.item_id = v_item_id;
END;
$$;

-- 2. INPUT SP #2: Atomic Record Found Scan & Update Status (POST /api/items/scan)
DROP FUNCTION IF EXISTS sp_record_scan(TEXT, INTEGER, TEXT);
CREATE OR REPLACE FUNCTION sp_record_found_scan(
  p_tag_id TEXT,
  p_finder_user_id INTEGER,
  p_location TEXT
)
RETURNS TABLE (
  incident_id INTEGER,
  tag_id VARCHAR,
  item_id INTEGER,
  new_status VARCHAR
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_tag_id VARCHAR;
  v_item_id INTEGER;
  v_incident_id INTEGER;
  v_clean_loc TEXT;
  v_current_status VARCHAR;
BEGIN
  SELECT t.tag_id, t.item_id, i.status
  INTO v_tag_id, v_item_id, v_current_status
  FROM tags t
  JOIN items i ON t.item_id = i.item_id
  WHERE UPPER(t.tag_id) = UPPER(TRIM(p_tag_id))
  LIMIT 1;

  IF v_tag_id IS NULL THEN
    RETURN;
  END IF;

  v_clean_loc := COALESCE(NULLIF(TRIM(p_location), ''), 'מיקום לא צוין');

  INSERT INTO found_incidents (tag_id, finder_user_id, scan_date, location, status)
  VALUES (v_tag_id, COALESCE(p_finder_user_id, 4), CURRENT_TIMESTAMP, v_clean_loc, 'Open')
  RETURNING found_incidents.incident_id INTO v_incident_id;

  IF LOWER(COALESCE(v_current_status, '')) <> 'returned' THEN
    UPDATE items
    SET status = 'Waiting_for_pickup'
    WHERE items.item_id = v_item_id;
    v_current_status := 'Waiting_for_pickup';
  END IF;

  RETURN QUERY
  SELECT
    v_incident_id,
    v_tag_id,
    v_item_id,
    v_current_status::VARCHAR;
END;
$$;

-- 3. INPUT SP #3: Update Item Status & Resolve Incidents (PATCH /api/items/:id/status)
CREATE OR REPLACE FUNCTION sp_update_item_status(
  p_item_id INTEGER,
  p_new_status TEXT,
  p_location TEXT DEFAULT NULL,
  p_actor_user_id INTEGER DEFAULT 4
)
RETURNS TABLE (
  item_id INTEGER,
  status VARCHAR
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_tag_id VARCHAR;
BEGIN
  UPDATE items
  SET status = p_new_status
  WHERE items.item_id = p_item_id;

  IF LOWER(p_new_status) = 'returned' THEN
    UPDATE found_incidents
    SET status = 'Resolved'
    WHERE found_incidents.tag_id IN (
      SELECT t.tag_id FROM tags t WHERE t.item_id = p_item_id
    );
  ELSIF p_location IS NOT NULL AND TRIM(p_location) <> '' THEN
    SELECT t.tag_id INTO v_tag_id
    FROM tags t
    WHERE t.item_id = p_item_id
    LIMIT 1;

    IF v_tag_id IS NOT NULL THEN
      INSERT INTO found_incidents (tag_id, finder_user_id, scan_date, location, status)
      VALUES (v_tag_id, COALESCE(p_actor_user_id, 4), CURRENT_TIMESTAMP, TRIM(p_location), 'Open');
    END IF;
  END IF;

  RETURN QUERY
  SELECT i.item_id, i.status::VARCHAR
  FROM items i
  WHERE i.item_id = p_item_id;
END;
$$;

-- 4. OUTPUT SP #1: Role-Scoped Items Catalog Retrieval (GET /api/items)
CREATE OR REPLACE FUNCTION sp_get_items_by_scope(
  p_role TEXT,
  p_user_id INTEGER,
  p_school_id INTEGER,
  p_child_id INTEGER DEFAULT NULL,
  p_status TEXT DEFAULT NULL,
  p_search TEXT DEFAULT NULL
)
RETURNS TABLE (
  id INTEGER,
  name VARCHAR,
  category VARCHAR,
  picture_url TEXT,
  db_status VARCHAR,
  user_id INTEGER,
  tracking_code VARCHAR,
  owner_name VARCHAR,
  owner_role VARCHAR,
  school_id INTEGER,
  school_name VARCHAR,
  last_location TEXT,
  created_at DATE
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    i.item_id AS id,
    i.name::VARCHAR,
    i.category::VARCHAR,
    i.picture_url::TEXT,
    i.status::VARCHAR AS db_status,
    i.user_id,
    t.tag_id::VARCHAR AS tracking_code,
    u.name::VARCHAR AS owner_name,
    u.role::VARCHAR AS owner_role,
    u.school_id,
    s.name::VARCHAR AS school_name,
    loc.location::TEXT AS last_location,
    CURRENT_DATE AS created_at
  FROM items i
  LEFT JOIN tags t ON i.item_id = t.item_id
  LEFT JOIN users u ON i.user_id = u.user_id
  LEFT JOIN schools s ON u.school_id = s.school_id
  LEFT JOIN LATERAL (
    SELECT fi.location
    FROM found_incidents fi
    WHERE UPPER(fi.tag_id) = UPPER(t.tag_id)
      AND fi.location IS NOT NULL
      AND fi.location <> ''
    ORDER BY fi.scan_date DESC
    LIMIT 1
  ) loc ON TRUE
  WHERE (
    UPPER(COALESCE(p_role, '')) = 'ADMIN'
    OR (UPPER(COALESCE(p_role, '')) = 'STAFF' AND u.school_id = p_school_id)
    OR (
      UPPER(COALESCE(p_role, '')) IN ('PARENT', 'STUDENT')
      AND (
        i.user_id = p_user_id
        OR i.user_id IN (SELECT child_u.user_id FROM users child_u WHERE child_u.parent_id = p_user_id)
      )
    )
  )
  AND (p_child_id IS NULL OR i.user_id = p_child_id)
  AND (p_status IS NULL OR TRIM(p_status) = '' OR LOWER(i.status) = LOWER(p_status))
  AND (
    p_search IS NULL
    OR TRIM(p_search) = ''
    OR i.name ILIKE ('%' || TRIM(p_search) || '%')
    OR t.tag_id ILIKE ('%' || TRIM(p_search) || '%')
  )
  ORDER BY i.item_id DESC
  LIMIT 150;
END;
$$;

-- 5. OUTPUT SP #2: Aggregated Operational KPI Dashboard Metrics (GET /api/stats/dashboard)
DROP FUNCTION IF EXISTS sp_get_dashboard_kpi();
CREATE OR REPLACE FUNCTION sp_get_dashboard_kpis()
RETURNS TABLE (
  lost_count INTEGER,
  returned_count INTEGER,
  in_possession_count INTEGER,
  waiting_count INTEGER,
  total_items INTEGER,
  total_users INTEGER,
  total_schools INTEGER,
  registered_scans INTEGER,
  unregistered_scans INTEGER,
  total_physical_scans INTEGER
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_lost INTEGER;
  v_returned INTEGER;
  v_possession INTEGER;
  v_waiting INTEGER;
  v_total_items INTEGER;
  v_users INTEGER;
  v_schools INTEGER;
  v_reg_scans INTEGER;
  v_unreg_scans INTEGER := 0;
BEGIN
  SELECT
    COUNT(*) FILTER (WHERE LOWER(status) = 'lost')::INTEGER,
    COUNT(*) FILTER (WHERE LOWER(status) = 'returned')::INTEGER,
    COUNT(*) FILTER (WHERE LOWER(status) = 'safe' OR LOWER(status) = 'in possession')::INTEGER,
    COUNT(*) FILTER (WHERE LOWER(status) LIKE '%waiting%' OR LOWER(status) LIKE '%pickup%')::INTEGER,
    COUNT(*)::INTEGER
  INTO v_lost, v_returned, v_possession, v_waiting, v_total_items
  FROM items;

  SELECT COUNT(*)::INTEGER INTO v_users FROM users;
  SELECT COUNT(*)::INTEGER INTO v_schools FROM schools;
  SELECT COUNT(*)::INTEGER INTO v_reg_scans FROM found_incidents;

  IF to_regclass('public.unregistered_items') IS NOT NULL THEN
    EXECUTE 'SELECT COUNT(*)::INTEGER FROM unregistered_items' INTO v_unreg_scans;
  END IF;

  RETURN QUERY
  SELECT
    v_lost,
    v_returned,
    v_possession,
    v_waiting,
    v_total_items,
    v_users,
    v_schools,
    v_reg_scans,
    v_unreg_scans,
    (v_reg_scans + v_unreg_scans)::INTEGER;
END;
$$;
