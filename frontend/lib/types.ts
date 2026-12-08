export type UserRole = 'admin' | 'cashier' | 'franchisor';

export interface UserPermissions {
  orders?: boolean;
  purchasing?: boolean;
  reports?: boolean;
  discounts?: boolean;
  returns?: boolean;
  settings?: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  permissions: UserPermissions;
  maxDiscountPercent: number;
  active: boolean;
  createdAt?: string;
}

export interface ShopSettings {
  id: number;
  shopName: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  gstin: string;
  taxId: string;
  taxMode: 'GST' | 'VAT' | 'NONE';
  taxInclusive: boolean;
  currency: string;
  currencySymbol: string;
  displayCurrency: string;
  fxRates: Record<string, number>;
  fxUpdatedAt?: string | null;
  loyaltyEnabled: boolean;
  loyaltyEarnPerAmount: number;
  loyaltyPointsPerUnit: number;
  loyaltyRedeemValue: number;
  serialTracking: boolean;
  lowStockDefault: number;
  paymentSound: boolean;
  upiId: string;
  upiName: string;
  receiptHeader: string;
  receiptFooter: string;
  receiptWidthMm: number;
  usbPrinterVendorId: string;
  usbPrinterProductId: string;
  signaturePath: string;
  terminalProvider: string;
  terminalConfig: Record<string, unknown>;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpFrom: string;
  reportEmailTo: string;
  reportSchedule: string;
  hasSmtpPass?: boolean;
  syncRole: 'standalone' | 'hub' | 'branch';
  branchCode: string;
  branchName: string;
  hubUrl: string;
  hasHubToken?: boolean;
  lastSyncAt?: string | null;
  verifactuEnabled: boolean;
  verifactuEnv: 'sandbox' | 'production';
  verifactuNif: string;
  verifactuSoftwareName: string;
  verifactuSoftwareId: string;
  verifactuVersion: string;
  verifactuEndpoint: string;
  onboarded: boolean;
}

export interface Product {
  id: string;
  name: string;
  barcode: string;
  sku?: string | null;
  category: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  taxRate: number;
  discountType: 'NONE' | 'PERCENT' | 'AMOUNT';
  discountValue: number;
  stock: number;
  reorderPoint: number;
  trackSerial: boolean;
  warrantyMonths: number;
  hsnCode: string;
  imagePath: string;
  active: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  loyaltyPoints: number;
  totalSpent: number;
  totalDue: number;
  creditBalance: number;
  cardUid?: string | null;
  portalToken: string;
  notes: string;
}

export interface InvoiceItem {
  id: string;
  invoiceId: string;
  productId: string;
  name: string;
  barcode: string;
  sku?: string | null;
  unit: string;
  quantity: number;
  purchasePrice: number;
  unitPrice: number;
  discountType: string;
  discountValue: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
  hsnCode: string;
  serials: string;
  returnItems?: Array<{ quantity: number }>;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerId?: string | null;
  customer?: Customer | null;
  user?: { id: string; name: string } | null;
  subtotal: number;
  discountType: string;
  discountValue: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  returnNetAmount: number;
  loyaltyUsed: number;
  loyaltyDiscount: number;
  loyaltyEarned: number;
  creditUsed: number;
  dueCleared: number;
  netPayable: number;
  paidAmount: number;
  dueAmount: number;
  changeAmount: number;
  paymentMethod: string;
  status: string;
  currency: string;
  publicToken: string;
  notes: string;
  createdAt: string;
  items: InvoiceItem[];
}
