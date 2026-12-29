package com.xchess.app;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.os.SystemClock;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Inet4Address;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Aynı Wi-Fi'da oyun (Android). Dış sunucu yok: masayı kuran cihaz dinler, öteki ona doğrudan bağlanır.
 * Windows'taki eşi desktop/lan.cjs; bağlantı kuralları ve güvenlik notları orada. Biri değişirse öteki de değişmeli.
 *
 * Her masa/arama/oturum bir {@link Session}'dır. Yeni istek eskisini kapatır; eski oturumdan geç gelen olaylar yok sayılır.
 */
final class Lan {
    private static final String TAG = "XchessLan";
    private static final String APP = "xr-chess";
    private static final int UDP_PORT = 37320;
    private static final int TCP_PORT = 37321;
    private static final int TCP_TRIES = 8;
    private static final int SCAN_MS = 1500;
    private static final int SWEEP_EVERY = 4;
    private static final int TABLE_MS = 5000;
    private static final int BEAT_MS = 3000;
    private static final int DEAD_MS = 12000;
    private static final int HELLO_MS = 5000;
    private static final int CONNECT_MS = 6000;
    private static final int MAX_LINE = 32 * 1024;
    private static final int MAX_WAITING = 4;
    private static final int KEEP = 200;

    private static Lan instance;

    static synchronized Lan get(Context ctx) {
        if (instance == null) instance = new Lan(ctx.getApplicationContext());
        return instance;
    }

    private static final class Table {
        String id, ip;
        int port;
        Object info;
        boolean full;
        long seen;
    }

    private static final class Session {
        String mode, id = "", key;
        Object info = JSONObject.NULL;
        int port;
        Socket link;
        int waiting;
        final Map<String, Table> tables = new LinkedHashMap<>();
        final List<Closeable> open = new ArrayList<>();
        /** Yazmalar sırayla ve ana iş parçacığının dışında yapılır. */
        final ExecutorService writer = Executors.newSingleThreadExecutor();

        Session(String mode) { this.mode = mode; }
    }

    private final Context app;
    private Runnable listener;
    private Session current = new Session("idle");
    private final List<JSONObject> messages = new ArrayList<>();
    private int seq;
    private int rev = 1;
    private String error;
    private WifiManager.MulticastLock lock;

    private Lan(Context app) { this.app = app; }

    synchronized void listener(Runnable r) { listener = r; }

    private void changed() {
        Runnable r;
        synchronized (this) { rev++; r = listener; }
        if (r != null) r.run();
    }

    // ---------- Sayfanın gördüğü ----------

    synchronized String state(int since) {
        try {
            Session s = current;
            JSONObject o = new JSONObject();
            o.put("supported", true).put("mode", s.mode).put("id", s.id).put("port", s.port).put("linked", s.link != null);
            o.put("error", error == null ? JSONObject.NULL : error).put("rev", rev).put("seq", seq);
            JSONArray ips = new JSONArray();
            if (s.mode.equals("host")) for (InterfaceAddress a : interfaces()) ips.put(a.getAddress().getHostAddress());
            o.put("ips", ips);
            JSONArray tables = new JSONArray();
            long now = SystemClock.elapsedRealtime();
            for (Table t : s.tables.values()) {
                if (now - t.seen >= TABLE_MS) continue;
                tables.put(new JSONObject().put("id", t.id).put("ip", t.ip).put("port", t.port).put("info", t.info).put("full", t.full));
            }
            o.put("tables", tables);
            JSONArray news = new JSONArray();
            if (since >= 0) for (JSONObject m : messages) if (m.getInt("n") > since) news.put(m);
            return o.put("messages", news).toString();
        } catch (JSONException e) {
            return "{\"supported\":false}";
        }
    }

    void action(String what, String json) {
        try {
            JSONObject o = new JSONObject(json == null || json.isEmpty() ? "{}" : json);
            if ("host".equals(what)) host(o);
            else if ("scan".equals(what)) scan();
            else if ("join".equals(what)) join(o.getString("ip"), o.optInt("port", TCP_PORT), o.getString("key"));
            else if ("send".equals(what)) send(o.getString("text"));
            else if ("stop".equals(what)) begin("idle", null);
        } catch (JSONException e) {
            Log.w(TAG, "geçersiz istek: " + what);
        }
    }

    /** Uygulama kapanıyor. */
    void close() { begin("idle", null); }

    // ---------- Oturum ----------

    /** Eski oturumu kapatıp yenisini başlatır. */
    private Session begin(String mode, String err) {
        final Session old;
        Session s = new Session(mode);
        synchronized (this) {
            old = current;
            current = s;
            error = err;
        }
        // Yazıcı sırası: gönderilmiş son mesaj (ör. "kalktım") gitsin, sonra kapansın
        old.writer.execute(new Runnable() {
            @Override
            public void run() {
                synchronized (Lan.this) {
                    if (old.link != null) quiet(old.link);
                    for (Closeable c : old.open) quiet(c);
                }
            }
        });
        old.writer.shutdown();
        listen(mode.equals("host") || mode.equals("scan"));
        changed();
        return s;
    }

    /** Oturum hâlâ geçerliyse hatayla bitirir. */
    private void fail(Session s, String err) {
        synchronized (this) { if (current != s) return; }
        begin("idle", err);
    }

    private static void quiet(Closeable c) {
        try { c.close(); } catch (IOException ignored) { /* zaten kapalı */ }
    }

    /** Soketi oturuma bağlar; oturum bu arada kapandıysa soketi de kapatır. */
    private synchronized boolean own(Session s, Closeable c) {
        if (current != s) { quiet(c); return false; }
        s.open.add(c);
        return true;
    }

    /** Çoğu telefon ekran açıkken bile yayın paketlerini süzer; masa açıkken ve ararken süzgeç kaldırılır. */
    private synchronized void listen(boolean on) {
        try {
            if (lock == null) {
                WifiManager wifi = (WifiManager) app.getSystemService(Context.WIFI_SERVICE);
                if (wifi == null) return;
                lock = wifi.createMulticastLock("xchess-lan");
                lock.setReferenceCounted(false);
            }
            if (on) lock.acquire(); else if (lock.isHeld()) lock.release();
        } catch (RuntimeException e) {
            Log.w(TAG, "yayın kilidi alınamadı", e);
        }
    }

    // ---------- Adresler ----------

    /** Yerel ağ adresi mi? İnternetten gelen veya internete giden bağlantı kabul edilmez. */
    private static boolean isLocal(InetAddress a) {
        return a instanceof Inet4Address && (a.isSiteLocalAddress() || a.isLinkLocalAddress() || a.isLoopbackAddress());
    }

    private static List<InterfaceAddress> interfaces() {
        List<InterfaceAddress> out = new ArrayList<>();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback() || n.isPointToPoint()) continue; // VPN tüneli ve mobil veri değil
                for (InterfaceAddress a : n.getInterfaceAddresses()) if (isLocal(a.getAddress()) && a.getBroadcast() != null) out.add(a);
            }
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "ağ listesi okunamadı", e);
        }
        return out;
    }

    // ---------- Masa kurma ----------

    private void host(JSONObject o) {
        final Session s = begin("host", null);
        synchronized (this) {
            s.id = clip(o.optString("id"), 40);
            s.info = o.opt("info") == null ? JSONObject.NULL : o.opt("info");
            s.key = o.isNull("key") ? null : o.optString("key", null);
        }
        new Thread("xchess-lan-host") {
            @Override
            public void run() {
                ServerSocket server = null;
                for (int i = 0; i <= TCP_TRIES && server == null; i++) {
                    try {
                        ServerSocket x = new ServerSocket();
                        x.setReuseAddress(true);
                        x.bind(new InetSocketAddress(TCP_PORT + i), 8);
                        server = x;
                    } catch (IOException e) {
                        if (i == TCP_TRIES) { Log.w(TAG, "masa kurulamadı", e); fail(s, "port"); return; }
                    }
                }
                if (!own(s, server)) return;
                synchronized (Lan.this) { s.port = server.getLocalPort(); }
                answer(s);
                beat(s);
                changed();
                try {
                    while (true) welcome(s, server.accept());
                } catch (IOException e) {
                    fail(s, "port"); // oturum kapandıysa etkisiz
                }
            }
        }.start();
    }

    /** Masa arayanlara cevap verir (yalnızca sorana). */
    private void answer(final Session s) {
        new Thread("xchess-lan-answer") {
            @Override
            public void run() {
                try {
                    DatagramSocket udp = new DatagramSocket(null);
                    udp.setReuseAddress(true);
                    udp.bind(new InetSocketAddress(UDP_PORT));
                    if (!own(s, udp)) return;
                    DatagramPacket in = new DatagramPacket(new byte[2048], 2048);
                    while (true) {
                        in.setLength(2048);
                        udp.receive(in);
                        if (!isLocal(in.getAddress())) continue;
                        JSONObject q = json(new String(in.getData(), 0, in.getLength(), StandardCharsets.UTF_8));
                        if (q == null || !APP.equals(q.optString("a")) || q.optInt("q") != 1) continue;
                        byte[] out;
                        synchronized (Lan.this) {
                            out = new JSONObject().put("a", APP).put("v", 1).put("id", s.id).put("port", s.port).put("info", s.info).put("full", s.key != null)
                                    .toString().getBytes(StandardCharsets.UTF_8);
                        }
                        udp.send(new DatagramPacket(out, out.length, in.getSocketAddress()));
                    }
                } catch (IOException | JSONException e) {
                    Log.i(TAG, "masa duyurusu bitti: " + e.getMessage()); // adresle katılmak yine mümkün
                }
            }
        }.start();
    }

    private void welcome(final Session s, final Socket socket) {
        synchronized (this) {
            if (current != s || !isLocal(socket.getInetAddress()) || s.waiting >= MAX_WAITING) { quiet(socket); return; }
            s.waiting++;
        }
        new Thread("xchess-lan-guest") {
            @Override
            public void run() {
                boolean counted = true;
                try {
                    socket.setSoTimeout(HELLO_MS);
                    InputStream in = new BufferedInputStream(socket.getInputStream());
                    JSONObject m = json(line(in));
                    String key = m == null ? "" : m.optString("key");
                    if (m == null || !APP.equals(m.optString("a")) || key.length() < 8 || key.length() > 64) return;
                    synchronized (Lan.this) {
                        if (current != s) return;
                        if (s.key != null && !s.key.equals(key)) {
                            socket.getOutputStream().write("{\"busy\":1}\n".getBytes(StandardCharsets.UTF_8));
                            return;
                        }
                        s.key = key;
                        s.waiting--;
                        counted = false;
                    }
                    socket.getOutputStream().write("{\"ok\":1}\n".getBytes(StandardCharsets.UTF_8));
                    talk(s, socket, in);
                } catch (IOException e) {
                    Log.i(TAG, "konuk bağlantısı bitti: " + e.getMessage());
                } finally {
                    if (counted) synchronized (Lan.this) { s.waiting--; }
                    quiet(socket);
                }
            }
        }.start();
    }

    // ---------- Masa arama ve oturma ----------

    private void scan() {
        synchronized (this) { if (current.mode.equals("scan")) return; }
        final Session s = begin("scan", null);
        new Thread("xchess-lan-scan") {
            @Override
            public void run() {
                try {
                    final DatagramSocket udp = new DatagramSocket();
                    udp.setBroadcast(true);
                    if (!own(s, udp)) return;
                    new Thread("xchess-lan-found") {
                        @Override
                        public void run() { found(s, udp); }
                    }.start();
                    for (int round = 0; ; round++) {
                        ask(s, udp, round);
                        SystemClock.sleep(SCAN_MS);
                        synchronized (Lan.this) { if (current != s) return; }
                    }
                } catch (IOException e) {
                    Log.w(TAG, "arama başlatılamadı", e);
                }
            }
        }.start();
    }

    private void ask(Session s, DatagramSocket udp, int round) {
        Set<String> targets = new HashSet<>();
        targets.add("255.255.255.255");
        boolean dropped = false;
        boolean empty;
        synchronized (this) {
            long now = SystemClock.elapsedRealtime();
            for (Iterator<Table> i = s.tables.values().iterator(); i.hasNext(); ) {
                Table t = i.next();
                if (now - t.seen >= TABLE_MS) { i.remove(); dropped = true; } else targets.add(t.ip);
            }
            empty = s.tables.isEmpty();
        }
        for (InterfaceAddress a : interfaces()) {
            targets.add(a.getBroadcast().getHostAddress());
            // Bazı modemler ve VPN'ler yayını geçirmez: masa bulunamadıysa ağdaki adreslere arada bir tek tek sorulur
            if (!empty || round % SWEEP_EVERY != 1) continue;
            String ip = a.getAddress().getHostAddress();
            String net = ip.substring(0, ip.lastIndexOf('.') + 1);
            for (int i = 1; i < 255; i++) targets.add(net + i);
        }
        byte[] q = ("{\"a\":\"" + APP + "\",\"q\":1}").getBytes(StandardCharsets.UTF_8);
        for (String to : targets) {
            try {
                udp.send(new DatagramPacket(q, q.length, InetAddress.getByName(to), UDP_PORT));
            } catch (IOException ignored) {
                // o yol kapalı olabilir (ör. VPN yayını reddeder); ötekiler denenir
            }
        }
        if (dropped) changed();
    }

    private void found(Session s, DatagramSocket udp) {
        DatagramPacket in = new DatagramPacket(new byte[2048], 2048);
        while (!udp.isClosed()) {
            try {
                in.setLength(2048);
                udp.receive(in);
                JSONObject m = json(new String(in.getData(), 0, in.getLength(), StandardCharsets.UTF_8));
                if (m == null || !isLocal(in.getAddress()) || !APP.equals(m.optString("a"))) continue;
                int port = m.optInt("port");
                String id = clip(m.optString("id"), 40);
                if (id.isEmpty() || port < 1 || port > 65535) continue;
                boolean news;
                synchronized (this) {
                    Table old = s.tables.get(id);
                    if (old == null && s.tables.size() >= 30) continue;
                    Table t = new Table();
                    t.id = id;
                    t.ip = in.getAddress().getHostAddress();
                    t.port = port;
                    t.info = m.opt("info") == null ? JSONObject.NULL : m.opt("info");
                    t.full = m.optBoolean("full");
                    t.seen = SystemClock.elapsedRealtime();
                    s.tables.put(id, t);
                    news = old == null || old.full != t.full || !old.info.toString().equals(t.info.toString());
                }
                if (news) changed();
            } catch (IOException e) {
                if (!udp.isClosed()) Log.i(TAG, "arama paketi okunamadı: " + e.getMessage());
            }
        }
    }

    private void join(final String ip, final int port, final String key) {
        final Session s = begin("joining", null);
        new Thread("xchess-lan-join") {
            @Override
            public void run() {
                Socket socket = new Socket();
                boolean seated = false;
                try {
                    if (!ip.matches("\\d{1,3}(\\.\\d{1,3}){3}") || !isLocal(InetAddress.getByName(ip))) { fail(s, "unreachable"); return; }
                    if (!own(s, socket)) return;
                    socket.connect(new InetSocketAddress(ip, port), CONNECT_MS);
                    socket.setSoTimeout(HELLO_MS);
                    String hello = new JSONObject().put("a", APP).put("v", 1).put("key", key).toString();
                    socket.getOutputStream().write((hello + "\n").getBytes(StandardCharsets.UTF_8));
                    InputStream in = new BufferedInputStream(socket.getInputStream());
                    JSONObject m = json(line(in));
                    if (m == null || m.optInt("ok") != 1) { fail(s, m != null && m.has("busy") ? "busy" : "unreachable"); return; }
                    synchronized (Lan.this) {
                        if (current != s) return;
                        s.mode = "guest";
                    }
                    seated = true;
                    beat(s);
                    talk(s, socket, in);
                    fail(s, null); // bağlantı koptu: sayfa yeniden bağlanmayı dener
                } catch (IOException | JSONException | IllegalArgumentException e) {
                    Log.i(TAG, "masa bağlantısı bitti: " + e.getMessage());
                    fail(s, seated ? null : "unreachable");
                } finally {
                    quiet(socket);
                }
            }
        }.start();
    }

    // ---------- Konuşma ----------

    /** Bağlantı kopana kadar satırları okur. Sessiz kalan bağlantı zaman aşımıyla kopmuş sayılır. */
    private void talk(Session s, Socket socket, InputStream in) throws IOException {
        socket.setTcpNoDelay(true);
        socket.setSoTimeout(DEAD_MS);
        synchronized (this) {
            if (current != s) return;
            if (s.link != null) quiet(s.link);
            s.link = socket;
        }
        changed();
        try {
            for (String text; (text = line(in)) != null; ) {
                if (text.isEmpty()) continue;
                synchronized (this) {
                    if (current != s || s.link != socket) return;
                    messages.add(new JSONObject().put("n", ++seq).put("text", text));
                    if (messages.size() > KEEP) messages.remove(0);
                }
                changed();
            }
        } catch (JSONException e) {
            throw new IOException(e);
        } finally {
            boolean mine;
            synchronized (this) {
                mine = s.link == socket;
                if (mine) s.link = null;
            }
            if (mine) changed();
        }
    }

    private void send(String text) {
        Session s;
        synchronized (this) { s = current; }
        if (text.length() <= MAX_LINE && text.indexOf('\n') < 0 && text.indexOf('\r') < 0) write(s, text + "\n");
    }

    private void write(final Session s, final String data) {
        synchronized (this) {
            final Socket to = s.link;
            if (current != s || to == null) return;
            s.writer.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        to.getOutputStream().write(data.getBytes(StandardCharsets.UTF_8));
                    } catch (IOException e) {
                        quiet(to); // okuyan taraf da biter, bağlantı koptu sayılır
                    }
                }
            });
        }
    }

    /** İki yönlü nabız: boş satır "buradayım" demektir. */
    private void beat(final Session s) {
        new Thread("xchess-lan-beat") {
            @Override
            public void run() {
                while (true) {
                    SystemClock.sleep(BEAT_MS);
                    synchronized (Lan.this) { if (current != s) return; }
                    write(s, "\n");
                }
            }
        }.start();
    }

    /** Bir satır okur; bağlantı bittiyse null, satır çok uzunsa hata. */
    private static String line(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (int b; (b = in.read()) != '\n'; ) {
            if (b < 0) return null;
            if (out.size() >= MAX_LINE) throw new IOException("satır çok uzun");
            out.write(b);
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private static JSONObject json(String text) {
        try { return text == null ? null : new JSONObject(text); } catch (JSONException e) { return null; }
    }

    private static String clip(String s, int n) { return s.length() > n ? s.substring(0, n) : s; }
}
