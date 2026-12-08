'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  KeyRound,
  RefreshCw,
  Save,
  Trash2,
  Megaphone,
  Shield,
  Plug,
} from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import { useShopSettings, useUpdateShopSettings } from '@/hooks/useShopSettings';
import { useApiKeys } from '@/hooks/useApiKeys';
import { useMastersSummary } from '@/hooks/useMasters';
import { OnlineMatchPanel } from '@/components/settings/OnlineMatchPanel';
import { UpdateBanner } from '@/components/settings/UpdateBanner';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ToastProvider';
import type { ShopSettings } from '@/lib/types';

export default function SettingsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const settingsQuery = useShopSettings();
  const updateSettings = useUpdateShopSettings();
  const mastersSummary = useMastersSummary();
  const apiKeys = useApiKeys();

  const currenciesQuery = useQuery({
    queryKey: queryKeys.currencies,
    queryFn: () =>
      api<{ currencies: Array<{ code: string; symbol: string; name: string }> }>('/settings/currencies'),
  });

  const integrationsQuery = useQuery({
    queryKey: queryKeys.integrations,
    queryFn: () =>
      api<{
        integrations: Array<{
          provider: string;
          enabled: boolean;
          lastSyncAt?: string | null;
          lastStatus?: string;
        }>;
      }>('/integrations'),
  });

  const verifactuQuery = useQuery({
    queryKey: queryKeys.verifactu,
    queryFn: () =>
      api<{
        records: Array<{
          id: string;
          sequence: number;
          invoiceNumber: string;
          status: string;
          hash: string;
        }>;
      }>('/verifactu'),
  });

  const announcementsQuery = useQuery({
    queryKey: queryKeys.announcements,
    queryFn: () =>
      api<{ announcements: Array<{ id: string; title: string; body: string; active: boolean }> }>(
        '/announcements'
      ),
  });

  const [form, setForm] = useState<Partial<ShopSettings> & { smtpPass?: string; hubToken?: string }>({});
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScopes, setNewKeyScopes] = useState<string[]>([
    'products:read',
    'stock:write',
    'bills:write',
    'bills:read',
    'orders:write',
    'warranty:read',
  ]);
  const [createdPlainKey, setCreatedPlainKey] = useState('');

  const [wooEnabled, setWooEnabled] = useState(false);
  const [wooSecret, setWooSecret] = useState('');
  const [shopifyEnabled, setShopifyEnabled] = useState(false);
  const [shopifySecret, setShopifySecret] = useState('');

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);

  useEffect(() => {
    if (settingsQuery.data?.settings) {
      setForm(settingsQuery.data.settings);
    }
  }, [settingsQuery.data]);

  useEffect(() => {
    const list = integrationsQuery.data?.integrations || [];
    const woo = list.find((i) => i.provider === 'woocommerce');
    const shopify = list.find((i) => i.provider === 'shopify');
    if (woo) setWooEnabled(woo.enabled);
    if (shopify) setShopifyEnabled(shopify.enabled);
  }, [integrationsQuery.data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateSettings.mutateAsync(form);
      toast('Settings saved', 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const saveSignature = async () => {
    if (!canvasRef.current) return;
    try {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      await api('/settings/signature', { method: 'PUT', body: { dataUrl } });
      qc.invalidateQueries({ queryKey: queryKeys.settings });
      toast('Signature saved', 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const clearCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx?.clearRect(0, 0, c.width, c.height);
  };

  const currencies = currenciesQuery.data?.currencies || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-foreground-muted">
            Store profile, taxes, hardware, integrations, API keys / MCP, sync & VERI*FACTU
          </p>
        </div>
        <UpdateBanner />
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Shop Profile & Tax */}
        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Shop Profile, Currency & Tax</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Input label="Shop Name" value={form.shopName || ''} onChange={(e) => setForm({ ...form, shopName: e.target.value })} />
            <Input label="Tagline" value={form.tagline || ''} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
            <Input label="Phone" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input label="Email" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input label="GSTIN / Tax ID" value={form.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
            <Input label="UPI ID" value={form.upiId || ''} onChange={(e) => setForm({ ...form, upiId: e.target.value })} />

            <div className="space-y-1">
              <label className="block text-xs font-medium text-foreground-muted">Currency</label>
              <select
                value={form.currency || 'INR'}
                onChange={(e) => {
                  const found = currencies.find((c) => c.code === e.target.value);
                  setForm({
                    ...form,
                    currency: e.target.value,
                    currencySymbol: found?.symbol || form.currencySymbol,
                  });
                }}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} ({c.symbol}) — {c.name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-foreground-muted">Tax Mode</label>
              <select
                value={form.taxMode || 'GST'}
                onChange={(e) => setForm({ ...form, taxMode: e.target.value as 'GST' | 'VAT' | 'NONE' })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="GST">GST (India)</option>
                <option value="VAT">VAT / IVA</option>
                <option value="NONE">Tax Exempt</option>
              </select>
            </div>

            <div className="flex items-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await api('/payments/fx/refresh', { method: 'POST' });
                  toast('FX rates refreshed', 'success');
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh FX
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-2 text-xs font-medium">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.taxInclusive !== false}
                onChange={(e) => setForm({ ...form, taxInclusive: e.target.checked })}
              />
              Prices are Tax-Inclusive
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.loyaltyEnabled)}
                onChange={(e) => setForm({ ...form, loyaltyEnabled: e.target.checked })}
              />
              Enable Loyalty Points
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.serialTracking)}
                onChange={(e) => setForm({ ...form, serialTracking: e.target.checked })}
              />
              Enable IMEI / Serial & Warranty Tracking
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.paymentSound !== false}
                onChange={(e) => setForm({ ...form, paymentSound: e.target.checked })}
              />
              Play Payment Confirmation Chime
            </label>
          </div>
        </Card>

        {/* Hardware, Receipt & Terminal */}
        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Receipt, Printer & Card Terminal</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input
              label="Receipt Width (mm)"
              type="number"
              value={form.receiptWidthMm ?? 80}
              onChange={(e) => setForm({ ...form, receiptWidthMm: Number(e.target.value) || 80 })}
            />
            <Input
              label="USB Printer Vendor ID"
              value={form.usbPrinterVendorId || ''}
              onChange={(e) => setForm({ ...form, usbPrinterVendorId: e.target.value })}
              placeholder="0x04b8"
            />
            <Input
              label="USB Printer Product ID"
              value={form.usbPrinterProductId || ''}
              onChange={(e) => setForm({ ...form, usbPrinterProductId: e.target.value })}
              placeholder="0x0202"
            />
            <div className="space-y-1">
              <label className="block text-xs font-medium text-foreground-muted">Card Terminal</label>
              <select
                value={form.terminalProvider || 'none'}
                onChange={(e) => setForm({ ...form, terminalProvider: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="none">Local Simulator</option>
                <option value="stripe">Stripe Terminal</option>
                <option value="square">Square Terminal</option>
              </select>
            </div>
          </div>
          <Input
            label="Receipt Footer"
            value={form.receiptFooter || ''}
            onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
          />

          {/* Signature Pad */}
          <div className="space-y-2 pt-2">
            <p className="text-xs font-medium text-foreground-muted">Authorized Store Signature</p>
            <div className="flex flex-wrap items-center gap-4">
              <canvas
                ref={canvasRef}
                width={280}
                height={90}
                onMouseDown={(e) => {
                  setDrawing(true);
                  const ctx = canvasRef.current?.getContext('2d');
                  if (!ctx || !canvasRef.current) return;
                  const rect = canvasRef.current.getBoundingClientRect();
                  ctx.beginPath();
                  ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
                }}
                onMouseMove={(e) => {
                  if (!drawing) return;
                  const ctx = canvasRef.current?.getContext('2d');
                  if (!ctx || !canvasRef.current) return;
                  const rect = canvasRef.current.getBoundingClientRect();
                  ctx.lineWidth = 2;
                  ctx.strokeStyle = '#17251d';
                  ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
                  ctx.stroke();
                }}
                onMouseUp={() => setDrawing(false)}
                onMouseLeave={() => setDrawing(false)}
                className="rounded-xl border border-border bg-white cursor-crosshair"
              />
              <div className="flex flex-col gap-2">
                <Button type="button" size="sm" variant="secondary" onClick={saveSignature}>
                  Save Signature
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={clearCanvas}>
                  Clear Pad
                </Button>
                {form.signaturePath && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api('/settings/signature', { method: 'DELETE' });
                      qc.invalidateQueries({ queryKey: queryKeys.settings });
                      toast('Signature removed', 'info');
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-danger" />
                    Delete Saved
                  </Button>
                )}
              </div>
              {form.signaturePath && (
                <img src={form.signaturePath} alt="Saved signature" className="h-16 border border-border rounded-lg bg-white p-1" />
              )}
            </div>
          </div>
        </Card>

        {/* Multi-Branch & VERI*FACTU */}
        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="space-y-4">
            <h2 className="text-base font-semibold">Multi-Branch Sync</h2>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-foreground-muted">Sync Role</label>
              <select
                value={form.syncRole || 'standalone'}
                onChange={(e) => setForm({ ...form, syncRole: e.target.value as 'standalone' | 'hub' | 'branch' })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="standalone">Standalone Store</option>
                <option value="hub">Central Hub (Enables /branches)</option>
                <option value="branch">Branch Store</option>
              </select>
            </div>
            {form.syncRole === 'branch' && (
              <div className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <Input label="Branch Code" value={form.branchCode || ''} onChange={(e) => setForm({ ...form, branchCode: e.target.value })} />
                  <Input label="Hub URL" value={form.hubUrl || ''} onChange={(e) => setForm({ ...form, hubUrl: e.target.value })} placeholder="https://hub.example.com" />
                  <Input label="Hub Sync Token" type="password" value={form.hubToken || ''} onChange={(e) => setForm({ ...form, hubToken: e.target.value })} />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    const res = await api<{ synced: boolean; reason?: string; error?: string }>('/sync/trigger', { method: 'POST' });
                    toast(res.synced ? 'Branch synced with Hub' : res.reason || res.error || 'Sync skipped', res.synced ? 'success' : 'info');
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sync With Hub Now
                </Button>
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Shield className="h-4 w-4 text-brand" />
                Spain VERI*FACTU (AEAT)
              </h2>
              <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.verifactuEnabled)}
                  onChange={(e) => setForm({ ...form, verifactuEnabled: e.target.checked })}
                />
                Enabled
              </label>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Input label="NIF" value={form.verifactuNif || ''} onChange={(e) => setForm({ ...form, verifactuNif: e.target.value })} />
              <select
                value={form.verifactuEnv || 'sandbox'}
                onChange={(e) => setForm({ ...form, verifactuEnv: e.target.value as 'sandbox' | 'production' })}
                className="rounded-lg border border-border bg-surface px-3 py-2 text-sm self-end"
              >
                <option value="sandbox">AEAT Sandbox</option>
                <option value="production">AEAT Production</option>
              </select>
            </div>
            {verifactuQuery.data && (
              <div className="flex items-center justify-between gap-2 text-xs text-foreground-muted">
                <span>
                  Chained records: <strong>{verifactuQuery.data.records.length}</strong>
                  {verifactuQuery.data.records[0]
                    ? ` (Latest: ${verifactuQuery.data.records[0].invoiceNumber} • ${verifactuQuery.data.records[0].status})`
                    : ''}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await api('/verifactu/flush', { method: 'POST' });
                    verifactuQuery.refetch();
                    toast('VERI*FACTU queue processed', 'success');
                  }}
                >
                  Flush Queue
                </Button>
              </div>
            )}
          </Card>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={updateSettings.isPending}>
            <Save className="h-4 w-4" />
            Save All Settings
          </Button>
        </div>
      </form>

      {/* OnlineMatchPanel */}
      <Card className="space-y-4">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Plug className="h-4 w-4 text-brand" />
          Online Store Integrations (WooCommerce / Shopify)
        </h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">WooCommerce</span>
              <input type="checkbox" checked={wooEnabled} onChange={(e) => setWooEnabled(e.target.checked)} />
            </div>
            <Input
              label="Webhook Secret"
              type="password"
              value={wooSecret}
              onChange={(e) => setWooSecret(e.target.value)}
              placeholder="wc_webhook_secret"
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await api('/integrations/woocommerce', {
                  method: 'PUT',
                  body: { enabled: wooEnabled, secrets: wooSecret ? { webhookSecret: wooSecret } : undefined },
                });
                toast('WooCommerce integration updated', 'success');
                integrationsQuery.refetch();
              }}
            >
              Save WooCommerce
            </Button>
          </div>

          <div className="rounded-xl border border-border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">Shopify</span>
              <input type="checkbox" checked={shopifyEnabled} onChange={(e) => setShopifyEnabled(e.target.checked)} />
            </div>
            <Input
              label="Webhook Secret"
              type="password"
              value={shopifySecret}
              onChange={(e) => setShopifySecret(e.target.value)}
              placeholder="shpss_..."
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await api('/integrations/shopify', {
                  method: 'PUT',
                  body: { enabled: shopifyEnabled, secrets: shopifySecret ? { webhookSecret: shopifySecret } : undefined },
                });
                toast('Shopify integration updated', 'success');
                integrationsQuery.refetch();
              }}
            >
              Save Shopify
            </Button>
          </div>
        </div>
        <OnlineMatchPanel />
      </Card>

      {/* Reference Masters (HSN/SAC, Pincodes, IFSC) */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Reference Masters (HSN/SAC, Pincodes, IFSC)</h2>
            <p className="text-xs text-foreground-muted">
              Loaded records — Tax Codes: <strong>{mastersSummary.data?.taxCodes ?? 0}</strong> • Pincodes:{' '}
              <strong>{mastersSummary.data?.pinCodes ?? 0}</strong> • IFSC:{' '}
              <strong>{mastersSummary.data?.ifscCodes ?? 0}</strong>
            </p>
          </div>
          <label className="cursor-pointer rounded-lg border border-border-subtle bg-surface-muted px-3 py-1.5 text-xs font-semibold hover:bg-brand-soft">
            Import HSN/SAC CSV/XLSX
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const res = await api<{ imported: number }>('/masters/tax-codes/import', {
                    method: 'POST',
                    rawBody: await f.arrayBuffer(),
                  });
                  mastersSummary.refetch();
                  toast(`Imported ${res.imported} HSN/SAC code(s)`, 'success');
                } catch (err) {
                  toast(describeApiError(err), 'error');
                }
              }}
            />
          </label>
        </div>
      </Card>

      {/* API Keys & MCP */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-brand" />
            API Keys & MCP Endpoint (<code className="font-mono text-xs">/mcp</code>)
          </h2>
        </div>

        <div className="flex flex-wrap gap-2 items-end">
          <div className="w-64">
            <Input
              label="New Key Name"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="e.g. Claude MCP / ERP Sync"
            />
          </div>
          <Button
            type="button"
            onClick={async () => {
              if (!newKeyName.trim()) return;
              try {
                const res = await apiKeys.create.mutateAsync({
                  name: newKeyName.trim(),
                  scopes: newKeyScopes,
                });
                setCreatedPlainKey(res.plaintextKey);
                setNewKeyName('');
                toast('API Key created', 'success');
              } catch (err) {
                toast(describeApiError(err), 'error');
              }
            }}
          >
            Generate Key
          </Button>
        </div>

        <div className="flex flex-wrap gap-3 text-xs">
          {['products:read', 'stock:write', 'bills:write', 'bills:read', 'orders:write', 'warranty:read'].map((sc) => (
            <label key={sc} className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={newKeyScopes.includes(sc)}
                onChange={(e) =>
                  setNewKeyScopes((prev) =>
                    e.target.checked ? [...prev, sc] : prev.filter((x) => x !== sc)
                  )
                }
              />
              <code className="font-mono">{sc}</code>
            </label>
          ))}
        </div>

        {createdPlainKey && (
          <div className="rounded-xl bg-brand-soft p-3 text-xs space-y-1">
            <p className="font-semibold text-brand">Copy your API Key now (shown once):</p>
            <code className="font-mono break-all select-all">{createdPlainKey}</code>
          </div>
        )}

        <div className="divide-y divide-border-subtle">
          {(apiKeys.data?.keys || []).map((k) => (
            <div key={k.id} className="py-2.5 flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold text-sm">{k.name} <span className="font-mono text-xs text-foreground-muted">({k.prefix}...)</span></p>
                <p className="text-foreground-muted font-mono">{k.scopes.join(', ')}</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => apiKeys.remove.mutate(k.id)}>
                <Trash2 className="h-3.5 w-3.5 text-danger" />
              </Button>
            </div>
          ))}
        </div>
      </Card>

      {/* Announcements */}
      <Card className="space-y-4">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-brand" />
          Customer Portal Announcements
        </h2>
        <div className="grid sm:grid-cols-3 gap-3 items-end">
          <Input label="Title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />
          <Input label="Message" value={annBody} onChange={(e) => setAnnBody(e.target.value)} />
          <Button
            type="button"
            onClick={async () => {
              if (!annTitle || !annBody) return;
              await api('/announcements', { method: 'POST', body: { title: annTitle, body: annBody } });
              setAnnTitle('');
              setAnnBody('');
              announcementsQuery.refetch();
              toast('Announcement published', 'success');
            }}
          >
            Publish
          </Button>
        </div>
        <div className="space-y-2">
          {(announcementsQuery.data?.announcements || []).map((a) => (
            <div key={a.id} className="rounded-lg bg-surface-muted px-3 py-2 flex items-center justify-between text-xs">
              <div>
                <strong>{a.title}</strong> — {a.body}
              </div>
              <button
                type="button"
                onClick={async () => {
                  await api(`/announcements/${a.id}`, { method: 'DELETE' });
                  announcementsQuery.refetch();
                }}
                className="text-danger hover:underline"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
