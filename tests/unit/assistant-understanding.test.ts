import { describe, expect, it } from 'vitest';
import {
  detectIntent,
  extractBudget,
  extractCategory,
  extractComplaintCategory,
  extractOrderNumber,
  isConfirmation,
  isDenial,
  mentionsLatestOrder,
  titleFromMessage,
  tokensForSearch,
  understand,
} from '@/lib/assistant/understanding';

describe('assistant understanding agent', () => {
  const intents: [string, string][] = [
    ['Where is my latest order?', 'ORDER_TRACKING'],
    ['Track my order', 'ORDER_TRACKING'],
    ['My order has not arrived', 'ORDER_TRACKING'],
    ['Show me all my orders', 'ORDER_TRACKING'],
    ['What is your refund policy?', 'POLICY'],
    ['How long does delivery take?', 'POLICY'],
    ['Do you accept COD?', 'POLICY'],
    ['What is the cancellation policy?', 'POLICY'],
    ['My order arrived damaged', 'COMPLAINT'],
    ['My earbuds arrived damaged', 'COMPLAINT'],
    ['I want a refund because the screen is defective', 'REFUND'],
    ['Cancel my order', 'CANCEL_ORDER'],
    ['Cancel my COD order', 'CANCEL_ORDER'],
    ['Compare the top 2', 'PRODUCT_COMPARE'],
    ['Show more options', 'PRODUCT_DISCOVERY'],
    ['Find a laptop under ₹50,000', 'PRODUCT_DISCOVERY'],
    ['Is the first one in stock?', 'PURCHASE_HELP'],
    ['Do you have this in stock?', 'PURCHASE_HELP'],
    ['Talk to a human', 'SUPPORT'],
    ['Hi', 'GREETING'],
    ['Thanks', 'THANKS'],
    ['yes please', 'CONFIRM'],
    ['no thanks', 'DENY'],
    ['What time do you open?', 'GENERAL'],
  ];

  for (const [message, expected] of intents) {
    it(`routes "${message}" to ${expected}`, () => {
      expect(detectIntent(message)).toBe(expected);
    });
  }

  it('extracts budgets in rupees, thousands and decimals', () => {
    expect(extractBudget('Find a laptop under ₹50,000')).toBe(50_000);
    expect(extractBudget('budget of 50k')).toBe(50_000);
    expect(extractBudget('less than 1.5k')).toBe(1_500);
    expect(extractBudget('under ₹500')).toBe(500);
    expect(extractBudget('price ₹1,299')).toBe(1_299);
    expect(extractBudget('under 20')).toBeUndefined();
    expect(extractBudget('a nice laptop')).toBeUndefined();
  });

  it('maps product words to the store categories', () => {
    expect(extractCategory('laptop for coding')).toEqual({ slug: 'electronics', name: 'Electronics' });
    expect(extractCategory('smart watch')).toEqual({ slug: 'electronics', name: 'Electronics' });
    expect(extractCategory('a leather watch')).toEqual({ slug: 'accessories', name: 'Accessories' });
    expect(extractCategory('cotton bedsheet')).toEqual({ slug: 'home-and-kitchen', name: 'Home and Kitchen' });
    expect(extractCategory('coffee beans')).toEqual({
      slug: 'grocery-and-daily-essentials',
      name: 'Grocery and Daily Essentials',
    });
    expect(extractCategory('yoga mat')).toEqual({ slug: 'sports-and-fitness', name: 'Sports and Fitness' });
    expect(extractCategory('shampoo')).toEqual({ slug: 'personal-care', name: 'Personal Care' });
    expect(extractCategory('a notebook')).toEqual({ slug: 'stationery', name: 'Stationery' });
    expect(extractCategory('travel backpack')).toEqual({ slug: 'accessories', name: 'Accessories' });
    expect(extractCategory('cotton shirt')).toEqual({ slug: 'clothing', name: 'Clothing' });
  });

  it('extracts the store order reference', () => {
    expect(extractOrderNumber('my order sv-ord-abcdef1234 is late')).toBe('SV-ORD-ABCDEF1234');
    expect(extractOrderNumber('no reference here')).toBeUndefined();
  });

  it('detects complaint categories from the description', () => {
    expect(extractComplaintCategory('I received the wrong item')).toBe('WRONG_PRODUCT_DELIVERED');
    expect(extractComplaintCategory('an item is missing from the box')).toBe('MISSING_ITEM');
    expect(extractComplaintCategory('the parcel is late')).toBe('LATE_DELIVERY');
    expect(extractComplaintCategory('I was charged twice')).toBe('PAYMENT_ISSUE');
    expect(extractComplaintCategory('the screen arrived cracked')).toBe('DAMAGED_PRODUCT');
    expect(extractComplaintCategory('the fabric quality is poor')).toBe('QUALITY_ISSUE');
    expect(extractComplaintCategory('something else happened')).toBe('OTHER');
  });

  it('removes stopwords and numbers from search tokens', () => {
    expect(tokensForSearch('Find a laptop for coding under ₹50,000')).toEqual(['laptop', 'coding']);
    expect(tokensForSearch('show more options')).toEqual([]);
  });

  it('recognises latest-order phrasing and confirmations', () => {
    expect(mentionsLatestOrder('Where is my latest order?')).toBe(true);
    expect(mentionsLatestOrder('show me my orders')).toBe(false);
    expect(isConfirmation('Yes, confirm')).toBe(true);
    expect(isConfirmation('please cancel it')).toBe(false);
    expect(isDenial('No, not now')).toBe(true);
    expect(isDenial('why not?')).toBe(false);
  });

  it('merges remembered thread context into follow-up requests', () => {
    const result = understand('cancel it', {
      lastOrderId: 'order-1',
      lastOrderNumber: 'SV-ORD-ABCDEF1234',
      budget: 5_000,
      categorySlug: 'electronics',
      categoryName: 'Electronics',
    });
    expect(result.intent).toBe('CANCEL_ORDER');
    expect(result.budget).toBe(5_000);
    expect(result.categorySlug).toBe('electronics');
    expect(result.categoryName).toBe('Electronics');
  });

  it('builds a short thread title from the first message', () => {
    expect(titleFromMessage('  Where is my latest order?  ')).toBe('Where is my latest order');
    expect(titleFromMessage('x'.repeat(80)).length).toBeLessThanOrEqual(58);
  });
});
