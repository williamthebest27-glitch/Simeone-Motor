/* Tipi minimi della libreria «qrcode» (usiamo solo create). */
declare module 'qrcode' {
  export interface QRMatrix {
    size: number;
    get(row: number, col: number): number | boolean;
  }
  export interface QRCodeData {
    modules: QRMatrix;
    version: number;
  }
  export function create(text: string, options?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }): QRCodeData;
  const QRCode: { create: typeof create };
  export default QRCode;
}
