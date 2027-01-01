package com.cinemastation.tv;

import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;

@CapacitorPlugin(name = "CsPlayer")
public class PlayerPlugin extends Plugin {
    static final int SHELL = 31;   // aumente quando mudar código Java: o app baixa o APK novo sozinho

    @PluginMethod
    public void shell(PluginCall call) { JSObject o = new JSObject(); o.put("v", SHELL); call.resolve(o); }

    private android.content.SharedPreferences prefs() { return getContext().getSharedPreferences("cs", android.content.Context.MODE_PRIVATE); }

    // guarda o erro antes de o app fechar (falhas em Java)
    @Override
    public void load() {
        final Thread.UncaughtExceptionHandler antes = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            String s = android.util.Log.getStackTraceString(e);
            if (s.isEmpty()) s = String.valueOf(e);
            prefs().edit().putString("erro", s.substring(0, Math.min(1200, s.length()))).commit();
            if (antes != null) antes.uncaughtException(t, e);
        });
    }

    // o que aconteceu se o app fechou com o player aberto
    @PluginMethod
    public void crash(PluginCall call) {
        String tocando = prefs().getString("tocando", ""), erro = prefs().getString("erro", ""), motivo = "";
        if (android.os.Build.VERSION.SDK_INT >= 30 && (!tocando.isEmpty() || !erro.isEmpty())) {
            android.app.ActivityManager am = (android.app.ActivityManager) getContext().getSystemService(android.content.Context.ACTIVITY_SERVICE);
            java.util.List<android.app.ApplicationExitInfo> l = am.getHistoricalProcessExitReasons(null, 0, 1);
            if (!l.isEmpty()) motivo = "código " + l.get(0).getReason() + ", status " + l.get(0).getStatus() + ", " + l.get(0).getDescription() + ", memória " + l.get(0).getPss() / 1024 + " MB" + rastro(l.get(0));
        }
        String log = prefs().getString("log", "");
        prefs().edit().remove("tocando").remove("erro").remove("log").apply();
        JSObject o = new JSObject();
        o.put("texto", tocando.isEmpty() && erro.isEmpty() ? "" : "Tocando: " + tocando + "\nAndroid " + android.os.Build.VERSION.RELEASE + " (" + android.os.Build.MODEL + ")\nMotivo: " + motivo + "\n" + erro + "\n" + log);
        call.resolve(o);
    }

    // nomes das bibliotecas e mensagem de erro guardados pelo Android na queda (Android 12+)
    @androidx.annotation.RequiresApi(30)
    private String rastro(android.app.ApplicationExitInfo info) {
        try (java.io.InputStream in = info.getTraceInputStream()) {
            if (in == null) return "";
            java.util.LinkedHashSet<String> achados = new java.util.LinkedHashSet<>();
            StringBuilder t = new StringBuilder();
            for (int c, n = 0; (c = in.read()) >= 0 && n < 2000000 && achados.size() < 14; n++) {
                if (c >= 32 && c < 127) { t.append((char) c); continue; }
                String s = t.toString();
                t.setLength(0);
                if (s.matches("(?i).*(abort|jni|fatal|libmpv|libplayer|libav|libtorrent|libc\\+\\+|mpv).*")) achados.add(s.length() > 160 ? s.substring(0, 160) : s);
            }
            return "\n" + android.text.TextUtils.join("\n", achados);
        } catch (Exception e) { return ""; }
    }

    // ---------- "Testar fontes": mede cada link direto sem abrir o player ----------
    @PluginMethod
    public void testar(PluginCall call) {
        String url = call.getString("url", "");
        JSObject h = call.getObject("headers", new JSObject());
        new Thread(() -> {
            JSObject o = new JSObject();
            long ini = System.currentTimeMillis();
            try { mede(url, h, 0, ini, o); }
            catch (Exception e) { o.put("erro", e.getClass().getSimpleName()); }   // sem a mensagem: ela pode trazer o link
            call.resolve(o);
        }).start();
    }

    // segue redirecionamentos e listas m3u8 até chegar no vídeo, e baixa no máximo 8 s ou 20 MB
    private void mede(String url, JSObject headers, int nivel, long ini, JSObject o) throws Exception {
        if (nivel > 6) { o.put("erro", "redirecionamentos demais"); return; }
        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
        c.setConnectTimeout(10000); c.setReadTimeout(10000); c.setInstanceFollowRedirects(false);
        c.setRequestProperty("User-Agent", "libmpv");
        for (java.util.Iterator<String> k = headers.keys(); k.hasNext(); ) { String n = k.next(); c.setRequestProperty(n, headers.optString(n)); }
        try {
            int st = c.getResponseCode();
            String para = c.getHeaderField("Location");
            if (st >= 300 && st < 400 && para != null) { mede(new java.net.URL(new java.net.URL(url), para).toString(), headers, nivel + 1, ini, o); return; }
            o.put("status", st);
            if (st >= 400) return;
            String tipo = String.valueOf(c.getContentType()).toLowerCase();
            if (tipo.startsWith("text/html")) { o.put("erro", "veio uma página, não um vídeo"); return; }
            try (java.io.InputStream in = c.getInputStream()) {
                byte[] b = new byte[65536];
                int n = in.read(b);
                if (n <= 0) { o.put("erro", "resposta vazia"); return; }
                o.put("ms", System.currentTimeMillis() - ini);
                if (new String(b, 0, Math.min(n, 7), "ISO-8859-1").equals("#EXTM3U")) {
                    java.io.ByteArrayOutputStream lista = new java.io.ByteArrayOutputStream();
                    do { lista.write(b, 0, n); } while (lista.size() < 2000000 && (n = in.read(b)) > 0);
                    for (String linha : lista.toString("UTF-8").split("\n")) {
                        linha = linha.trim();
                        if (!linha.isEmpty() && !linha.startsWith("#")) { mede(new java.net.URL(new java.net.URL(url), linha).toString(), headers, nivel + 1, ini, o); return; }
                    }
                    o.put("erro", "lista de vídeo vazia");
                    return;
                }
                long total = 0, t0 = System.currentTimeMillis(), t = t0;
                while (total < 20L * 1048576 && t - t0 < 8000 && (n = in.read(b)) > 0) { total += n; t = System.currentTimeMillis(); }
                o.put("mbps", total * 8 / 1000.0 / Math.max(1, t - t0));
            }
        } finally { c.disconnect(); }
    }

    @PluginMethod
    public void aparelho(PluginCall call) {
        android.app.ActivityManager.MemoryInfo m = new android.app.ActivityManager.MemoryInfo();
        ((android.app.ActivityManager) getContext().getSystemService(android.content.Context.ACTIVITY_SERVICE)).getMemoryInfo(m);
        java.io.File cache = getContext().getExternalCacheDir() != null ? getContext().getExternalCacheDir() : getContext().getCacheDir();
        JSObject o = new JSObject();
        o.put("texto", android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL + " · Android " + android.os.Build.VERSION.RELEASE
            + " · " + android.os.Build.SUPPORTED_ABIS[0] + " · memória livre " + m.availMem / 1048576 + " de " + m.totalMem / 1048576 + " MB"
            + " · espaço livre " + cache.getUsableSpace() / 1048576 + " MB");
        call.resolve(o);
    }

    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url", "");
        new Thread(() -> {
            try {
                java.io.File f = new java.io.File(getContext().getCacheDir(), "update.apk");
                try (java.io.InputStream in = new java.net.URL(url).openStream(); java.io.OutputStream out = new java.io.FileOutputStream(f)) {
                    byte[] b = new byte[65536];
                    for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
                }
                android.net.Uri u = androidx.core.content.FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
                getContext().startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION));
                call.resolve();
            } catch (Exception e) { call.reject(e.getMessage()); }
        }).start();
    }

    @PluginMethod
    public void play(PluginCall call) {
        Intent i = new Intent(getContext(), PlayerActivity.class);
        i.putExtra("data", call.getData().toString());
        startActivityForResult(call, i, "done");
    }

    @ActivityCallback
    private void done(PluginCall call, ActivityResult r) {
        if (call == null) return;
        Intent d = r.getData();
        JSObject o = new JSObject();
        o.put("t", d == null ? 0 : d.getLongExtra("t", 0) / 1000.0);
        o.put("d", d == null ? 0 : d.getLongExtra("d", 0) / 1000.0);
        o.put("failed", d != null && d.getBooleanExtra("failed", false));
        o.put("why", d == null ? null : d.getStringExtra("why"));
        o.put("goto", d == null ? -1 : d.getIntExtra("goto", -1));
        o.put("fonte", d == null ? -1 : d.getIntExtra("fonte", -1));
        call.resolve(o);
    }
}
