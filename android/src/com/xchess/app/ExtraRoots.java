package com.xchess.app;

import android.content.Context;

import java.io.IOException;
import java.io.InputStream;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/** Android 7'nin tanımadığı kök sertifikalar (res/raw/github_roots.pem). Önce telefonun listesi, tutmazsa bunlar denenir. */
final class ExtraRoots {
    private ExtraRoots() { }

    static SSLSocketFactory factory(Context app) throws IOException {
        // Derlemede R sınıfı üretilmiyor (tools/build-apk.mjs), kaynak adıyla bulunur
        int id = app.getResources().getIdentifier("github_roots", "raw", app.getPackageName());
        try (InputStream pem = app.getResources().openRawResource(id)) {
            KeyStore store = KeyStore.getInstance(KeyStore.getDefaultType());
            store.load(null, null);
            int n = 0;
            for (Certificate c : CertificateFactory.getInstance("X.509").generateCertificates(pem)) store.setCertificateEntry("kok" + n++, c);
            final X509TrustManager system = manager(null);
            final X509TrustManager extra = manager(store);
            SSLContext ctx = SSLContext.getInstance("TLS");
            ctx.init(null, new TrustManager[]{new X509TrustManager() {
                @Override
                public void checkServerTrusted(X509Certificate[] chain, String type) throws CertificateException {
                    try {
                        system.checkServerTrusted(chain, type);
                    } catch (CertificateException e) {
                        extra.checkServerTrusted(chain, type); // o da doğrulamazsa bağlantı reddedilir
                    }
                }

                @Override
                public void checkClientTrusted(X509Certificate[] chain, String type) throws CertificateException {
                    throw new CertificateException("sunucu değiliz");
                }

                @Override
                public X509Certificate[] getAcceptedIssuers() { return system.getAcceptedIssuers(); }
            }}, null);
            return ctx.getSocketFactory();
        } catch (GeneralSecurityException e) {
            throw new IOException("kök sertifikalar yüklenemedi", e);
        }
    }

    private static X509TrustManager manager(KeyStore store) throws GeneralSecurityException {
        TrustManagerFactory f = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        f.init(store);
        for (TrustManager t : f.getTrustManagers()) if (t instanceof X509TrustManager) return (X509TrustManager) t;
        throw new GeneralSecurityException("güven yöneticisi yok");
    }
}
