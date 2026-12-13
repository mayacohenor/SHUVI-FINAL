import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Configure Nodemailer transport:
 * 1. If SMTP environment variables are set, use real SMTP (Gmail, SendGrid, etc.)
 * 2. In development or test without SMTP credentials, use an in-memory/console transport
 *    that never fails and logs the magic link clearly for instant testing.
 */
let transporter = null;

export async function getTransporter() {
  if (transporter) return transporter;

  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  } else {
    // Development mock transport - safely logs emails without requiring external SMTP
    transporter = nodemailer.createTransport({
      streamTransport: true,
      newline: 'unix',
      buffer: true
    });
  }

  return transporter;
}

/**
 * Generate retro, child-friendly HTML email template for SHUVI parent onboarding
 */
export function generateWelcomeEmailHtml({
  parentName = 'הורה יקר/ה',
  schoolName = 'בית הספר',
  studentName = '',
  studentClass = '',
  magicLink = '#'
}) {
  const studentInfoHtml = studentName
    ? `<div style="background-color: #F9F4EE; border: 1.5px dashed #D8C3A5; border-radius: 12px; padding: 12px 16px; margin: 18px 0; font-size: 15px; color: #5A3C2F;">
        🎒 <strong>פרטי התלמיד/ה המשויך:</strong> ${studentName} ${studentClass ? `(${studentClass})` : ''}
       </div>`
    : '';

  return `
<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ברוכים הבאים ל-SHUVI</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F4EAE0; font-family: 'Segoe UI', Tahoma, Arial, sans-serif; direction: rtl; text-align: right; color: #332B25;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #F4EAE0; padding: 30px 10px;">
    <tr>
      <td align="center">
        <!-- Main Card Container -->
        <table role="presentation" width="100%" style="max-width: 600px; background-color: #FFFDF9; border: 2px solid #E6D7C3; border-radius: 24px; box-shadow: 0 8px 24px rgba(104, 68, 46, 0.08); overflow: hidden;" cellspacing="0" cellpadding="0" border="0">
          
          <!-- Header Banner -->
          <tr>
            <td style="background-color: #68442E; padding: 28px 32px; text-align: center;">
              <div style="font-size: 38px; line-height: 1; margin-bottom: 8px;">🧸</div>
              <h1 style="margin: 0; color: #FFF8E6; font-size: 26px; font-weight: 800; letter-spacing: 0.5px;">
                SHUVI | שובי
              </h1>
              <p style="margin: 6px 0 0 0; color: #EAD8C7; font-size: 14px; font-weight: 500;">
                כי לכל חפץ יש דרך חזרה הביתה ❤️
              </p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 36px 32px 28px 32px; font-size: 16px; line-height: 1.7; color: #332B25;">
              <h2 style="margin: 0 0 16px 0; color: #68442E; font-size: 22px; font-weight: 800;">
                הורים יקרים, ברוכים הבאים לקהילת SHUVI של ${schoolName}! 🎉
              </h2>

              <p style="margin: 0 0 16px 0; font-size: 16px;">
                כולנו מכירים את התסכול של לאבד שוב ושוב מעילים, קופסאות אוכל או בקבוקים יקרים. החל מהשנה, בית הספר שלנו עובר לניהול חכם ובטוח יותר באמצעות מערכת 'שובי' – כי לכל חפץ יש דרך חזרה הביתה.
              </p>

              <!-- How it works box -->
              <div style="background-color: #FFF8E6; border: 1.5px solid #FAD390; border-radius: 16px; padding: 18px 20px; margin: 22px 0;">
                <h3 style="margin: 0 0 8px 0; color: #8C5919; font-size: 17px; font-weight: 800; display: flex; align-items: center; gap: 8px;">
                  ✨ איך זה עובד?
                </h3>
                <p style="margin: 0; color: #5A3C2F; font-size: 15px; line-height: 1.6;">
                  בימים הקרובים הילדים יקבלו מבית הספר גיליון מדבקות חכמות. מדביקים על הציוד האישי, ואם חפץ ילך לאיבוד - סריקה פשוטה שלו תפתח צ'אט אנונימי ובטוח איתכם (בלי לחשוף פרטים), כדי שתוכלו לקבל אותו בחזרה.
                </p>
              </div>

              ${studentInfoHtml}

              <h3 style="margin: 24px 0 8px 0; color: #68442E; font-size: 17px; font-weight: 800;">
                👉 מה נשאר לכם לעשות?
              </h3>
              <p style="margin: 0 0 24px 0; font-size: 15px;">
                הפרופיל שלכם הוקם במערכת. לחצו על הכפתור למטה לאישור החשבון ושיוך המדבקות:
              </p>

              <!-- Call to Action Button -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin: 0 auto; text-align: center;">
                <tr>
                  <td align="center" style="border-radius: 30px; background-color: #D49B55; box-shadow: 0 6px 18px rgba(212, 155, 85, 0.4);">
                    <a href="${magicLink}" target="_blank" style="display: inline-block; padding: 16px 36px; font-size: 17px; font-weight: 800; color: #FFFFFF; text-decoration: none; border-radius: 30px; letter-spacing: 0.3px;">
                      לחצו כאן כדי להיכנס לחשבון ה-SHUVI שלכם 🚀
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Fallback Direct Link -->
              <div style="margin-top: 24px; padding-top: 18px; border-top: 1px dashed #E6D7C3; font-size: 12px; color: #8A7E72; word-break: break-all;">
                אם הכפתור אינו נלחץ, העתיקו והדביקו את הקישור הבא בדפדפן:<br>
                <a href="${magicLink}" style="color: #68442E; font-weight: 600;">${magicLink}</a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #F9F4EE; padding: 20px 32px; border-top: 1.5px solid #E6D7C3; text-align: center; font-size: 13px; color: #8A7E72;">
              <p style="margin: 0 0 6px 0; font-weight: 600; color: #68442E;">
                שובי (SHUVI) - הפתרון הקהילתי לאבידות ומציאות בבתי ספר
              </p>
              <p style="margin: 0; font-size: 12px;">
                הודעה זו נשלחה באופן מאובטח עבור הורי <strong>${schoolName}</strong>. אין להעביר קישור זה לאחרים.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Send Welcome Email with Magic Link
 */
export async function sendWelcomeEmail({
  email,
  parentName,
  schoolName = 'בית הספר',
  studentName = '',
  studentClass = '',
  magicToken,
  baseUrl = null
}) {
  if (!email) {
    console.warn('[EmailService] Cannot send welcome email: missing recipient email');
    return { success: false, reason: 'missing_email' };
  }

  const effectiveBaseUrl = (baseUrl || process.env.LOCAL_URL || 'http://localhost:3000').replace(/\/$/, '');
  const magicLink = `${effectiveBaseUrl}/onboarding.html?token=${encodeURIComponent(magicToken)}`;

  const htmlContent = generateWelcomeEmailHtml({
    parentName,
    schoolName,
    studentName,
    studentClass,
    magicLink
  });

  const mailOptions = {
    from: process.env.SMTP_FROM || `"קהילת שובי (${schoolName})" <no-reply@shuvi.local>`,
    to: email,
    subject: `🎉 ברוכים הבאים למערכת שובי - ${schoolName}`,
    text: `הורים יקרים, ברוכים הבאים לקהילת SHUVI של ${schoolName}! כנסו לחשבונכם בקישור: ${magicLink}`,
    html: htmlContent
  };

  try {
    const client = await getTransporter();
    const info = await client.sendMail(mailOptions);

    console.log(`[EmailService] ✅ Welcome email prepared for ${email}`);
    console.log(`[EmailService] 🔗 Magic Onboarding Link: ${magicLink}`);

    return {
      success: true,
      messageId: info.messageId,
      magicLink,
      recipient: email
    };
  } catch (error) {
    console.error(`[EmailService] ❌ Failed to send welcome email to ${email}:`, error.message);
    // Return the magicLink anyway so the admin / onboarding flow can still function
    return {
      success: false,
      error: error.message,
      magicLink,
      recipient: email
    };
  }
}

/**
 * Send AI Match Found Notification Email to Parent (Human-in-the-Loop Approved)
 */
export async function sendAiMatchNotificationEmail({
  email,
  parentName = 'הורה יקר/ה',
  itemName = 'פריט אישי',
  location = 'מזכירות בית הספר',
  dropoffStatus = 'ממתין לאיסוף',
  confidencePercent = 90
}) {
  if (!email) {
    return { success: false, reason: 'missing_email' };
  }

  const effectiveBaseUrl = (process.env.LOCAL_URL || 'http://localhost:3000').replace(/\/$/, '');
  const html = `
<!DOCTYPE html>
<html lang="he" dir="rtl">
<head><meta charset="UTF-8"></head>
<body style="margin:0; padding:24px; background:#F4EAE0; font-family:'Segoe UI', Arial, sans-serif; direction:rtl; text-align:right; color:#332B25;">
  <div style="max-width:580px; margin:0 auto; background:#FFFDF9; border:2px solid #E6D7C3; border-radius:20px; overflow:hidden;">
    <div style="background:#68442E; padding:22px; text-align:center; color:#FFF8E6;">
      <div style="font-size:32px;">🧸✨</div>
      <h1 style="margin:6px 0 0; font-size:22px;">חדשות משמחות מ-SHUVI!</h1>
    </div>
    <div style="padding:26px; font-size:15px; line-height:1.7;">
      <p style="margin-top:0;">שלום <strong>${parentName}</strong>,</p>
      <p>סוכן הזיהוי החכם של <strong>שובי (Shuvi Vision AI)</strong> ואושר ע"י צוות בית הספר, זיהה פריט שנמצא ותואם בסבירות גבוהה (<strong>${confidencePercent}%</strong>) לפריט שדווח כאבוד:</p>
      <div style="background:#FFF8E6; border:1.5px solid #FAD390; border-radius:14px; padding:14px 18px; margin:16px 0;">
        <div><strong>🎒 פריט מזוהה:</strong> ${itemName}</div>
        <div><strong>📍 מיקום מציאה:</strong> ${location}</div>
        <div><strong>📦 היכן ממתין הפריט:</strong> ${dropoffStatus}</div>
      </div>
      <p>היכנסו לאזור "הפריטים שלי" ב-SHUVI לתיאום איסוף וסימון הפריט כהושב הביתה:</p>
      <div style="text-align:center; margin:20px 0;">
        <a href="${effectiveBaseUrl}/scans.html" style="display:inline-block; background:#2E7D5B; color:#FFF; padding:12px 28px; border-radius:24px; text-decoration:none; font-weight:700;">לצפייה בפריטים שלי ➔</a>
      </div>
    </div>
  </div>
</body>
</html>`.trim();

  try {
    const client = await getTransporter();
    const info = await client.sendMail({
      from: process.env.SMTP_FROM || '"מערכת שובי (SHUVI)" <no-reply@shuvi.local>',
      to: email,
      subject: `✨ ייתכן ומצאנו את האבדה שלך: ${itemName} | SHUVI`,
      text: `שלום ${parentName}, זוהה פריט שתואם ל-${itemName} במיקום: ${location} (${dropoffStatus}).`,
      html
    });
    console.log(`[EmailService] ✅ AI Match alert sent to ${email} for "${itemName}"`);
    return { success: true, messageId: info.messageId, recipient: email };
  } catch (error) {
    console.warn(`[EmailService] Notice: AI match alert fallback for ${email}:`, error.message);
    return { success: false, error: error.message, recipient: email };
  }
}

/**
 * FR-02 (US-02): Send immediate Item Scanned Alert Email to Parent
 */
export async function sendItemScannedAlertEmail({
  email,
  parentName = 'הורה יקר/ה',
  itemName = 'פריט אישי',
  tagCode = '',
  location = 'לא צוין מיקום',
  scanTime = new Date().toLocaleString('he-IL')
}) {
  if (!email) {
    return { success: false, reason: 'missing_email' };
  }

  const effectiveBaseUrl = (process.env.LOCAL_URL || 'http://localhost:3000').replace(/\/$/, '');
  const html = `
<!DOCTYPE html>
<html lang="he" dir="rtl">
<head><meta charset="UTF-8"></head>
<body style="margin:0; padding:24px; background:#F4EAE0; font-family:'Segoe UI', Arial, sans-serif; direction:rtl; text-align:right; color:#332B25;">
  <div style="max-width:580px; margin:0 auto; background:#FFFDF9; border:2px solid #E6D7C3; border-radius:20px; overflow:hidden;">
    <div style="background:#2E7D5B; padding:22px; text-align:center; color:#FFFFFF;">
      <div style="font-size:32px;">🔔🧸</div>
      <h1 style="margin:6px 0 0; font-size:22px;">הפריט שלך נסרק כעת! | SHUVI</h1>
    </div>
    <div style="padding:26px; font-size:15px; line-height:1.7;">
      <p style="margin-top:0;">שלום <strong>${parentName}</strong>,</p>
      <p>מישהו סרק כעת את מדבקת שובי של הפריט שלך ודיווח על מציאתו:</p>
      <div style="background:#FFF8E6; border:1.5px solid #FAD390; border-radius:14px; padding:14px 18px; margin:16px 0;">
        <div><strong>🎒 פריט:</strong> ${itemName} ${tagCode ? `(${tagCode})` : ''}</div>
        <div><strong>📍 מיקום שדווח:</strong> ${location}</div>
        <div><strong>🕒 שעת סריקה:</strong> ${scanTime}</div>
      </div>
      <p>פרטי הקשר שלך נשמרו חסויים לחלוטין. ניתן לפתוח צ׳אט אנונימי מול המוצא באזור "הפריטים שלי":</p>
      <div style="text-align:center; margin:20px 0;">
        <a href="${effectiveBaseUrl}/scans.html" style="display:inline-block; background:#68442E; color:#FFF; padding:12px 28px; border-radius:24px; text-decoration:none; font-weight:700;">מעבר לצ׳אט האנונימי ולפריטים שלי ➔</a>
      </div>
    </div>
  </div>
</body>
</html>`.trim();

  try {
    const client = await getTransporter();
    const info = await client.sendMail({
      from: process.env.SMTP_FROM || '"התראות שובי (SHUVI)" <alerts@shuvi.local>',
      to: email,
      subject: `🔔 נמצא פריט! ${itemName} נסרק כעת | SHUVI`,
      text: `שלום ${parentName}, הפריט "${itemName}" (${tagCode}) נסרק ב-${location} בשעה ${scanTime}. היכנסו ל-SHUVI לתיאום איסוף אנונימי.`,
      html
    });
    console.log(`[EmailService] ✅ Scan alert email dispatched to ${email} for "${itemName}"`);
    return { success: true, messageId: info.messageId, recipient: email };
  } catch (error) {
    console.warn(`[EmailService] Scan alert email fallback for ${email}:`, error.message);
    return { success: false, error: error.message, recipient: email };
  }
}


