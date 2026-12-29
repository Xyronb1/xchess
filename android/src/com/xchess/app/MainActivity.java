package com.xchess.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Xchess Android kabuğu. Oyunun tüm dosyaları APK içindeki assets/public klasöründedir;
 * WebView bunları https://appassets.androidplatform.net/ adresinden sunar ve ağa hiç çıkmaz;
 * ağı yalnızca {@link Updater} (güncelleme) ve {@link Lan} (aynı Wi-Fi'da oyun) kullanır.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + HOST + "/index.html";
    private static final int REQ_OPEN_FILE = 1;
    private static final int REQ_SAVE_FILE = 2;

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingSaveText;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        window.setStatusBarColor(Color.BLACK);
        window.setNavigationBarColor(Color.BLACK);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        keepPersonalFiles();
        if (savedInstanceState == null) Updater.get(this).check();
        setupEdgeToEdge(window, root);
        requestHighRefreshRate(window);
        setupWebView();
        // Rakibin hamlesi gelince sayfa beklemeden okusun
        Lan.get(this).listener(new Runnable() {
            @Override
            public void run() {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (web != null) web.evaluateJavascript("window.xchessLanChanged&&xchessLanChanged()", null);
                    }
                });
            }
        });

        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) {
            web.loadUrl(START_URL);
        }
    }

    /**
     * 90/120 Hz ekranlarda en yüksek yenileme hızını ister. Birçok telefon, istemeyen uygulamaları
     * 60 Hz'de tutar; WebView animasyonları ve kaydırma bu yüzden takılır gibi görünür.
     */
    @SuppressWarnings("deprecation")
    private void requestHighRefreshRate(Window window) {
        if (Build.VERSION.SDK_INT < 23) return;
        try {
            Display display = getWindowManager().getDefaultDisplay();
            Display.Mode current = display.getMode();
            Display.Mode best = current;
            for (Display.Mode m : display.getSupportedModes()) {
                boolean sameSize = m.getPhysicalWidth() == current.getPhysicalWidth()
                        && m.getPhysicalHeight() == current.getPhysicalHeight();
                if (sameSize && m.getRefreshRate() > best.getRefreshRate()) best = m;
            }
            WindowManager.LayoutParams params = window.getAttributes();
            params.preferredDisplayModeId = best.getModeId();
            if (Build.VERSION.SDK_INT >= 30) params.preferredRefreshRate = best.getRefreshRate();
            window.setAttributes(params);
        } catch (RuntimeException ignored) {
            // bazı cihazlar mod listesini vermez: varsayılan hızda devam
        }
    }

    /** Her sürümde ekranın tamamına çizer, sistem çubukları ve klavye kadar iç boşluk bırakır. */
    @SuppressWarnings("deprecation")
    private void setupEdgeToEdge(Window window, View root) {
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
        } else {
            root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                if (Build.VERSION.SDK_INT >= 30) {
                    Insets i = insets.getInsets(WindowInsets.Type.systemBars()
                            | WindowInsets.Type.displayCutout()
                            | WindowInsets.Type.ime());
                    v.setPadding(i.left, i.top, i.right, i.bottom);
                } else {
                    v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                            insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
                }
                return insets;
            }
        });
    }

    private void setupWebView() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        // Akıcılık: ekran dışı kısımlar önceden çizilir (kaydırmada boş/takılan kare olmaz)
        s.setOffscreenPreRaster(true);
        if (Build.VERSION.SDK_INT >= 26) {
            // WebView çizim süreci önplandayken yüksek öncelikli, arka planda pil için düşer
            web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);
        }
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);

        web.addJavascriptInterface(new Bridge(), "XchessAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse own = serveAsset(request.getUrl());
                return own != null ? own : notFound(); // başka adres: ağa çıkmadan reddet
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (HOST.equals(uri.getHost())) return false;
                // Dış bağlantılar (varsa) uygulama içinde değil, tarayıcıda açılır
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException ignored) {
                    // açacak uygulama yoksa yok say
                }
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // Bellek yetmezliğinde WebView süreci kapanırsa uygulama çökmesin, yeniden açılsın
                recreate();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(intent, null), REQ_OPEN_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    callback.onReceiveValue(null);
                    return false;
                }
                return true;
            }
        });
    }

    /** APK içindeki assets/public dosyasını sunar. Başka adreslere dokunmaz. */
    private WebResourceResponse serveAsset(Uri uri) {
        if (uri == null || !HOST.equals(uri.getHost())) return null;
        String path = uri.getPath();
        if (path == null || path.isEmpty() || path.equals("/")) path = "/index.html";
        if (path.endsWith("/")) path += "index.html";
        if (path.contains("..") || path.contains("\\")) return notFound();
        String assetPath = "public" + path;
        try {
            InputStream in = getAssets().open(assetPath);
            String mime = mimeFor(path);
            String encoding = mime.startsWith("text/") || mime.equals("application/json") || mime.equals("image/svg+xml") ? "utf-8" : null;
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            headers.put("X-Content-Type-Options", "nosniff");
            return new WebResourceResponse(mime, encoding, 200, "OK", headers, in);
        } catch (IOException e) {
            return personalFile(path);
        }
    }

    // Kişiye özel dosyalar yalnızca kendi derlemesinde bulunur (tools/build-apk.mjs LOCAL_ONLY); güncelleme dağıtım
    // sürümünü getirir. İlk açılışta uygulamanın klasörüne kopyalanır, sonraki sürümler oradan sunar.
    private static final String PERSONAL = "/img/wood-custom.jpg";

    private File personalCopy() { return new File(getFilesDir(), "wood-custom.jpg"); }

    private void keepPersonalFiles() {
        try (InputStream in = getAssets().open("public" + PERSONAL)) {
            if (personalCopy().length() == in.available()) return;
            try (OutputStream out = new FileOutputStream(personalCopy())) {
                byte[] buf = new byte[8192];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            }
        } catch (IOException ignored) {
            // dağıtım sürümünde bu dosya yok
        }
    }

    private WebResourceResponse personalFile(String path) {
        if (!PERSONAL.equals(path) || !personalCopy().exists()) return notFound();
        try {
            return new WebResourceResponse("image/jpeg", null, new FileInputStream(personalCopy()));
        } catch (IOException e) {
            return notFound();
        }
    }

    private static WebResourceResponse notFound() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers,
                new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeFor(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".ico")) return "image/x-icon";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }

    /** JS tarafı: window.XchessAndroid.saveFile(ad, metin) -> kullanıcının seçtiği yere kaydeder. */
    private class Bridge {
        /** Wi-Fi oyunu durumu (JSON); public/js/lan.js okur. since: sayfanın gördüğü son mesaj, -1 mesaj istemez. */
        @JavascriptInterface
        public String lanState(int since) {
            return Lan.get(MainActivity.this).state(since);
        }

        /** host | scan | join | send | stop; json: isteğin gövdesi. */
        @JavascriptInterface
        public void lanAction(String what, String json) {
            Lan.get(MainActivity.this).action(what, json);
        }

        /** Güncelleme durumu (JSON); public/js/updater.js okur. */
        @JavascriptInterface
        public String updateState() {
            return Updater.get(MainActivity.this).state();
        }

        /** check: yeniden bak, install: indir ve kur, quit: uygulamayı kapat. */
        @JavascriptInterface
        public void updateAction(final String what) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if ("check".equals(what)) Updater.get(MainActivity.this).check();
                    else if ("install".equals(what)) Updater.get(MainActivity.this).install(MainActivity.this);
                    else if ("quit".equals(what)) finishAndRemoveTask();
                }
            });
        }

        @JavascriptInterface
        public void saveFile(final String name, final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    pendingSaveText = text;
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(name.toLowerCase(Locale.ROOT).endsWith(".json") ? "application/json" : "text/plain");
                    intent.putExtra(Intent.EXTRA_TITLE, name);
                    try {
                        startActivityForResult(intent, REQ_SAVE_FILE);
                    } catch (ActivityNotFoundException e) {
                        pendingSaveText = null;
                        toast(false);
                    }
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_OPEN_FILE) {
            if (fileCallback != null) {
                Uri[] result = null;
                if (resultCode == RESULT_OK && data != null && data.getData() != null) result = new Uri[]{data.getData()};
                fileCallback.onReceiveValue(result);
                fileCallback = null;
            }
        } else if (requestCode == REQ_SAVE_FILE) {
            String text = pendingSaveText;
            pendingSaveText = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null || text == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                if (out == null) throw new IOException("akış yok");
                out.write(text.getBytes(StandardCharsets.UTF_8));
                toast(true);
            } catch (IOException | SecurityException e) {
                toast(false);
            }
        }
    }

    private void toast(boolean ok) {
        String lang = Locale.getDefault().getLanguage();
        String msg;
        if ("tr".equals(lang)) msg = ok ? "Kaydedildi" : "Kaydedilemedi";
        else if ("ru".equals(lang)) msg = ok ? "Сохранено" : "Не удалось сохранить";
        else msg = ok ? "Saved" : "Could not save";
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        // Geri tuşu önce oyun içindeki sayfa geçmişinde geri gider
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (web != null) web.saveState(outState);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        Updater.get(this).resumed();
    }

    @Override
    protected void onDestroy() {
        if (isFinishing()) Lan.get(this).close();
        if (web != null) {
            if (web.getParent() instanceof android.view.ViewGroup) ((android.view.ViewGroup) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
