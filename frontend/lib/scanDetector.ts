export function isKeyboardBurst(timestamps: number[], minChars = 4, maxIntervalMs = 60): boolean {
  if (timestamps.length < minChars) return false;
  for (let i = 1; i < timestamps.length; i++) {
    if (timestamps[i] - timestamps[i - 1] > maxIntervalMs) return false;
  }
  return true;
}
