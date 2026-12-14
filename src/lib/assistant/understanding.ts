import type { AssistantIntent, ThreadContext } from './types';
import { normaliseInput } from './guard';

const CATEGORY_KEYWORDS: { slug: string; name: string; words: string[] }[] = [
  {
    slug: 'electronics',
    name: 'Electronics',
    words: [
      'laptop', 'computer', 'coding', 'programming', 'mouse', 'keyboard', 'earbud', 'earphone',
      'headphone', 'speaker', 'power bank', 'powerbank', 'charger', 'cable', 'smartwatch',
      'smart watch', 'tablet', 'camera', 'electronics', 'tech', 'gadget',
    ],
  },
  {
    slug: 'clothing',
    name: 'Clothing',
    words: ['shirt', 't-shirt', 'tshirt', 'jeans', 'trouser', 'hoodie', 'sweater', 'sock', 'clothing', 'wear', 'fashion'],
  },
  {
    slug: 'home-and-kitchen',
    name: 'Home and Kitchen',
    words: [
      'bottle', 'kettle', 'container', 'pan', 'bedsheet', 'bed sheet', 'pillow', 'lamp', 'dinner set',
      'cooker', 'comforter', 'blanket', 'kitchen', 'home', 'furniture',
    ],
  },
  {
    slug: 'grocery-and-daily-essentials',
    name: 'Grocery and Daily Essentials',
    words: ['rice', 'bread', 'oil', 'honey', 'tea', 'coffee', 'biscuit', 'milk', 'grocery', 'snack', 'food'],
  },
  {
    slug: 'personal-care',
    name: 'Personal Care',
    words: ['shampoo', 'conditioner', 'face wash', 'lotion', 'toothpaste', 'hand wash', 'sunscreen', 'aloe', 'skincare', 'grooming'],
  },
  {
    slug: 'stationery',
    name: 'Stationery',
    words: ['notebook', 'notepad', 'pen', 'pencil', 'sketch', 'sticky note', 'folder', 'planner', 'diary', 'stationery', 'office'],
  },
  {
    slug: 'sports-and-fitness',
    name: 'Sports and Fitness',
    words: ['yoga', 'skipping', 'resistance band', 'gym', 'glove', 'fitness', 'sports', 'exercise', 'workout'],
  },
  {
    slug: 'accessories',
    name: 'Accessories',
    words: ['wallet', 'backpack', 'bag', 'sunglasses', 'watch', 'phone case', 'accessory', 'accessories'],
  },
];

const STOPWORDS = new Set([
  'i', 'me', 'my', 'we', 'our', 'you', 'your', 'the', 'a', 'an', 'and', 'or', 'but', 'for', 'to', 'of',
  'in', 'on', 'at', 'with', 'is', 'are', 'was', 'were', 'be', 'been', 'am', 'do', 'does', 'did', 'have',
  'has', 'had', 'can', 'could', 'would', 'should', 'please', 'want', 'need', 'looking', 'look', 'find',
  'show', 'give', 'recommend', 'suggest', 'best', 'good', 'under', 'below', 'within', 'upto', 'up',
  'less', 'than', 'budget', 'around', 'about', 'some', 'any', 'buy', 'purchase', 'get', 'new', 'it',
  'this', 'that', 'these', 'those', 'something', 'product', 'products', 'item', 'items', 'shop',
  'amazon', 'flipkart', 'online', 'price', 'rupees', 'rupee', 'rs', 'inr', 'more', 'options',
  'option', 'other', 'others', 'similar', 'top', 'first', 'second', 'third', 'one', 'two', 'three',
]);

const INTENT_RULES: { intent: AssistantIntent; words: string[] }[] = [
  { intent: 'CANCEL_ORDER', words: ['cancel', 'cancellation', 'stop the order', 'stop my order'] },
  { intent: 'REFUND', words: ['refund', 'money back', 'reimbursement', 'return my money'] },
  {
    intent: 'COMPLAINT',
    words: [
      'complaint', 'complain', 'damaged', 'broken', 'defective', 'not working', 'wrong item',
      'wrong product', 'missing item', 'missing product', 'poor quality', 'faulty', 'damage',
    ],
  },
  {
    intent: 'ORDER_TRACKING',
    words: ['track', 'tracking', 'where is my order', 'order status', 'delivery status', 'my order', 'shipment', 'shipped', 'arrive', 'eta', 'delivery'],
  },
  { intent: 'PRODUCT_COMPARE', words: ['compare', 'comparison', 'difference between', 'which is better', 'side by side'] },
  {
    intent: 'PRODUCT_DISCOVERY',
    words: [
      'recommend', 'looking for', 'find me', 'suggest', 'budget', 'gift', 'need a', 'need an',
      'laptop', 'headphone', 'earbud', 'phone', 'watch', 'more options', 'show more', 'other options',
      'similar', 'alternative',
    ],
  },
  { intent: 'PURCHASE_HELP', words: ['cart', 'checkout', 'stock', 'in stock', 'available', 'availability', 'payment', 'offer', 'discount', 'coupon', 'cod'] },
  { intent: 'POLICY', words: ['policy', 'return', 'exchange', 'warranty', 'how long', 'delivery time', 'free delivery', 'shipping charge'] },
  { intent: 'SUPPORT', words: ['human', 'agent', 'support ticket', 'ticket', 'talk to someone', 'customer service', 'escalate', 'staff'] },
  { intent: 'THANKS', words: ['thanks', 'thank you', 'great help', 'appreciate'] },
  { intent: 'GREETING', words: ['hi', 'hello', 'hey', 'good morning', 'good evening', 'namaste'] },
];

export interface Understanding {
  intent: AssistantIntent;
  budget?: number;
  categorySlug?: string;
  categoryName?: string;
  orderNumber?: string;
  latestOrder?: boolean;
  complaintCategory?: string;
  searchText?: string;
  tokens: string[];
}

export function detectIntent(text: string): AssistantIntent {
  if (isConfirmation(text)) return 'CONFIRM';
  if (isDenial(text)) return 'DENY';
  const lower = text.toLowerCase();

  // Policy questions answer from the written store rules rather than trying to
  // perform the action ("what is your refund policy?" must not draft a refund).
  const asksPolicy =
    /\b(policy|policies|warranty|terms|how\s+long|delivery\s+time|shipping\s+(charge|cost|fee)|free\s+delivery|payment\s+methods?|cod|cash\s+on\s+delivery)\b|what\s+payments?\b/i.test(
      lower,
    );
  const wantsAction =
    /\b(i\s+want\s+(a\s+)?refund|request\s+(a\s+)?refund|file\s+(a\s+)?(complaint|refund)|raise\s+(a\s+)?complaint|cancel)\b/i.test(
      lower,
    );
  if (asksPolicy && !wantsAction) return 'POLICY';

  let best: AssistantIntent = 'GENERAL';
  let bestScore = 0;
  // Action intents outrank informational ones when both match, so
  // "cancel my order" is a cancellation rather than a tracking question.
  const priority: Partial<Record<AssistantIntent, number>> = {
    CANCEL_ORDER: 60,
    REFUND: 50,
    COMPLAINT: 40,
    ORDER_TRACKING: 30,
    PRODUCT_COMPARE: 20,
    PRODUCT_DISCOVERY: 15,
    PURCHASE_HELP: 10,
    POLICY: 5,
    SUPPORT: 5,
  };
  for (const rule of INTENT_RULES) {
    const score = rule.words.reduce((sum, word) => {
      const present =
        word.length <= 3
          ? new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower)
          : lower.includes(word);
      if (!present) return sum;
      // Word-ish phrases score higher than short substrings.
      return sum + Math.max(word.length, 1);
    }, 0);
    if (score > 0) {
      const weighted = score + (priority[rule.intent] ?? 0);
      if (weighted > bestScore) {
        best = rule.intent;
        bestScore = weighted;
      }
    }
  }

  // "Where is my latest order?" has no exact phrase from the rule list but is
  // clearly a tracking request. Only use this when nothing stronger matched.
  if (
    best === 'GENERAL' &&
    /\b(order|orders|package|parcel)\b/i.test(lower) &&
    /\b(where|status|track|tracking|latest|recent|last|delivered|delivery|shipped|arrive[ds]?|eta)\b/i.test(
      lower,
    )
  ) {
    return 'ORDER_TRACKING';
  }

  return best;
}

function parseAmount(raw: string): number | undefined {
  const digits = raw.replace(/[,₹\s]/g, '');
  const value = Number(digits);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return value;
}

export function extractBudget(text: string): number | undefined {
  const patterns: RegExp[] = [
    /(?:under|below|within|upto|up\s+to|less\s+than|max(?:imum)?(?:\s+of)?|budget(?:\s+of)?)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k|thousand)?/i,
    /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)\s*(k|thousand)?/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    let amount = parseAmount(match[1]);
    if (amount === undefined) continue;
    if (match[2]) amount *= 1000;
    if (amount >= 50) return Math.round(amount);
  }
  return undefined;
}

export function extractCategory(text: string): { slug: string; name: string } | undefined {
  const lower = text.toLowerCase();
  // "smart watch" is electronics, while a plain watch is an accessory.
  if (/\bsmart\s*watch\b/.test(lower)) return { slug: 'electronics', name: 'Electronics' };
  let best: { slug: string; name: string; length: number } | undefined;
  for (const category of CATEGORY_KEYWORDS) {
    for (const word of category.words) {
      if (!lower.includes(word)) continue;
      if (!best || word.length > best.length) {
        best = { slug: category.slug, name: category.name, length: word.length };
      }
    }
  }
  return best ? { slug: best.slug, name: best.name } : undefined;
}

export function extractOrderNumber(text: string): string | undefined {
  const match = text.match(/SV-ORD-[A-F0-9]{10}/i);
  return match ? match[0].toUpperCase() : undefined;
}

export function extractComplaintCategory(text: string): string {
  const lower = text.toLowerCase();
  if (/(wrong|different)\s+(item|product|size|colour|color)/.test(lower)) return 'WRONG_PRODUCT_DELIVERED';
  if (/(missing|not included|didn'?t receive|not delivered)/.test(lower)) return 'MISSING_ITEM';
  if (/(late|delayed|delay|not arrived|never arrived)/.test(lower)) return 'LATE_DELIVERY';
  if (/(payment|charged|billing|debited|payment failed)/.test(lower)) return 'PAYMENT_ISSUE';
  if (/(damaged|broken|cracked|dented|defective|faulty|not working)/.test(lower)) return 'DAMAGED_PRODUCT';
  if (/(quality|poor|bad|smell|torn|stain)/.test(lower)) return 'QUALITY_ISSUE';
  return 'OTHER';
}

export function tokensForSearch(text: string): string[] {
  const lower = normaliseInput(text).toLowerCase();
  return Array.from(
    new Set(
      lower
        .split(/[^a-z0-9]+/)
        .map((token) => token.trim())
        .filter((token) => token.length >= 3 && !STOPWORDS.has(token) && !/^\d+$/.test(token)),
    ),
  ).slice(0, 8);
}

export function mentionsLatestOrder(text: string): boolean {
  return /\b(latest|most\s+recent|last|recent)\s+(order|purchase)\b|\bmy\s+(latest|most\s+recent|last)\s+order\b/i.test(
    normaliseInput(text),
  );
}

export function isConfirmation(text: string): boolean {
  return /^(yes|yeah|yep|yup|sure|confirm|confirmed|do it|go ahead|proceed|please do|file it|submit it|create it|raise it|ok(ay)?[, ]+(do it|go ahead|proceed))\b/i.test(
    normaliseInput(text),
  );
}

export function isDenial(text: string): boolean {
  return /^(no|nope|nah|not now|don'?t|do not|stop|go back|never mind|nevermind)\b/i.test(
    normaliseInput(text),
  );
}

/**
 * Customer Understanding agent (deterministic): extracts intent, budget,
 * category, order reference and complaint category, then merges the thread's
 * remembered context so follow-ups like "cancel it" or "compare those" work.
 */
export function understand(message: string, context: ThreadContext): Understanding {
  const text = normaliseInput(message);
  const intent = detectIntent(text);
  const budget = extractBudget(text) ?? context.budget;
  const category = extractCategory(text);
  const orderNumber = extractOrderNumber(text);
  const tokens = tokensForSearch(text);

  return {
    intent,
    budget,
    categorySlug: category?.slug ?? context.categorySlug,
    categoryName: category?.name ?? context.categoryName,
    orderNumber,
    latestOrder: mentionsLatestOrder(text),
    complaintCategory:
      intent === 'COMPLAINT' ? extractComplaintCategory(text) : context.lastComplaintCategory,
    searchText: tokens.join(' '),
    tokens,
  };
}

export function titleFromMessage(message: string): string {
  const clean = normaliseInput(message).replace(/[.!?]+$/, '');
  return clean.length > 58 ? `${clean.slice(0, 55)}…` : clean || 'New conversation';
}
