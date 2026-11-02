import { 
  login, 
  anonymousLogin, 
  getMe, 
  updateProfile,
  magicVerify,
  confirmOnboarding,
  associateStickers 
} from '../controllers/authController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/login', login);
router.post('/anonymous', anonymousLogin);

// Magic Link Verification (Zero-Friction Parent Onboarding)
router.get('/magic-verify', magicVerify);
router.post('/magic-verify', magicVerify);

// Protected routes
router.get('/me', authenticateToken, getMe);
router.put('/profile', authenticateToken, updateProfile);
router.post('/onboarding-confirm', authenticateToken, confirmOnboarding);
router.post('/associate-stickers', authenticateToken, associateStickers);

export default router;
