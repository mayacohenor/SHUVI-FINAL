import express from 'express';
import { 
  login, 
  anonymousLogin, 
  getMe, 
  updateProfile,
  magicVerify,
  confirmOnboarding,
  associateStickers,
  courseSignup,
  courseSignin,
  courseProtected,
  registerFamily
} from '../controllers/authController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/login', login);
router.post('/anonymous', anonymousLogin);
router.post('/register-family', registerFamily);

// Course JWT Aliases (/api/auth/signin, /api/auth/signup, /api/auth/protected)
router.post('/signin', courseSignin);
router.post('/signup', courseSignup);
router.get('/protected', authenticateToken, courseProtected);

// Magic Link Verification (Zero-Friction Parent Onboarding)
router.get('/magic-verify', magicVerify);
router.post('/magic-verify', magicVerify);

// Protected routes
router.get('/me', authenticateToken, getMe);
router.put('/profile', authenticateToken, updateProfile);
router.post('/onboarding-confirm', authenticateToken, confirmOnboarding);
router.post('/associate-stickers', authenticateToken, associateStickers);

export default router;

