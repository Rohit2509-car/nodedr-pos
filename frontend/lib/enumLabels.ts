export const ORDER_STATUS_LABELS: Record<string, string> = {
  NEW: 'New',
  PACKING: 'Packing',
  READY: 'Ready for Pickup',
  COLLECTED: 'Collected',
  CANCELLED: 'Cancelled',
};

export const PO_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  SENT: 'Sent to Supplier',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled',
};

export const INVOICE_STATUS_LABELS: Record<string, string> = {
  PAID: 'Paid',
  PARTIAL: 'Partial',
  DUE: 'Unpaid Due',
  REFUNDED: 'Refunded',
};
