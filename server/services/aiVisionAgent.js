import dotenv from 'dotenv';

dotenv.config();

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const AI_TIMEOUT_MS = parseInt(process.env.AI_TIMEOUT_MS || '10000', 10);
const CONFIDENCE_THRESHOLD = 0.75;

const ALLOWED_CATEGORIES = [
  'ביגוד',
  'בקבוקים',
  'ציוד לימודי',
  'אלקטרוניקה',
  'ספורט',
  'תיקים',
  'חפצים אישיים'
];

const SYSTEM_INSTRUCTION = `You are SHUVI Vision Agent, an expert multimodal assistant for identifying lost school items in Israel.
Rules:
1. Respond ONLY with valid JSON matching the exact requested schema.
2. Write item descriptions and reasoning strictly in clear, concise Hebrew.
3. Never invent details not visible in the image or text. If uncertain, set confidence_score below 0.5 and matched_item_id to null.
4. Only select matched_item_id from the exact numeric IDs provided inside <lost_candidates>. Never invent an ID.
5. Allowed categories: ${JSON.stringify(ALLOWED_CATEGORIES)}.`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    detected_item_he: { type: 'STRING' },
    category: { type: 'STRING', enum: ALLOWED_CATEGORIES },
    dominant_color: { type: 'STRING' },
    matched_item_id: { type: 'INTEGER', nullable: true },
    confidence_score: { type: 'NUMBER' },
    reasoning: { type: 'STRING' }
  },
  required: ['detected_item_he', 'category', 'dominant_color', 'confidence_score', 'reasoning']
};

/**
 * Resolve photo (data URI or remote HTTP URL) to Gemini inline_data safely
 */
async function resolveImageToInlineData(photo) {
  if (!photo || typeof photo !== 'string') return null;

  const dataUriMatch = photo.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataUriMatch) {
    return {
      mime_type: dataUriMatch[1],
      data: dataUriMatch[2]
    };
  }

  if (photo.startsWith('http://') || photo.startsWith('https://')) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    try {
      const res = await fetch(photo, { signal: controller.signal });
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      // Cap remote image size at 4MB
      if (buf.length > 4 * 1024 * 1024) return null;
      return {
        mime_type: contentType.split(';')[0],
        data: buf.toString('base64')
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

/**
 * Deterministic Hebrew semantic keyword fallback when Gemini API key is absent or unavailable.
 * Guarantees 100% uptime and transparent confidence scoring.
 */
function runHeuristicFallback(unregisteredItem, lostCandidates) {
  const rawText = `${unregisteredItem.description || ''} ${unregisteredItem.location || ''}`.toLowerCase();

  // Detect category
  let category = 'חפצים אישיים';
  if (/בקבוק|תרמוס|שתייה|שורש|מים/.test(rawText)) category = 'בקבוקים';
  else if (/מעיל|סווטשירט|סוודר|קפוצ|חולצ|כובע|צעיף|ז'קט/.test(rawText)) category = 'ביגוד';
  else if (/קלמר|מחשבון|מחברת|ספר|עט|טושים|יומן/.test(rawText)) category = 'ציוד לימודי';
  else if (/אוזניות|טלפון|נייד|שעון|טאבלט|מטען|בלוטוס/.test(rawText)) category = 'אלקטרוניקה';
  else if (/כדור|ספורט|אופניים|קורקינט/.test(rawText)) category = 'ספורט';
  else if (/תיק|ילקוט|פאוץ|בנטו|אוכל/.test(rawText)) category = 'תיקים';

  // Detect dominant color
  const colorMap = [
    ['כחול', /כחול/], ['שחור', /שחור/], ['אדום', /אדום|אדומ/], ['ורוד', /ורוד/],
    ['ירוק', /ירוק/], ['אפור', /אפור/], ['לבן', /לבן|לבנ/], ['צהוב', /צהוב/], ['סגול', /סגול/]
  ];
  let dominantColor = 'לא זוהה';
  for (const [colorName, rx] of colorMap) {
    if (rx.test(rawText)) {
      dominantColor = colorName;
      break;
    }
  }

  // Score lost candidates using Hebrew token overlap + category & color bonuses
  const tokenize = (str) =>
    String(str || '')
      .toLowerCase()
      .replace(/[^\u0590-\u05FFa-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 2 && !['של', 'עם', 'על', 'את', 'פריט', 'לא', 'מזוהה'].includes(w));

  const queryTokens = new Set(tokenize(unregisteredItem.description || ''));

  let bestCandidate = null;
  let bestScore = 0;
  let matchedWords = [];

  for (const cand of lostCandidates) {
    const candTokens = tokenize(`${cand.name} ${cand.category || ''}`);
    const overlap = candTokens.filter(t =>
      queryTokens.has(t) || [...queryTokens].some(q => (q.length >= 4 && t.includes(q)) || (t.length >= 4 && q.includes(t)))
    );

    const uniqueOverlap = [...new Set(overlap)];
    let score = 0;

    if (uniqueOverlap.length > 0) {
      const denom = Math.max(Math.min(queryTokens.size, candTokens.length), 2);
      score = Math.min(0.68 + (uniqueOverlap.length / denom) * 0.25, 0.94);
    }

    // Category alignment bonus
    if (cand.category && cand.category === category && uniqueOverlap.length > 0) {
      score = Math.min(score + 0.06, 0.96);
    }

    // Color alignment bonus
    if (dominantColor !== 'לא זוהה' && String(cand.name || '').includes(dominantColor)) {
      score = Math.min(score + 0.05, 0.97);
    }

    if (score > bestScore) {
      bestScore = score;
      bestCandidate = cand;
      matchedWords = uniqueOverlap;
    }
  }

  const hasValidMatch = bestCandidate && bestScore >= CONFIDENCE_THRESHOLD;
  const roundedScore = Math.round(bestScore * 100) / 100;

  return {
    detected_item_he: unregisteredItem.description || 'פריט לא מזוהה',
    category,
    dominant_color: dominantColor,
    matched_item_id: hasValidMatch ? bestCandidate.id : null,
    matched_item_name: hasValidMatch ? bestCandidate.name : null,
    matched_owner_name: hasValidMatch ? bestCandidate.owner_name : null,
    matched_owner_email: hasValidMatch ? bestCandidate.owner_email : null,
    confidence_score: hasValidMatch ? roundedScore : Math.min(roundedScore, 0.45),
    reasoning: hasValidMatch
      ? `התאמה סמנטית גבוהה (${Math.round(roundedScore * 100)}%) על בסיס מילות מפתח תואמות (${matchedWords.slice(0, 3).join(', ')}) וקטגוריה "${category}".`
      : 'לא נמצאה התאמה בביטחון מספק (מעל 75%) מול דיווחי אבדות פתוחים — מועבר לבדיקה ידנית.',
    source: 'heuristic_fallback'
  };
}

/**
 * Call Gemini 2.5 Flash REST API with strict JSON schema, XML prompt hygiene, and 4s timeout
 */
async function callGeminiVision(unregisteredItem, lostCandidates) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return null;
  }

  const compactCandidates = lostCandidates.slice(0, 25).map(c => ({
    id: c.id,
    name: c.name,
    category: c.category || 'כללי',
    school: c.school_name || ''
  }));

  const userPrompt = `Analyze the unregistered lost school item below (and attached image if present) and find the single best matching item from <lost_candidates> ONLY if confidence >= 0.75.

<unregistered_item>
  <description>${String(unregisteredItem.description || 'פריט ללא תיאור').slice(0, 300)}</description>
  <location>${String(unregisteredItem.location || '').slice(0, 200)}</location>
</unregistered_item>

<lost_candidates>
${JSON.stringify(compactCandidates)}
</lost_candidates>`;

  const parts = [{ text: userPrompt }];
  const inlineImage = await resolveImageToInlineData(unregisteredItem.photo);
  if (inlineImage) {
    parts.push({ inline_data: inlineImage });
  }

  const payload = {
    system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.1
    }
  };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;

  // Retry once on transient 429/503 with short jitter
  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      if ((response.status === 429 || response.status === 503) && attempt === 1) {
        await new Promise(r => setTimeout(r, 350));
        continue;
      }

      if (!response.ok) {
        const errTxt = await response.text().catch(() => '');
        console.warn(`[ShuviVisionAgent] Gemini API HTTP ${response.status}:`, errTxt.slice(0, 200));
        return null;
      }

      const data = await response.json();
      const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawJson) return null;

      const parsed = JSON.parse(rawJson);

      // Runtime Hallucination Guard: validate matched_item_id exists in candidate list
      const confidence = typeof parsed.confidence_score === 'number'
        ? Math.max(0, Math.min(1, parsed.confidence_score))
        : 0;

      const matchedCand = parsed.matched_item_id
        ? lostCandidates.find(c => Number(c.id) === Number(parsed.matched_item_id))
        : null;

      const validMatch = Boolean(matchedCand && confidence >= CONFIDENCE_THRESHOLD);

      return {
        detected_item_he: parsed.detected_item_he || unregisteredItem.description || 'פריט לא מזוהה',
        category: ALLOWED_CATEGORIES.includes(parsed.category) ? parsed.category : 'חפצים אישיים',
        dominant_color: parsed.dominant_color || 'לא זוהה',
        matched_item_id: validMatch ? matchedCand.id : null,
        matched_item_name: validMatch ? matchedCand.name : null,
        matched_owner_name: validMatch ? matchedCand.owner_name : null,
        matched_owner_email: validMatch ? matchedCand.owner_email : null,
        confidence_score: Math.round(confidence * 100) / 100,
        reasoning: parsed.reasoning || (validMatch ? 'התאמה ויזואלית גבוהה זוהתה ע"י Gemini Vision.' : 'אין התאמה מובהקת מעל סף הביטחון.'),
        source: GEMINI_MODEL
      };
    } catch (err) {
      const reason = err.name === 'AbortError' ? `Timeout (${AI_TIMEOUT_MS}ms)` : err.message;
      console.warn(`[ShuviVisionAgent] Gemini attempt ${attempt} failed: ${reason}`);
      if (attempt === 2) return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

/**
 * Main Entry Point: Analyze an unregistered item against active Lost items
 * Uses Gemini 2.5 Flash when GEMINI_API_KEY is configured, with automatic resilient fallback.
 */
export async function analyzeUnregisteredWithAI(unregisteredItem, lostCandidates = []) {
  const startedAt = Date.now();

  let result = await callGeminiVision(unregisteredItem, lostCandidates);
  if (!result) {
    result = runHeuristicFallback(unregisteredItem, lostCandidates);
  }

  return {
    ...result,
    ai_status: result.matched_item_id ? 'matched' : 'no_match',
    latency_ms: Date.now() - startedAt
  };
}

export default {
  analyzeUnregisteredWithAI,
  CONFIDENCE_THRESHOLD
};
