'use client';
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, UserCog } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ToastProvider';
import type { User, UserPermissions, UserRole } from '@/lib/types';

const PERM_KEYS: Array<{ key: keyof UserPermissions; label: string }> = [
  { key: 'orders', label: 'Orders' },
  { key: 'purchasing', label: 'Purchasing' },
  { key: 'reports', label: 'Reports' },
  { key: 'discounts', label: 'Discounts' },
  { key: 'returns', label: 'Returns' },
];

export default function TeamPage() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const usersQuery = useQuery({
    queryKey: queryKeys.users,
    queryFn: () => api<{ users: User[] }>('/auth/users'),
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<{
    name: string;
    email: string;
    password: string;
    role: UserRole;
    maxDiscountPercent: number;
    permissions: UserPermissions;
  }>({
    name: '',
    email: '',
    password: '',
    role: 'cashier',
    maxDiscountPercent: 15,
    permissions: { orders: true, discounts: true, returns: true },
  });

  const users = usersQuery.data?.users || [];

  const toggleActive = async (u: User) => {
    try {
      await api(`/auth/users/${u.id}`, { method: 'PUT', body: { active: !u.active } });
      qc.invalidateQueries({ queryKey: queryKeys.users });
      toast(`User ${u.active ? 'deactivated' : 'activated'}`, 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Team & Permissions</h1>
          <p className="text-sm text-foreground-muted">
            Manage cashiers, managers, franchisors, role permissions, and discount caps
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Staff Member
        </Button>
      </div>

      <Card className="divide-y divide-border-subtle">
        {users.map((u) => (
          <div key={u.id} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <UserCog className="h-4 w-4 text-brand" />
                <span className="font-semibold">{u.name}</span>
                <Badge tone="brand">{u.role}</Badge>
                <Badge tone={u.active ? 'success' : 'danger'}>{u.active ? 'Active' : 'Inactive'}</Badge>
              </div>
              <p className="text-xs text-foreground-muted">
                {u.email} • Max Discount Cap: {u.maxDiscountPercent}%
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => toggleActive(u)}>
              {u.active ? 'Deactivate' : 'Activate'}
            </Button>
          </div>
        ))}
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Staff User">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api('/auth/users', { method: 'POST', body: form });
              qc.invalidateQueries({ queryKey: queryKeys.users });
              toast('Staff user created', 'success');
              setCreateOpen(false);
            } catch (err) {
              toast(describeApiError(err), 'error');
            }
          }}
          className="space-y-4"
        >
          <Input label="Name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="Email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label="Password" type="password" autoComplete="new-password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-foreground-muted">Role</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="cashier">Cashier</option>
                <option value="admin">Admin</option>
                <option value="franchisor">Franchisor</option>
              </select>
            </div>
            <Input
              label="Max Discount %"
              type="number"
              min={0}
              max={100}
              value={form.maxDiscountPercent}
              onChange={(e) => setForm({ ...form, maxDiscountPercent: Number(e.target.value) || 0 })}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            {PERM_KEYS.map((pk) => (
              <label key={pk.key} className="flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.permissions[pk.key])}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      permissions: { ...form.permissions, [pk.key]: e.target.checked },
                    })
                  }
                />
                {pk.label}
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Create User</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
