const test = require('node:test');
const assert = require('node:assert/strict');
const { computeSale, netOfSale, allocateTender } = require('../src/lib/pricing');
const { encryptSecret, decryptSecret, hashToken, hmacSign } = require('../src/lib/secretBox');
const { computeVerifactuHash } = require('../src/lib/verifactu');

test('computeSale tax-inclusive GST calculation with discount and loyalty', () => {
  const res = computeSale({
    lines: [
      { quantity: 2, unitPrice: 105, taxRate: 5, discountType: 'NONE', discountValue: 0 },
    ],
    shop: {
      taxMode: 'GST',
      taxInclusive: true,
      loyaltyEnabled: true,
      loyaltyRedeemValue: 1,
    },
    discountType: 'AMOUNT',
    discountValue: 10,
    loyaltyPointsUsed: 0,
  });

  assert.equal(res.subtotal, 210);
  assert.equal(res.discountAmount, 10);
  assert.equal(res.total, 200);
  assert.equal(res.taxAmount, 9.52);
});

test('netOfSale and allocateTender enforce customer requirement on partial/due bills', () => {
  const net = netOfSale({
    saleTotal: 500,
    returnTotal: 100,
    creditAvailable: 50,
    useCredit: true,
    dueCleared: 0,
  });
  assert.equal(net.creditUsed, 50);
  assert.equal(net.netPayable, 350);

  assert.throws(
    () => allocateTender({ netPayable: 350, paidAmount: 200, hasCustomer: false }),
    /requires a customer/i
  );

  const ok = allocateTender({ netPayable: 350, paidAmount: 200, hasCustomer: true });
  assert.equal(ok.dueAmount, 150);
  assert.equal(ok.status, 'PARTIAL');
});

test('secretBox AES-GCM roundtrip & SHA-256 / HMAC helpers', () => {
  const enc = encryptSecret('super-secret-token');
  assert.ok(enc.includes(':'));
  assert.equal(decryptSecret(enc), 'super-secret-token');
  assert.equal(hashToken('abc').length, 64);
  assert.equal(hmacSign('k', 'body').length, 64);
});

test('VERI*FACTU hash chain determinism', () => {
  const h1 = computeVerifactuHash({
    nif: 'B12345678',
    invoiceNumber: 'INV-1',
    issueDate: '2026-12-07T10:00:00.000Z',
    totalAmount: 121,
    prevHash: '',
  });
  const h2 = computeVerifactuHash({
    nif: 'B12345678',
    invoiceNumber: 'INV-1',
    issueDate: '2026-12-07T10:00:00.000Z',
    totalAmount: 121,
    prevHash: '',
  });
  assert.equal(h1, h2);
  assert.equal(h1.length, 64);
});
