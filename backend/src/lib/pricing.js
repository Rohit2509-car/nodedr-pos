function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function computeLineDiscount(grossLine, discountType = 'NONE', discountValue = 0) {
  const val = Math.max(0, Number(discountValue) || 0);
  if (discountType === 'PERCENT') {
    const pct = Math.min(100, val);
    return round2((grossLine * pct) / 100);
  }
  if (discountType === 'AMOUNT') {
    return round2(Math.min(grossLine, val));
  }
  return 0;
}

/**
 * Computes authoritative line items, discounts, taxes, and invoice total.
 * Supports taxInclusive (default GST retail) and taxExclusive modes.
 */
function computeSale({
  lines,
  shop,
  discountType = 'NONE',
  discountValue = 0,
  loyaltyPointsUsed = 0,
}) {
  const taxInclusive = shop?.taxInclusive !== false;
  const taxEnabled = (shop?.taxMode || 'GST') !== 'NONE';

  let rawSubtotal = 0;
  let lineDiscountTotal = 0;
  const computedLines = lines.map((line) => {
    const qty = Number(line.quantity);
    const unitPrice = Number(line.unitPrice);
    const gross = round2(qty * unitPrice);
    const lDisc = computeLineDiscount(gross, line.discountType, line.discountValue);
    const afterLineDisc = round2(Math.max(0, gross - lDisc));
    rawSubtotal = round2(rawSubtotal + afterLineDisc);
    lineDiscountTotal = round2(lineDiscountTotal + lDisc);
    return {
      ...line,
      quantity: qty,
      unitPrice,
      gross,
      discountAmount: lDisc,
      netBeforeInvoiceDisc: afterLineDisc,
      taxRate: taxEnabled ? Math.max(0, Number(line.taxRate) || 0) : 0,
    };
  });

  // Invoice-level discount
  const invDiscAmount = computeLineDiscount(rawSubtotal, discountType, discountValue);

  // Loyalty redemption
  const loyaltyRedeemValue = Math.max(0, Number(shop?.loyaltyRedeemValue ?? 1));
  const maxLoyaltyAmt = Math.max(0, round2(rawSubtotal - invDiscAmount));
  const requestedLoyaltyAmt = shop?.loyaltyEnabled
    ? round2(Math.max(0, Number(loyaltyPointsUsed) || 0) * loyaltyRedeemValue)
    : 0;
  const loyaltyDiscount = round2(Math.min(maxLoyaltyAmt, requestedLoyaltyAmt));
  const effectiveLoyaltyPointsUsed =
    loyaltyRedeemValue > 0 ? round2(loyaltyDiscount / loyaltyRedeemValue) : 0;

  const totalBillReduction = round2(invDiscAmount + loyaltyDiscount);
  const netAfterDiscounts = round2(Math.max(0, rawSubtotal - totalBillReduction));

  // Distribute invoice-level discount + loyalty proportionally to compute exact line taxes
  let totalTax = 0;
  let finalTotal = 0;
  const finalizedLines = computedLines.map((line) => {
    const share = rawSubtotal > 0 ? line.netBeforeInvoiceDisc / rawSubtotal : 0;
    const allocatedReduction = round2(totalBillReduction * share);
    const linePostDisc = round2(Math.max(0, line.netBeforeInvoiceDisc - allocatedReduction));

    let taxAmount = 0;
    let lineTotal = linePostDisc;
    if (line.taxRate > 0) {
      if (taxInclusive) {
        taxAmount = round2((linePostDisc * line.taxRate) / (100 + line.taxRate));
        lineTotal = linePostDisc;
      } else {
        taxAmount = round2((linePostDisc * line.taxRate) / 100);
        lineTotal = round2(linePostDisc + taxAmount);
      }
    }

    totalTax = round2(totalTax + taxAmount);
    finalTotal = round2(finalTotal + lineTotal);

    return {
      ...line,
      taxAmount,
      lineTotal,
    };
  });

  const effectiveDiscountPercent =
    rawSubtotal > 0 ? round2(((invDiscAmount + lineDiscountTotal) / (rawSubtotal + lineDiscountTotal)) * 100) : 0;

  return {
    lines: finalizedLines,
    subtotal: rawSubtotal,
    lineDiscountTotal,
    discountAmount: invDiscAmount,
    loyaltyDiscount,
    loyaltyUsed: effectiveLoyaltyPointsUsed,
    taxAmount: totalTax,
    total: taxInclusive ? netAfterDiscounts : finalTotal,
    effectiveDiscountPercent,
  };
}

/**
 * Nets return total against sale total, applies customer credit and due clearing.
 */
function netOfSale({ saleTotal, returnTotal = 0, creditAvailable = 0, useCredit = false, dueCleared = 0 }) {
  const afterReturns = round2(saleTotal - returnTotal);
  const netBeforeCredit = round2(afterReturns + Math.max(0, Number(dueCleared) || 0));

  let creditUsed = 0;
  if (useCredit && netBeforeCredit > 0 && creditAvailable > 0) {
    creditUsed = round2(Math.min(netBeforeCredit, creditAvailable));
  }

  const netPayable = round2(netBeforeCredit - creditUsed);
  return {
    afterReturns,
    creditUsed,
    netPayable,
  };
}

/**
 * Allocates cash/UPI/card tender against netPayable.
 */
function allocateTender({ netPayable, paidAmount, hasCustomer = false }) {
  const paid = round2(Math.max(0, Number(paidAmount) || 0));

  if (netPayable <= 0) {
    // Net refund or zero payable
    const refundDue = round2(Math.abs(netPayable));
    return {
      paidAmount: 0,
      dueAmount: 0,
      changeAmount: refundDue,
      status: netPayable < 0 ? 'REFUNDED' : 'PAID',
    };
  }

  if (paid >= netPayable) {
    return {
      paidAmount: paid,
      dueAmount: 0,
      changeAmount: round2(paid - netPayable),
      status: 'PAID',
    };
  }

  const dueAmount = round2(netPayable - paid);
  if (!hasCustomer && dueAmount > 0.01) {
    const err = new Error('Partial or due payment requires a customer with phone number');
    err.status = 400;
    throw err;
  }

  return {
    paidAmount: paid,
    dueAmount,
    changeAmount: 0,
    status: paid > 0 ? 'PARTIAL' : 'DUE',
  };
}

module.exports = {
  round2,
  computeSale,
  netOfSale,
  allocateTender,
};
