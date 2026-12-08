'use client';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  CreditCard,
  Minus,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Trash2,
  UserCheck,
  Wallet,
  Banknote,
  QrCode,
  Hash,
  PackagePlus,
  Sparkles,
  X,
} from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { isWeighedUnit, UQC_UNITS } from '@/lib/masters';
import { quoteSale, settleBill } from '@/lib/quote';
import { playPaymentChime } from '@/lib/paymentSound';
import { pushDisplayState } from '@/lib/display';
import { readScaleWeight } from '@/lib/scale';
import { resolveScannedCode } from '@/lib/scanResolve';
import { useAuth } from '@/hooks/useAuth';
import { useProductMutations, useProducts } from '@/hooks/useProducts';
import { useCustomers } from '@/hooks/useCustomers';
import { useShopSettings } from '@/hooks/useShopSettings';
import { useBarcodeScanner } from '@/hooks/useBarcodeScanner';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ToastProvider';
import { CameraScannerModal } from '@/components/pos/CameraScannerModal';
import { SerialPrompt } from '@/components/pos/SerialPrompt';
import { ReturnPanel, type NetReturnItem } from '@/components/pos/ReturnPanel';
import { UpiQr } from '@/components/pos/UpiQr';
import { TerminalCharge } from '@/components/pos/TerminalCharge';
import { CustomerDisplayLink } from '@/components/pos/CustomerDisplayLink';
import { ReceiptActions } from '@/components/pos/ReceiptActions';
import { ShareActions } from '@/components/pos/ShareActions';
import { ShiftModal } from '@/components/pos/ShiftModal';
import type { Customer, Invoice, Product } from '@/lib/types';

interface CartLine {
  product: Product;
  quantity: number;
  serials: string[];
}

const STARTER_PRODUCTS = [
  { name: 'Organic Green Tea 100g', barcode: '8901001001', sku: 'TEA-100', category: 'Beverages', unit: 'PCS', purchasePrice: 120, sellingPrice: 199, taxRate: 5, stock: 40, reorderPoint: 10 },
  { name: 'Cold-Pressed Groundnut Oil 1L', barcode: '8901001002', sku: 'OIL-1L', category: 'Grocery', unit: 'LTR', purchasePrice: 260, sellingPrice: 340, taxRate: 5, stock: 25, reorderPoint: 5 },
  { name: 'Himalayan Pink Salt 500g', barcode: '8901001003', sku: 'SLT-500', category: 'Grocery', unit: 'KGS', purchasePrice: 40, sellingPrice: 65, taxRate: 0, stock: 50, reorderPoint: 10 },
  { name: 'Arabica Filter Coffee 250g', barcode: '8901001004', sku: 'COF-250', category: 'Beverages', unit: 'PCS', purchasePrice: 210, sellingPrice: 320, taxRate: 12, stock: 30, reorderPoint: 8 },
  { name: 'Artisan Dark Chocolate 80g', barcode: '8901001005', sku: 'CHO-080', category: 'Snacks', unit: 'PCS', purchasePrice: 95, sellingPrice: 150, taxRate: 18, stock: 35, reorderPoint: 8 },
];

export default function PosPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const settingsQuery = useShopSettings();
  const shop = settingsQuery.data?.settings;
  const sym = shop?.currencySymbol || '₹';

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 180);
  const productsQuery = useProducts(debouncedSearch);
  const productMutations = useProductMutations();
  const products = productsQuery.data?.products || [];

  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [showCustomerMatches, setShowCustomerMatches] = useState(false);

  const customerSearchTerm = useDebouncedValue(customerPhone.trim() || customerName.trim(), 200);
  const customersQuery = useCustomers(customerSearchTerm);
  const customerMatches = useMemo(() => {
    if (!customerSearchTerm || customer) return [];
    return (customersQuery.data?.customers || []).slice(0, 5);
  }, [customerSearchTerm, customer, customersQuery.data]);

  const [discountType, setDiscountType] = useState<'NONE' | 'PERCENT' | 'AMOUNT'>('NONE');
  const [discountValue, setDiscountValue] = useState(0);
  const [loyaltyUsed, setLoyaltyUsed] = useState(0);
  const [useCredit, setUseCredit] = useState(false);
  const [duePaid, setDuePaid] = useState(0);

  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD'>('CASH');
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [terminalPaymentId, setTerminalPaymentId] = useState<string | null>(null);
  const [upiQrUrl, setUpiQrUrl] = useState('');

  const [netReturns, setNetReturns] = useState<NetReturnItem[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [seedingSamples, setSeedingSamples] = useState(false);
  const [serialTarget, setSerialTarget] = useState<CartLine | null>(null);
  const [completedInvoice, setCompletedInvoice] = useState<Invoice | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [quickForm, setQuickForm] = useState({
    name: '',
    barcode: '',
    sellingPrice: 100,
    purchasePrice: 60,
    taxRate: 5,
    stock: 20,
    unit: 'PCS',
  });

  const addToCart = useCallback(
    (product: Product) => {
      if (product.stock <= 0) {
        toast(`${product.name} is out of stock`, 'error');
        return;
      }
      setCart((prev) => {
        const existing = prev.find((c) => c.product.id === product.id);
        if (existing) {
          if (existing.quantity + 1 > product.stock) {
            toast(`Only ${product.stock} in stock for ${product.name}`, 'error');
            return prev;
          }
          return prev.map((c) =>
            c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c
          );
        }
        return [...prev, { product, quantity: 1, serials: [] }];
      });
    },
    [toast]
  );

  const handleCodeScanned = useCallback(
    async (code: string) => {
      try {
        const res = await resolveScannedCode(code);
        if (res.kind === 'product') {
          addToCart(res.product);
          toast(`Added ${res.product.name}`, 'success');
        } else if (res.kind === 'customer') {
          setCustomer(res.customer);
          setCustomerPhone(res.customer.phone);
          setCustomerName(res.customer.name);
          toast(`Customer card matched: ${res.customer.name}`, 'success');
        } else if (res.kind === 'serial') {
          toast(`Serial ${res.serialUnit.serial} belongs to ${res.serialUnit.product.name}`, 'info');
        }
      } catch {
        toast(`No match for code: ${code}`, 'error');
      }
    },
    [addToCart, toast]
  );

  useBarcodeScanner(
    handleCodeScanned,
    !cameraOpen && !serialTarget && !returnOpen && !shiftOpen && !quickAddOpen
  );

  const lookupOrCreateCustomer = async () => {
    const phone = customerPhone.trim();
    const name = customerName.trim();
    if (!phone) {
      toast('Enter a customer phone number first', 'error');
      return;
    }
    try {
      const res = await api<{ customer: Customer }>(`/customers/phone/${encodeURIComponent(phone)}`);
      setCustomer(res.customer);
      setCustomerName(res.customer.name);
      setShowCustomerMatches(false);
      toast(`Loaded customer: ${res.customer.name}`, 'success');
    } catch {
      if (!name) {
        toast('Customer not found — enter a name and click again to save', 'info');
        return;
      }
      try {
        const created = await api<{ customer: Customer }>('/customers', {
          method: 'POST',
          body: { name, phone },
        });
        setCustomer(created.customer);
        setShowCustomerMatches(false);
        qc.invalidateQueries({ queryKey: ['customers'] });
        toast(`Saved new customer: ${created.customer.name}`, 'success');
      } catch (err) {
        toast(describeApiError(err), 'error');
      }
    }
  };

  const clearCustomer = () => {
    setCustomer(null);
    setCustomerPhone('');
    setCustomerName('');
    setLoyaltyUsed(0);
    setUseCredit(false);
    setDuePaid(0);
    setShowCustomerMatches(false);
  };

  const clearCart = () => {
    setCart([]);
    setNetReturns([]);
    setDiscountType('NONE');
    setDiscountValue(0);
    setLoyaltyUsed(0);
    setUseCredit(false);
    setDuePaid(0);
    setPaidAmount('');
    setTerminalPaymentId(null);
  };

  const loadSampleProducts = async () => {
    setSeedingSamples(true);
    try {
      let createdCount = 0;
      for (const item of STARTER_PRODUCTS) {
        try {
          await productMutations.create.mutateAsync(item);
          createdCount++;
        } catch {
          // ignore if barcode already exists
        }
      }
      await productsQuery.refetch();
      toast(`Loaded ${createdCount} starter product(s)`, 'success');
    } finally {
      setSeedingSamples(false);
    }
  };

  const handleQuickAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await productMutations.create.mutateAsync(quickForm);
      addToCart(res.product);
      setQuickAddOpen(false);
      toast(`Added ${res.product.name} to catalog & cart`, 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const saleQuote = useMemo(() => {
    return quoteSale({
      lines: cart.map((c) => ({
        quantity: c.quantity,
        unitPrice: c.product.sellingPrice,
        taxRate: c.product.taxRate,
        discountType: c.product.discountType,
        discountValue: c.product.discountValue,
      })),
      shop,
      discountType,
      discountValue,
      loyaltyPointsUsed: loyaltyUsed,
    });
  }, [cart, shop, discountType, discountValue, loyaltyUsed]);

  const returnTotal = useMemo(
    () => netReturns.reduce((s, r) => s + r.refundAmount, 0),
    [netReturns]
  );

  const settlement = useMemo(() => {
    if (cart.length === 0 && returnTotal === 0) {
      return {
        creditUsed: 0,
        netPayable: 0,
        paidAmount: 0,
        dueAmount: 0,
        changeAmount: 0,
      };
    }
    return settleBill({
      saleTotal: saleQuote.total,
      returnTotal,
      creditAvailable: customer?.creditBalance || 0,
      useCredit,
      dueCleared: duePaid,
      paidAmount: paidAmount === '' ? undefined : Number(paidAmount),
    });
  }, [cart.length, saleQuote.total, returnTotal, customer?.creditBalance, useCredit, duePaid, paidAmount]);

  // Sync live customer display
  useEffect(() => {
    const t = setTimeout(() => {
      pushDisplayState({
        items: cart.map((c) => ({
          name: c.product.name,
          quantity: c.quantity,
          unitPrice: c.product.sellingPrice,
          lineTotal: Math.round(c.quantity * c.product.sellingPrice * 100) / 100,
        })),
        subtotal: saleQuote.subtotal,
        discount: saleQuote.discountAmount + saleQuote.loyaltyDiscount,
        tax: saleQuote.taxAmount,
        total: Math.max(0, settlement.netPayable),
        customerName: customer?.name || customerName,
        upiQrDataUrl: paymentMethod === 'UPI' ? upiQrUrl : '',
        status: cart.length > 0 ? 'ACTIVE' : 'IDLE',
      });
    }, 250);
    return () => clearTimeout(t);
  }, [cart, saleQuote, settlement.netPayable, customer, customerName, paymentMethod, upiQrUrl]);

  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast('Cart is empty — tap or add a product first', 'info');
      searchInputRef.current?.focus();
      return;
    }
    if (shop?.serialTracking) {
      const missing = cart.find(
        (c) => c.product.trackSerial && c.serials.length !== Math.round(c.quantity)
      );
      if (missing) {
        setSerialTarget(missing);
        toast(`Enter serial numbers for ${missing.product.name}`, 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await api<{ invoice: Invoice }>('/invoices', {
        method: 'POST',
        body: {
          items: cart.map((c) => ({
            productId: c.product.id,
            quantity: c.quantity,
            serials: c.serials,
          })),
          customerId: customer?.id,
          customerPhone: customerPhone.trim() || undefined,
          customerName: customerName.trim() || undefined,
          discountType,
          discountValue,
          loyaltyPointsUsed: loyaltyUsed,
          useCredit,
          duePaid,
          returnItems: netReturns.map((r) => ({
            invoiceItemId: r.invoiceItemId,
            quantity: r.quantity,
          })),
          paymentMethod,
          paidAmount: paidAmount === '' ? Math.max(0, settlement.netPayable) : Number(paidAmount),
          terminalPaymentId: paymentMethod === 'CARD' ? terminalPaymentId : undefined,
        },
      });

      if (shop?.paymentSound !== false) playPaymentChime();
      setCompletedInvoice(res.invoice);
      clearCart();
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      toast(`Completed ${res.invoice.invoiceNumber}`, 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">POS / Checkout</h1>
          <p className="text-xs text-foreground-muted">
            Cashier: {user?.name} • USB & camera scanner ready
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setShiftOpen(true)}>
            <Wallet className="h-3.5 w-3.5" />
            Shift / Drawer
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => setReturnOpen(true)}>
            <RotateCcw className="h-3.5 w-3.5" />
            Net Return
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => setCameraOpen(true)}>
            <Camera className="h-3.5 w-3.5" />
            Camera Scan
          </Button>
          <CustomerDisplayLink />
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left: Product Picker */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground-muted" />
              <input
                ref={searchInputRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products by name, barcode, or SKU..."
                className="w-full rounded-xl border border-border bg-surface pl-10 pr-4 py-2.5 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setQuickForm({
                  name: search.trim(),
                  barcode: String(Date.now()).slice(-10),
                  sellingPrice: 100,
                  purchasePrice: 60,
                  taxRate: 5,
                  stock: 20,
                  unit: 'PCS',
                });
                setQuickAddOpen(true);
              }}
            >
              <PackagePlus className="h-4 w-4" />
              Quick Add
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[68vh] overflow-y-auto pr-1">
            {products.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addToCart(p)}
                className="card-surface p-3.5 text-left transition-all hover:border-brand/50 hover:shadow-md flex flex-col justify-between gap-2"
              >
                <div>
                  <p className="font-semibold text-sm line-clamp-2">{p.name}</p>
                  <p className="font-mono text-[11px] text-foreground-muted mt-0.5">{p.barcode}</p>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-bold text-sm tabular text-brand">
                    {formatMoney(p.sellingPrice, sym)}
                  </span>
                  <Badge tone={p.stock <= p.reorderPoint ? 'warning' : 'neutral'}>
                    {p.stock} {p.unit}
                  </Badge>
                </div>
              </button>
            ))}

            {products.length === 0 && (
              <Card className="col-span-full py-10 px-6 text-center space-y-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    {debouncedSearch
                      ? `No products match "${debouncedSearch}"`
                      : 'Your product catalog is empty'}
                  </p>
                  <p className="text-xs text-foreground-muted">
                    Add products directly here, open Inventory, or load 5 sample items to test checkout right away.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {debouncedSearch && (
                    <Button type="button" variant="secondary" size="sm" onClick={() => setSearch('')}>
                      Clear Search
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setQuickForm({
                        name: debouncedSearch,
                        barcode: String(Date.now()).slice(-10),
                        sellingPrice: 100,
                        purchasePrice: 60,
                        taxRate: 5,
                        stock: 20,
                        unit: 'PCS',
                      });
                      setQuickAddOpen(true);
                    }}
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    Quick Add Product
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={seedingSamples}
                    onClick={loadSampleProducts}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {seedingSamples ? 'Loading...' : 'Load Sample Items'}
                  </Button>
                  <Link href="/inventory">
                    <Button type="button" variant="ghost" size="sm">
                      Open Inventory
                    </Button>
                  </Link>
                </div>
              </Card>
            )}
          </div>
        </div>

        {/* Right: Cart & Settlement */}
        <Card className="lg:col-span-5 space-y-4">
          {/* Customer Bar */}
          <div className="relative space-y-1">
            <div className="grid grid-cols-5 gap-2">
              <div className="col-span-3">
                <Input
                  placeholder="Customer phone / NFC"
                  value={customerPhone}
                  onFocus={() => setShowCustomerMatches(true)}
                  onChange={(e) => {
                    setCustomer(null);
                    setCustomerPhone(e.target.value);
                    setShowCustomerMatches(true);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && lookupOrCreateCustomer()}
                />
              </div>
              <div className="col-span-2 flex gap-1.5">
                <Input
                  placeholder="Name"
                  value={customerName}
                  onFocus={() => setShowCustomerMatches(true)}
                  onChange={(e) => {
                    setCustomer(null);
                    setCustomerName(e.target.value);
                    setShowCustomerMatches(true);
                  }}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={lookupOrCreateCustomer}
                  title="Lookup or save customer"
                >
                  <UserCheck className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {showCustomerMatches && customerMatches.length > 0 && (
              <div className="absolute left-0 right-0 z-20 rounded-xl border border-border bg-surface-elevated p-1 shadow-[var(--shadow-float)]">
                {customerMatches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setCustomer(m);
                      setCustomerPhone(m.phone);
                      setCustomerName(m.name);
                      setShowCustomerMatches(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-muted"
                  >
                    <span className="font-semibold">{m.name}</span>
                    <span className="font-mono text-foreground-muted">{m.phone}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {customer && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-soft px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-brand">{customer.name}</span>
                <button
                  type="button"
                  onClick={clearCustomer}
                  className="rounded p-0.5 text-foreground-muted hover:text-foreground"
                  title="Clear customer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex gap-3 text-foreground-muted">
                <span>Pts: <strong className="text-foreground tabular">{customer.loyaltyPoints}</strong></span>
                <span>Credit: <strong className="text-foreground tabular">{formatMoney(customer.creditBalance, sym)}</strong></span>
                {customer.totalDue > 0 && (
                  <span className="text-warning">Due: <strong className="tabular">{formatMoney(customer.totalDue, sym)}</strong></span>
                )}
              </div>
            </div>
          )}

          {/* Cart Header + Items */}
          <div className="space-y-1">
            {cart.length > 0 && (
              <div className="flex items-center justify-between text-xs text-foreground-muted pb-1">
                <span>{cart.length} item line(s)</span>
                <button type="button" onClick={clearCart} className="text-danger hover:underline font-medium">
                  Clear Cart
                </button>
              </div>
            )}
            <div className="divide-y divide-border-subtle max-h-60 overflow-y-auto">
              {cart.length === 0 ? (
                <p className="py-8 text-center text-sm text-foreground-muted">
                  Cart is empty. Scan or tap products on the left to begin.
                </p>
              ) : (
                cart.map((line) => (
                  <div key={line.product.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{line.product.name}</p>
                      <div className="flex items-center gap-2 text-xs text-foreground-muted">
                        <span className="tabular">{formatMoney(line.product.sellingPrice, sym)} / {line.product.unit}</span>
                        {shop?.serialTracking && line.product.trackSerial && (
                          <button
                            type="button"
                            onClick={() => setSerialTarget(line)}
                            className="inline-flex items-center gap-1 text-brand underline"
                          >
                            <Hash className="h-3 w-3" />
                            Serials ({line.serials.length}/{Math.round(line.quantity)})
                          </button>
                        )}
                        {isWeighedUnit(line.product.unit) && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const w = await readScaleWeight();
                                if (w) {
                                  setCart((prev) =>
                                    prev.map((c) =>
                                      c.product.id === line.product.id ? { ...c, quantity: w } : c
                                    )
                                  );
                                }
                              } catch (err) {
                                toast(describeApiError(err), 'error');
                              }
                            }}
                            className="inline-flex items-center gap-1 text-brand underline"
                          >
                            <Scale className="h-3 w-3" /> Read Scale
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev
                              .map((c) =>
                                c.product.id === line.product.id
                                  ? { ...c, quantity: Math.round((c.quantity - 1) * 100) / 100 }
                                  : c
                              )
                              .filter((c) => c.quantity > 0)
                          )
                        }
                        className="rounded-md bg-surface-muted p-1 hover:bg-brand-soft"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        step={isWeighedUnit(line.product.unit) ? '0.01' : '1'}
                        min="0.01"
                        max={line.product.stock}
                        value={line.quantity}
                        onChange={(e) => {
                          const val = Math.min(line.product.stock, Math.max(0.01, Number(e.target.value) || 0.01));
                          setCart((prev) =>
                            prev.map((c) => (c.product.id === line.product.id ? { ...c, quantity: val } : c))
                          );
                        }}
                        className="w-14 rounded-md border border-border bg-surface px-1.5 py-0.5 text-center text-xs font-semibold tabular"
                      />
                      <button
                        type="button"
                        onClick={() => addToCart(line.product)}
                        className="rounded-md bg-surface-muted p-1 hover:bg-brand-soft"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((c) => c.product.id !== line.product.id))}
                        className="rounded-md p-1 text-foreground-muted hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {netReturns.length > 0 && (
            <div className="rounded-xl bg-warning-soft px-3 py-2 text-xs flex items-center justify-between">
              <span>Netting {netReturns.length} return item(s)</span>
              <span className="font-bold tabular">-{formatMoney(returnTotal, sym)}</span>
            </div>
          )}

          {/* Discounts & Adjustments */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border-subtle">
            <select
              value={discountType}
              onChange={(e) => {
                const next = e.target.value as 'NONE' | 'PERCENT' | 'AMOUNT';
                setDiscountType(next);
                if (next === 'NONE') setDiscountValue(0);
              }}
              className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs"
            >
              <option value="NONE">No Discount</option>
              <option value="PERCENT">Discount %</option>
              <option value="AMOUNT">Discount {sym}</option>
            </select>
            <Input
              type="number"
              min={0}
              max={discountType === 'PERCENT' ? 100 : undefined}
              disabled={discountType === 'NONE'}
              value={discountValue}
              onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
              placeholder="Value"
            />
            {customer && customer.loyaltyPoints > 0 ? (
              <Input
                type="number"
                min={0}
                max={customer.loyaltyPoints}
                value={loyaltyUsed}
                onChange={(e) => setLoyaltyUsed(Math.min(customer.loyaltyPoints, Number(e.target.value) || 0))}
                placeholder={`Pts (${customer.loyaltyPoints})`}
              />
            ) : (
              <div />
            )}
          </div>

          {customer && (customer.creditBalance > 0 || customer.totalDue > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              {customer.creditBalance > 0 && (
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCredit}
                    onChange={(e) => setUseCredit(e.target.checked)}
                  />
                  Use Credit ({formatMoney(customer.creditBalance, sym)})
                </label>
              )}
              {customer.totalDue > 0 && (
                <div className="flex items-center gap-1.5">
                  <span>Clear Due:</span>
                  <input
                    type="number"
                    min={0}
                    max={customer.totalDue}
                    value={duePaid}
                    onChange={(e) => setDuePaid(Math.min(customer.totalDue, Number(e.target.value) || 0))}
                    className="w-24 rounded-md border border-border bg-surface px-2 py-1 text-xs tabular"
                  />
                </div>
              )}
            </div>
          )}

          {/* Totals Summary */}
          <div className="rounded-xl bg-surface-muted p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-foreground-muted">Subtotal</span>
              <span className="tabular">{formatMoney(saleQuote.subtotal, sym)}</span>
            </div>
            {(saleQuote.discountAmount > 0 || saleQuote.loyaltyDiscount > 0) && (
              <div className="flex justify-between text-brand">
                <span>Discounts & Loyalty</span>
                <span className="tabular">
                  -{formatMoney(saleQuote.discountAmount + saleQuote.loyaltyDiscount, sym)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-foreground-muted">Tax (GST/VAT)</span>
              <span className="tabular">{formatMoney(saleQuote.taxAmount, sym)}</span>
            </div>
            <div className="flex justify-between text-base font-bold pt-1 border-t border-border-subtle">
              <span>Net Payable</span>
              <span className="tabular text-brand">{formatMoney(settlement.netPayable, sym)}</span>
            </div>
          </div>

          {/* Payment Method */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'CASH', label: 'Cash', icon: Banknote },
              { id: 'UPI', label: 'UPI QR', icon: QrCode },
              { id: 'CARD', label: 'Card', icon: CreditCard },
            ].map((pm) => {
              const Icon = pm.icon;
              const active = paymentMethod === pm.id;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setPaymentMethod(pm.id as 'CASH' | 'UPI' | 'CARD')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-brand bg-brand text-brand-foreground'
                      : 'border-border bg-surface text-foreground-muted hover:bg-surface-muted'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {pm.label}
                </button>
              );
            })}
          </div>

          {paymentMethod === 'UPI' && (
            settlement.netPayable > 0 ? (
              <UpiQr amount={settlement.netPayable} onQrReady={setUpiQrUrl} />
            ) : (
              <div className="rounded-xl border border-border bg-surface-muted p-3 text-center text-xs text-foreground-muted">
                Add items to cart to generate a dynamic UPI QR code.
              </div>
            )
          )}

          {paymentMethod === 'CARD' && (
            <TerminalCharge
              amount={Math.max(0, settlement.netPayable)}
              onPaid={(id) => {
                setTerminalPaymentId(id);
                toast('Card terminal payment approved', 'success');
              }}
            />
          )}

          <div className="grid grid-cols-2 gap-3 items-end">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-foreground-muted">Tendered Amount</label>
                {settlement.netPayable > 0 && (
                  <button
                    type="button"
                    onClick={() => setPaidAmount(String(settlement.netPayable))}
                    className="text-[11px] font-semibold text-brand hover:underline"
                  >
                    Exact
                  </button>
                )}
              </div>
              <input
                type="number"
                min={0}
                step="0.01"
                placeholder={String(Math.max(0, settlement.netPayable))}
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>
            <div className="rounded-xl bg-surface-muted px-3 py-2 text-xs space-y-0.5">
              {settlement.changeAmount > 0 ? (
                <div className="flex justify-between font-semibold text-success">
                  <span>Change Due</span>
                  <span className="tabular">{formatMoney(settlement.changeAmount, sym)}</span>
                </div>
              ) : (
                <div className="flex justify-between font-semibold text-warning">
                  <span>New Udhaar / Due</span>
                  <span className="tabular">{formatMoney(settlement.dueAmount, sym)}</span>
                </div>
              )}
            </div>
          </div>

          <Button
            type="button"
            size="lg"
            className={`w-full ${cart.length === 0 ? 'opacity-70' : ''}`}
            disabled={submitting}
            onClick={handleCheckout}
          >
            <Wallet className="h-4 w-4" />
            {submitting ? 'Processing...' : `Complete Sale • ${formatMoney(settlement.netPayable, sym)}`}
          </Button>
        </Card>
      </div>

      {/* Quick Add Product Modal */}
      <Modal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} title="Quick Add Product">
        <form onSubmit={handleQuickAddProduct} className="space-y-3">
          <Input
            label="Product Name"
            required
            value={quickForm.name}
            onChange={(e) => setQuickForm({ ...quickForm, name: e.target.value })}
            placeholder="e.g. Organic Green Tea"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Barcode"
              required
              value={quickForm.barcode}
              onChange={(e) => setQuickForm({ ...quickForm, barcode: e.target.value })}
            />
            <div className="space-y-1">
              <label className="block text-xs font-medium text-foreground-muted">Unit</label>
              <select
                value={quickForm.unit}
                onChange={(e) => setQuickForm({ ...quickForm, unit: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                {UQC_UNITS.map((u) => (
                  <option key={u.code} value={u.code}>{u.label}</option>
                ))}
              </select>
            </div>
            <Input
              label="Selling Price"
              type="number"
              step="0.01"
              required
              value={quickForm.sellingPrice}
              onChange={(e) => setQuickForm({ ...quickForm, sellingPrice: Number(e.target.value) || 0 })}
            />
            <Input
              label="Cost Price"
              type="number"
              step="0.01"
              value={quickForm.purchasePrice}
              onChange={(e) => setQuickForm({ ...quickForm, purchasePrice: Number(e.target.value) || 0 })}
            />
            <Input
              label="Tax Rate (%)"
              type="number"
              step="0.1"
              value={quickForm.taxRate}
              onChange={(e) => setQuickForm({ ...quickForm, taxRate: Number(e.target.value) || 0 })}
            />
            <Input
              label="Opening Stock"
              type="number"
              step="0.01"
              value={quickForm.stock}
              onChange={(e) => setQuickForm({ ...quickForm, stock: Number(e.target.value) || 0 })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setQuickAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save & Add to Cart</Button>
          </div>
        </form>
      </Modal>

      <CameraScannerModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onDetected={handleCodeScanned}
      />

      <ReturnPanel
        open={returnOpen}
        onClose={() => setReturnOpen(false)}
        onAttachReturns={setNetReturns}
        symbol={sym}
      />

      <ShiftModal
        open={shiftOpen}
        onClose={() => setShiftOpen(false)}
        symbol={sym}
      />

      <SerialPrompt
        open={Boolean(serialTarget)}
        productName={serialTarget?.product.name || ''}
        quantity={serialTarget?.quantity || 1}
        initialSerials={serialTarget?.serials || []}
        onClose={() => setSerialTarget(null)}
        onSave={(serials) => {
          if (!serialTarget) return;
          setCart((prev) =>
            prev.map((c) =>
              c.product.id === serialTarget.product.id ? { ...c, serials } : c
            )
          );
        }}
      />

      <Modal
        open={Boolean(completedInvoice)}
        onClose={() => setCompletedInvoice(null)}
        title={`Sale Complete — ${completedInvoice?.invoiceNumber || ''}`}
      >
        {completedInvoice && (
          <div className="space-y-4">
            <div className="rounded-xl bg-brand-soft p-4 text-center space-y-1">
              <p className="text-xs text-brand font-semibold">Total Charged</p>
              <p className="num-xl text-brand">{formatMoney(completedInvoice.total, sym)}</p>
              {completedInvoice.changeAmount > 0 && (
                <p className="text-xs text-foreground-muted">
                  Change to return: <strong>{formatMoney(completedInvoice.changeAmount, sym)}</strong>
                </p>
              )}
            </div>
            <ReceiptActions invoice={completedInvoice} shop={shop} />
            <ShareActions invoiceId={completedInvoice.id} />
            <div className="flex justify-end pt-2">
              <Button onClick={() => setCompletedInvoice(null)}>Next Customer</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
