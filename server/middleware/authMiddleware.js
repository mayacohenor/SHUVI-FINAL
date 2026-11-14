import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../config/jwt.js';
import { resolveRole, SYSTEM_ROLES } from '../config/roles.js';

// Verify JWT token or check for anonymous session
export const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'] || req.header('authorization');
  let token = authHeader;
  if (token && token.startsWith('Bearer ')) {
    token = token.slice(7).trim();
  }

  if (!token) {
    // If no token, check if anonymous header is set
    if (req.headers['x-anonymous-user'] === 'true') {
      req.user = {
        id: 4,
        role: SYSTEM_ROLES.GUEST,
        canonicalRole: SYSTEM_ROLES.GUEST,
        username: 'guest',
        school_id: null
      };
      return next();
    }
    return res.status(401).json({ success: false, message: 'אימות נדרש לגישה למשאב זה (Authentication required / Access denied)' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ success: false, message: 'אסימון התחברות אינו תקין או שפג תוקפו (Invalid token)' });
    }

    // Strictly validate and resolve user's role from token
    try {
      decoded.canonicalRole = resolveRole(decoded.role || decoded.original_role || 'community');
    } catch {
      decoded.canonicalRole = SYSTEM_ROLES.PARENT;
    }

    req.user = decoded;
    next();
  });
};

// Strict Role-based access control
export const authorizeRoles = (...allowedRoles) => {
  const canonicalAllowed = allowedRoles.map(r => {
    try {
      return resolveRole(r);
    } catch {
      return r;
    }
  });

  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({ 
        success: false, 
        message: 'אימות נדרש לגישה למשאב זה' 
      });
    }

    let userCanonical;
    try {
      userCanonical = resolveRole(req.user.role);
    } catch {
      return res.status(403).json({ 
        success: false, 
        message: 'תפקיד משתמש אינו מורשה במערכת' 
      });
    }

    if (!canonicalAllowed.includes(userCanonical)) {
      return res.status(403).json({ 
        success: false, 
        message: 'אין לך הרשאה מתאימה לביצוע פעולה זו (Access denied: insufficient role)' 
      });
    }

    req.user.canonicalRole = userCanonical;
    next();
  };
};

// Middleware restricting guests: only authenticated registered users (Admin, Staff, Parent, Student) allowed
export const requireRegisteredUser = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'אימות נדרש' });
  }

  const role = req.user.canonicalRole || resolveRole(req.user.role);
  if (role === SYSTEM_ROLES.GUEST) {
    return res.status(403).json({ 
      success: false, 
      message: 'פעולה זו חסומה לאורחים. אורחים מורשים לבצע פעולות סריקה ציבוריות בלבד' 
    });
  }
  next();
};

// Optional Auth middleware (falls back to anonymous guest user instead of rejecting)
export const optionalAuth = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    req.user = { 
      id: 4, 
      role: SYSTEM_ROLES.GUEST, 
      canonicalRole: SYSTEM_ROLES.GUEST,
      username: 'guest',
      school_id: null
    };
    return next();
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      req.user = { 
        id: 4, 
        role: SYSTEM_ROLES.GUEST, 
        canonicalRole: SYSTEM_ROLES.GUEST,
        username: 'guest',
        school_id: null
      };
      return next();
    }

    try {
      decoded.canonicalRole = resolveRole(decoded.role || decoded.original_role);
    } catch {
      decoded.canonicalRole = SYSTEM_ROLES.GUEST;
    }

    req.user = decoded;
    next();
  });
};
