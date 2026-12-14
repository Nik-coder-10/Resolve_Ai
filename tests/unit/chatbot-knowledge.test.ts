import { describe, expect, it } from 'vitest';
import { matchKnowledge, KNOWLEDGE_STATS, KNOWLEDGE } from '@/lib/chatbot/knowledge';
import { matchIntent, matchIntentDetailed } from '@/lib/chatbot/intents';

/**
 * The assistant deliberately does not use an external LLM. Coverage therefore
 * comes from a curated catalogue plus deterministic matching, and these tests
 * protect both the breadth of that catalogue and the honesty of its fallback.
 */
describe('knowledge catalogue', () => {
  it('covers a broad set of topics and phrasings', () => {
    expect(KNOWLEDGE_STATS.topics).toBeGreaterThanOrEqual(100);
    expect(KNOWLEDGE_STATS.phrasings).toBeGreaterThanOrEqual(500);
  });

  it('has unique topic ids and at least three phrasings per topic', () => {
    const ids = new Set(KNOWLEDGE.map((entry) => entry.id));
    expect(ids.size).toBe(KNOWLEDGE.length);
    for (const entry of KNOWLEDGE) {
      expect(entry.keywords.length, entry.id).toBeGreaterThanOrEqual(3);
      expect(entry.answer.length, entry.id).toBeGreaterThan(40);
    }
  });

  it.each([
    ['Where is my order?', 'order-tracking'],
    ['Track my latest order', 'order-tracking'],
    ['How do I track my order?', 'order-tracking'],
    ['How do I cancel my order?', 'cancel-order'],
    ['Can I cancel a packed order?', 'cancellation-window'],
    ['How do I get a refund?', 'refund-policy'],
    ['Where is my refund?', 'refund-status'],
    ['How long does a refund take?', 'refund-timeline'],
    ['What is the refund window?', 'refund-window'],
    ['What is your return policy?', 'return-policy'],
    ['Can I return an item?', 'return-policy'],
    ['Can I exchange a product?', 'exchange'],
    ['I received a damaged product', 'complaint-damaged'],
    ['What are the delivery charges?', 'shipping-charge'],
    ['When will my order arrive?', 'delivery-time'],
    ['Is delivery free?', 'free-delivery'],
    ['Do you deliver to my area?', 'delivery-areas'],
    ['Do you ship internationally?', 'international-shipping'],
    ['Do you offer cash on delivery?', 'cod'],
    ['Can I pay with UPI?', 'mock-online'],
    ['My payment failed', 'payment-failed'],
    ['Is my card safe?', 'card-security'],
    ['Do you offer EMI?', 'emi'],
    ['Do you have coupons?', 'coupon'],
    ['What are your store hours?', 'store-hours'],
    ['Where are you located?', 'company-address'],
    ['What is shopverse?', 'about'],
    ['Do you have a physical store?', 'company-address'],
    ['What are your support hours?', 'support-hours'],
    ['How do I contact support?', 'support-ticket'],
    ['I want to talk to a human', 'human'],
    ['How do I create an account?', 'create-account'],
    ['I forgot my password', 'forgot-password'],
    ['How do I reset my password?', 'forgot-password'],
    ['How do I delete my account?', 'delete-account'],
    ['What is your warranty?', 'warranty'],
    ['Is this site secure?', 'security'],
    ['What are your terms?', 'terms'],
    ['Do you have a store credit?', 'wallet'],
    ['What can you do?', 'what-is-resolveai'],
    ['Is this a real store?', 'resolveai-simulation'],
    ['Can you file a complaint?', 'file-complaint'],
    ['Hello there', 'greeting'],
    ['Thanks, that helped', 'thanks'],
  ])('maps %j to %s', (message, expected) => {
    const match = matchKnowledge(message);
    expect(match?.entry.id).toBe(expected);
  });

  it('tolerates a small typo for a known topic', () => {
    expect(matchKnowledge('where is my ordr')?.entry.id).toBe('order-tracking');
  });

  it('returns nothing for genuinely unknown questions', () => {
    for (const message of [
      'zxqv nonsense',
      'what is the airspeed velocity of an unladen swallow',
      'tell me a joke',
      'who won the world cup in 1998',
    ]) {
      expect(matchKnowledge(message), message).toBeNull();
    }
  });

  it('exposes a human and complaint route in the fallback', () => {
    const intent = matchIntent('zxqv nonsense');
    expect(intent.name).toBe('FALLBACK');
    expect(intent.quickReplies).toContain('Talk to a human');
    expect(intent.quickReplies).toContain('File a complaint');
  });

  it('keeps the legacy intent names for the original chatbot tests', () => {
    expect(matchIntent('Where is my order?').name).toBe('ORDER_TRACKING');
    expect(matchIntent('How do I get a refund?').name).toBe('REFUND');
    expect(matchIntent('I want to cancel my purchase').name).toBe('CANCELLATION');
    expect(matchIntent('I received a damaged product').name).toBe('COMPLAINT');
    expect(matchIntent('I want to talk to a human').name).toBe('HUMAN');
    expect(matchIntent('Hello there').name).toBe('GREETING');
  });

  it('never claims an action was already performed', () => {
    const forbidden = ['i have cancelled', 'your refund has been processed', 'i filed', 'i created your'];
    for (const entry of KNOWLEDGE) {
      const answer = entry.answer.toLowerCase();
      for (const phrase of forbidden) {
        expect(answer, `${entry.id}: ${phrase}`).not.toContain(phrase);
      }
    }
  });

  it('reports a confidence score and category for a match', () => {
    const detailed = matchIntentDetailed('What is your refund policy?');
    expect(detailed.topic).toBe('refund-policy');
    expect(detailed.confidence).toBeGreaterThan(0.5);
    expect(detailed.category).toBe('refunds');
    expect(detailed.link?.href).toBe('/account/refunds');
  });
});
