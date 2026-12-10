import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';

async function createDetector() {
  try {
    const formats = await window.BarcodeDetector?.getSupportedFormats();
    return formats?.includes('qr_code') ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
  } catch {
    return null;
  }
}

// BarcodeDetector nativo si existe; si no (o si no encuentra nada), jsQR sobre canvas.
async function decode(source, width, height, detector) {
  if (detector) {
    try {
      const [code] = await detector.detect(source);
      if (code) return code.rawValue;
    } catch {
      /* sigue con jsQR */
    }
  }
  const scale = Math.min(1, 1280 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data, canvas.width, canvas.height)?.data || null;
}

export function useQrScanner(onDetect) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const sessionRef = useRef(0);
  const [status, setStatus] = useState('idle'); // idle | starting | scanning
  const [error, setError] = useState('');

  const release = useCallback(() => {
    sessionRef.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => release, [release]);

  const start = async () => {
    release();
    const session = sessionRef.current;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('La cámara no está disponible en este navegador (requiere HTTPS). Probá leer desde una imagen.');
      return;
    }
    setStatus('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      // Se cerró el escáner mientras se pedía el permiso
      if (session !== sessionRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      setStatus('scanning');
      const detector = await createDetector();
      const tick = async () => {
        if (session !== sessionRef.current) return;
        const text = video.videoWidth
          ? await decode(video, video.videoWidth, video.videoHeight, detector)
          : null;
        if (session !== sessionRef.current) return;
        if (text) {
          release();
          onDetect(text);
        } else setTimeout(tick, 250);
      };
      tick();
    } catch (err) {
      if (session !== sessionRef.current) return;
      release();
      setStatus('idle');
      const messages = {
        NotAllowedError: 'No diste permiso para la cámara. Podés habilitarlo en los ajustes del navegador.',
        NotFoundError: 'No encontramos ninguna cámara en este dispositivo.',
      };
      setError(`${messages[err.name] || 'No se pudo abrir la cámara.'} Probá leer desde una imagen o cargá el gasto a mano.`);
    }
  };

  const scanFromImage = async (file) => {
    release();
    setStatus('idle');
    setError('');
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const text = await decode(img, img.naturalWidth, img.naturalHeight, await createDetector());
      if (text) onDetect(text);
      else setError('No encontramos un QR en la imagen. Probá con otra más nítida.');
    } catch {
      setError('No se pudo leer la imagen.');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return { videoRef, status, error, start, scanFromImage };
}
