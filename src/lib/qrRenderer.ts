import QRCode from 'qrcode';

/**
 * Browser-only QR PNG Data URL renderer (kept separate from smartCodeAndQr.ts
 * so Cloudflare Workers / Edge bundles never pull Node built-ins from qrcode/pngjs).
 */
export async function renderQrDataUrl(text: string, width = 280): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}
