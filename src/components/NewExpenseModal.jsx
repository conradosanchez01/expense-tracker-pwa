import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useExpenses } from '../context/ExpensesContext';
import { CATEGORIES } from '../data/categories';
import { uploadReceipt } from '../services/cloudinary';
import {
  formatFileSize,
  isValidImageFile,
  optimizeImage,
} from '../utils/imageOptimizer';
import { parseQr } from '../utils/qrParser';
import QrScannerModal from './QrScannerModal';
import '../styles/NewExpenseModal.css';

/**
 * Componente Modal de Formulario de Carga de Gastos (NewExpenseModal.jsx)
 * Equivalente a src/screens/NewExpenseModal.js del Sprint 1.
 * Corresponde a: US #2 (#pwa-s2-us2), US #5 (#main-s2-us5), US #2 Sprint 3 (#main-s3-us2)
 * y US #3 + subida US #4 Sprint 4 (#per-s4-us3)
 * Asignado a: Benjamín
 */
export default function NewExpenseModal({ isOpen, onClose, onSave }) {
  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);
  const amountInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const previewUrlRef = useRef(null);
  const isMountedRef = useRef(true);
  const pressedOutsideRef = useRef(false);
  const { addExpense } = useExpenses();

  const [nombre, setNombre] = useState('');
  const [monto, setMonto] = useState('');
  const [categoria, setCategoria] = useState(CATEGORIES[0].name);
  const [descripcion, setDescripcion] = useState('');
  const [error, setError] = useState('');

  const [qrOpen, setQrOpen] = useState(false);
  const [qrResult, setQrResult] = useState(null);

  const [receiptData, setReceiptData] = useState(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState(null);
  const [receiptError, setReceiptError] = useState('');
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const revokePreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      revokePreviewUrl();
    };
  }, [revokePreviewUrl]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const clearReceiptState = useCallback(() => {
    revokePreviewUrl();
    setReceiptData(null);
    setReceiptPreviewUrl(null);
    setReceiptError('');
    setUploadError('');
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  }, [revokePreviewUrl]);

  const resetForm = useCallback(() => {
    setNombre('');
    setMonto('');
    setCategoria(CATEGORIES[0].name);
    setDescripcion('');
    setError('');
    setIsOptimizing(false);
    setIsUploading(false);
    setQrOpen(false);
    setQrResult(null);
    clearReceiptState();
  }, [clearReceiptState]);

  const handleClose = () => {
    if (isUploading) return;
    resetForm();
    if (onClose) {
      onClose();
    }
  };

  const isOutsideDialog = (e, dialog) => {
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  const handlePointerDown = (e) => {
    if (isUploading) return;
    if (
      typeof HTMLDialogElement !== 'undefined' &&
      'closedBy' in HTMLDialogElement.prototype
    ) {
      return;
    }
    if (dialogRef.current) {
      pressedOutsideRef.current = isOutsideDialog(e, dialogRef.current);
    }
  };

  const handlePointerUp = (e) => {
    if (isUploading) return;
    if (
      typeof HTMLDialogElement !== 'undefined' &&
      'closedBy' in HTMLDialogElement.prototype
    ) {
      return;
    }
    if (dialogRef.current && pressedOutsideRef.current && isOutsideDialog(e, dialogRef.current)) {
      handleClose();
    }
    pressedOutsideRef.current = false;
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';

    if (!file) return;

    setReceiptError('');
    setUploadError('');

    if (!isValidImageFile(file)) {
      setReceiptError('El archivo seleccionado no es una imagen válida. Elegí una foto JPG, PNG o WebP.');
      return;
    }

    setIsOptimizing(true);
    try {
      const optimized = await optimizeImage(file);
      if (!isMountedRef.current) return;

      revokePreviewUrl();
      const nextUrl = URL.createObjectURL(optimized.blob);
      previewUrlRef.current = nextUrl;
      setReceiptData(optimized);
      setReceiptPreviewUrl(nextUrl);
    } catch (err) {
      if (!isMountedRef.current) return;
      setReceiptError(err?.message || 'No se pudo procesar la imagen seleccionada.');
    } finally {
      if (isMountedRef.current) {
        setIsOptimizing(false);
      }
    }
  };

  const handleRemoveReceipt = () => {
    if (isUploading || isOptimizing) return;
    clearReceiptState();
  };

  const handleQr = (text) => {
    const result = parseQr(text);
    const data = result.data || {};
    if (data.title) setNombre(data.title);
    if (data.amount) setMonto(String(data.amount));
    if (data.category) setCategoria(data.category);
    if (data.notes !== undefined) setDescripcion(data.notes);
    setError('');
    setQrResult(result);
    setQrOpen(false);
  };

  const validateForm = () => {
    const cleanNombre = nombre.trim();
    const numericMonto = Number(String(monto).trim().replace(',', '.'));

    if (!cleanNombre) {
      setError('Por favor, ingresá un nombre para el gasto.');
      nameInputRef.current?.focus();
      return null;
    }

    if (!String(monto).trim() || !Number.isFinite(numericMonto) || numericMonto <= 0) {
      setError('Por favor, ingresá un monto numérico mayor a 0.');
      amountInputRef.current?.focus();
      return null;
    }

    if (!categoria) {
      setError('Por favor, seleccioná una categoría.');
      return null;
    }

    setError('');
    return {
      cleanNombre,
      numericMonto,
      categoria,
      cleanNotas: descripcion.trim(),
    };
  };

  const saveExpense = (formValues, receiptUrl) => {
    const newExpense = addExpense({
      title: formValues.cleanNombre,
      amount: formValues.numericMonto,
      category: formValues.categoria,
      notes: formValues.cleanNotas,
      receiptUrl,
    });

    if (onSave) {
      onSave(newExpense);
    }

    resetForm();
    if (onClose) {
      onClose();
    }
  };

  const uploadAndSave = async (formValues) => {
    setIsUploading(true);
    setUploadError('');
    setError('');

    try {
      const receiptUrl = await uploadReceipt(receiptData.blob);
      if (!isMountedRef.current) return;
      saveExpense(formValues, receiptUrl);
    } catch (err) {
      if (!isMountedRef.current) return;
      const reason = err?.message ? ` (${err.message})` : '';
      setUploadError(
        `No pudimos subir el comprobante${reason}. Revisá tu conexión e intentá de nuevo o guardá sin comprobante.`
      );
    } finally {
      if (isMountedRef.current) {
        setIsUploading(false);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isUploading || isOptimizing) return;

    const formValues = validateForm();
    if (!formValues) return;

    if (!receiptData?.blob) {
      saveExpense(formValues, null);
      return;
    }

    await uploadAndSave(formValues);
  };

  const handleRetryUpload = async () => {
    if (isUploading || isOptimizing || !receiptData?.blob) return;
    const formValues = validateForm();
    if (!formValues) return;
    await uploadAndSave(formValues);
  };

  const handleSaveWithoutReceipt = () => {
    if (isUploading || isOptimizing) return;
    const formValues = validateForm();
    if (!formValues) return;
    saveExpense(formValues, null);
  };

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <>
    <dialog
      ref={dialogRef}
      className="new-expense-modal"
      aria-labelledby="new-expense-modal-title"
      {...{ closedby: isUploading ? 'none' : 'any' }}
      onCancel={(e) => {
        if (isUploading) e.preventDefault();
      }}
      onClose={handleClose}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <div className="new-expense-modal__content">
        <span className="new-expense-modal__handle" aria-hidden="true" />

        <header className="new-expense-modal__header">
          <h1 id="new-expense-modal-title" className="new-expense-modal__title">
            Nuevo Gasto
          </h1>
          <button
            type="button"
            className="new-expense-modal__close-btn"
            onClick={handleClose}
            disabled={isUploading}
            aria-label="Cerrar formulario de nuevo gasto"
          >
            ✕
          </button>
        </header>

        <form className="new-expense-modal__form" onSubmit={handleSubmit} noValidate>
          <button
            type="button"
            className="new-expense-modal__receipt-btn new-expense-modal__receipt-btn--secondary"
            disabled={isUploading}
            onClick={() => setQrOpen(true)}
          >
            🔳 Escanear QR
          </button>

          {qrResult && (
            <div className={`qr-banner qr-banner--${qrResult.status}`} role="status">
              {qrResult.status === 'complete' && 'QR leído: se completaron los datos del gasto. Revisalos antes de guardar.'}
              {qrResult.status === 'partial' && 'Factura AFIP detectada: cargamos el monto y los datos en notas. Completá el nombre y la categoría.'}
              {qrResult.status === 'unsupported' && (
                <>
                  Este QR no corresponde a un comprobante compatible: “{qrResult.raw.slice(0, 60)}”
                  <br />
                  <button
                    type="button"
                    onClick={() => {
                      setDescripcion((prev) => [prev, qrResult.raw].filter(Boolean).join('\n'));
                      setQrResult(null);
                    }}
                  >
                    Copiar en notas
                  </button>
                  <button type="button" onClick={() => setQrOpen(true)}>Reintentar</button>
                </>
              )}
            </div>
          )}

          <div className="new-expense-modal__field">
            <label htmlFor="expense-name" className="new-expense-modal__label">
              Nombre del gasto <span aria-hidden="true">*</span>
            </label>
            <input
              ref={nameInputRef}
              id="expense-name"
              name="title"
              type="text"
              className="new-expense-modal__input"
              placeholder="Ej. Supermercado"
              value={nombre}
              onChange={(e) => {
                setNombre(e.target.value);
                if (error) setError('');
              }}
              aria-invalid={Boolean(error && !nombre.trim())}
              aria-describedby={error ? 'new-expense-modal-error' : undefined}
              enterKeyHint="next"
              autoFocus
              disabled={isUploading}
              required
            />
          </div>

          <div className="new-expense-modal__field">
            <label htmlFor="expense-amount" className="new-expense-modal__label">
              Monto <span aria-hidden="true">*</span>
            </label>
            <input
              ref={amountInputRef}
              id="expense-amount"
              name="amount"
              type="text"
              inputMode="decimal"
              className="new-expense-modal__input"
              placeholder="Ej. 1500"
              value={monto}
              onChange={(e) => {
                setMonto(e.target.value);
                if (error) setError('');
              }}
              aria-invalid={Boolean(
                error &&
                  (!String(monto).trim() ||
                    !Number.isFinite(Number(String(monto).trim().replace(',', '.'))) ||
                    Number(String(monto).trim().replace(',', '.')) <= 0)
              )}
              aria-describedby={error ? 'new-expense-modal-error' : undefined}
              enterKeyHint="next"
              disabled={isUploading}
              required
            />
          </div>

          <fieldset className="new-expense-modal__field">
            <legend className="new-expense-modal__label">
              Categoría <span aria-hidden="true">*</span>
            </legend>
            <div className="new-expense-modal__chips">
              {CATEGORIES.map((cat) => {
                const isSelected = categoria === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    className={`new-expense-modal__chip ${
                      isSelected ? 'new-expense-modal__chip--selected' : ''
                    }`}
                    aria-pressed={isSelected}
                    disabled={isUploading}
                    onClick={() => {
                      setCategoria(cat.name);
                      if (error) setError('');
                    }}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="new-expense-modal__field">
            <label htmlFor="expense-notes" className="new-expense-modal__label">
              Notas (Opcional)
            </label>
            <textarea
              id="expense-notes"
              name="notes"
              className="new-expense-modal__input new-expense-modal__textarea"
              placeholder="Notas adicionales sobre el gasto"
              rows={3}
              value={descripcion}
              disabled={isUploading}
              onChange={(e) => setDescripcion(e.target.value)}
            />
          </div>

          <fieldset className="new-expense-modal__field">
            <legend className="new-expense-modal__label">Comprobante (Opcional)</legend>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="visually-hidden"
              tabIndex={-1}
              aria-hidden="true"
              disabled={isUploading || isOptimizing}
              onChange={handleFileChange}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              className="visually-hidden"
              tabIndex={-1}
              aria-hidden="true"
              disabled={isUploading || isOptimizing}
              onChange={handleFileChange}
            />

            {!receiptPreviewUrl && (
              <div className="new-expense-modal__receipt-actions">
                <button
                  type="button"
                  className="new-expense-modal__receipt-btn new-expense-modal__receipt-btn--primary"
                  disabled={isUploading || isOptimizing}
                  onClick={() => cameraInputRef.current?.click()}
                >
                  📷 Fotografiar comprobante
                </button>
                <button
                  type="button"
                  className="new-expense-modal__receipt-btn new-expense-modal__receipt-btn--secondary"
                  disabled={isUploading || isOptimizing}
                  onClick={() => galleryInputRef.current?.click()}
                >
                  Elegir de la galería
                </button>
              </div>
            )}

            {isOptimizing && (
              <p className="new-expense-modal__receipt-status" role="status">
                Optimizando imagen…
              </p>
            )}

            {receiptPreviewUrl && receiptData && (
              <div className="new-expense-modal__receipt-preview">
                <img
                  src={receiptPreviewUrl}
                  alt="Vista previa del comprobante"
                  className="new-expense-modal__receipt-img"
                />
                <p className="new-expense-modal__receipt-meta">
                  Original: {formatFileSize(receiptData.originalSize)} → Optimizada:{' '}
                  {formatFileSize(receiptData.optimizedSize)} ({receiptData.width}×
                  {receiptData.height} px)
                </p>
                <div className="new-expense-modal__receipt-preview-actions">
                  <button
                    type="button"
                    className="new-expense-modal__receipt-btn new-expense-modal__receipt-btn--secondary"
                    disabled={isUploading || isOptimizing}
                    onClick={() => cameraInputRef.current?.click()}
                  >
                    Volver a tomar
                  </button>
                  <button
                    type="button"
                    className="new-expense-modal__receipt-btn new-expense-modal__receipt-btn--danger"
                    disabled={isUploading || isOptimizing}
                    onClick={handleRemoveReceipt}
                  >
                    Quitar
                  </button>
                </div>
              </div>
            )}

            {receiptError && (
              <p
                className="new-expense-modal__feedback new-expense-modal__feedback--error"
                role="alert"
              >
                {receiptError}
              </p>
            )}
          </fieldset>

          {error && (
            <p
              id="new-expense-modal-error"
              className="new-expense-modal__feedback new-expense-modal__feedback--error"
              role="alert"
            >
              {error}
            </p>
          )}

          {uploadError && (
            <div className="new-expense-modal__upload-error" role="alert">
              <p className="new-expense-modal__upload-error-text">{uploadError}</p>
              <div className="new-expense-modal__upload-error-actions">
                <button
                  type="button"
                  className="new-expense-modal__receipt-btn new-expense-modal__receipt-btn--primary"
                  disabled={isUploading || isOptimizing}
                  onClick={handleRetryUpload}
                >
                  Reintentar
                </button>
                <button
                  type="button"
                  className="new-expense-modal__receipt-btn new-expense-modal__receipt-btn--secondary"
                  disabled={isUploading || isOptimizing}
                  onClick={handleSaveWithoutReceipt}
                >
                  Guardar sin comprobante
                </button>
              </div>
            </div>
          )}

          <div className="new-expense-modal__actions">
            <button
              type="button"
              className="new-expense-modal__btn new-expense-modal__btn--cancel"
              disabled={isUploading}
              onClick={handleClose}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="new-expense-modal__btn new-expense-modal__btn--submit"
              disabled={isUploading || isOptimizing}
            >
              {isUploading ? 'Subiendo comprobante…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
    {isOpen && qrOpen && <QrScannerModal onDetect={handleQr} onClose={() => setQrOpen(false)} />}
    </>,
    document.body
  );
}
