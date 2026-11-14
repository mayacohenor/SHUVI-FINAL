import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

// 1. Mandatory Centralized JWT Secret Check (Halts initialization if JWT_SECRET is missing)
import { JWT_SECRET } from './config/jwt.js';

import authRoutes from './routes/authRoutes.js';
import itemsRoutes from './routes/itemsRoutes.js';
import usersRoutes from './routes/usersRoutes.js';
import schoolsRoutes from './routes/schoolsRoutes.js';
import statsRoutes from './routes/statsRoutes.js';
import inquiriesRoutes from './routes/inquiriesRoutes.js';
import unregisteredRoutes from './routes/unregisteredRoutes.js';
import { createInquiry } from './controllers/inquiriesController.js';
import { initInquiriesTable } from './db/create_inquiries_table.js';
import { initUnregisteredTable } from './controllers/unregisteredController.js';
import { optionalAuth, authenticateToken } from './middleware/authMiddleware.js';
import { courseSignup, courseSignin, courseProtected } from './controllers/authController.js';
import { errorHandler } from './middleware/errorHandler.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const app = express();
const PORT = process.env.PORT || process.env.Port || 3000;

// Ensure database tables exist for permanent persistence
initInquiriesTable().catch(err => {
  console.warn('Notice: Background inquiries table init:', err.message);
});
initUnregisteredTable().catch(err => {
  console.warn('Notice: Background unregistered table init:', err.message);
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Serve frontend static files
app.use(express.static(path.join(rootDir, 'public')));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    system: 'Shuvi (שובי)',
    version: '2.0.0',
    jwt_configured: Boolean(JWT_SECRET),
    timestamp: new Date().toISOString()
  });
});

// API Routes
app.use('/api/auth', authRoutes);

// Course JWT Endpoints (התאמה מלאה לחומר השיעור: /signup, /signin, /protected)
app.post('/signup', courseSignup);
app.post('/signin', courseSignin);
app.get('/protected', authenticateToken, courseProtected);

app.use('/api/items', itemsRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/schools', schoolsRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/inquiries', inquiriesRoutes);
app.use('/api/unregistered-items', unregisteredRoutes);

// Contact Us Route (Mapped directly to permanent DB persistence)
app.post('/api/contact', optionalAuth, createInquiry);

// Fallback route: redirect root to login
app.get('/', (req, res) => {
  res.sendFile(path.join(rootDir, 'public', 'login.html'));
});

// Centralized Error Handling Middleware
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(`🚀 Shuvi Server is running on port ${PORT}`);
  console.log(`🔐 Centralized JWT Security: ACTIVE`);
  console.log(`🌐 Local Web URL: http://localhost:${PORT}`);
  console.log(`📱 Frontend: http://localhost:${PORT}/login.html`);
  console.log(`===============================================`);
});

export default app;
