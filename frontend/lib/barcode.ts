export function getBarcodeImageUrl(barcode: string): string {
  return `/api/products/barcode/${encodeURIComponent(barcode)}`;
}
