/**
 * Utilidad de validación y optimización local de imágenes (imageOptimizer.js)
 * Corresponde a: User Story #2 / utilidad compartida para US #3 (#per-s4-us2) — Sprint 4
 * Asignado a: Conrado
 *
 * Reduce las fotos capturadas en el dispositivo antes de subirlas a Cloudinary:
 * - Ancho máximo: 1200 px (sin agrandar imágenes más chicas).
 * - Formato de salida: JPEG con compresión 0.6 mediante <canvas> y toBlob().
 * - Devuelve además los pesos original y optimizado para mostrar y documentar.
 */
export const MAX_RECEIPT_WIDTH = 1200;
export const RECEIPT_JPEG_QUALITY = 0.6;

export function isValidImageFile(file) {
  return Boolean(file && typeof file.type === 'string' && file.type.startsWith('image/'));
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };

    img.src = objectUrl;
  });
}

function canvasToJpegBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('No se pudo generar la imagen JPEG optimizada.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Redimensiona y comprime una imagen en el navegador usando <canvas>.
 * @param {File|Blob} file - Imagen seleccionada desde cámara o galería.
 * @param {object} [options]
 * @param {number} [options.maxWidth=1200] - Ancho máximo en px (nunca agranda).
 * @param {number} [options.quality=0.6] - Calidad JPEG entre 0 y 1.
 * @returns {Promise<{blob: Blob, originalSize: number, optimizedSize: number, width: number, height: number, originalWidth: number, originalHeight: number}>}
 */
export async function optimizeImage(file, options = {}) {
  const { maxWidth = MAX_RECEIPT_WIDTH, quality = RECEIPT_JPEG_QUALITY } = options;

  if (!isValidImageFile(file)) {
    throw new Error('El archivo seleccionado no es una imagen válida.');
  }

  const img = await loadImageElement(file);
  const originalWidth = img.naturalWidth || img.width;
  const originalHeight = img.naturalHeight || img.height;

  if (!originalWidth || !originalHeight) {
    throw new Error('La imagen seleccionada no tiene dimensiones válidas.');
  }

  // Nunca agrandar imágenes más angostas que maxWidth
  const targetWidth = Math.min(originalWidth, maxWidth);
  const targetHeight = Math.max(1, Math.round((originalHeight * targetWidth) / originalWidth));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el contexto 2D para optimizar la imagen.');
  }

  // Fondo blanco para evitar transparencia negra al convertir PNG a JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const blob = await canvasToJpegBlob(canvas, quality);

  return {
    blob,
    originalSize: file.size,
    optimizedSize: blob.size,
    width: targetWidth,
    height: targetHeight,
    originalWidth,
    originalHeight,
  };
}
