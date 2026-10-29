import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

import authRoutes from './routes/authRoutes.js';
import itemsRoutes from './routes/itemsRoutes.js';
import usersRoutes from './routes/usersRoutes.js';
import schoolsRoutes from './routes/schoolsRoutes.js';
import statsRoutes from './routes/statsRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const app = express();
const PORT = process.env.PORT || process.env.Port || 3000;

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
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/items', itemsRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/schools', schoolsRoutes);
app.use('/api/stats', statsRoutes);

// Contact Us Form Submission API
app.post('/api/contact', (req, res) => {
  const { name, subject, message } = req.body;
  if (!name || !subject || !message) {
    return res.status(400).json({ success: false, message: 'נא למלא את כל שדות החובה' });
  }
  console.log(`[Contact Form] Received from: ${name} | Subject: ${subject}`);
  return res.json({
    success: true,
    message: 'פנייתך נקלטה בהצלחה ותטופל בהקדם על ידי צוות בית הספר'
  });
});

// Fallback route: redirect root to login or scans
app.get('/', (req, res) => {
  res.sendFile(path.join(rootDir, 'public', 'login.html'));
});

// Centralized Error Handling Middleware
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(`🚀 Shuvi Server is running on port ${PORT}`);
  console.log(`🌐 Local Web URL: http://localhost:${PORT}`);
  console.log(`📱 Frontend: http://localhost:${PORT}/login.html`);
  console.log(`===============================================`);
});

export default app;
