export interface QuoteLineInput {
  quantity: number;
  unitPrice: number;
  taxRate: number;
  discountType?: 'NONE' | 'PERCENT' | 'AMOUNT';
  discountValue?: number;
}

export interface QuoteShopConfig {
  taxMode?: string;
  taxInclusive?: boolean;
  loyaltyEnabled?: boolean;
  loyaltyRedeemValue?: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function lineDisc(gross: number, type: string = 'NONE', val = 0): number {
  const v = Math.max(0, Number(val) || 0);
  if (type === 'PERCENT') return round2((gross * Math.min(100, v)) / 100);
  if (type === 'AMOUNT') return round2(Math.min(gross, v));
  return 0;
}

export function quoteSale(params: {
  lines: QuoteLineInput[];
  shop?: QuoteShopConfig | null;
  discountType?: 'NONE' | 'PERCENT' | 'AMOUNT';
  discountValue?: number;
  loyaltyPointsUsed?: number;
}) {
  const { lines, shop, discountType = 'NONE', discountValue = 0, loyaltyPointsUsed = 0 } = params;
  const taxInclusive = shop?.taxInclusive !== false;
  const taxEnabled = (shop?.taxMode || 'GST') !== 'NONE';

  let subtotal = 0;
  let lineDiscountTotal = 0;
  const computed = lines.map((l) => {
    const gross = round2(l.quantity * l.unitPrice);
    const d = lineDisc(gross, l.discountType, l.discountValue);
    const net = round2(Math.max(0, gross - d));
    subtotal = round2(subtotal + net);
    lineDiscountTotal = round2(lineDiscountTotal + d);
    return { ...l, net, taxRate: taxEnabled ? Math.max(0, l.taxRate || 0) : 0 };
  });

  const discountAmount = lineDisc(subtotal, discountType, discountValue);
  const redeemVal = Math.max(0, Number(shop?.loyaltyRedeemValue ?? 1));
  const maxLoyaltyAmt = Math.max(0, round2(subtotal - discountAmount));
  const reqLoyaltyAmt = shop?.loyaltyEnabled ? round2(Math.max(0, loyaltyPointsUsed) * redeemVal) : 0;
  const loyaltyDiscount = round2(Math.min(maxLoyaltyAmt, reqLoyaltyAmt));
  const totalReduction = round2(discountAmount + loyaltyDiscount);
  const netAfterDisc = round2(Math.max(0, subtotal - totalReduction));

  let taxAmount = 0;
  let finalTotal = 0;
  for (const l of computed) {
    const share = subtotal > 0 ? l.net / subtotal : 0;
    const postDisc = round2(Math.max(0, l.net - round2(totalReduction * share)));
    let lineTax = 0;
    let lineTotal = postDisc;
    if (l.taxRate > 0) {
      if (taxInclusive) {
        lineTax = round2((postDisc * l.taxRate) / (100 + l.taxRate));
      } else {
        lineTax = round2((postDisc * l.taxRate) / 100);
        lineTotal = round2(postDisc + lineTax);
      }
    }
    taxAmount = round2(taxAmount + lineTax);
    finalTotal = round2(finalTotal + lineTotal);
  }

  return {
    subtotal,
    discountAmount: round2(discountAmount + lineDiscountTotal),
    loyaltyDiscount,
    taxAmount,
    total: taxInclusive ? netAfterDisc : finalTotal,
  };
}

export function settleBill(params: {
  saleTotal: number;
  returnTotal?: number;
  creditAvailable?: number;
  useCredit?: boolean;
  dueCleared?: number;
  paidAmount?: number;
}) {
  const afterReturns = round2(params.saleTotal - (params.returnTotal || 0));
  const netBeforeCredit = round2(afterReturns + Math.max(0, params.dueCleared || 0));
  const creditUsed =
    params.useCredit && netBeforeCredit > 0 && (params.creditAvailable || 0) > 0
      ? round2(Math.min(netBeforeCredit, params.creditAvailable || 0))
      : 0;
  const netPayable = round2(netBeforeCredit - creditUsed);
  const paid = round2(Math.max(0, params.paidAmount ?? Math.max(0, netPayable)));
  const dueAmount = netPayable > paid ? round2(netPayable - paid) : 0;
  const changeAmount = paid > netPayable ? round2(paid - Math.max(0, netPayable)) : 0;

  return {
    creditUsed,
    netPayable,
    paidAmount: paid,
    dueAmount,
    changeAmount,
  };
}
