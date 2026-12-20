import { setupNavigation, AuthState, showToast, updateSidebarInboxBadge } from './api.js';

// Default mock messages for inbox demonstration
const DEFAULT_INBOX_MESSAGES = [
  {
    id: 'inq-1',
    subject: "בירור לגבי מעיל חורף שאבד בכיתה ב'2",
    category: "אבידה בבית הספר",
    recipient: "מזכירות בית ספר אלונים",
    icon: "🧥",
    status: "unread",
    createdAt: "29.10.2026",
    lastUpdated: "היום, 14:20",
    thread: [
      {
        id: 't-1-1',
        sender: 'user',
        senderName: 'מאיה כהן-אור',
        text: 'שלום, הבן שלי שכח מעיל יוניקלו כחול כהה עם רוכסן כתום בכיתה ב\'2 או בחצר. האם הוא הועבר לחדר אבדות?',
        time: 'היום, 10:15'
      },
      {
        id: 't-1-2',
        sender: 'school',
        senderName: 'מזכירות בית ספר אלונים',
        text: 'שלום מאיה, המעיל נמצא הבוקר בעמדת השומר והועבר לחדר האבדות הסמוך למזכירות! מוזמנים לאסוף אותו עד השעה 15:30 או לשלוח את הילד בהפסקה.',
        time: 'היום, 14:20'
      }
    ]
  },
  {
    id: 'inq-2',
    subject: "בקשה להדפסת מדבקות QR חדשות לבקבוק מים",
    category: "ציוד ומדבקות",
    recipient: "צוות תמיכה שובי",
    icon: "🏷️",
    status: "unread",
    createdAt: "28.10.2026",
    lastUpdated: "אתמול, 17:45",
    thread: [
      {
        id: 't-2-1',
        sender: 'user',
        senderName: 'מאיה כהן-אור',
        text: 'היי, המדבקה על בקבוק המים של יובל קצת נשחקה במדיח. כיצד ניתן להדפיס גיליון מדבקות חלופי?',
        time: '28.10.2026, 12:30'
      },
      {
        id: 't-2-2',
        sender: 'school',
        senderName: 'צוות תמיכה שובי',
        text: 'היי מאיה! הוספנו עבורך כפתור "הדפסת גיליון מדבקות" ישירות מכרטיסיית הפריט בדף "הפריטים שלי". ניתן להדפיס על נייר עמיד למים בכל עת.',
        time: 'אתמול, 17:45'
      }
    ]
  },
  {
    id: 'inq-3',
    subject: "דיווח על מציאת קלמר סגול בחצר המרכזית",
    category: "מציאת אבידה",
    recipient: "רכז ביטחון",
    icon: "✏️",
    status: "read",
    createdAt: "25.10.2026",
    lastUpdated: "25.10.2026",
    thread: [
      {
        id: 't-3-1',
        sender: 'user',
        senderName: 'מאיה כהן-אור',
        text: 'מצאנו קלמר סגול של חברת פופאפ ליד ספסלי החצר. השארנו אותו במזכירות בית הספר.',
        time: '25.10.2026, 09:10'
      },
      {
        id: 't-3-2',
        sender: 'school',
        senderName: 'רונן - רכז ביטחון',
        text: 'תודה רבה מאיה! התלמידה שאבדה לה הקלמר אותרה בזכות פנייתך והוא הושב אליה בשלום.',
        time: '25.10.2026, 11:40'
      }
    ]
  }
];

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

document.addEventListener('DOMContentLoaded', () => {
  // 1. Initialize Global Navigation with 'contact' active
  setupNavigation('contact');

  const user = AuthState.getUser();

  // Tab elements
  const tabNewInquiryBtn = document.getElementById('tabNewInquiryBtn');
  const tabMyInboxBtn = document.getElementById('tabMyInboxBtn');
  const newInquiryTabPane = document.getElementById('newInquiryTabPane');
  const myInboxTabPane = document.getElementById('myInboxTabPane');
  const inboxTabUnreadBadge = document.getElementById('inboxTabUnreadBadge');
  const goToInboxFromSuccessBtn = document.getElementById('goToInboxFromSuccessBtn');

  // Inbox elements
  const inboxMessagesList = document.getElementById('inboxMessagesList');
  const filterAllBtn = document.getElementById('filterAllMessagesBtn');
  const filterUnreadBtn = document.getElementById('filterUnreadMessagesBtn');
  const inboxTotalCountSpan = document.getElementById('inboxTotalCount');
  const inboxUnreadCountSpan = document.getElementById('inboxUnreadCountSpan');

  // Conversation Modal elements
  const conversationModal = document.getElementById('conversationModal');
  const conversationModalSubject = document.getElementById('conversationModalSubject');
  const conversationModalMeta = document.getElementById('conversationModalMeta');
  const conversationThreadContainer = document.getElementById('conversationThreadContainer');
  const closeConversationModalBtn = document.getElementById('closeConversationModalBtn');
  const conversationReplyForm = document.getElementById('conversationReplyForm');
  const conversationReplyInput = document.getElementById('conversationReplyInput');
  const sendConversationReplyBtn = document.getElementById('sendConversationReplyBtn');

  // Contact Form elements
  const contactForm = document.getElementById('contactForm');
  const nameInput = document.getElementById('contactName');
  const subjectInput = document.getElementById('contactSubject');
  const messageInput = document.getElementById('contactMessage');
  const submitBtn = document.getElementById('submitContactBtn');
  const successState = document.getElementById('contactSuccessState');
  const sendAnotherBtn = document.getElementById('sendAnotherBtn');

  let currentActiveFilter = 'all';
  let activeInquiryId = null;

  // -------------------------------------------------------------
  // Data Management: LocalStorage Sync
  // -------------------------------------------------------------
  function loadInboxMessages() {
    try {
      const stored = localStorage.getItem('shuvi_user_inbox_messages');
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Failed parsing stored inbox messages:', e);
    }
    // Initialize default seed
    localStorage.setItem('shuvi_user_inbox_messages', JSON.stringify(DEFAULT_INBOX_MESSAGES));
    return [...DEFAULT_INBOX_MESSAGES];
  }

  function saveInboxMessages(messages) {
    try {
      localStorage.setItem('shuvi_user_inbox_messages', JSON.stringify(messages));
    } catch (e) {
      console.error('Failed saving inbox messages:', e);
    }
    updateAllBadges(messages);
  }

  // -------------------------------------------------------------
  // Badges & Counters Synchronization
  // -------------------------------------------------------------
  function updateAllBadges(messages) {
    const list = messages || loadInboxMessages();
    const unreadCount = list.filter(m => m.status === 'unread').length;
    const totalCount = list.length;

    // 1. Sidebar Badge
    updateSidebarInboxBadge(unreadCount);

    // 2. Tab Badge
    if (inboxTabUnreadBadge) {
      if (unreadCount > 0) {
        inboxTabUnreadBadge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
        inboxTabUnreadBadge.style.display = 'inline-flex';
      } else {
        inboxTabUnreadBadge.style.display = 'none';
      }
    }

    // 3. Filter Counters
    if (inboxTotalCountSpan) inboxTotalCountSpan.textContent = String(totalCount);
    if (inboxUnreadCountSpan) inboxUnreadCountSpan.textContent = String(unreadCount);
  }

  // -------------------------------------------------------------
  // Tab Switching Logic
  // -------------------------------------------------------------
  function switchTab(target) {
    if (target === 'inbox') {
      tabNewInquiryBtn?.classList.remove('active');
      tabNewInquiryBtn?.setAttribute('aria-selected', 'false');
      tabMyInboxBtn?.classList.add('active');
      tabMyInboxBtn?.setAttribute('aria-selected', 'true');

      if (newInquiryTabPane) newInquiryTabPane.style.display = 'none';
      if (myInboxTabPane) myInboxTabPane.style.display = 'block';

      renderInboxList();
    } else {
      tabMyInboxBtn?.classList.remove('active');
      tabMyInboxBtn?.setAttribute('aria-selected', 'false');
      tabNewInquiryBtn?.classList.add('active');
      tabNewInquiryBtn?.setAttribute('aria-selected', 'true');

      if (myInboxTabPane) myInboxTabPane.style.display = 'none';
      if (newInquiryTabPane) newInquiryTabPane.style.display = 'block';
    }
  }

  tabNewInquiryBtn?.addEventListener('click', () => switchTab('new'));
  tabMyInboxBtn?.addEventListener('click', () => switchTab('inbox'));
  goToInboxFromSuccessBtn?.addEventListener('click', () => {
    filterAllBtn?.click();
    switchTab('inbox');
  });

  // -------------------------------------------------------------
  // Filter Chips Logic
  // -------------------------------------------------------------
  filterAllBtn?.addEventListener('click', () => {
    currentActiveFilter = 'all';
    filterAllBtn.classList.add('active');
    filterUnreadBtn?.classList.remove('active');
    renderInboxList();
  });

  filterUnreadBtn?.addEventListener('click', () => {
    currentActiveFilter = 'unread';
    filterUnreadBtn.classList.add('active');
    filterAllBtn?.classList.remove('active');
    renderInboxList();
  });

  // -------------------------------------------------------------
  // Render Inbox List
  // -------------------------------------------------------------
  function renderInboxList() {
    if (!inboxMessagesList) return;

    const messages = loadInboxMessages();
    updateAllBadges(messages);

    const filtered = currentActiveFilter === 'unread'
      ? messages.filter(m => m.status === 'unread')
      : messages;

    if (filtered.length === 0) {
      inboxMessagesList.innerHTML = `
        <div class="inbox-empty-state">
          <div style="font-size: 2.8rem; margin-bottom: 0.65rem;">📭</div>
          <h3 style="font-size: 1.15rem; color: var(--primary); font-weight: 800; margin-bottom: 0.35rem;">
            ${currentActiveFilter === 'unread' ? 'אין הודעות חדשות שממתינות לקריאה' : 'תיבת ההודעות ריקה'}
          </h3>
          <p style="font-size: 0.88rem; color: var(--text-muted); max-width: 360px; margin: 0 auto 1.25rem;">
            ${currentActiveFilter === 'unread' ? 'כל ההודעות והפניות שלך כבר נקראו. תוכל לצפות בכל ההודעות בלשונית "הכל".' : 'כל פנייה שתשלח לצוות בית הספר תופיע כאן יחד עם התשובות והעדכונים.'}
          </p>
          ${currentActiveFilter === 'unread' ? `
            <button type="button" class="btn btn-secondary btn-sm" id="emptyResetFilterBtn">
              <span>הצג את כל ההודעות</span>
            </button>
          ` : `
            <button type="button" class="btn btn-primary btn-sm" id="emptyNewInquiryBtn">
              <span>✍️ שליחת פנייה ראשונה</span>
            </button>
          `}
        </div>
      `;

      document.getElementById('emptyResetFilterBtn')?.addEventListener('click', () => {
        filterAllBtn?.click();
      });

      document.getElementById('emptyNewInquiryBtn')?.addEventListener('click', () => {
        switchTab('new');
      });

      return;
    }

    inboxMessagesList.innerHTML = filtered.map(item => {
      const isUnread = item.status === 'unread';
      const lastMsg = item.thread && item.thread.length > 0
        ? item.thread[item.thread.length - 1]
        : null;
      const previewText = lastMsg ? `${lastMsg.sender === 'user' ? 'את/ה: ' : ''}${lastMsg.text}` : 'אין הודעות בשיחה';

      return `
        <div class="inbox-item-row ${isUnread ? 'unread' : ''}" data-id="${item.id}" role="button" tabindex="0" aria-label="פנייה בנושא: ${escapeHtml(item.subject)}">
          <div class="inbox-item-left">
            <div class="inbox-item-avatar">${item.icon || '💬'}</div>
            <div class="inbox-item-body">
              <div class="inbox-item-header">
                <span class="inbox-item-subject">${escapeHtml(item.subject)}</span>
                ${isUnread ? '<span class="inbox-item-unread-dot" title="הודעה חדשה שלא נקראה"></span>' : ''}
              </div>
              <div class="inbox-item-preview">${escapeHtml(previewText)}</div>
              <div class="inbox-item-sender-meta">
                ${escapeHtml(item.recipient || 'צוות בית הספר')} • ${escapeHtml(item.category || 'פנייה כללית')}
              </div>
            </div>
          </div>
          <div class="inbox-item-right">
            <span class="inbox-item-date">${escapeHtml(item.lastUpdated || item.createdAt || '')}</span>
            <span class="inbox-status-tag ${isUnread ? 'tag-new-reply' : 'tag-read'}">
              ${isUnread ? '● חדש / לא נקרא' : '✓ נקרא'}
            </span>
          </div>
        </div>
      `;
    }).join('');

    // Attach click listener to each row
    inboxMessagesList.querySelectorAll('.inbox-item-row').forEach(row => {
      const handleOpen = () => {
        const id = row.getAttribute('data-id');
        if (id) openConversation(id);
      };

      row.addEventListener('click', handleOpen);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      });
    });
  }

  // -------------------------------------------------------------
  // Open Conversation Modal & Mark as Read
  // -------------------------------------------------------------
  function openConversation(inquiryId) {
    const messages = loadInboxMessages();
    const item = messages.find(m => m.id === inquiryId);
    if (!item) return;

    activeInquiryId = inquiryId;

    // If unread, mark as read immediately
    if (item.status === 'unread') {
      item.status = 'read';
      saveInboxMessages(messages);

      // Immediately update row UI without jarring full re-render
      const row = inboxMessagesList?.querySelector(`.inbox-item-row[data-id="${inquiryId}"]`);
      if (row) {
        row.classList.remove('unread');
        row.querySelector('.inbox-item-unread-dot')?.remove();
        const tag = row.querySelector('.inbox-status-tag');
        if (tag) {
          tag.className = 'inbox-status-tag tag-read';
          tag.textContent = '✓ נקרא';
        }
      }
    }

    // Populate Modal Header
    if (conversationModalSubject) {
      conversationModalSubject.textContent = item.subject || 'שיחה עם צוות המוסד';
    }
    if (conversationModalMeta) {
      conversationModalMeta.textContent = `${item.recipient || 'צוות בית הספר'} • ${item.category || 'פנייה'} • נפתח ב-${item.createdAt || ''}`;
    }

    // Render Conversation Thread
    renderThreadMessages(item.thread || []);

    // Clear reply input
    if (conversationReplyInput) {
      conversationReplyInput.value = '';
    }

    // Open Modal
    if (conversationModal) {
      conversationModal.classList.add('active');
      conversationModal.setAttribute('aria-hidden', 'false');
      setTimeout(() => conversationReplyInput?.focus(), 150);
    }
  }

  function renderThreadMessages(thread) {
    if (!conversationThreadContainer) return;

    if (!thread || thread.length === 0) {
      conversationThreadContainer.innerHTML = `
        <div style="text-align: center; color: var(--text-muted); padding: 2rem; font-size: 0.9rem;">
          טרם נשלחו הודעות בשיחה זו.
        </div>
      `;
      return;
    }

    conversationThreadContainer.innerHTML = thread.map(msg => {
      const isUser = msg.sender === 'user';
      return `
        <div class="conversation-bubble ${isUser ? 'conversation-bubble-user' : 'conversation-bubble-school'}">
          <span class="conversation-bubble-author">${escapeHtml(msg.senderName || (isUser ? 'את/ה' : 'צוות בית הספר'))}</span>
          <div class="conversation-bubble-text">${escapeHtml(msg.text)}</div>
          <span class="conversation-bubble-time">${escapeHtml(msg.time || '')}</span>
        </div>
      `;
    }).join('');

    // Scroll to bottom of conversation
    conversationThreadContainer.scrollTop = conversationThreadContainer.scrollHeight;
  }

  // Close Conversation Modal
  function closeConversationModal() {
    if (!conversationModal) return;
    conversationModal.classList.remove('active');
    conversationModal.setAttribute('aria-hidden', 'true');
    activeInquiryId = null;

    // If currently filtered by unread, re-render to reflect the newly read item
    if (currentActiveFilter === 'unread') {
      renderInboxList();
    }
  }

  closeConversationModalBtn?.addEventListener('click', closeConversationModal);
  conversationModal?.addEventListener('click', (e) => {
    if (e.target === conversationModal) closeConversationModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && conversationModal?.classList.contains('active')) {
      closeConversationModal();
    }
  });

  // -------------------------------------------------------------
  // Reply Form Submission
  // -------------------------------------------------------------
  conversationReplyForm?.addEventListener('submit', (e) => {
    e.preventDefault();

    if (!activeInquiryId) return;
    const replyText = conversationReplyInput.value.trim();
    if (!replyText) return;

    const messages = loadInboxMessages();
    const item = messages.find(m => m.id === activeInquiryId);
    if (!item) return;

    const userFullName = user
      ? `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.name || 'את/ה'
      : 'את/ה';

    const nowTimeStr = new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
    const newReply = {
      id: 't-reply-' + Date.now(),
      sender: 'user',
      senderName: userFullName,
      text: replyText,
      time: `היום, ${nowTimeStr}`
    };

    if (!item.thread) item.thread = [];
    item.thread.push(newReply);
    item.lastUpdated = `היום, ${nowTimeStr}`;
    item.status = 'read'; // user's own sent reply

    saveInboxMessages(messages);
    conversationReplyInput.value = '';

    // Append to modal thread view
    renderThreadMessages(item.thread);
    showToast('תגובתך נשלחה בהצלחה! 💬', 'success');

    // Simulate realistic school auto-reply after 1.5 seconds
    const targetInquiryId = activeInquiryId;
    setTimeout(() => {
      const refreshedMessages = loadInboxMessages();
      const targetItem = refreshedMessages.find(m => m.id === targetInquiryId);
      if (!targetItem) return;

      const replyTimeStr = new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
      const schoolReply = {
        id: 't-school-' + Date.now(),
        sender: 'school',
        senderName: targetItem.recipient || 'מזכירות בית הספר',
        text: 'תודה על העדכון! רשמנו את הפרטים ונחזור אליך בהקדם במידת הצורך. המשך יום נעים!',
        time: `היום, ${replyTimeStr}`
      };

      targetItem.thread.push(schoolReply);
      targetItem.lastUpdated = `היום, ${replyTimeStr}`;

      // If modal is still open for this inquiry, keep it marked as read, otherwise mark as unread!
      if (activeInquiryId === targetInquiryId) {
        targetItem.status = 'read';
        renderThreadMessages(targetItem.thread);
      } else {
        targetItem.status = 'unread';
      }

      saveInboxMessages(refreshedMessages);
      renderInboxList();
    }, 1500);
  });

  // -------------------------------------------------------------
  // Form Submission (Tab 1: New Inquiry)
  // -------------------------------------------------------------
  // Set personalized placeholder
  if (user && nameInput) {
    const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.name || '';
    if (fullName) {
      nameInput.placeholder = `למשל: ${fullName}`;
    }
    nameInput.value = '';
  }

  contactForm?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = nameInput.value.trim();
    const subject = subjectInput.value.trim();
    const message = messageInput.value.trim();

    if (!name || !subject || !message) {
      showToast('נא למלא את כל שדות החובה בטופס', 'error');
      return;
    }
    if (name.length < 2 || name.length > 80) {
      showToast('שם הפונה חייב להכיל בין 2 ל-80 תווים', 'error');
      nameInput.focus();
      return;
    }
    if (subject.length < 3 || subject.length > 150) {
      showToast('נושא הפנייה חייב להכיל בין 3 ל-150 תווים', 'error');
      subjectInput.focus();
      return;
    }
    if (message.length < 10 || message.length > 2000) {
      showToast('תוכן הפנייה חייב להכיל לפחות 10 תווים לתיאור ברור', 'error');
      messageInput.focus();
      return;
    }

    try {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>שולח פנייה...</span>';

      // 1. Send to server contact API (or fallback gracefully)
      try {
        await fetch('/api/contact', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(AuthState.getToken() ? { 'Authorization': `Bearer ${AuthState.getToken()}` } : {})
          },
          body: JSON.stringify({
            name,
            subject,
            message,
            userId: user?.id || null,
            schoolId: user?.school_id || null,
            createdAt: new Date().toISOString()
          })
        });
      } catch (err) {
        console.warn('Backend /api/contact offline or fallback:', err);
      }

      // 2. Add newly submitted inquiry to LocalStorage inbox messages
      const messages = loadInboxMessages();
      const nowTimeStr = new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
      const nowDateStr = new Date().toLocaleDateString('he-IL');

      const newInquiry = {
        id: 'inq-' + Date.now(),
        subject: subject,
        category: 'פנייה מקוונת',
        recipient: 'מזכירות בית הספר',
        icon: '📝',
        status: 'read', // newly submitted by user
        createdAt: nowDateStr,
        lastUpdated: `היום, ${nowTimeStr}`,
        thread: [
          {
            id: 't-' + Date.now(),
            sender: 'user',
            senderName: name,
            text: message,
            time: `היום, ${nowTimeStr}`
          }
        ]
      };

      messages.unshift(newInquiry);
      saveInboxMessages(messages);

      // Sync to shared admin inquiries in LocalStorage
      try {
        let adminInquiries = [];
        const rawAdminInq = localStorage.getItem('shuvi_inquiries');
        if (rawAdminInq) adminInquiries = JSON.parse(rawAdminInq);

        const newAdminInq = {
          id: Date.now(),
          sender_name: name,
          school_id: user?.school_id || 1,
          school_name: user?.school_name || 'בית ספר יסודי אלון',
          date: `היום, ${nowTimeStr}`,
          timestamp: new Date().toISOString(),
          subject: subject,
          content: message,
          status: 'חדש'
        };

        adminInquiries.unshift(newAdminInq);
        localStorage.setItem('shuvi_inquiries', JSON.stringify(adminInquiries));
      } catch (adminSyncErr) {
        console.warn('Could not sync to shuvi_inquiries:', adminSyncErr);
      }

      showToast('פנייתך נשלחה בהצלחה ונוספה לתיבת ההודעות! 💌', 'success');

      // 3. Show success state
      contactForm.style.display = 'none';
      if (successState) successState.style.display = 'block';

    } catch (err) {
      showToast('שגיאה בשליחת הפנייה. אנא נסו שוב.', 'error');
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<span>שליחת פניה למערכת ➔</span>';
    }
  });

  sendAnotherBtn?.addEventListener('click', () => {
    contactForm.reset();
    if (user && nameInput) {
      const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.name || '';
      if (fullName) nameInput.placeholder = `למשל: ${fullName}`;
    }
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<span>שליחת פניה למערכת ➔</span>';
    successState.style.display = 'none';
    contactForm.style.display = 'block';
  });

  // Initial render of badges & inbox
  updateAllBadges();
  renderInboxList();
});
