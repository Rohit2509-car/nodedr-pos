export async function readScaleWeight(): Promise<number | null> {
  if (typeof navigator === 'undefined' || !('serial' in navigator)) {
    throw new Error('Web Serial API not supported in this browser');
  }
  const serial = (navigator as unknown as {
    serial: { requestPort: () => Promise<{ open: (o: { baudRate: number }) => Promise<void>; readable: ReadableStream<Uint8Array>; close: () => Promise<void> }> };
  }).serial;
  const port = await serial.requestPort();
  await port.open({ baudRate: 9600 });
  const reader = port.readable.getReader();
  try {
    const decoder = new TextDecoder();
    let buffer = '';
    for (let i = 0; i < 10; i++) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const match = buffer.match(/(\d+(?:\.\d+)?)/);
      if (match) return parseFloat(match[1]);
    }
    return null;
  } finally {
    reader.releaseLock();
    await port.close().catch(() => {});
  }
}
