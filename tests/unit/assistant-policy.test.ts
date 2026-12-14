import { describe, expect, it } from 'vitest';
import { checkRefundPolicy, policyForText, REFUND_WINDOW } from '@/lib/assistant/policy';

const now = new Date('2026-12-14T12:00:00Z');

function daysAgo(days: number) {
  return new Date(now.getTime() - days * 86_400_000);
}

describe('assistant refund policy', () => {
  it('allows a delivered order inside the 7-day window', () => {
    const verdict = checkRefundPolicy(
      { status: 'DELIVERED', updatedAt: daysAgo(3), shipments: [{ deliveredAt: daysAgo(3) }], refunds: [] },
      now,
    );
    expect(verdict.allowed).toBe(true);
    expect(REFUND_WINDOW).toBe(7);
  });

  it('allows exactly the seventh day but blocks after the window', () => {
    const inside = checkRefundPolicy(
      { status: 'DELIVERED', updatedAt: daysAgo(7), shipments: [{ deliveredAt: daysAgo(7) }], refunds: [] },
      now,
    );
    expect(inside.allowed).toBe(true);

    const outside = checkRefundPolicy(
      { status: 'DELIVERED', updatedAt: daysAgo(8), shipments: [{ deliveredAt: daysAgo(8) }], refunds: [] },
      now,
    );
    expect(outside.allowed).toBe(false);
    expect(outside.reason).toMatch(/7-day refund window/);
  });

  it('falls back to updatedAt when no shipment delivery time exists', () => {
    expect(
      checkRefundPolicy({ status: 'DELIVERED', updatedAt: daysAgo(2), refunds: [] }, now).allowed,
    ).toBe(true);
    expect(
      checkRefundPolicy({ status: 'DELIVERED', updatedAt: daysAgo(9), refunds: [] }, now).allowed,
    ).toBe(false);
  });

  it('blocks duplicate refund requests', () => {
    const verdict = checkRefundPolicy(
      {
        status: 'DELIVERED',
        updatedAt: daysAgo(1),
        shipments: [{ deliveredAt: daysAgo(1) }],
        refunds: [{ id: 'r1', status: 'REQUESTED' }],
      },
      now,
    );
    expect(verdict.allowed).toBe(false);
    expect(verdict.reason).toMatch(/already exists/);
  });

  it('blocks orders that are already refunded or cancelled', () => {
    for (const status of ['REFUNDED', 'REFUND_INITIATED', 'CANCELLED']) {
      const verdict = checkRefundPolicy({ status, updatedAt: daysAgo(1), refunds: [] }, now);
      expect(verdict.allowed).toBe(false);
    }
  });

  it('directs pre-delivery orders to cancellation instead', () => {
    const verdict = checkRefundPolicy({ status: 'PROCESSING', updatedAt: daysAgo(1), refunds: [] }, now);
    expect(verdict.allowed).toBe(false);
    expect(verdict.reason).toMatch(/cancel/i);
  });

  it('explains that shipped orders need a complaint or staff help', () => {
    const verdict = checkRefundPolicy({ status: 'SHIPPED', updatedAt: daysAgo(1), refunds: [] }, now);
    expect(verdict.allowed).toBe(false);
    expect(verdict.reason).toMatch(/complaint or support ticket/i);
  });
});

describe('policy topic routing', () => {
  const cases: [string, string][] = [
    ['What is your refund policy?', 'refund'],
    ['I want my money back', 'refund'],
    ['Can I cancel my order?', 'cancellation'],
    ['How do returns work?', 'returns'],
    ['How long does delivery take?', 'delivery'],
    ['Do you accept COD?', 'payments'],
    ['How do you protect my data?', 'privacy'],
    ['Who are you?', 'assistant'],
  ];

  for (const [question, topic] of cases) {
    it(`answers "${question}" from the ${topic} policy`, () => {
      expect(policyForText(question)).toBe(topic);
    });
  }
});
