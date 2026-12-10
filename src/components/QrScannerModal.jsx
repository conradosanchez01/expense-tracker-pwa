import { useEffect, useRef } from 'react';
import { useQrScanner } from '../hooks/useQrScanner';
import '../styles/QrScannerModal.css';

export default function QrScannerModal({ onDetect, onClose }) {
  const dialogRef = useRef(null);
  const fileRef = useRef(null);
  const { videoRef, status, error, start, scanFromImage } = useQrScanner(onDetect);

  useEffect(() => {
    if (!dialogRef.current.open) dialogRef.current.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="qr-modal"
      aria-labelledby="qr-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <h2 id="qr-title">Escanear QR</h2>
      {status === 'idle' && (
        <p>Vamos a usar la cámara solo para leer el QR del comprobante. No se saca ni se guarda ninguna foto.</p>
      )}
      <video ref={videoRef} playsInline muted hidden={status !== 'scanning'} />
      {status === 'starting' && <p role="status">Abriendo cámara…</p>}
      {status === 'scanning' && <p role="status">Apuntá al código QR</p>}
      {error && <p className="qr-modal__error" role="alert">{error}</p>}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) scanFromImage(file);
        }}
      />
      {status === 'idle' && <button type="button" onClick={start}>Usar la cámara</button>}
      <button type="button" onClick={() => fileRef.current.click()}>Leer desde una imagen</button>
      <button type="button" onClick={onClose}>Cancelar</button>
    </dialog>
  );
}
