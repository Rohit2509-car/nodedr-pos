const crypto = require('crypto');

// In-memory terminal charge sessions (Stripe Terminal / Square Terminal / Local Sandbox)
const terminalCharges = new Map();

function createTerminalCharge({ amount, currency = 'INR', provider = 'none', config = {} }) {
  const id = `term_${crypto.randomBytes(8).toString('hex')}`;
  const session = {
    id,
    amount: Number(amount),
    currency,
    provider,
    status: 'PENDING', // PENDING | PAID | CANCELLED | FAILED
    createdAt: Date.now(),
    paidAt: null,
    reference: id.toUpperCase(),
  };

  // Auto-complete simulated terminal charge after 2.5s when configured in sandbox/none mode
  if (provider === 'none' || config.simulate !== false) {
    setTimeout(() => {
      const current = terminalCharges.get(id);
      if (current && current.status === 'PENDING') {
        current.status = 'PAID';
        current.paidAt = Date.now();
      }
    }, 2500).unref?.();
  }

  terminalCharges.set(id, session);
  return session;
}

function getTerminalCharge(id) {
  return terminalCharges.get(id) || null;
}

function cancelTerminalCharge(id) {
  const session = terminalCharges.get(id);
  if (!session) return null;
  if (session.status === 'PENDING') {
    session.status = 'CANCELLED';
  }
  return session;
}

function verifyTerminalPaid(id) {
  const session = terminalCharges.get(id);
  if (!session) {
    const err = new Error(`Terminal payment ${id} not found`);
    err.status = 400;
    throw err;
  }
  if (session.status !== 'PAID') {
    const err = new Error(`Terminal payment ${id} is ${session.status}, expected PAID`);
    err.status = 400;
    throw err;
  }
  return session;
}

module.exports = {
  createTerminalCharge,
  getTerminalCharge,
  cancelTerminalCharge,
  verifyTerminalPaid,
};
