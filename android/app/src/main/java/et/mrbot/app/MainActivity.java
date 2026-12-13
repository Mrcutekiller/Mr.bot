package et.mrbot.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * The phone app: a WebView over the bundled UI, talking to a Mr.bot server's
 * Bot API (POST /hooks/api/bots/{botId}/messages with a Bearer key).
 *
 * The connection details live in SharedPreferences and are handed to the page
 * on load; the page never sees them in a URL.
 */
public class MainActivity extends Activity {

    private WebView web;
    private SharedPreferences prefs;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences("mrbot", MODE_PRIVATE);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient());
        web.setBackgroundColor(0xFFFFFFFF);
        web.addJavascriptInterface(new Bridge(), "MrBotNative");

        setContentView(web);
        web.loadUrl("file:///android_asset/app.html");
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.mrbotBack && window.mrbotBack()", value -> {
            if (!"true".equals(value)) {
                MainActivity.super.onBackPressed();
            }
        });
    }

    private void callJs(final String fn, final String payload) {
        runOnUiThread(() -> web.evaluateJavascript(
                "window." + fn + "(" + JSONObject.quote(payload) + ")", null));
    }

    /** Exposed to the page as window.MrBotNative. */
    private class Bridge {

        @JavascriptInterface
        public String loadConfig() {
            JSONObject o = new JSONObject();
            try {
                o.put("server", prefs.getString("server", ""));
                o.put("botId", prefs.getString("botId", ""));
                o.put("key", prefs.getString("key", ""));
                o.put("name", prefs.getString("name", "Mr.bot"));
            } catch (Exception ignored) {
            }
            return o.toString();
        }

        @JavascriptInterface
        public void saveConfig(String server, String botId, String key, String name) {
            prefs.edit()
                    .putString("server", trimSlash(server))
                    .putString("botId", botId.trim())
                    .putString("key", key.trim())
                    .putString("name", name.trim().isEmpty() ? "Mr.bot" : name.trim())
                    .apply();
        }

        @JavascriptInterface
        public void send(String message, String thread) {
            final String server = trimSlash(prefs.getString("server", ""));
            final String botId = prefs.getString("botId", "");
            final String key = prefs.getString("key", "");
            if (server.isEmpty() || botId.isEmpty() || key.isEmpty()) {
                callJs("onNativeError", "Connect a server first.");
                return;
            }
            new Thread(() -> {
                try {
                    JSONObject body = new JSONObject();
                    body.put("message", message);
                    if (thread != null && !thread.isEmpty()) {
                        body.put("thread", thread);
                    }
                    body.put("wait", 50);

                    URL url = new URL(server + "/hooks/api/bots/" + botId + "/messages");
                    HttpURLConnection c = (HttpURLConnection) url.openConnection();
                    c.setRequestMethod("POST");
                    c.setConnectTimeout(20000);
                    c.setReadTimeout(90000);
                    c.setRequestProperty("Content-Type", "application/json");
                    c.setRequestProperty("Authorization", "Bearer " + key);
                    c.setDoOutput(true);

                    try (OutputStream os = c.getOutputStream()) {
                        os.write(body.toString().getBytes(StandardCharsets.UTF_8));
                    }

                    int code = c.getResponseCode();
                    InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                    StringBuilder sb = new StringBuilder();
                    if (in != null) {
                        try (BufferedReader r = new BufferedReader(
                                new InputStreamReader(in, StandardCharsets.UTF_8))) {
                            String line;
                            while ((line = r.readLine()) != null) sb.append(line);
                        }
                    }
                    c.disconnect();

                    if (code >= 400) {
                        callJs("onNativeError", "Server said " + code + ": " + sb);
                    } else {
                        callJs("onNativeReply", sb.toString());
                    }
                } catch (Exception e) {
                    callJs("onNativeError", String.valueOf(e.getMessage()));
                }
            }).start();
        }
    }

    private static String trimSlash(String s) {
        String v = s == null ? "" : s.trim();
        while (v.endsWith("/")) v = v.substring(0, v.length() - 1);
        return v;
    }
}
