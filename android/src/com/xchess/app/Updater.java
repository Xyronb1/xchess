package com.xchess.app;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.HashSet;
import java.util.Set;

import javax.net.ssl.HttpsURLConnection;

/**
 * Otomatik güncelleme (Android): GitHub'daki yeni sürümü bulur, sorulunca indirir ve sistemin paket kurucusuna verir.
 * Android 12+ uygulamanın kendini güncellemesinde ayrıca sormayabilir; eskilerde sistemin tek onay penceresi çıkar.
 *
 * Yayın bilgisi (update.json) RSA-SHA256 ile imzalıdır; imzası veya özeti tutmayan dosya kurulmaz. İlk üç güncelleme
 * ertelenebilir, dördüncüsü zorunludur. GitHub'a ulaşılamıyorsa oyun normal açılır.
 * Ekranı public/js/updater.js çizer; durumu {@link #state()} ile okur.
 */
final class Updater {
    private static final String TAG = "XchessUpdate";
    private static final String BASE_URL = "https://github.com/Xyronb1/xchess/releases/";
    /** Gizli anahtar repoda değil (tools/release.mjs); burada yalnızca doğrulamaya yarayan açık anahtar durur. */
    private static final String PUBLIC_KEY = 
            "MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAwW7DPW7/74YqNgmV9p+r0va9kBzZvDgn7HLo6rso+/wurVoKf7g0sw4V"
            + "SB1NyXFe0OYuwbA2VUIgwXcr+ZlIcMD+Th7rE8O1G2IQ8KJqRTBxwQ77K6KpFN7/OzyaTVZQakoN5z0pbeq74Z6IeFLBUtUc4BuN"
            + "ntHZWper0M1tgHdHkIO6DuduaasAjzmOcJApNouhPxiscG6C7vllUm/FWja8APzenCSX4NFSa8Q5cmy1TnXEeNuWf0TB5E+9GOnL"
            + "btJ5JyqljMpeusXy6Ms1pCsiV4H08ZP0yD7mEdCZozYDsjQKWiLniDtrC2bbToXDPC4L5eBWyOOg5o/AvYUsoCjUx7qXGNKhrT3R"
            + "CJ9UApliVR2A/fKlzxOw8mwlhPVsQlPsms+Aa8zISHl1AwWIoZT1G/sUupinp352EUjCHswtQxlfUDzRtR0EG+Y8uJ2LLzGJrbaX"
            + "3dTZXKo6NkZCM+AFofBsli6dluh1NKP0f8GI4/EAF5NzBiI4axSgJRs5AgMBAAE=";
    private static final int MAX_LATER = 3;
    private static final int CHECK_MS = 8000;
    private static final int STALL_MS = 30000;
    private static final int TRIES = 4;
    private static final long MAX_SIZE = 400L << 20;
    private static final String CHANNEL = "update";
    private static final int REQ_NOTIFY = 77;

    /** İmza veya özet tutmadı: yeniden denemenin anlamı yok. */
    private static final class BrokenException extends IOException {
        BrokenException(String msg) { super(msg); }
    }

    private static final class Info {
        String tag, version, file, sha256;
        long size;
        JSONObject notes;
        JSONArray history;
    }

    private static Updater instance;

    static synchronized Updater get(Context ctx) {
        if (instance == null) instance = new Updater(ctx.getApplicationContext());
        return instance;
    }

    private final Context app;
    private final SharedPreferences prefs;
    private final String current;
    private String step = "checking"; // checking | none | available | downloading | permission | installing | confirm | failed
    private String error;
    private Info info;
    private double progress;
    private boolean pending;
    private boolean checking;
    private Intent confirm;

    private Updater(Context app) {
        this.app = app;
        prefs = app.getSharedPreferences("update", Context.MODE_PRIVATE);
        String name = "0.0.0";
        try {
            PackageInfo p = app.getPackageManager().getPackageInfo(app.getPackageName(), 0);
            name = p.versionName;
        } catch (PackageManager.NameNotFoundException ignored) {
            // kendi paketimiz hep vardır
        }
        current = name;
        // Son kontrolde bu sürüm için güncelleme zorunluydu: cevap gelene kadar oyun bekletilir
        pending = current.equals(prefs.getString("required", null));
    }

    // ---------- Durum ----------

    synchronized String state() {
        try {
            JSONObject o = new JSONObject();
            o.put("supported", true).put("current", current).put("step", step).put("progress", progress);
            o.put("pending", pending && step.equals("checking"));
            o.put("error", error == null ? JSONObject.NULL : error);
            int late = info == null ? 0 : behind(info);
            if (late > 0) {
                o.put("found", new JSONObject().put("version", info.version).put("notes", info.notes).put("size", info.size)
                        .put("left", Math.max(0, MAX_LATER - late)).put("locked", late > MAX_LATER));
            }
            if (info != null && info.version.equals(current)) o.put("whatsNew", info.notes);
            return o.toString();
        } catch (JSONException e) {
            return "{\"supported\":false}";
        }
    }

    private synchronized void step(String s) { step = s; }

    private synchronized boolean busy() { return step.equals("downloading") || step.equals("installing"); }

    private synchronized void fail(String code, Exception e) {
        Log.w(TAG, "Güncellenemedi: " + code, e);
        error = code;
        step = "failed";
    }

    private static int[] parse(String v) throws IOException {
        if (v == null || !v.matches("\\d{1,4}\\.\\d{1,4}\\.\\d{1,4}")) throw new BrokenException("sürüm numarası geçersiz");
        String[] p = v.split("\\.");
        return new int[]{Integer.parseInt(p[0]), Integer.parseInt(p[1]), Integer.parseInt(p[2])};
    }

    private static int compare(String a, String b) throws IOException {
        int[] x = parse(a);
        int[] y = parse(b);
        for (int i = 0; i < 3; i++) if (x[i] != y[i]) return x[i] - y[i];
        return 0;
    }

    /** Yüklü sürüm kaç güncelleme geride (yeni sürüm yoksa 0). */
    private int behind(Info i) {
        try {
            if (compare(i.version, current) <= 0) return 0;
            Set<String> missed = new HashSet<>();
            for (int k = 0; k < i.history.length(); k++) {
                String v = i.history.optString(k);
                if (compare(v, current) > 0 && compare(v, i.version) <= 0) missed.add(v);
            }
            return Math.max(1, missed.size());
        } catch (IOException e) {
            return 0;
        }
    }

    // ---------- Kontrol ----------

    void check() {
        synchronized (this) {
            if (checking || busy()) return;
            checking = true;
            step = "checking";
            error = null;
        }
        new Thread("xchess-update") {
            @Override
            public void run() { lookUp(); }
        }.start();
    }

    private void lookUp() {
        try {
            byte[] raw = small("latest/download/update.json");
            byte[] sig = small("latest/download/update.json.sig");
            Info i = read(raw, new String(sig, StandardCharsets.US_ASCII));
            int late = behind(i);
            synchronized (this) {
                info = i;
                step = late > 0 ? "available" : "none";
            }
            prefs.edit().putString("required", late > MAX_LATER ? current : null).apply();
            if (late == 0) clearFolder(null);
        } catch (IOException | JSONException | GeneralSecurityException | RuntimeException e) {
            Log.i(TAG, "Güncelleme kontrolü yapılamadı: " + e.getMessage());
            synchronized (this) {
                step = "none";
                error = "offline";
            }
        } finally {
            synchronized (this) {
                pending = false;
                checking = false;
            }
        }
    }

    private static Info read(byte[] raw, String signature) throws IOException, JSONException, GeneralSecurityException {
        PublicKey key = KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(Base64.decode(PUBLIC_KEY, Base64.DEFAULT)));
        Signature v = Signature.getInstance("SHA256withRSA");
        v.initVerify(key);
        v.update(raw);
        if (!v.verify(Base64.decode(signature.trim(), Base64.DEFAULT))) throw new BrokenException("güncelleme bilgisinin imzası tutmuyor");
        JSONObject root = new JSONObject(new String(raw, StandardCharsets.UTF_8));
        if (root.getInt("format") != 1) throw new BrokenException("güncelleme bilgisi tanınmıyor");
        JSONObject p = root.getJSONObject("platforms").getJSONObject("android");
        Info i = new Info();
        i.tag = root.getString("tag");
        i.version = p.getString("version");
        i.file = p.getString("file");
        i.size = p.getLong("size");
        i.sha256 = p.getString("sha256").toLowerCase(java.util.Locale.ROOT);
        i.notes = p.optJSONObject("notes");
        if (i.notes == null) i.notes = new JSONObject();
        i.history = p.getJSONArray("history");
        parse(i.version);
        if (!i.tag.matches("v\\d+\\.\\d+\\.\\d+") || !i.file.matches("[A-Za-z0-9._-]+") || !i.sha256.matches("[0-9a-f]{64}")
                || i.size <= 0 || i.size > MAX_SIZE) throw new BrokenException("güncelleme bilgisi geçersiz");
        return i;
    }

    // ---------- İndirme ve kurulum ----------

    /** Yükle / Tekrar dene. */
    void install(Activity activity) {
        final Info target;
        synchronized (this) {
            if (info == null || behind(info) == 0 || busy()) return;
            target = info;
            error = null;
            if (step.equals("confirm") && confirm != null) { showConfirm(); return; }
            step = "downloading";
            progress = 0;
        }
        askNotifications(activity);
        // Android 8+: her uygulama için ayrı "bilinmeyen uygulama yükleme" izni; indirme bu sırada başlar
        if (!allowed()) requestPermission(activity);
        new Thread("xchess-download") {
            @Override
            public void run() {
                try {
                    File apk = download(target);
                    if (allowed()) commit(apk, target); else step("permission");
                } catch (BrokenException e) {
                    fail("broken", e);
                } catch (IOException | GeneralSecurityException | RuntimeException e) {
                    fail(app.getCacheDir().getUsableSpace() < target.size ? "space" : "network", e);
                }
            }
        }.start();
    }

    /** Ekrana dönüldü: beklenen izin verildiyse kurulum sürer, verilmediyse soru ekranına dönülür. */
    void resumed() {
        final Info target;
        synchronized (this) {
            if (!step.equals("permission") || info == null) return;
            if (!allowed()) { error = "permission"; step = "failed"; return; }
            target = info;
            step = "installing";
        }
        new Thread("xchess-install") {
            @Override
            public void run() {
                try {
                    commit(new File(folder(), target.version + ".apk"), target);
                } catch (IOException | RuntimeException e) {
                    fail("install", e);
                }
            }
        }.start();
    }

    private File folder() { return new File(app.getCacheDir(), "update"); }

    private void clearFolder(File keep) {
        File[] files = folder().listFiles();
        if (files == null) return;
        for (File f : files) if (!f.equals(keep) && !f.delete()) Log.w(TAG, "silinemedi: " + f.getName());
    }

    private static String sha256(File f) throws IOException, GeneralSecurityException {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[1 << 16];
            for (int n; (n = in.read(buf)) > 0; ) md.update(buf, 0, n);
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private File download(Info i) throws IOException, GeneralSecurityException {
        File apk = new File(folder(), i.version + ".apk");
        if (apk.length() == i.size && sha256(apk).equals(i.sha256)) return apk;
        File part = new File(folder(), i.version + ".part");
        if (!folder().isDirectory() && !folder().mkdirs()) throw new IOException("klasör açılamadı");
        clearFolder(part);
        for (int attempt = 1; ; attempt++) {
            try {
                fetchPart(i, part);
                break;
            } catch (BrokenException e) {
                throw e;
            } catch (IOException e) {
                if (attempt >= TRIES) throw e;
                Log.i(TAG, "İndirme yarıda kaldı, kaldığı yerden sürüyor: " + e.getMessage());
                SystemClock.sleep(1200L * attempt);
            }
        }
        if (!sha256(part).equals(i.sha256)) {
            clearFolder(null);
            throw new BrokenException("inen dosya yayınlananla aynı değil");
        }
        if (!part.renameTo(apk)) throw new IOException("dosya taşınamadı");
        return apk;
    }

    /** Dosyayı indirir; önceki denemeden kalan kısım varsa devamını ister. */
    private void fetchPart(Info i, File part) throws IOException {
        long have = part.length();
        if (have > i.size) { if (!part.delete()) throw new IOException("yarım dosya silinemedi"); have = 0; }
        if (have == i.size) return;
        HttpURLConnection c = open("download/" + i.tag + "/" + i.file, STALL_MS);
        if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
        try {
            int code = c.getResponseCode();
            if (code != 200 && code != 206) throw new IOException("HTTP " + code);
            if (code == 200) have = 0;
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part, have > 0)) {
                byte[] buf = new byte[1 << 16];
                for (int n; (n = in.read(buf)) > 0; ) {
                    have += n;
                    if (have > i.size) throw new BrokenException("gelen dosya beklenenden büyük");
                    out.write(buf, 0, n);
                    synchronized (this) { progress = (double) have / i.size; }
                }
            }
            if (have != i.size) throw new IOException("dosya eksik geldi");
        } finally {
            c.disconnect();
        }
    }

    /** Paketi sistem kurucusuna verir; sonuç {@link UpdateReceiver}'a gelir. Başarılıysa sistem bu süreci kapatır. */
    private void commit(File apk, Info i) throws IOException {
        step("installing");
        PackageInstaller installer = app.getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo old : installer.getMySessions()) {
            try { installer.abandonSession(old.getSessionId()); } catch (RuntimeException ignored) { /* zaten bitmiş */ }
        }
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(app.getPackageName());
        params.setSize(i.size);
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = installer.createSession(params);
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = session.openWrite("base.apk", 0, i.size)) {
                byte[] buf = new byte[1 << 16];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                session.fsync(out);
            }
            // Sistem sonucu bu niyete ekler, o yüzden değiştirilebilir olmalı; alıcı açıkça belli ve dışarıya kapalı
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            session.commit(PendingIntent.getBroadcast(app, id, new Intent(app, UpdateReceiver.class), flags).getIntentSender());
        }
    }

    /** Sistem kurucusunun cevabı. */
    void result(Intent i) {
        int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            @SuppressWarnings("deprecation")
            Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
            synchronized (this) { confirm = ask; step = "confirm"; }
            showConfirm();
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) { // kullanıcı onaylamadı
            synchronized (this) { confirm = null; step = "available"; }
        } else if (status != PackageInstaller.STATUS_SUCCESS) {
            fail(status == PackageInstaller.STATUS_FAILURE_STORAGE ? "space" : "install",
                    new IOException(status + " " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)));
        }
    }

    private void showConfirm() {
        Intent ask;
        synchronized (this) { ask = confirm; }
        if (ask == null) return;
        try {
            app.startActivity(new Intent(ask).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (RuntimeException e) {
            fail("install", e);
        }
    }

    private boolean allowed() {
        return Build.VERSION.SDK_INT < 26 || app.getPackageManager().canRequestPackageInstalls();
    }

    private void requestPermission(Activity activity) {
        try {
            activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.fromParts("package", app.getPackageName(), null)));
        } catch (RuntimeException e) {
            Log.w(TAG, "izin sayfası açılamadı", e);
        }
    }

    // ---------- Kurulumdan sonra ----------

    /** "Güncellendi, açmak için dokun" bildirimi için (Android 13+ sorar; verilmezse yalnızca bildirim çıkmaz). */
    private void askNotifications(Activity activity) {
        if (Build.VERSION.SDK_INT < 33 || prefs.getBoolean("askedNotify", false)) return;
        prefs.edit().putBoolean("askedNotify", true).apply();
        if (app.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
        }
    }

    /** Yeni sürümün ilk işi: indirilen paketi siler, uygulamayı geri açar (Android 10+ izin vermez, bildirim gösterilir). */
    @SuppressWarnings("deprecation")
    void installed() {
        clearFolder(null);
        prefs.edit().remove("required").apply();
        Intent open = new Intent(app, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            if (Build.VERSION.SDK_INT < 29) { app.startActivity(open); return; }
            NotificationManager nm = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "XR Chess", NotificationManager.IMPORTANCE_DEFAULT));
            String lang = java.util.Locale.getDefault().getLanguage();
            String text = lang.equals("tr") ? "Güncellendi. Açmak için dokun." : lang.equals("ru") ? "Обновлено. Нажмите, чтобы открыть." : "Updated. Tap to open.";
            nm.notify(1, new Notification.Builder(app, CHANNEL).setSmallIcon(android.R.drawable.stat_sys_download_done)
                    .setContentTitle("XR Chess " + current).setContentText(text).setAutoCancel(true)
                    .setContentIntent(PendingIntent.getActivity(app, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
        } catch (RuntimeException e) {
            Log.w(TAG, "yeniden açılamadı", e);
        }
    }

    // ---------- Ağ ----------

    private HttpURLConnection open(String rel, int timeout) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(BASE_URL + rel).openConnection();
        c.setConnectTimeout(timeout);
        c.setReadTimeout(timeout);
        c.setUseCaches(false);
        c.setRequestProperty("User-Agent", "XR-Chess");
        // Android 7'nin kök listesi GitHub'ın indirme sunucusunu tanımıyor
        if (Build.VERSION.SDK_INT < 26 && c instanceof HttpsURLConnection) ((HttpsURLConnection) c).setSSLSocketFactory(ExtraRoots.factory(app));
        return c;
    }

    private byte[] small(String rel) throws IOException {
        HttpURLConnection c = open(rel, CHECK_MS);
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[1 << 13];
                for (int n; (n = in.read(buf)) > 0; ) {
                    out.write(buf, 0, n);
                    if (out.size() > 1 << 20) throw new BrokenException("güncelleme bilgisi beklenenden büyük");
                }
            }
            return out.toByteArray();
        } finally {
            c.disconnect();
        }
    }
}
