import { query } from '../config/db.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../config/jwt.js';
import { resolveRole } from '../config/roles.js';
import { sendWelcomeEmail } from '../services/emailService.js';

// Get all users with stats (Admin Screen)
export const getAllUsers = async (req, res, next) => {
  try {
    const result = await query(`
      SELECT 
        u.user_id as id,
        u.name,
        COALESCE(u.username, u.email, 'user_' || u.user_id) as username,
        u.role,
        u.phone,
        u.email,
        u.status,
        u.school_id,
        COALESCE(u.profile_picture, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150') as profile_picture,
        s.name as school_name,
        CURRENT_DATE as created_at,
        (SELECT COUNT(*) FROM found_incidents fi WHERE fi.finder_user_id = u.user_id) as items_scanned_count,
        (SELECT COUNT(*) FROM items i WHERE i.user_id = u.user_id AND i.status = 'Lost') as items_lost_count
      FROM users u
      LEFT JOIN schools s ON u.school_id = s.school_id
      ORDER BY u.user_id ASC
    `);

    const users = result.rows.map(u => {
      const parts = (u.name || '').split(' ');
      return {
        ...u,
        first_name: parts[0] || u.name,
        last_name: parts.slice(1).join(' ') || ''
      };
    });

    return res.json({ success: true, count: users.length, data: users });
  } catch (error) {
    next(error);
  }
};

// Create new user (Admin CRUD)
export const createUser = async (req, res, next) => {
  try {
    const { first_name, last_name, username, email, phone, role, school_id, profile_picture, password, student_name, student_class } = req.body;
    const fullName = `${first_name} ${last_name}`.trim();

    // Enforce strict role mapping - reject unknown roles
    let canonicalRole;
    try {
      canonicalRole = resolveRole(role || 'Parent');
    } catch {
      return res.status(400).json({ success: false, message: `תפקיד לא מורשה במערכת: "${role}"` });
    }

    let passwordHash;
    if (password) {
      if (password.length < 8 || !/[a-zA-Zא-ת]/.test(password) || !/\d/.test(password)) {
        return res.status(400).json({ success: false, message: 'הסיסמה חייבת להכיל לפחות 8 תווים, אותיות ומספרים' });
      }
      passwordHash = await bcrypt.hash(password, 10);
    } else {
      // Default initial password hashed securely with bcrypt (never a dummy plaintext string)
      passwordHash = await bcrypt.hash('Shuvi!2026', 10);
    }

    const targetSchoolId = school_id || 1;

    const result = await query(`
      INSERT INTO users (name, username, email, phone, role, school_id, profile_picture, status, password_hash, student_name, student_class)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'Active', $8, $9, $10)
      RETURNING user_id as id, name, username, email, phone, role, school_id, profile_picture, status, student_name, student_class
    `, [fullName, username, email || null, phone || null, canonicalRole, targetSchoolId, profile_picture, passwordHash, student_name || null, student_class || null]);

    const createdUser = result.rows[0];

    // If student_name provided, record in children table
    if (student_name) {
      try {
        await query(`
          INSERT INTO children (parent_id, name, grade_class, school_id)
          VALUES ($1, $2, $3, $4)
        `, [createdUser.id, student_name, student_class || '', targetSchoolId]);
      } catch (ce) {}
    }

    // Trigger Welcome Email with Magic Link if email is provided
    let magicLink = null;
    if (createdUser.email && (canonicalRole === 'Parent' || canonicalRole === 'community')) {
      let schoolName = 'בית הספר';
      try {
        const sRes = await query('SELECT name FROM schools WHERE school_id = $1', [targetSchoolId]);
        if (sRes.rows.length > 0) schoolName = sRes.rows[0].name;
      } catch (e) {}

      const magicToken = jwt.sign(
        {
          id: createdUser.id,
          email: createdUser.email,
          role: canonicalRole,
          type: 'magic_onboarding'
        },
        JWT_SECRET,
        { expiresIn: '14d' }
      );

      const emailResult = await sendWelcomeEmail({
        email: createdUser.email,
        parentName: fullName,
        schoolName,
        studentName: student_name || '',
        studentClass: student_class || '',
        magicToken
      });
      magicLink = emailResult.magicLink;
    }

    return res.status(201).json({
      success: true,
      message: 'משתמש נוצר בהצלחה ונשלחה הודעת ברוכים הבאים במייל',
      magicLink,
      data: {
        ...createdUser,
        first_name,
        last_name,
        email: createdUser.email || email || '',
        items_scanned_count: 0,
        items_lost_count: 0
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Bulk Import Students and Parents from CSV / JSON
 * POST /api/users/bulk-import
 */
export const bulkImportStudents = async (req, res, next) => {
  try {
    const adminUser = req.user;
    const { students = [], csvText = '', school_id } = req.body;

    let recordsToProcess = [];

    // Parse raw CSV if provided
    if (csvText && typeof csvText === 'string') {
      const lines = csvText.split(/\r?\n/).filter(line => line.trim().length > 0);
      if (lines.length > 0) {
        // Detect header row or data row
        const firstLine = lines[0].toLowerCase();
        let startIndex = 0;
        if (firstLine.includes('student') || firstLine.includes('תלמיד') || firstLine.includes('email') || firstLine.includes('דוא')) {
          startIndex = 1;
        }

        for (let i = startIndex; i < lines.length; i++) {
          const cols = lines[i].split(',').map(c => c.trim().replace(/^["']|["']$/g, ''));
          if (cols.length >= 2) {
            // Mapping: Student Name, Class, Parent Email, Parent Name, Parent Phone
            const studentName = cols[0] || '';
            const studentClass = cols[1] || '';
            const parentEmail = cols[2] || '';
            const parentName = cols[3] || (studentName ? `הורי ${studentName}` : 'הורה יקר');
            const parentPhone = cols[4] || '';

            if (studentName || parentEmail) {
              recordsToProcess.push({
                studentName,
                studentClass,
                parentEmail,
                parentName,
                parentPhone
              });
            }
          }
        }
      }
    } else if (Array.isArray(students)) {
      recordsToProcess = students;
    }

    if (recordsToProcess.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'לא נמצאו נתוני תלמידים תקפים לייבוא בקובץ ה-CSV'
      });
    }

    const targetSchoolId = school_id || adminUser.school_id || 1;
    let schoolName = 'בית הספר';
    try {
      const sRes = await query('SELECT name FROM schools WHERE school_id = $1', [targetSchoolId]);
      if (sRes.rows.length > 0) schoolName = sRes.rows[0].name;
    } catch (e) {}

    const defaultPasswordHash = await bcrypt.hash('Shuvi!2026', 10);
    const results = [];

    for (const record of recordsToProcess) {
      const studentName = (record.studentName || record.student_name || '').trim();
      const studentClass = (record.studentClass || record.student_class || record.class || '').trim();
      const parentEmail = (record.parentEmail || record.parent_email || record.email || '').trim().toLowerCase();
      const parentName = (record.parentName || record.parent_name || record.name || (studentName ? `הורי ${studentName}` : 'הורה')).trim();
      const parentPhone = (record.parentPhone || record.parent_phone || record.phone || '').trim();

      if (!parentEmail && !studentName) continue;

      const safeEmail = parentEmail || `parent_${Date.now()}_${Math.floor(Math.random() * 1000)}@shuvi.local`;
      const username = safeEmail.split('@')[0] + Math.floor(100 + Math.random() * 900);

      try {
        // Check if parent user already exists
        let userId;
        const existing = await query('SELECT user_id, name, email FROM users WHERE LOWER(email) = LOWER($1)', [safeEmail]);

        if (existing.rows.length > 0) {
          userId = existing.rows[0].user_id;
          await query(`
            UPDATE users 
            SET student_name = COALESCE($1, student_name),
                student_class = COALESCE($2, student_class),
                phone = COALESCE(NULLIF($3, ''), phone)
            WHERE user_id = $4
          `, [studentName, studentClass, parentPhone, userId]);
        } else {
          const insertRes = await query(`
            INSERT INTO users (name, username, email, phone, role, status, school_id, password_hash, student_name, student_class)
            VALUES ($1, $2, $3, $4, 'Parent', 'Pending', $5, $6, $7, $8)
            RETURNING user_id
          `, [parentName, username, safeEmail, parentPhone, targetSchoolId, defaultPasswordHash, studentName, studentClass]);
          userId = insertRes.rows[0].user_id;
        }

        // Insert / link in children table
        if (studentName) {
          try {
            await query(`
              INSERT INTO children (parent_id, name, grade_class, school_id)
              VALUES ($1, $2, $3, $4)
            `, [userId, studentName, studentClass, targetSchoolId]);
          } catch (ce) {}
        }

        // Generate magic token for onboarding
        const magicToken = jwt.sign(
          {
            id: userId,
            email: safeEmail,
            role: 'Parent',
            type: 'magic_onboarding'
          },
          JWT_SECRET,
          { expiresIn: '14d' }
        );

        // Send Welcome Email
        const emailRes = await sendWelcomeEmail({
          email: safeEmail,
          parentName,
          schoolName,
          studentName,
          studentClass,
          magicToken
        });

        results.push({
          userId,
          studentName,
          studentClass,
          parentEmail: safeEmail,
          parentName,
          magicLink: emailRes.magicLink,
          emailSent: emailRes.success
        });
      } catch (rowErr) {
        console.error(`[BulkImport] Error importing row (${studentName}, ${safeEmail}):`, rowErr.message);
      }
    }

    return res.status(201).json({
      success: true,
      message: `🎉 תהליך הייבוא הושלם! ${results.length} תלמידים והוריהם נקלטו בהצלחה ונשלחו אליהם הזמנות`,
      total: recordsToProcess.length,
      importedCount: results.length,
      schoolName,
      results
    });
  } catch (error) {
    next(error);
  }
};

// Update user (Admin CRUD)
export const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { first_name, last_name, username, email, role, profile_picture, password } = req.body;
    const fullName = `${first_name} ${last_name}`.trim();

    // Enforce strict role mapping if role provided
    let canonicalRole = null;
    if (role) {
      try {
        canonicalRole = resolveRole(role);
      } catch {
        return res.status(400).json({ success: false, message: `תפקיד לא מורשה במערכת: "${role}"` });
      }
    }

    let passwordHash = null;
    if (password) {
      if (password.length < 8 || !/[a-zA-Zא-ת]/.test(password) || !/\d/.test(password)) {
        return res.status(400).json({ success: false, message: 'הסיסמה חייבת להכיל לפחות 8 תווים, אותיות ומספרים' });
      }
      passwordHash = await bcrypt.hash(password, 10);
    }

    const result = await query(`
      UPDATE users 
      SET name = $1, 
          username = $2, 
          email = $3, 
          role = COALESCE($4, role), 
          profile_picture = COALESCE($5, profile_picture),
          password_hash = COALESCE($6, password_hash)
      WHERE user_id = $7
      RETURNING user_id as id, name, username, email, role, profile_picture
    `, [fullName, username, email || null, canonicalRole, profile_picture, passwordHash, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'משתמש לא נמצא' });
    }

    return res.json({
      success: true,
      message: 'פרטי המשתמש עודכנו בהצלחה',
      data: {
        ...result.rows[0],
        first_name,
        last_name,
        email: result.rows[0].email || email || ''
      }
    });
  } catch (error) {
    next(error);
  }
};

// Delete user (Admin CRUD)
export const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await query('DELETE FROM users WHERE user_id = $1 RETURNING user_id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'משתמש לא נמצא' });
    }

    return res.json({ success: true, message: 'המשתמש נמחק בהצלחה' });
  } catch (error) {
    next(error);
  }
};
