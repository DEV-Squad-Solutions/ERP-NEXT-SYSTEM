package com.devsquad.erp;

import android.content.ContentValues;
import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import com.getcapacitor.BridgeActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * The web app runs inside a WebView, which ignores window.print() and blob downloads.
 * This exposes two small native helpers to the page as window.ErpNative:
 *  - print(title): opens Android's print dialog (also "Save as PDF") for the current page
 *  - saveFile(name, mime, base64): saves a file to the Downloads folder
 */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView webView = getBridge().getWebView();
        webView.addJavascriptInterface(new NativeBridge(this, webView), "ErpNative");
    }

    static final class NativeBridge {
        private final Context context;
        private final WebView webView;

        NativeBridge(Context context, WebView webView) {
            this.context = context;
            this.webView = webView;
        }

        @JavascriptInterface
        public void print(final String title) {
            webView.post(() -> {
                PrintManager pm = (PrintManager) context.getSystemService(Context.PRINT_SERVICE);
                String name = (title == null || title.isEmpty()) ? "ERP" : title;
                pm.print(name, webView.createPrintDocumentAdapter(name), new PrintAttributes.Builder().build());
            });
        }

        @JavascriptInterface
        public boolean saveFile(String name, String mime, String base64) {
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_");
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                    values.put(MediaStore.Downloads.MIME_TYPE, mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    android.net.Uri uri = context.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) return false;
                    try (OutputStream out = context.getContentResolver().openOutputStream(uri)) {
                        out.write(data);
                    }
                } else {
                    File dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    try (FileOutputStream out = new FileOutputStream(new File(dir, safe))) {
                        out.write(data);
                    }
                }
                webView.post(() -> Toast.makeText(context, "Saved to Downloads: " + safe, Toast.LENGTH_LONG).show());
                return true;
            } catch (Exception e) {
                webView.post(() -> Toast.makeText(context, "Could not save the file", Toast.LENGTH_LONG).show());
                return false;
            }
        }
    }
}
