/**
 * Servicio de carga y transformaciones de comprobantes en Cloudinary (cloudinary.js)
 * Corresponde a: User Story #2 (#per-s4-us2) — Sprint 4
 * Asignado a: Conrado
 *
 * Arquitectura:
 * - Solo usa Cloud Name y un Upload Preset en modo "unsigned" (variables VITE_*).
 * - NUNCA incluir API Key ni API Secret en el código cliente ni en el repositorio.
 * - La subida usa FormData contra el endpoint REST /image/upload y devuelve secure_url.
 * - Las miniaturas y vistas medianas se generan por transformación en la URL
 *   insertando parámetros justo después de "/upload/".
 */
const CLOUD_NAME = (import.meta.env?.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
const UPLOAD_PRESET = (import.meta.env?.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();

export function isCloudinaryConfigured() {
  return Boolean(CLOUD_NAME && UPLOAD_PRESET);
}

/**
 * Sube una imagen optimizada (File o Blob) al preset unsigned de Cloudinary.
 * @param {File|Blob} file - Imagen lista para subir.
 * @returns {Promise<string>} URL pública segura (secure_url) del comprobante.
 */
export async function uploadReceipt(file) {
  if (typeof Blob === 'undefined' || !(file instanceof Blob)) {
    throw new Error('No se proporcionó una imagen válida para subir.');
  }

  if (!isCloudinaryConfigured()) {
    throw new Error(
      'Faltan configurar VITE_CLOUDINARY_CLOUD_NAME o VITE_CLOUDINARY_UPLOAD_PRESET en el entorno.'
    );
  }

  const formData = new FormData();
  formData.append('file', file, file.name || 'receipt.jpg');
  formData.append('upload_preset', UPLOAD_PRESET);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD_NAME)}/image/upload`,
    {
      method: 'POST',
      body: formData,
    }
  );

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.error?.message ||
        `Error al subir el comprobante a Cloudinary (HTTP ${response.status}).`
    );
  }

  if (!data?.secure_url) {
    throw new Error(
      'Cloudinary no devolvió una URL pública (secure_url) para el comprobante.'
    );
  }

  return data.secure_url;
}

/**
 * Inserta o actualiza la transformación de ancho y calidad automática en una URL
 * de Cloudinary (por ejemplo w_200,q_auto para listado o w_800,q_auto para detalle).
 * @param {string|null|undefined} url - URL original guardada en Firestore (receiptUrl).
 * @param {number} [width=200] - Ancho máximo en píxeles solicitado a Cloudinary.
 * @returns {string|null} URL transformada, o null si no hay comprobante.
 */
export function getReceiptThumbnail(url, width = 200) {
  if (!url || typeof url !== 'string') return null;

  const trimmed = url.trim();
  if (!trimmed) return null;

  const safeWidth = Math.max(1, Math.round(Number(width) || 200));
  const transform = `w_${safeWidth},q_auto`;
  const uploadMarker = '/upload/';
  const markerIndex = trimmed.indexOf(uploadMarker);

  if (markerIndex === -1) {
    return trimmed;
  }

  const before = trimmed.slice(0, markerIndex + uploadMarker.length);
  const after = trimmed.slice(markerIndex + uploadMarker.length);
  const cleanAfter = after.replace(/^w_\d+,q_auto\//, '');

  return `${before}${transform}/${cleanAfter}`;
}
