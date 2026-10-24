-- Shuvi (שובי) - Database Schema for Neon PostgreSQL

-- Drop tables if needed (in reverse dependency order)
DROP TABLE IF EXISTS scan_logs CASCADE;
DROP TABLE IF EXISTS items CASCADE;
DROP TABLE IF EXISTS children CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS schools CASCADE;

-- 1. Schools Table
CREATE TABLE schools (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    city VARCHAR(100) NOT NULL,
    street VARCHAR(150) NOT NULL,
    student_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Users Table
-- Roles: 'admin', 'community', 'administrative', 'anonymous'
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    username VARCHAR(100) UNIQUE,
    password_hash VARCHAR(255),
    role VARCHAR(30) NOT NULL CHECK (role IN ('admin', 'community', 'administrative', 'anonymous')),
    school_id INTEGER REFERENCES schools(id) ON DELETE SET NULL,
    profile_picture TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Children Table (For Community users with multiple children)
CREATE TABLE children (
    id SERIAL PRIMARY KEY,
    parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    school_id INTEGER REFERENCES schools(id) ON DELETE SET NULL,
    grade_class VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Items Table
-- Statuses: 'In possession', 'Lost', 'Waiting for return', 'Returned'
CREATE TABLE items (
    id SERIAL PRIMARY KEY,
    tracking_code VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(200) NOT NULL,
    category VARCHAR(100) DEFAULT 'כללי',
    image_url TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'In possession' 
        CHECK (status IN ('In possession', 'Lost', 'Waiting for return', 'Returned')),
    owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    child_id INTEGER REFERENCES children(id) ON DELETE SET NULL,
    school_id INTEGER REFERENCES schools(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Scan Logs Table (Audit trail for Scan History & Counter Metrics)
CREATE TABLE scan_logs (
    id SERIAL PRIMARY KEY,
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    scanned_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    scanner_method VARCHAR(20) NOT NULL DEFAULT 'camera' CHECK (scanner_method IN ('camera', 'nfc')),
    scan_action VARCHAR(50) NOT NULL DEFAULT 'found' CHECK (scan_action IN ('register', 'found', 'claim', 'status_check')),
    location_details VARCHAR(255),
    scanned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX idx_items_status ON items(status);
CREATE INDEX idx_items_tracking_code ON items(tracking_code);
CREATE INDEX idx_items_child_id ON items(child_id);
CREATE INDEX idx_items_school_id ON items(school_id);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_scan_logs_item ON scan_logs(item_id);
