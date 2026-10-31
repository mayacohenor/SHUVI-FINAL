/**
 * Shuvi (שובי) - Strict Role Mapping & Access Control Configuration
 * 
 * Enforces explicit role matching. Partial substring checks (e.g. .includes('admin'))
 * are strictly forbidden to eliminate privilege escalation vulnerabilities.
 */

export const SYSTEM_ROLES = {
  ADMIN: 'Admin',
  STAFF: 'Staff',
  PARENT: 'Parent',
  STUDENT: 'Student',
  GUEST: 'Guest'
};

// Explicit allowed role dictionary (strictly 1-to-1 exact string key matching)
export const EXACT_ROLE_MAP = {
  'admin': SYSTEM_ROLES.ADMIN,
  'administrator': SYSTEM_ROLES.ADMIN,
  'staff': SYSTEM_ROLES.STAFF,
  'administrative': SYSTEM_ROLES.STAFF,
  'parent': SYSTEM_ROLES.PARENT,
  'community': SYSTEM_ROLES.PARENT,
  'student': SYSTEM_ROLES.STUDENT,
  'external_finder': SYSTEM_ROLES.GUEST,
  'anonymous': SYSTEM_ROLES.GUEST,
  'guest': SYSTEM_ROLES.GUEST
};

/**
 * Resolves raw role to canonical system role ("Admin", "Staff", "Parent", "Student", "Guest").
 * Throws error if role is unknown or missing.
 * @param {string} rawRole
 * @returns {string} Canonical system role
 */
export function resolveRole(rawRole) {
  if (!rawRole || typeof rawRole !== 'string') {
    throw new Error('Role must be a non-empty string');
  }
  const normalized = rawRole.trim().toLowerCase();
  const canonical = EXACT_ROLE_MAP[normalized];
  if (!canonical) {
    throw new Error(`Unauthorized or unknown role: "${rawRole}". Access rejected.`);
  }
  return canonical;
}

/**
 * Validates if role is acceptable in the system.
 * @param {string} rawRole
 * @returns {boolean}
 */
export function isValidRole(rawRole) {
  if (!rawRole || typeof rawRole !== 'string') return false;
  return Boolean(EXACT_ROLE_MAP[rawRole.trim().toLowerCase()]);
}

/**
 * Converts canonical role to client UI representation
 * @param {string} canonicalRole 
 * @returns {'admin' | 'administrative' | 'community' | 'anonymous'}
 */
export function toClientRole(canonicalRole) {
  switch (canonicalRole) {
    case SYSTEM_ROLES.ADMIN:
      return 'admin';
    case SYSTEM_ROLES.STAFF:
      return 'administrative';
    case SYSTEM_ROLES.PARENT:
    case SYSTEM_ROLES.STUDENT:
      return 'community';
    case SYSTEM_ROLES.GUEST:
      return 'anonymous';
    default:
      return 'community';
  }
}
