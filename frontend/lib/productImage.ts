export function getProductImageSrc(imagePath?: string | null): string | null {
  if (!imagePath) return null;
  if (imagePath.startsWith('http') || imagePath.startsWith('/api/') || imagePath.startsWith('data:')) {
    return imagePath;
  }
  return `/api/products/image/${encodeURIComponent(imagePath)}`;
}
