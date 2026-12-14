package com.noyan.rahakumanda;

import android.os.Build;

import java.io.IOException;
import java.net.InetAddress;
import java.net.Socket;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/** Android 4.4'te TLS 1.2 vardır ama varsayılan olarak kapalıdır; PC (Node) en az TLS 1.2 ister. */
final class Tls {
    private Tls() { }

    static SSLSocketFactory wrap(SSLSocketFactory f) {
        return Build.VERSION.SDK_INT >= 20 ? f : new Ac(f);
    }

    private static final class Ac extends SSLSocketFactory {
        private final SSLSocketFactory f;
        Ac(SSLSocketFactory f) { this.f = f; }

        private Socket ac(Socket s) {
            if (s instanceof SSLSocket) {
                SSLSocket ss = (SSLSocket) s;
                List<String> on = new ArrayList<>();
                for (String p : ss.getSupportedProtocols()) if (p.equals("TLSv1.2") || p.equals("TLSv1.1")) on.add(p);
                if (!on.isEmpty()) {
                    List<String> hepsi = new ArrayList<>(Arrays.asList(ss.getEnabledProtocols()));
                    for (String p : on) if (!hepsi.contains(p)) hepsi.add(p);
                    ss.setEnabledProtocols(hepsi.toArray(new String[0]));
                }
            }
            return s;
        }

        @Override public String[] getDefaultCipherSuites() { return f.getDefaultCipherSuites(); }
        @Override public String[] getSupportedCipherSuites() { return f.getSupportedCipherSuites(); }
        @Override public Socket createSocket(Socket s, String h, int p, boolean a) throws IOException { return ac(f.createSocket(s, h, p, a)); }
        @Override public Socket createSocket(String h, int p) throws IOException { return ac(f.createSocket(h, p)); }
        @Override public Socket createSocket(String h, int p, InetAddress l, int lp) throws IOException { return ac(f.createSocket(h, p, l, lp)); }
        @Override public Socket createSocket(InetAddress h, int p) throws IOException { return ac(f.createSocket(h, p)); }
        @Override public Socket createSocket(InetAddress h, int p, InetAddress l, int lp) throws IOException { return ac(f.createSocket(h, p, l, lp)); }
    }
}
