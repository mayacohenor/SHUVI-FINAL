# שובי (Shuvi) - תיעוד מסד הנתונים וארכיטקטורת המערכת 🗄️📊
## פרויקט גמר בקורס ניתוח מערכות מידע | תשפ"ו 2026

**Shuvi** היא מערכת Web עננית רספונסיבית (Mobile-first) לניהול, איתור והשבת אבדות במוסדות חינוך (גילאי 5–14), המחברת בין הורים, תלמידים, צוות בית הספר ועוברי אורח חיצוניים.

---

## 🌐 פרטי גישה וכתובות המערכת (Deployment & URLs)

| סביבה | כתובת גישה | תיאור |
| :--- | :--- | :--- |
| **מקומי (Localhost)** | [http://localhost:3000/](http://localhost:3000/) | שרת פיתוח מקומי מבוסס Node.js & Express |
| **ענן (Cloud Production)** | [https://shuvi-1.onrender.com/](https://shuvi-1.onrender.com/) | שרת אפליקציה חי ב-Render עם פריסה אוטומטית מ-GitHub |
| **מאגר קוד (GitHub)** | [https://github.com/mayacohenor/SHUVI-FINAL](https://github.com/mayacohenor/SHUVI-FINAL) | ניהול גרסאות, CI/CD ובקרת תצורה |
| **מסד נתונים (Neon PostgreSQL)** | `ep-icy-haze-b9mbw6li-...aws.neon.tech/neondb` | מסד נתונים רלציוני ענני בשרתי AWS (Frankfurt) עם SSL מלא |

### פרטי התחברות לחשבונות דמו (Credentials)
* **מנהל מערכת (Admin):** שם משתמש `admin` | סיסמה: `123123` (או `123456`)
* **הורה / משתמש רגיל (Parent):** שם משתמש `user` (או `shira`) | סיסמה: `123456`
* **איש צוות בית ספר (Staff):** שם משתמש `ronen_staff` | סיסמה: `123456`
* **מוצא אנונימי / עובר אורח (Passerby):** כניסה מהירה בלחיצת כפתור אחת במסך הכניסה (ללא סיסמה)

---

## 📐 תרשים קשרים ישויות (Entity Relationship Diagram - ERD)

```mermaid
erDiagram
    SCHOOLS ||--o{ USERS : "שייך לבית ספר"
    USERS ||--o{ ITEMS : "הורה/תלמיד רושם פריט"
    ITEMS ||--|| TAGS : "משויך לתגית פיזית"
    TAGS ||--o{ FOUND_INCIDENTS : "מתועד בעת סריקה"
    USERS ||--o{ FOUND_INCIDENTS : "מוצא אנונימי/משתמש סורק"
    FOUND_INCIDENTS ||--o{ ANONYMOUS_CHATS : "מנהל שיח השבה"

    SCHOOLS {
        int school_id PK
        string name
        string city
        string address
        string collection_points
        string status
    }

    USERS {
        int user_id PK
        int school_id FK
        string name
        string phone
        string email
        string role
        string status
        string username
        string password_hash
        string profile_picture
    }

    ITEMS {
        int item_id PK
        int user_id FK
        string name
        string category
        string picture_url
        string status
    }

    TAGS {
        string tag_id PK
        int item_id FK
        string status
    }

    FOUND_INCIDENTS {
        int incident_id PK
        string tag_id FK
        int finder_user_id FK
        timestamp scan_date
        string location
        string status
    }

    ANONYMOUS_CHATS {
        int chat_id PK
        int incident_id FK
        text messages
        string status
    }
```

---

## 📚 מילון נתונים מפורט (Data Dictionary)

### 1. טבלת בתי ספר (`schools`)
מכילה את מוסדות החינוך המוגדרים ברשת "שובי".
* **`school_id`** (`INTEGER`, PK, SERIAL): מזהה ייחודי של בית הספר.
* **`name`** (`VARCHAR(150)`, NOT NULL): שם בית הספר (לדוגמה: "בית ספר אלונים רמת גן").
* **`city`** (`VARCHAR(100)`, NOT NULL): עיר הרשות המקומית.
* **`address`** (`VARCHAR(200)`): כתובת פיזית מלאה.
* **`collection_points`** (`TEXT`): עמדות איסוף ואבדות בבית הספר (למשל: "מזכירות ראשית, חדר שרת").
* **`status`** (`VARCHAR(50)`, DEFAULT `'Active'`): סטטוס בית הספר (`Active` / `Inactive`).

---

### 2. טבלת משתמשים (`users`)
מנהלת את כלל בעלי העניין והמשתמשים במערכת תוך אכיפת בקרת גישה מבוססת תפקידים (RBAC).
* **`user_id`** (`INTEGER`, PK, SERIAL): מזהה ייחודי של המשתמש.
* **`school_id`** (`INTEGER`, FK -> `schools.school_id`): שיוך בית-ספרי (NULL עבור מנהל מערכת על או מוצא חיצוני).
* **`name`** (`VARCHAR(120)`, NOT NULL): שם מלא של המשתמש (למשל: "דוד כהן (מנהל מערכת)", "שירה כהן (הורה)").
* **`phone`** (`VARCHAR(30)`): טלפון ליצירת קשר בעת מציאת אבדה.
* **`email`** (`VARCHAR(150)`, UNIQUE): כתובת דוא"ל רשמית.
* **`role`** (`VARCHAR(50)`, NOT NULL): תפקיד במערכת:
  * `Admin` – מנהל מערכת עם הרשאות CRUD מלאות.
  * `Parent` – הורה הרושם פריטים ועוקב אחר ילדיו.
  * `Staff` – איש צוות / אב בית המנהל את המחסן הבית-ספרי.
  * `Student` – תלמיד בעל פריטים מתויגים.
  * `External_Finder` – עובר אורח שסרק פריט מחוץ לשטח בית הספר.
* **`status`** (`VARCHAR(50)`, DEFAULT `'Active'`): סטטוס החשבון.
* **`username`** (`VARCHAR(60)`, UNIQUE): שם משתמש לכניסה (למשל `admin`, `user`, `ronen_staff`).
* **`password_hash`** (`VARCHAR(255)`): גיבוב סיסמה מאובטח המוצפן ב-`bcryptjs` (salt 10).
* **`profile_picture`** (`TEXT`): קישור לתמונת פרופיל.

---

### 3. טבלת פריטים (`items`)
לב המערכת – מכילה את כלל הפריטים הרשומים וההיסטוריים (50 פריטים קיימים במסד הנתונים).
* **`item_id`** (`INTEGER`, PK, SERIAL): מזהה ייחודי של הפריט.
* **`user_id`** (`INTEGER`, FK -> `users.user_id`): הבעלים (הורה/תלמיד) של הפריט.
* **`name`** (`VARCHAR(150)`, NOT NULL): תיאור הפריט (לדוגמה: "אוזניות בלוטוס שחורות", "מעיל חורף שחור", "תרמוס כחול").
* **`category`** (`VARCHAR(80)`): קטגוריית הפריט (`ביגוד`, `ציוד לימודי`, `אלקטרוניקה`, `חפצים אישיים`, `ספורט`).
* **`picture_url`** (`TEXT`): קישור לתמונה אמיתית של הפריט (באמצעות קטלוג תמונות איכותי ומותאם).
* **`status`** (`VARCHAR(50)`, NOT NULL): סטטוס מחזור החיים של הפריט:
  * `Safe` – הפריט בטוח בחזקת הילד/הבעלים (🧸 בטוח אצל הילד).
  * `Lost` – דווח כאבוד (💔 אבוד).
  * `Waiting_for_pickup` – נמצא וממתין לאיסוף בנקודת איסוף בית ספרית (🏡 ממתין להשבה).
  * `Returned` – הוחזר בהצלחה להוריו (❤️ הושב הביתה).

---

### 4. טבלת תגיות פיזיות (`tags`)
ממפה בין התגית הפיזית (מדבקת QR או שבב NFC שמוצמד לקלמר/מעיל) לבין רשומת הפריט במערכת.
* **`tag_id`** (`VARCHAR(64)`, PK): מזהה ייחודי של התגית (לדוגמה: `SHUVI-001`, `SHUVI-044`).
* **`item_id`** (`INTEGER`, FK -> `items.item_id`, UNIQUE): הפריט הספציפי שמוצמד לתגית זו.
* **`status`** (`VARCHAR(50)`, DEFAULT `'Active'`): סטטוס התגית (`Active`, `Damaged`, `Deactivated`).

---

### 5. טבלת אירועי סריקה ומציאה (`found_incidents`)
יומן ביקורת (Audit Log) שמתעד כל סריקת QR או הצמדת NFC שמתבצעת על פריט.
* **`incident_id`** (`INTEGER`, PK, SERIAL): מזהה ייחודי של אירוע הסריקה.
* **`tag_id`** (`VARCHAR(64)`, FK -> `tags.tag_id`): מזהה התגית שנסרקה.
* **`finder_user_id`** (`INTEGER`, FK -> `users.user_id`, NULLABLE): מזהה המשתמש שסרק את הפריט (יכול להיות משתמש רשום או עובר אורח אנונימי).
* **`scan_date`** (`TIMESTAMP`, DEFAULT `CURRENT_TIMESTAMP`): מועד ביצוע הסריקה.
* **`location`** (`VARCHAR(200)`): מיקום משוער של הסריקה (למשל: "חצר ביה\"ס", "שער ראשי", "גינת משחקים").
* **`status`** (`VARCHAR(50)`): סטטוס הטיפול באירוע (`Reported`, `In_Progress`, `Resolved`).

---

### 6. טבלת שיחות אנונימיות (`anonymous_chats`)
מאפשרת שיח ישיר ומאובטח בין המוצא (גם אם הוא עובר אורח אנונימי שאין לו משתמש במערכת) לבין ההורה בעל האבדה.
* **`chat_id`** (`INTEGER`, PK, SERIAL): מזהה ייחודי של הצ'אט.
* **`incident_id`** (`INTEGER`, FK -> `found_incidents.incident_id`): שיוך לאירוע המציאה הרלוונטי.
* **`messages`** (`TEXT` / `JSONB`): היסטוריית ההודעות המוחלפות בין הצדדים.
* **`status`** (`VARCHAR(50)`, DEFAULT `'Open'`): סטטוס הצ'אט (`Open`, `Closed`).

---

## 🛠️ שאילתות לדוגמה מתוך המערכת

### שליפת כל הפריטים של הורה עם פרטי בית הספר:
```sql
SELECT 
    i.item_id, 
    i.name AS item_name, 
    i.category, 
    i.status, 
    i.picture_url, 
    t.tag_id, 
    u.name AS owner_name, 
    s.name AS school_name
FROM items i
JOIN users u ON i.user_id = u.user_id
LEFT JOIN schools s ON u.school_id = s.school_id
LEFT JOIN tags t ON i.item_id = t.item_id
WHERE u.user_id = 1;
```

### פילוח סטטוסים כולל לדשבורד הבקרה:
```sql
SELECT 
    status, 
    COUNT(*) AS count 
FROM items 
GROUP BY status;
```

---

## 🚀 הוראות הפעלה מקומית (Running Locally)

1. **התקנת תלויות:**
   ```bash
   npm install
   ```

2. **הפעלת השרת באמצעות `server.js`:**
   ```bash
   node server.js
   ```
   או באמצעות סקריפט הפיתוח (עם רענון אוטומטי):
   ```bash
   npm run dev
   ```

3. **פתיחה בדפדפן:**
   גלוש לכתובת: [http://localhost:3000/](http://localhost:3000/)

---
**שובי (Shuvi) - כי לכל דבר יש בית 🏠🧸❤️**
