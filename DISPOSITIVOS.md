# Dispositivos — Sprint 4

## Cámara y comprobantes

**API usada:** `<input type="file" accept="image/*" capture="environment">` para la cámara y otro sin `capture` para la galería. Solo necesitamos una foto, no controlar la captura, así que la delegamos al sistema.

**Permisos:** los gestiona el navegador o el sistema, solo cuando se toca el botón. La foto es opcional: si se cancela o se rechaza, se puede usar la galería o guardar sin comprobante.

**Optimización:** `<canvas>` + `toBlob()`: JPEG 0.6, ancho máximo 1200 px, sin agrandar imágenes chicas.

| Foto de prueba | Antes | Después |
| --- | --- | --- |
| Samsung Galaxy S25 FE | 2.88 MB | 84.6 KB |

**Cloudinary y Firestore:** `uploadReceipt()` envía un `FormData` con el preset `unsigned` y devuelve `secure_url`, que se guarda en `receiptUrl` (o `null`). El listado pide `w_200,q_auto` y el detalle `w_800,q_auto`.

**Sin conexión:** la subida falla, se muestra un aviso y se puede "Reintentar" o "Guardar sin comprobante".

| Dispositivo / navegador | Cámara | Galería |
| --- | --- | --- |
| Samsung Galaxy S25 FE / Chrome | Funciona | Funciona parcialmente |

**Capturas y video:** 
[Video del flujo](./docs/sprint4/flujo.mp4)

## Sensor

**Elegido:** Lectura de QR, para autocompletar el formulario de "Nuevo Gasto" sin pagar, hacer OCR ni guardar fotos.

**API:** `getUserMedia()` + `BarcodeDetector` nativo, con `jsQR` sobre canvas como respaldo para los navegadores sin soporte.

**Permisos:** se explica para qué se usa la cámara y recién al tocar "Usar la cámara" se pide el permiso. La cámara se apaga al detectar un QR o cerrar.

**Sin cámara o permiso rechazado:** se muestra un aviso y se puede leer desde una imagen o cargar a mano.

**Formatos:** JSON propio (4 campos), QR de factura AFIP/ARCA (monto y notas) y otros (aviso, sin modificar el formulario).

| Dispositivo / navegador | Cámara en vivo | Desde imagen |
| --- | --- | --- |
| Android Chrome | Funciona | Funciona |
| iPhone Safari | No probado | No probado |
| PC Chrome | No probado | Funciona |
| PC Firefox | No probado | No probado |

**En React Native:** se usaría `expo-camera` (`CameraView` con `onBarcodeScanned`), con permisos nativos mediante `useCameraPermissions()` y sin necesidad de `jsQR` para la cámara en vivo.

**Capturas / video en celular real:** 
![Permiso](./docs/sprint4/permiso.jpeg)
![Permiso rechazado](./docs/sprint4/rechazo.jpeg)
![QR leído](./docs/sprint4/qr.jpeg)
