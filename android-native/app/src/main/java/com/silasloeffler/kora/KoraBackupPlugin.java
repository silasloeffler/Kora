package com.silasloeffler.kora;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "KoraBackup")
public class KoraBackupPlugin extends Plugin {

    private static final String DEFAULT_FILENAME = "kora-backup.json";
    private static final String DEFAULT_MIME_TYPE = "application/json";
    private static final String PENDING_BACKUP_FILE = "kora_pending_backup.tmp";

    private static String sanitizeFilename(String raw) {
        if (raw == null) return DEFAULT_FILENAME;
        String safe = raw.trim().replaceAll("[^a-zA-Z0-9._-]", "_").replaceAll("^\\.+", "");
        return safe.isEmpty() ? DEFAULT_FILENAME : safe;
    }

    private OutputStream openWriteStream(Uri uri) throws IOException {
        try {
            OutputStream wt = getContext().getContentResolver().openOutputStream(uri, "wt");
            if (wt != null) return wt;
        } catch (Exception ignored) {
            // Some cloud DocumentsProviders (e.g. Drive) reject "wt" mode; fall back to "w"
        }
        try {
            OutputStream w = getContext().getContentResolver().openOutputStream(uri, "w");
            if (w != null) return w;
        } catch (Exception ignored) {
            // Fall back to default single-argument openOutputStream
        }
        OutputStream fallback = getContext().getContentResolver().openOutputStream(uri);
        if (fallback == null) {
            throw new IOException("ContentResolver returned null OutputStream");
        }
        return fallback;
    }

    private File getPendingBackupFile() {
        return new File(getContext().getCacheDir(), PENDING_BACKUP_FILE);
    }

    private static byte[] readFileBytes(File file) throws IOException {
        try (InputStream in = new FileInputStream(file);
             ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
            byte[] chunk = new byte[8192];
            int read;
            while ((read = in.read(chunk)) != -1) {
                buffer.write(chunk, 0, read);
            }
            return buffer.toByteArray();
        }
    }

    private void deletePendingBackupQuietly() {
        try {
            File tmp = getPendingBackupFile();
            if (tmp.exists()) {
                //noinspection ResultOfMethodCallIgnored
                tmp.delete();
            }
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void saveDocument(PluginCall call) {
        String content = call.getString("content");
        if (content == null) {
            call.reject("Missing backup content");
            return;
        }
        String safeFilename = sanitizeFilename(call.getString("filename", DEFAULT_FILENAME));
        String mimeType = call.getString("mimeType", DEFAULT_MIME_TYPE);
        if (mimeType == null || mimeType.trim().isEmpty()) {
            mimeType = DEFAULT_MIME_TYPE;
        }

        try {
            byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
            try (FileOutputStream fos = new FileOutputStream(getPendingBackupFile())) {
                fos.write(bytes);
                fos.flush();
            }
        } catch (Exception ignored) {
            // Non-fatal: call retains content unless OS clears memory
        }

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, safeFilename);

        startActivityForResult(call, intent, "handleSaveDocumentResult");
    }

    @ActivityCallback
    private void handleSaveDocumentResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            deletePendingBackupQuietly();
            return;
        }

        if (result == null
            || result.getResultCode() != Activity.RESULT_OK
            || result.getData() == null
            || result.getData().getData() == null) {
            deletePendingBackupQuietly();
            JSObject cancelled = new JSObject();
            cancelled.put("saved", false);
            cancelled.put("cancelled", true);
            call.resolve(cancelled);
            return;
        }

        Uri uri = result.getData().getData();
        String safeFilename = sanitizeFilename(call.getString("filename", DEFAULT_FILENAME));

        try {
            String inlineContent = call.getString("content");
            byte[] bytes;
            if (inlineContent != null) {
                bytes = inlineContent.getBytes(StandardCharsets.UTF_8);
            } else {
                File tmp = getPendingBackupFile();
                if (!tmp.exists()) {
                    call.reject("Backup-Daten nicht mehr verfügbar");
                    return;
                }
                bytes = readFileBytes(tmp);
            }

            try (OutputStream os = openWriteStream(uri)) {
                os.write(bytes);
                os.flush();
            }

            JSObject res = new JSObject();
            res.put("saved", true);
            res.put("cancelled", false);
            res.put("uri", uri.toString());
            res.put("filename", safeFilename);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Backup konnte nicht gespeichert werden: " + e.getMessage());
        } finally {
            deletePendingBackupQuietly();
        }
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        String content = call.getString("content");
        if (content == null) {
            call.reject("Missing backup content");
            return;
        }
        String safeFilename = sanitizeFilename(call.getString("filename", DEFAULT_FILENAME));
        String mimeType = call.getString("mimeType", DEFAULT_MIME_TYPE);
        if (mimeType == null || mimeType.trim().isEmpty()) {
            mimeType = DEFAULT_MIME_TYPE;
        }
        String title = call.getString("title", "Kora Backup teilen");

        try {
            File outFile = new File(getContext().getCacheDir(), safeFilename);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(content.getBytes(StandardCharsets.UTF_8));
                fos.flush();
            }

            Uri contentUri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                outFile
            );

            Intent sendIntent = new Intent(Intent.ACTION_SEND);
            sendIntent.setType(mimeType);
            sendIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
            sendIntent.putExtra(Intent.EXTRA_SUBJECT, safeFilename);
            sendIntent.setClipData(ClipData.newRawUri(safeFilename, contentUri));
            sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooser = Intent.createChooser(sendIntent, title);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Activity act = getActivity();
            if (act != null) {
                act.startActivity(chooser);
            } else {
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(chooser);
            }

            JSObject res = new JSObject();
            res.put("shared", true);
            res.put("filename", safeFilename);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Backup konnte nicht geteilt werden: " + e.getMessage());
        }
    }
}
