package com.mrbot.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import android.content.Intent;
import android.speech.RecognizerIntent;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

public class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQUEST = 1001;
    private static final int PERMISSION_REQUEST = 1002;
    private static final int REQUEST_VOICE = 1003;
    private static final String PREFS = "mrbot_prefs";
    private static final String KEY_URL = "server_url";
    private static final String LOCAL_HOME = "file:///android_asset/index.html";
    private static final String BRIDGE = "MrBot";
    private static final int PC_PORT = 8799;
    /** Public: the pairing code is the credential, and the exchange is single-use behind lockout. */
    private static final String PAIR_PATH = "/api/auth/pair";

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#e9e9ec"));
        getWindow().setNavigationBarColor(Color.parseColor("#ffffff"));
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#e9e9ec"));

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                if ("http".equals(scheme) || "https".equals(scheme) || "file".equals(scheme)) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null)
                    filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), FILE_CHOOSER_REQUEST);
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> request.grant(request.getResources()));
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype,
                    long contentLength) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {
                }
            }
        });

        webView.addJavascriptInterface(new PhoneBridge(), BRIDGE);

        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        requestRuntimePermissions();
        webView.loadUrl(getSavedUrl());
    }

    private String getSavedUrl() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        String saved = prefs.getString(KEY_URL, "");
        return saved.isEmpty() ? LOCAL_HOME : saved;
    }

    private void saveServer(String url) {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_URL, url == null ? "" : url).apply();
    }

    private void requestRuntimePermissions() {
        try {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED
                    || checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[] {
                        Manifest.permission.RECORD_AUDIO,
                        Manifest.permission.CAMERA
                }, PERMISSION_REQUEST);
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST && filePathCallback != null) {
            Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }
        if (requestCode == REQUEST_VOICE) {
            String spoken = "";
            if (resultCode == RESULT_OK && data != null) {
                List<String> matches = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                if (matches != null && !matches.isEmpty())
                    spoken = matches.get(0);
            }
            final String words = spoken;
            if (webView != null)
                webView.evaluateJavascript("window.onVoiceResult && window.onVoiceResult(" + JSONObject.quote(words) + ")", null);
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        String url = webView == null ? null : webView.getUrl();
        if (url != null && url.startsWith("file:")) {
            webView.evaluateJavascript("(window.onHardwareBack && window.onHardwareBack()) || false", value -> {
                if (!"true".equals(value)) runOnUiThread(() -> finish());
            });
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    public class PhoneBridge {

        @JavascriptInterface
        public boolean hasSession() {
            String server = normalizeServer(getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_URL, ""));
            if (server.isEmpty())
                return false;
            String cookie = CookieManager.getInstance().getCookie(server);
            return cookie != null && !cookie.isEmpty();
        }

        @JavascriptInterface
        public String savedServer() {
            return normalizeServer(getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_URL, ""));
        }

        /** Asks the phone to listen, and hands the words back through window.onVoiceResult. */
        @JavascriptInterface
        public void listen() {
            runOnUiThread(() -> {
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak to Mr.bot");
                try {
                    startActivityForResult(intent, REQUEST_VOICE);
                } catch (RuntimeException notInstalled) {
                    webView.evaluateJavascript("window.onVoiceResult && window.onVoiceResult('')", null);
                }
            });
        }

        @JavascriptInterface
        public void login(final String email, final String password, final String server, final String callback) {
            runAuth("/api/auth/login", email, password, server, callback);
        }

        @JavascriptInterface
        public void signup(final String email, final String password, final String server, final String callback) {
            runAuth("/api/auth/signup", email, password, server, callback);
        }

        /** Redeems a scanned or typed pairing text. No password: the code the PC is showing is the credential. */
        @JavascriptInterface
        public void pair(final String text, final String server, final String callback) {
            runPair(text, server, callback);
        }

        @JavascriptInterface
        public void openWorkspace(final String url) {
            final String base = normalizeServer(url);
            if (base.isEmpty())
                return;
            saveServer(base);
            runOnUiThread(() -> webView.loadUrl(base));
        }

        @JavascriptInterface
        public void signOut() {
            saveServer("");
            runOnUiThread(() -> CookieManager.getInstance().removeAllCookies(value -> CookieManager.getInstance().flush()));
        }
    }

    private void runAuth(final String path, final String email, final String password, final String server,
            final String callback) {
        new Thread(() -> {
            final String result = authRequest(path, email, password, server);
            runOnUiThread(() -> webView.evaluateJavascript("window." + callback + "(" + result + ")", null));
        }, "mrbot-auth").start();
    }

    private String authRequest(String path, String email, String password, String server) {
        LinkedHashSet<String> known = new LinkedHashSet<>();
        String given = normalizeServer(server);
        String saved = normalizeServer(getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_URL, ""));
        if (!given.isEmpty())
            known.add(given);
        if (!saved.isEmpty())
            known.add(saved);
        String answered = tryServers(new ArrayList<>(known), path, email, password);
        if (answered != null)
            return answered;
        String scanned = tryServers(discoverServers(), path, email, password);
        return scanned != null ? scanned : errorJson("unreachable", "No PC found on this network.");
    }

    /** null means not one of these servers answered at all — try the network scan next. */
    private String tryServers(List<String> servers, String path, String email, String password) {
        String lastError = null;
        boolean anyAnswered = false;
        for (String base : servers) {
            HttpResult result;
            try {
                result = postJson(base + path, authBody(email, password));
            } catch (IOException e) {
                continue;
            }
            anyAnswered = true;
            if (result.code == 200 || result.code == 201) {
                acceptSession(base, result.cookie);
                return okJson(base);
            }
            String message = errorMessage(result.body);
            if (result.code == 401)
                return errorJson("auth", message);
            if (result.code == 400)
                return errorJson("invalid", message);
            if (result.code == 409)
                return errorJson("exists", message);
            lastError = message;
        }
        return anyAnswered ? errorJson("server", lastError != null ? lastError : "Your PC answered with an error.")
                : null;
    }

    private void runPair(final String text, final String server, final String callback) {
        new Thread(() -> {
            final String result = pairRequest(text, server);
            runOnUiThread(() -> webView.evaluateJavascript("window." + callback + "(" + result + ")", null));
        }, "mrbot-pair").start();
    }

    /** The scanned text carries the PC's own address, so only a code without one goes looking for a PC that knows it. */
    private String pairRequest(String text, String server) {
        String given = pairAddress(text);
        if (!given.isEmpty()) {
            try {
                return pairOn(given, text);
            } catch (IOException e) {
                return errorJson("unreachable", "That PC did not answer.");
            }
        }
        LinkedHashSet<String> candidates = new LinkedHashSet<>();
        String typed = normalizeServer(server);
        String saved = normalizeServer(getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_URL, ""));
        if (!typed.isEmpty())
            candidates.add(typed);
        if (!saved.isEmpty())
            candidates.add(saved);
        candidates.addAll(discoverServers());
        String lastError = null;
        boolean anyAnswered = false;
        for (String base2 : candidates) {
            HttpResult result;
            try {
                result = postJson(base2 + PAIR_PATH, pairBody(text));
            } catch (IOException e) {
                continue;
            }
            anyAnswered = true;
            if (result.code == 200) {
                acceptSession(base2, result.cookie);
                return okJson(base2);
            }
            String message = errorMessage(result.body);
            // 401 only says this PC does not know the code; another one on the network still might.
            if (result.code != 401)
                return errorJson(pairError(result.code), message);
            lastError = message;
        }
        if (!anyAnswered)
            return errorJson("unreachable", "No PC found on this network.");
        return errorJson("pair", lastError != null ? lastError : "That pairing code was not accepted.");
    }

    private String pairOn(String base, String text) throws IOException {
        HttpResult result = postJson(base + PAIR_PATH, pairBody(text));
        if (result.code == 200) {
            acceptSession(base, result.cookie);
            return okJson(base);
        }
        return errorJson(pairError(result.code), errorMessage(result.body));
    }

    /** `openmausbot://pair?address=host:port`, else an http(s) link's origin. Empty when the text names no PC. */
    private static String pairAddress(String text) {
        String value = text == null ? "" : text.trim();
        if (value.startsWith("openmausbot:")) {
            int at = value.indexOf("address=");
            if (at >= 0) {
                String rest = value.substring(at + 8);
                int end = rest.indexOf('&');
                String address = urlDecode(end >= 0 ? rest.substring(0, end) : rest);
                if (!address.isEmpty())
                    return normalizeServer(address.contains("://") ? address : "http://" + address);
            }
        }
        if (value.startsWith("http://") || value.startsWith("https://")) {
            int scheme = value.indexOf("://");
            int slash = value.indexOf('/', scheme + 3);
            return normalizeServer(slash >= 0 ? value.substring(0, slash) : value);
        }
        return "";
    }

    private static String urlDecode(String value) {
        try {
            return URLDecoder.decode(value, "UTF-8");
        } catch (Exception e) {
            return value;
        }
    }

    private static String pairBody(String text) {
        try {
            JSONObject body = new JSONObject();
            body.put("code", text == null ? "" : text.trim());
            body.put("cookie", true);
            body.put("label", "Mr.bot phone");
            return body.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    private static String pairError(int status) {
        if (status == 401 || status == 403)
            return "pair";
        if (status == 429)
            return "rate";
        if (status == 400 || status == 415)
            return "invalid";
        return "server";
    }

    private void acceptSession(String server, String cookie) {
        if (cookie != null && !cookie.isEmpty()) {
            CookieManager manager = CookieManager.getInstance();
            manager.setCookie(server, cookie);
            manager.flush();
        }
        saveServer(server);
    }

    /** The PC binds 127.0.0.1 unless remote access is on, so look for :8799 on this Wi-Fi's /24. */
    private List<String> discoverServers() {
        LinkedHashSet<String> found = new LinkedHashSet<>();
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            Network network = cm == null ? null : cm.getActiveNetwork();
            LinkProperties props = network == null ? null : cm.getLinkProperties(network);
            if (props == null)
                return new ArrayList<>(found);
            Inet4Address self = null;
            for (LinkAddress address : props.getLinkAddresses()) {
                InetAddress addr = address.getAddress();
                if (addr instanceof Inet4Address && !addr.isLoopbackAddress())
                    self = (Inet4Address) addr;
            }
            if (self == null)
                return new ArrayList<>(found);
            byte[] b = self.getAddress();
            int base = ((b[0] & 0xff) << 24) | ((b[1] & 0xff) << 16) | ((b[2] & 0xff) << 8) | (b[3] & 0xff);
            base &= 0xffffff00;
            java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(64);
            List<Future<String>> pending = new ArrayList<>();
            for (int i = 1; i <= 254; i++) {
                final int host = base | i;
                pending.add(pool.submit(() -> {
                    String ip = (host >>> 24) + "." + ((host >>> 16) & 0xff) + "." + ((host >>> 8) & 0xff) + "."
                            + (host & 0xff);
                    try (Socket socket = new Socket()) {
                        socket.connect(new InetSocketAddress(ip, PC_PORT), 400);
                        return "http://" + ip + ":" + PC_PORT;
                    } catch (IOException e) {
                        return null;
                    }
                }));
            }
            for (Future<String> future : pending) {
                try {
                    String url = future.get(2, TimeUnit.SECONDS);
                    if (url != null)
                        found.add(url);
                } catch (Exception ignored) {
                }
            }
            pool.shutdownNow();
        } catch (Exception ignored) {
        }
        return new ArrayList<>(found);
    }

    private static String normalizeServer(String url) {
        if (url == null)
            return "";
        String s = url.trim();
        if (s.isEmpty())
            return "";
        if (!s.startsWith("http://") && !s.startsWith("https://"))
            s = "http://" + s;
        while (s.endsWith("/"))
            s = s.substring(0, s.length() - 1);
        return s;
    }

    private static String authBody(String email, String password) {
        try {
            JSONObject body = new JSONObject();
            body.put("email", email == null ? "" : email.trim());
            body.put("password", password == null ? "" : password);
            body.put("label", "Mr.bot phone");
            return body.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    private static String okJson(String server) {
        try {
            JSONObject out = new JSONObject();
            out.put("ok", true);
            out.put("server", server);
            return out.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"code\":\"server\",\"error\":\"internal error\"}";
        }
    }

    private static String errorJson(String code, String error) {
        try {
            JSONObject out = new JSONObject();
            out.put("ok", false);
            out.put("code", code);
            out.put("error", error);
            return out.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"code\":\"server\",\"error\":\"internal error\"}";
        }
    }

    private static String errorMessage(String body) {
        if (body == null || body.isEmpty())
            return "Your PC answered with an error.";
        try {
            String message = new JSONObject(body).optString("error", "");
            return message.isEmpty() ? "Your PC answered with an error." : message;
        } catch (Exception e) {
            return "Your PC answered with an error.";
        }
    }

    private static class HttpResult {
        final int code;
        final String cookie;
        final String body;

        HttpResult(int code, String cookie, String body) {
            this.code = code;
            this.cookie = cookie;
            this.body = body;
        }
    }

    private static HttpResult postJson(String url, String body) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        try {
            conn.setConnectTimeout(2500);
            conn.setReadTimeout(6000);
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("User-Agent", "MrBotAndroid/1.1");
            byte[] data = body.getBytes(StandardCharsets.UTF_8);
            try (OutputStream out = conn.getOutputStream()) {
                out.write(data);
            }
            int code = conn.getResponseCode();
            String cookie = conn.getHeaderField("Set-Cookie");
            InputStream stream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            return new HttpResult(code, cookie, readAll(stream));
        } finally {
            conn.disconnect();
        }
    }

    private static String readAll(InputStream stream) {
        if (stream == null)
            return "";
        StringBuilder text = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null)
                text.append(line);
        } catch (IOException ignored) {
        }
        return text.toString();
    }
}
