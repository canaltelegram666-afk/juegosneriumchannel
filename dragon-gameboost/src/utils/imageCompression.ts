export interface CompressedImageResult {
  dataUrl: string;
  sizeKb: number;
  originalKb: number;
  width: number;
  height: number;
}

export async function compressProfileImage(file: File): Promise<CompressedImageResult> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Formato no compatible. Sube una imagen PNG, JPG o WebP.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('La imagen supera el límite máximo de 8 MB.');
  }

  const originalKb = Math.max(1, Math.round(file.size / 1024));
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('No se pudo procesar la fotografía.'));
      image.src = objectUrl;
    });

    const targetSize = 256;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo inicializar el compresor de imagen.');

    // Center-crop square fit
    const minSide = Math.min(img.width, img.height);
    const sx = Math.max(0, (img.width - minSide) / 2);
    const sy = Math.max(0, (img.height - minSide) / 2);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

    let quality = 0.82;
    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    while (dataUrl.length > 160_000 && quality > 0.45) {
      quality -= 0.1;
      dataUrl = dataUrl.startsWith('data:image/webp')
        ? canvas.toDataURL('image/webp', quality)
        : canvas.toDataURL('image/jpeg', quality);
    }

    const approxBytes = Math.ceil((dataUrl.length * 3) / 4);
    const sizeKb = Math.max(1, Math.round(approxBytes / 1024));

    return {
      dataUrl,
      sizeKb,
      originalKb,
      width: targetSize,
      height: targetSize,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

