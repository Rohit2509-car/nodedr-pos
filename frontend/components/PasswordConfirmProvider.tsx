'use client';
import React, { createContext, useContext, useState } from 'react';
import { Modal } from './ui/Modal';
import { Input } from './ui/Input';
import { Button } from './ui/Button';

interface PendingPrompt {
  title: string;
  description?: string;
  resolve: (pw: string | null) => void;
}

const PasswordConfirmContext = createContext<{
  confirmPassword: (title: string, description?: string) => Promise<string | null>;
}>({
  confirmPassword: async () => null,
});

export function PasswordConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<PendingPrompt | null>(null);
  const [password, setPassword] = useState('');

  const confirmPassword = (title: string, description?: string) => {
    return new Promise<string | null>((resolve) => {
      setPassword('');
      setPending({ title, description, resolve });
    });
  };

  const close = (result: string | null) => {
    pending?.resolve(result);
    setPending(null);
    setPassword('');
  };

  return (
    <PasswordConfirmContext.Provider value={{ confirmPassword }}>
      {children}
      <Modal
        open={Boolean(pending)}
        onClose={() => close(null)}
        title={pending?.title || 'Confirm Password'}
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!password) return;
            close(password);
          }}
          className="space-y-4"
        >
          {pending?.description && (
            <p className="text-sm text-foreground-muted">{pending.description}</p>
          )}
          <Input
            label="Your Account Password"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password to authorize"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => close(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!password}>
              Confirm
            </Button>
          </div>
        </form>
      </Modal>
    </PasswordConfirmContext.Provider>
  );
}

export function usePasswordConfirm() {
  return useContext(PasswordConfirmContext);
}
