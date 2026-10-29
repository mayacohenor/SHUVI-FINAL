import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'shuvi_super_secret_jwt_key_change_in_production';

// Verify JWT token or check for anonymous session
export const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    // If no token, check if anonymous header is set
    if (req.headers['x-anonymous-user'] === 'true') {
      req.user = { id: null, role: 'anonymous', username: 'guest' };
      return next();
    }
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ success: false, message: 'Invalid or expired token' });
    }
    req.user = decoded;
    next();
  });
};

// Role-based access control
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false, 
        message: 'Access denied: You do not have permission to view this resource' 
      });
    }
    next();
  };
};

// Optional Auth middleware (falls back to anonymous user instead of rejecting)
export const optionalAuth = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    req.user = { id: 4, role: 'anonymous', username: 'guest' };
    return next();
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      req.user = { id: 4, role: 'anonymous', username: 'guest' };
      return next();
    }
    req.user = decoded;
    next();
  });
};
