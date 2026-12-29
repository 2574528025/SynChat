package com.nutomic.syncthingandroid.activities;

import android.annotation.SuppressLint;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.nutomic.syncthingandroid.R;
import com.nutomic.syncthingandroid.model.Connection;
import com.nutomic.syncthingandroid.model.Device;
import com.nutomic.syncthingandroid.model.Folder;
import com.nutomic.syncthingandroid.model.SharedWithDevice;
import com.nutomic.syncthingandroid.service.RestApi;
import com.nutomic.syncthingandroid.util.FileUtils;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.List;
import java.util.Locale;

/**
 * SynChat UI: a chat-style front end for the local Syncthing instance.
 * Talks to Syncthing through the bound RestApi (no need to handle api key / TLS).
 */
public class ChatActivity extends SyncthingActivity {

    private static final String TAG = "SynChatActivity";
    private static final String FOLDER_PREFIX = "chat-";

    private WebView mWebView;
    private final Gson mGson = new Gson();
    private final Handler mMainHandler = new Handler(Looper.getMainLooper());
    private String mPendingFolderId = null;

    private final ActivityResultLauncher<String> mFilePicker =
            registerForActivityResult(new ActivityResultContracts.GetMultipleContents(), uris -> {
                if (uris == null || uris.isEmpty() || mPendingFolderId == null) {
                    callJs("window.onFilesSent && window.onFilesSent({ok:false,error:'未选择文件'})");
                    return;
                }
                new Thread(() -> sendFiles(mPendingFolderId, uris)).start();
            });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_chat);

        if (getSupportActionBar() != null) {
            getSupportActionBar().setTitle("SynChat · 文件传输");
            getSupportActionBar().setDisplayHomeAsUpEnabled(true);
        }

        mWebView = findViewById(R.id.chat_webview);
        mWebView.getSettings().setJavaScriptEnabled(true);
        mWebView.getSettings().setDomStorageEnabled(true);
        mWebView.getSettings().setAllowFileAccess(true);
        mWebView.setWebViewClient(new WebViewClient());
        mWebView.addJavascriptInterface(new ChatBridge(), "SynChat");
        mWebView.loadUrl("file:///android_asset/chat/index.html");
    }

    private void callJs(final String script) {
        mMainHandler.post(() -> {
            if (mWebView != null) {
                mWebView.evaluateJavascript(script, null);
            }
        });
    }

    private String jsString(String s) {
        return mGson.toJson(s == null ? "" : s);
    }

    /** Folder id used by SynChat desktop: chat- + first 7 chars of device id, upper case. */
    private String folderIdFor(String deviceId) {
        String shortId = deviceId.length() >= 7 ? deviceId.substring(0, 7) : deviceId;
        return FOLDER_PREFIX + shortId.toUpperCase(Locale.US);
    }

    /** Find a folder whose id matches the SynChat chat folder for a device. */
    private Folder findChatFolder(RestApi api, String deviceId) {
        String wanted = folderIdFor(deviceId);
        for (Folder f : api.getFolders()) {
            if (wanted.equals(f.id)) return f;
            if (f.id != null && f.id.startsWith(FOLDER_PREFIX) && f.label != null
                    && f.label.contains(deviceId.substring(0, Math.min(7, deviceId.length())))) {
                return f;
            }
        }
        return null;
    }

    private String folderPath(Folder folder) {
        if (folder == null) return "";
        String p = folder.path;
        if (p != null && p.startsWith("~/")) {
            p = p.replaceFirst("^~", FileUtils.getSyncthingTildeAbsolutePath());
        }
        return p == null ? "" : p;
    }

    // ---------------- JS Bridge ----------------
    public class ChatBridge {

        @JavascriptInterface
        public String engineStatus() {
            JsonObject o = new JsonObject();
            boolean ready = getApi() != null && getApi().isConfigLoaded();
            o.addProperty("ready", ready);
            return o.toString();
        }

        @JavascriptInterface
        public boolean ping() {
            return true;
        }

        @JavascriptInterface
        public String getMyId() {
            RestApi api = getApi();
            if (api == null) return "";
            Device local = api.getLocalDevice();
            return local == null ? "" : local.deviceID;
        }

        @JavascriptInterface
        public String getDevices() {
            JsonArray arr = new JsonArray();
            RestApi api = getApi();
            if (api == null) return arr.toString();
            List<Device> devices = api.getDevices(false);
            for (Device d : devices) {
                JsonObject o = new JsonObject();
                o.addProperty("id", d.deviceID);
                o.addProperty("name", (d.name == null || d.name.isEmpty())
                        ? d.deviceID.substring(0, Math.min(7, d.deviceID.length())) : d.name);
                Connection conn = api.getRemoteDeviceStatus(d.deviceID);
                o.addProperty("connected", conn != null && conn.connected);
                Folder folder = findChatFolder(api, d.deviceID);
                o.addProperty("folderId", folder == null ? folderIdFor(d.deviceID) : folder.id);
                o.addProperty("folderPath", folderPath(folder));
                arr.add(o);
            }
            return arr.toString();
        }

        @JavascriptInterface
        public String listFiles(String folderId) {
            JsonArray arr = new JsonArray();
            RestApi api = getApi();
            if (api == null || folderId == null) return arr.toString();
            Folder folder = api.getFolderByID(folderId);
            String path = folderPath(folder);
            if (path.isEmpty()) return arr.toString();
            File dir = new File(path);
            File[] files = dir.listFiles();
            if (files == null) return arr.toString();
            for (File f : files) {
                if (f.isDirectory() || f.getName().startsWith(".")) continue;
                JsonObject o = new JsonObject();
                o.addProperty("name", f.getName());
                o.addProperty("size", f.length());
                o.addProperty("mtime", f.lastModified());
                o.addProperty("status", "ok");
                o.addProperty("outgoing", false);
                arr.add(o);
            }
            // newest first
            java.util.Arrays.sort(files, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
            return arr.toString();
        }

        @JavascriptInterface
        public String addDevice(String deviceId, String name) {
            JsonObject result = new JsonObject();
            RestApi api = getApi();
            if (api == null) {
                result.addProperty("ok", false);
                result.addProperty("error", "传输引擎未就绪");
                return result.toString();
            }
            try {
                String id = deviceId.trim();
                String label = (name == null || name.trim().isEmpty())
                        ? id.substring(0, Math.min(7, id.length())) : name.trim();

                Device device = new Device();
                device.deviceID = id;
                device.name = label;
                device.addresses = new java.util.ArrayList<>();
                device.addresses.add("dynamic");
                api.updateDevice(device);

                // Create chat folder with the same id rule as desktop, if not present.
                String fid = folderIdFor(id);
                if (api.getFolderByID(fid) == null) {
                    Folder folder = new Folder();
                    folder.id = fid;
                    folder.label = "SynChat-" + label;
                    folder.type = "sendreceive";
                    // Use "~" so Syncthing resolves the app's accessible root itself.
                    folder.path = "~/SynChat/" + fid;
                    SharedWithDevice swd = new SharedWithDevice();
                    swd.deviceID = id;
                    folder.addDevice(swd);
                    api.addFolder(folder);
                }
                result.addProperty("ok", true);
            } catch (Exception e) {
                Log.e(TAG, "addDevice failed", e);
                result.addProperty("ok", false);
                result.addProperty("error", e.getMessage());
            }
            return result.toString();
        }

        @JavascriptInterface
        public void pickFile(String folderId) {
            mPendingFolderId = folderId;
            mMainHandler.post(() -> mFilePicker.launch("*/*"));
        }

        @JavascriptInterface
        public void copyToClipboard(String text) {
            mMainHandler.post(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("SynChat", text));
                }
            });
        }
    }

    // ---------------- File sending ----------------
    private void sendFiles(String folderId, List<Uri> uris) {
        int count = 0;
        String error = null;
        try {
            RestApi api = getApi();
            Folder folder = api == null ? null : api.getFolderByID(folderId);
            String path = folderPath(folder);
            if (path.isEmpty()) {
                error = "找不到共享文件夹";
            } else {
                File dir = new File(path);
                if (!dir.exists()) dir.mkdirs();
                for (Uri uri : uris) {
                    String name = getDisplayName(uri);
                    if (name == null || name.isEmpty()) name = "file_" + System.currentTimeMillis();
                    File dest = uniqueFile(dir, name);
                    try (InputStream in = getContentResolver().openInputStream(uri);
                         OutputStream out = new FileOutputStream(dest)) {
                        if (in == null) continue;
                        byte[] buf = new byte[64 * 1024];
                        int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                        count++;
                    }
                }
                if (api != null) api.rescanAll();
            }
        } catch (Exception e) {
            Log.e(TAG, "sendFiles failed", e);
            error = e.getMessage();
        }
        final int c = count;
        final String err = error;
        mMainHandler.post(() -> {
            if (err == null) {
                callJs("window.onFilesSent && window.onFilesSent({ok:true,count:" + c + "})");
                Toast.makeText(ChatActivity.this, "已发送 " + c + " 个文件", Toast.LENGTH_SHORT).show();
            } else {
                callJs("window.onFilesSent && window.onFilesSent({ok:false,error:" + jsString(err) + "})");
                Toast.makeText(ChatActivity.this, "发送失败：" + err, Toast.LENGTH_SHORT).show();
            }
        });
    }

    private String getDisplayName(Uri uri) {
        String name = null;
        try (android.database.Cursor c = getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) name = c.getString(idx);
            }
        } catch (Exception ignored) {}
        if (name == null) {
            String p = uri.getPath();
            if (p != null) name = new File(p).getName();
        }
        return name;
    }

    private File uniqueFile(File dir, String name) {
        File f = new File(dir, name);
        if (!f.exists()) return f;
        int dot = name.lastIndexOf('.');
        String base = dot > 0 ? name.substring(0, dot) : name;
        String ext = dot > 0 ? name.substring(dot) : "";
        int i = 1;
        while (f.exists()) {
            f = new File(dir, base + "_" + (i++) + ext);
        }
        return f;
    }

    @Override
    public boolean onSupportNavigateUp() {
        finish();
        return true;
    }
}
