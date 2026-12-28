package com.cinemastation.tv;

import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;

@CapacitorPlugin(name = "CsPlayer")
public class PlayerPlugin extends Plugin {
    static final int SHELL = 29;   // aumente quando mudar código Java: o app baixa o APK novo sozinho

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
