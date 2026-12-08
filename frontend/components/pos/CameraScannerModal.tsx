'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function CameraScannerModal({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [camError, setCamError] = useState('');

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    setCamError('');

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const BD = (window as unknown as { BarcodeDetector?: new () => { detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
        if (BD && videoRef.current) {
          const detector = new BD();
          timer = setInterval(async () => {
            if (!videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                onDetected(codes[0].rawValue);
                onClose();
              }
            } catch {
              // ignore frame errors
            }
          }, 400);
        }
      } catch {
        setCamError('Camera unavailable or permission denied. Enter barcode manually below.');
      }
    }

    start();
    return () => {
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, onClose, onDetected]);

  return (
    <Modal open={open} onClose={onClose} title="Camera / Barcode Scanner">
      <div className="space-y-4">
        <div className="relative rounded-xl overflow-hidden bg-black aspect-video flex items-center justify-center">
          <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
          {camError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-white/80 bg-black/70 text-xs gap-2">
              <Camera className="h-6 w-6" />
              <span>{camError}</span>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!manualCode.trim()) return;
            onDetected(manualCode.trim());
            setManualCode('');
            onClose();
          }}
          className="flex gap-2"
        >
          <div className="flex-1">
            <Input
              placeholder="Or type barcode / SKU manually..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
            />
          </div>
          <Button type="submit">Scan</Button>
        </form>
      </div>
    </Modal>
  );
}
