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

// Shared Inquiries Database (Synced between User Contact Form & Admin Inbox)
let sharedInquiries = [
  {
    id: 1,
    sender_name: 'יעל כהן',
    school_id: 1,
    school_name: 'בית ספר יסודי אלון',
    date: 'היום, 08:35',
    timestamp: new Date().toISOString(),
    subject: "בירור לגבי מעיל חורף שאבד בכיתה ב'2",
    content: "מעיל כחול עם רוכסן צהוב, נשכח ליד המחשבים אתמול בצהריים.",
    status: 'חדש'
  },
  {
    id: 2,
    sender_name: 'ישראל ישראלי',
    school_id: 1,
    school_name: 'בית ספר יסודי אלון',
    date: 'היום, 07:50',
    timestamp: new Date().toISOString(),
    subject: "שאלה לגבי קלמר שנשכח",
    content: "שלום, הבת שלי שכחה אתמול קלמר אדום בכיתה ג3, אשמח לדעת אם הגיע.",
    status: 'חדש'
  },
  {
    id: 3,
    sender_name: 'דנה לוי',
    school_id: 2,
    school_name: 'בית ספר גולדה מאיר',
    date: 'אתמול, 17:15',
    timestamp: new Date(Date.now() - 86400000).toISOString(),
    subject: "סיוע בהפעלת תגית NFC",
    content: "האם ניתן לצמד שתי תגיות לאותו פריט? תודה מראש.",
    status: 'חדש'
  },
  {
    id: 4,
    sender_name: 'רונן כץ',
    school_id: 1,
    school_name: 'בית ספר יסודי אלון',
    date: '27.10.2026',
    timestamp: new Date(Date.now() - 2 * 86400000).toISOString(),
    subject: "השבת בקבוק שתייה ירוק",
    content: "הבקבוק נמצא והושב לתלמיד, תודה רבה על העזרה!",
    status: 'טופל'
  }
];

// Inquiries Endpoints (Admin Inbox & Shared State)
app.get('/api/inquiries', (req, res) => {
  return res.json({ success: true, count: sharedInquiries.length, data: sharedInquiries });
});

app.post('/api/inquiries', (req, res) => {
  const { sender_name, school_id, school_name, date, subject, content, status } = req.body;
  const newInq = {
    id: Date.now(),
    sender_name: sender_name || req.body.name || 'פונה ללא שם',
    school_id: school_id || req.body.schoolId || 1,
    school_name: school_name || 'בית ספר יסודי אלון',
    date: date || `היום, ${new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}`,
    timestamp: req.body.timestamp || new Date().toISOString(),
    subject: subject || 'פנייה ללא נושא',
    content: content || req.body.message || '',
    status: status || 'חדש'
  };
  sharedInquiries.unshift(newInq);
  console.log(`[Inquiry Received] From: ${newInq.sender_name} | Subject: ${newInq.subject}`);
  return res.json({ success: true, data: newInq });
});

app.patch('/api/inquiries/:id/status', (req, res) => {
  const { id } = req.params;
  const { status, replyText } = req.body;
  const inq = sharedInquiries.find(i => String(i.id) === String(id));
  if (inq) {
    inq.status = status || 'טופל';
    if (replyText) inq.reply = replyText;
    console.log(`[Inquiry Status Updated] ID: ${id} -> Status: ${inq.status}`);
    return res.json({ success: true, data: inq });
  }
  return res.status(404).json({ success: false, message: 'פנייה לא נמצאה' });
});

// Contact Us Form Submission API
app.post('/api/contact', (req, res) => {
  const { name, subject, message, schoolId, sender_name, content } = req.body;
  const finalName = name || sender_name;
  const finalContent = message || content;

  if (!finalName || !subject || !finalContent) {
    return res.status(400).json({ success: false, message: 'נא למלא את כל שדות החובה' });
  }

  const nowTime = new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
  const newInquiry = {
    id: Date.now(),
    sender_name: finalName,
    school_id: schoolId || req.body.school_id || 1,
    school_name: req.body.school_name || 'בית ספר יסודי אלון',
    date: req.body.date || `היום, ${nowTime}`,
    timestamp: new Date().toISOString(),
    subject,
    content: finalContent,
    status: 'חדש'
  };

  sharedInquiries.unshift(newInquiry);
  console.log(`[Contact Form] Received from: ${finalName} | Subject: ${subject}`);

  return res.json({
    success: true,
    message: 'פנייתך נקלטה בהצלחה ותטופל בהקדם על ידי צוות בית הספר',
    data: newInquiry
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
