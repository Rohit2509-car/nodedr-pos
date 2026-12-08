'use client';
import { useEffect, useRef } from 'react';
import { isKeyboardBurst } from '@/lib/scanDetector';

export function useBarcodeScanner(onScan: (code: string) => void, enabled = true) {
  const bufferRef = useRef<string>('');
  const timesRef = useRef<number[]>([]);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      const now = Date.now();
      if (e.key === 'Enter') {
        const code = bufferRef.current.trim();
        const times = timesRef.current;
        bufferRef.current = '';
        timesRef.current = [];
        if (code.length >= 4 && (!isInput || isKeyboardBurst(times, 4, 65))) {
          e.preventDefault();
          onScanRef.current(code);
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (timesRef.current.length > 0 && now - timesRef.current[timesRef.current.length - 1] > 120) {
          bufferRef.current = '';
          timesRef.current = [];
        }
        bufferRef.current += e.key;
        timesRef.current.push(now);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);
}
