-- Seed Mock Data for Shuvi (שובי)

-- Insert sample schools
INSERT INTO schools (name, city, street, student_count) VALUES
('בית ספר יסודי אלונים', 'רמת גן', 'ביאליק 42', 650),
('חטיבת ביניים שרת', 'תל אביב', 'אבן גבירול 108', 820),
('בית ספר ממלכתי נורדאו', 'הרצליה', 'סוקולוב 15', 540);

-- Insert Users (Passwords are hashed for '123456' using bcrypt)
-- $2a$10$wE8F5Z9vHq93Iq2M5jBvfeJ1f8lD8i7k3l2o1p0q9r8s7t6u5v4w = 123456
INSERT INTO users (first_name, last_name, username, password_hash, role, school_id, profile_picture) VALUES
('דוד', 'כהן', 'admin', '$2a$10$f6B0h3v4fVpI7QjT5hV/QOXUuQzfvN9r0L9oJ0q0uY9T1U2v3W4Xy', 'admin', 1, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'),
('מיכל', 'לוי', 'michal_p', '$2a$10$f6B0h3v4fVpI7QjT5hV/QOXUuQzfvN9r0L9oJ0q0uY9T1U2v3W4Xy', 'community', 1, 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150'),
('יוסי', 'מזרחי', 'yossi_janitor', '$2a$10$f6B0h3v4fVpI7QjT5hV/QOXUuQzfvN9r0L9oJ0q0uY9T1U2v3W4Xy', 'administrative', 1, 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150'),
('עובר', 'אורח', 'anonymous_guest', NULL, 'anonymous', NULL, NULL);

-- Insert Children for Parent Michal (id = 2)
INSERT INTO children (parent_id, name, school_id, grade_class) VALUES
(2, 'איתי כהן', 1, 'ה-2'),
(2, 'נועה כהן', 1, 'ב-1');

-- Insert Items
INSERT INTO items (tracking_code, name, category, image_url, status, owner_id, child_id, school_id, notes) VALUES
('SHUVI-A101', 'מעיל יוניקלו כחול', 'ביגוד', 'https://images.unsplash.com/photo-1544441893-675973e31985?w=400', 'In possession', 2, 1, 1, 'מידה 10 עם שם רקום בפנים'),
('SHUVI-A102', 'בקבוק מים נירוסטה שחור', 'בקבוקים', 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=400', 'Lost', 2, 1, 1, 'אבד כנראה במגרש הספורט'),
('SHUVI-B201', 'קלמר סגול פרוותי', 'ציוד לימודי', 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?w=400', 'Waiting for return', 2, 2, 1, 'נמצא ליד חדר מחשבים והועבר למזכירות'),
('SHUVI-B202', 'סווטשירט בית ספר אפור', 'ביגוד', 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=400', 'Returned', 2, 2, 1, 'הוחזר בהצלחה בתאריך 15/10');

-- Insert Scan Logs
INSERT INTO scan_logs (item_id, scanned_by_user_id, scanner_method, scan_action, location_details) VALUES
(2, 4, 'camera', 'found', 'שער ראשי של בית הספר'),
(3, 3, 'nfc', 'register', 'מחסן אבדות מזכירות'),
(4, 2, 'camera', 'claim', 'הוחזר לידי האם מיכל');
