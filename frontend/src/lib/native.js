/**
 * Helpers for the Android app (Capacitor WebView). In a normal browser they fall back to the usual
 * behaviour, so the website is unchanged. The native side is android/.../MainActivity.java (window.ErpNative).
 */
export const isNativeApp = () => typeof window !== "undefined" && !!window.ErpNative;

/** Print the current screen. The WebView ignores window.print(), so the app opens Android's print dialog. */
export function printPage(title) {
  if (isNativeApp()) window.ErpNative.print(title || document.title || "ERP");
  else window.print();
}

const toBase64 = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

/** Save a Blob as a file: the Downloads folder in the app, a normal download in the browser. */
export async function saveBlob(fileName, blob) {
  if (isNativeApp()) {
    return window.ErpNative.saveFile(fileName, blob.type || "application/octet-stream", await toBase64(blob));
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(a.href);
  return true;
}
