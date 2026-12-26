package com.ladu.exifscrambler;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQUEST = 1001;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportZoom(false);

        // Only the bundled page may load; no network navigation.
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return url == null || !url.startsWith("file:///android_asset/");
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;

                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("image/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                        params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                try {
                    startActivityForResult(intent, FILE_CHOOSER_REQUEST);
                    return true;
                } catch (Exception error) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this,
                            "No photo picker is available on this device.",
                            Toast.LENGTH_LONG).show();
                    return false;
                }
            }
        });

        webView.addJavascriptInterface(new SaveBridge(), "AndroidBridge");
        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != FILE_CHOOSER_REQUEST || filePathCallback == null) {
            return;
        }

        Uri[] result = null;
        if (resultCode == RESULT_OK && data != null) {
            List<Uri> uris = new ArrayList<Uri>();
            ClipData clipData = data.getClipData();
            if (clipData != null) {
                for (int i = 0; i < clipData.getItemCount(); i++) {
                    Uri uri = clipData.getItemAt(i).getUri();
                    if (uri != null) {
                        uris.add(uri);
                    }
                }
            } else if (data.getData() != null) {
                uris.add(data.getData());
            }
            if (!uris.isEmpty()) {
                result = uris.toArray(new Uri[uris.size()]);
            }
        }

        filePathCallback.onReceiveValue(result);
        filePathCallback = null;
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidBridge");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private String sanitizeFilename(String filename) {
        String safe = filename == null ? "clean-photo.jpg" : filename.trim();
        safe = safe.replaceAll("[^A-Za-z0-9._-]", "-");
        if (safe.length() == 0 || safe.equals(".") || safe.equals("..")) {
            safe = "clean-photo.jpg";
        }
        return safe;
    }

    private void showMessage(final String message) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, message, Toast.LENGTH_LONG).show();
            }
        });
    }

    private void setWebStatus(final String message) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView == null) {
                    return;
                }
                String escaped = message
                        .replace("\\", "\\\\")
                        .replace("'", "\\'")
                        .replace("\n", " ")
                        .replace("\r", " ");
                webView.evaluateJavascript(
                        "(function(){var el=document.getElementById('status');"
                                + "if(el){el.textContent='" + escaped + "';}})();",
                        null);
            }
        });
    }

    private class SaveBridge {
        @JavascriptInterface
        public void saveFile(String filename, String mimeType, String base64Data) {
            final String safeName = sanitizeFilename(filename);
            final String safeMime = mimeType == null || mimeType.length() == 0
                    ? "application/octet-stream" : mimeType;

            try {
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                String folder;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    saveToDownloads(safeName, safeMime, bytes);
                    folder = "Downloads/EXIF Scrambler";
                } else {
                    saveToAppDownloads(safeName, safeMime, bytes);
                    folder = "the app Downloads folder";
                }
                String message = "Saved " + safeName + " to " + folder + ".";
                showMessage(message);
                setWebStatus(message);
            } catch (Exception error) {
                String message = "Could not save " + safeName + ".";
                showMessage(message);
                setWebStatus(message);
            }
        }

        private void saveToDownloads(String filename, String mimeType, byte[] bytes)
                throws Exception {
            ContentResolver resolver = getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
            values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
            values.put(MediaStore.Downloads.RELATIVE_PATH,
                    Environment.DIRECTORY_DOWNLOADS + "/EXIF Scrambler");
            values.put(MediaStore.Downloads.IS_PENDING, 1);

            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                throw new IllegalStateException("Downloads entry could not be created.");
            }

            boolean completed = false;
            try {
                OutputStream output = resolver.openOutputStream(uri);
                if (output == null) {
                    throw new IllegalStateException("Downloads file could not be opened.");
                }
                try {
                    output.write(bytes);
                    output.flush();
                } finally {
                    output.close();
                }
                completed = true;
            } finally {
                ContentValues update = new ContentValues();
                update.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(uri, update, null, null);
                if (!completed) {
                    resolver.delete(uri, null, null);
                }
            }
        }

        private void saveToAppDownloads(String filename, String mimeType, byte[] bytes)
                throws Exception {
            File directory = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (directory == null) {
                directory = new File(getFilesDir(), "Downloads");
            }
            if (!directory.exists() && !directory.mkdirs()) {
                throw new IllegalStateException("Downloads folder could not be created.");
            }

            File outputFile = uniqueFile(directory, filename);
            FileOutputStream output = new FileOutputStream(outputFile);
            try {
                output.write(bytes);
                output.flush();
            } finally {
                output.close();
            }
            MediaScannerConnection.scanFile(
                    MainActivity.this,
                    new String[]{outputFile.getAbsolutePath()},
                    new String[]{mimeType},
                    null);
        }

        private File uniqueFile(File directory, String filename) {
            File candidate = new File(directory, filename);
            if (!candidate.exists()) {
                return candidate;
            }
            int dot = filename.lastIndexOf('.');
            String base = dot > 0 ? filename.substring(0, dot) : filename;
            String extension = dot > 0 ? filename.substring(dot) : "";
            int counter = 2;
            while (candidate.exists()) {
                candidate = new File(directory, base + "-" + counter + extension);
                counter++;
            }
            return candidate;
        }
    }
}
