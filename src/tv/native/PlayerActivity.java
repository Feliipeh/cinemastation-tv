package com.cinemastation.tv;

import android.app.AlertDialog;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.view.*;
import android.widget.*;
import androidx.appcompat.app.AppCompatActivity;
import dev.jdtech.mpv.MPVLib;
import org.json.*;
import java.io.*;
import java.util.*;

// toca com o mpv, o mesmo motor do PC (versão 0.42)
public class PlayerActivity extends AppCompatActivity implements MPVLib.EventObserver, SurfaceHolder.Callback {
    private MPVLib mpv;
    private SurfaceView video;
    private int goTo = -1;
    private JSONObject data;
    private JSONArray sources;
    private int index = 0, tried = 0;
    private double position = 0, duration = 0, tempo = 0;   // segundos
    private boolean pausado = false, esperandoCache = false;
    private final Handler handler = new Handler();
    private int mode = 0;

    private void cmd(String... c) { if (mpv != null) mpv.command(c); }
    private void set(String nome, String valor) { if (mpv != null) mpv.setPropertyString(nome, valor); }
    private String get(String nome) { return mpv == null ? null : mpv.getPropertyString(nome); }

    // os outros modos forçam um formato
    private void applyShape() {
        if (direto) { ajustaTela(); return; }
        set("video-aspect-override", mode == 1 ? "16:9" : mode == 2 ? "2.39" : "no");
        set("panscan", mode == 3 ? "1.0" : "0.0");
    }
    private String motivo = "";

    // TV: o aparelho decodifica e joga direto na tela, sem passar pela GPU (fraca na maioria das TVs)
    private boolean direto = false;
    private TextView legenda;
    private int conferidas = 0;
    private boolean ehTv() {
        android.app.UiModeManager u = (android.app.UiModeManager) getSystemService(UI_MODE_SERVICE);
        return u != null && u.getCurrentModeType() == android.content.res.Configuration.UI_MODE_TYPE_TELEVISION;
    }
    // no modo direto a imagem estica até o tamanho da área: a área precisa ter o formato do vídeo
    private void ajustaTela() {
        if (video == null || mpv == null) return;
        View pai = (View) video.getParent();
        String w = get("video-params/dw"), h = get("video-params/dh");
        if (pai == null || pai.getWidth() == 0 || w == null || h == null) return;
        double tela = pai.getWidth() / (double) pai.getHeight();
        double r = mode == 1 ? 16.0 / 9 : mode == 2 ? 2.39 : Double.parseDouble(w) / Double.parseDouble(h);
        boolean porLargura = mode == 3 ? r < tela : r > tela;
        int lw = porLargura ? pai.getWidth() : (int) Math.round(pai.getHeight() * r);
        int lh = porLargura ? (int) Math.round(pai.getWidth() / r) : pai.getHeight();
        FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) video.getLayoutParams();
        if (p.width != lw || p.height != lh) { p.width = lw; p.height = lh; p.gravity = Gravity.CENTER; video.setLayoutParams(p); }
    }
    // o aparelho não decodifica este formato direto: volta para o modo completo na mesma fonte
    private void modoCompleto() {
        direto = false;
        legenda.setText("");
        set("hwdec", "mediacodec,mediacodec-copy");
        set("vo", "gpu");
        video.setLayoutParams(new FrameLayout.LayoutParams(-1, -1));
        applyShape();
        open();
    }
    private android.content.ServiceConnection ligacao;

    private void soltaTorrent() {
        if (ligacao == null) return;
        android.content.ServiceConnection c = ligacao;
        ligacao = null;
        unbindService(c);   // o serviço para de baixar e apaga o arquivo
    }

    // o torrent roda em outro processo; ele devolve um endereço local para o mpv tocar
    private void ligaTorrent(final JSONObject s) {
        final Bundle pedido = new Bundle();
        pedido.putString("hash", s.optString("hash"));
        pedido.putInt("idx", s.optInt("idx", -1));
        JSONArray t = s.optJSONArray("trackers");
        String[] trackers = new String[t == null ? 0 : t.length()];
        for (int i = 0; i < trackers.length; i++) trackers[i] = t.optString(i);
        pedido.putStringArray("trackers", trackers);
        ligacao = new android.content.ServiceConnection() {
            @Override public void onServiceConnected(android.content.ComponentName n, android.os.IBinder b) {
                final android.content.ServiceConnection esta = this;
                android.os.Messenger resposta = new android.os.Messenger(new Handler(android.os.Looper.getMainLooper()) {
                    @Override public void handleMessage(android.os.Message m) {
                        if (ligacao != esta || mpv == null) return;   // já trocou de fonte
                        String texto = m.getData().getString("texto", "");
                        if (m.what == TorrentService.PRONTO) toca(s, texto);
                        else if (m.what == TorrentService.ANDAMENTO && !carregou) Toast.makeText(PlayerActivity.this, texto, Toast.LENGTH_SHORT).show();
                        else if (m.what == TorrentService.FALHOU) { motivo = "torrent não funciona neste aparelho: " + texto; next(); }
                    }
                });
                android.os.Message m = android.os.Message.obtain(null, TorrentService.ABRIR);
                m.setData(pedido);
                m.replyTo = resposta;
                try { new android.os.Messenger(b).send(m); }
                catch (android.os.RemoteException e) { motivo = "o torrent não respondeu"; next(); }
            }
            @Override public void onServiceDisconnected(android.content.ComponentName n) {
                if (ligacao != this) return;
                motivo = "o torrent caiu" + porQueCaiu();
                Toast.makeText(PlayerActivity.this, "O torrent falhou" + porQueCaiu() + ". Tentando outra fonte…", Toast.LENGTH_LONG).show();
                next();
            }
        };
        if (!bindService(new Intent(this, TorrentService.class), ligacao, BIND_AUTO_CREATE)) { motivo = "não consegui iniciar o torrent"; handler.post(() -> next()); }
    }

    private String porQueCaiu() {
        if (android.os.Build.VERSION.SDK_INT < 30) return "";
        android.app.ActivityManager am = (android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE);
        for (android.app.ApplicationExitInfo i : am.getHistoricalProcessExitReasons(null, 0, 3))
            if (i.getProcessName().endsWith(":torrent")) return " (código " + i.getReason() + ", sinal " + i.getStatus() + ")";
        return "";
    }

    private final Runnable timeout = () -> { motivo = "demorou demais para abrir"; next(); };

    // comecou: o mpv já está no arquivo atual; carregou: o arquivo abriu
    private boolean comecou = false, carregou = false;
    // fonte quebrada pula direto para o final: só vale como "cheguei ao fim" se o vídeo vinha tocando
    private double lastPos = -1, run = 0, good = 0;
    private boolean jumped() {
        double d = duration, p = tempo, step = p - lastPos;
        run = lastPos < 0 || step < -1 || step > 8 ? 0 : run + Math.max(0, step);
        lastPos = p;
        boolean bad = d > 0 && p >= d * 0.9 && run < Math.min(60, d * 0.3);
        if (!bad && p > 0) good = p;
        return bad;
    }
    // travou várias vezes (10 marcas de 2 s em 90 s, sem pausa nem pulo): troca de fonte sozinho
    private boolean manual = false;
    // TV ao vivo: sem duração nem ponto salvo; se o sinal cair ou congelar, troca de fonte
    private boolean aoVivo = false, tocou = false;
    private double ultimoVivo = -1;
    private int parado = 0, quedas = 0;
    private void caiu() {
        if (++quedas > sources.length() * 3) { motivo = "o sinal caiu várias vezes"; fail(); return; }
        next();
    }
    private int trocas = 0;
    private long ignoraAte = 0;
    private final ArrayDeque<Long> paradas = new ArrayDeque<>();
    private boolean travando() {
        long agora = android.os.SystemClock.elapsedRealtime();
        if (manual || trocas >= 3 || !carregou || sources.length() < 2 || agora < ignoraAte || pausado || !esperandoCache) return false;
        paradas.add(agora);
        while (agora - paradas.peek() > 90000) paradas.remove();
        return paradas.size() >= 10;
    }
    private final Runnable watch = new Runnable() {
        @Override public void run() {
            if (carregou && !esperandoCache && !pausado) jumped();
            if (direto && carregou) {
                ajustaTela();
                if (!esperandoCache && !pausado && tempo > 0 && !"mediacodec".equals(get("hwdec-current")) && ++conferidas >= 3) {
                    if (tempo > 1) position = tempo;
                    carregou = false;   // mantém a posição guardada acima
                    modoCompleto();
                    return;
                }
            }
            if (aoVivo && carregou && !pausado) {
                parado = Math.abs(tempo - ultimoVivo) < 0.5 ? parado + 1 : 0;
                ultimoVivo = tempo;
                if (parado >= 8) { motivo = "o sinal congelou"; caiu(); return; }   // 16 s sem andar
            }
            if (travando()) {
                trocas++;
                Toast.makeText(PlayerActivity.this, "Essa fonte está travando. Trocando…", Toast.LENGTH_SHORT).show();
                next();
                return;
            }
            handler.postDelayed(this, 2000);
        }
    };

    private FrameLayout over;
    private SeekBar bar;
    private TextView left, playPause;
    private boolean arrastando = false;
    private final Runnable esconde = () -> { if (!pausado && (this.sheet == null || !this.sheet.isShowing())) over.setVisibility(View.GONE); };

    private void mostra() {
        over.setVisibility(View.VISIBLE);
        handler.removeCallbacks(esconde);
        handler.postDelayed(esconde, 5000);
    }
    private void alterna() { set("pause", pausado ? "no" : "yes"); }
    private void pula(int seg) { cmd("seek", String.valueOf(seg), "relative"); }
    private String relogio(double seg) {
        long s = (long) Math.max(0, seg);
        return s >= 3600 ? String.format(Locale.US, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60) : String.format(Locale.US, "%d:%02d", s / 60, s % 60);
    }

    // certificados do próprio Android, para o mpv conferir os links https
    private File certificados() throws IOException {
        File f = new File(getFilesDir(), "cacert.pem");
        try (OutputStream out = new FileOutputStream(f)) {
            File[] l = new File("/system/etc/security/cacerts").listFiles();
            if (l != null) for (File c : l) { copia(new FileInputStream(c), out); out.write('\n'); }
        }
        return f;
    }
    private static void copia(InputStream entrada, OutputStream out) throws IOException {
        try (InputStream in = entrada) {
            byte[] b = new byte[16384];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
        }
    }
    // diz ao mpv onde estão as letras do aparelho, para desenhar a legenda
    private File pastaMpv() throws IOException {
        File dir = new File(getFilesDir(), "mpv"), cache = new File(getCacheDir(), "fontconfig");
        dir.mkdirs(); cache.mkdirs();
        try (Writer w = new OutputStreamWriter(new FileOutputStream(new File(dir, "fonts.conf")), "UTF-8")) {
            w.write("<fontconfig><dir>/system/fonts/</dir><dir>/product/fonts/</dir><cachedir>" + cache.getPath() + "</cachedir>"
                + "<alias><family>sans-serif</family><prefer><family>Roboto</family><family>Noto Sans</family></prefer></alias></fontconfig>");
        }
        return dir;
    }

    // anota cada passo: se o app morrer, ao reabrir ele mostra onde parou
    private void etapa(String passo) {
        getSharedPreferences("cs", MODE_PRIVATE).edit().putString("tocando", data.optString("title") + " | parou em: " + passo).commit();
    }
    // últimos avisos e erros do mpv, para o mesmo relatório
    private final ArrayDeque<String> linhas = new ArrayDeque<>();
    private final MPVLib.LogObserver registro = (prefixo, nivel, texto) -> {
        if (nivel > 30) return;
        synchronized (linhas) {
            linhas.add(prefixo + ": " + texto.trim());
            while (linhas.size() > 8) linhas.remove();
            getSharedPreferences("cs", MODE_PRIVATE).edit().putString("log", android.text.TextUtils.join("\n", linhas)).commit();
        }
    };

    private boolean criaMpv() {
        try {
            getSharedPreferences("cs", MODE_PRIVATE).edit().remove("log").remove("erro").commit();
            etapa("carregando o mpv");
            mpv = MPVLib.create(this);
            if (mpv == null) { motivo = "o mpv não iniciou"; return false; }
            String[][] op = {
                { "config", "yes" }, { "config-dir", pastaMpv().getAbsolutePath() }, { "profile", "fast" }, { "vo", direto ? "mediacodec_embed,gpu" : "gpu" }, { "gpu-context", "android" }, { "opengl-es", "yes" },
                { "hwdec", direto ? "mediacodec" : "mediacodec,mediacodec-copy" }, { "ao", "audiotrack,opensles" },
                { "alang", "pt,por,pob,pt-BR,en" }, { "slang", "pt,por,pob" },
                { "keep-open", "yes" }, { "network-timeout", "20" }, { "cache", "yes" }, { "cache-pause-wait", "6" },
                { "demuxer-max-bytes", "64MiB" }, { "demuxer-max-back-bytes", "32MiB" },
                { "tls-verify", "yes" }, { "tls-ca-file", certificados().getAbsolutePath() },
                { "ytdl", "no" },
                { "sub-scale", String.valueOf(subScale()) }, { "force-window", "no" }, { "idle", "yes" }
            };
            mpv.addLogObserver(registro);
            etapa("configurando o mpv");
            for (String[] x : op) mpv.setOptionString(x[0], x[1]);
            etapa("iniciando o mpv");
            mpv.init();
            mpv.addObserver(this);
            for (String n : new String[] { "time-pos", "duration" }) mpv.observeProperty(n, MPVLib.MpvFormat.MPV_FORMAT_DOUBLE);
            for (String n : new String[] { "pause", "paused-for-cache", "eof-reached" }) mpv.observeProperty(n, MPVLib.MpvFormat.MPV_FORMAT_FLAG);
            mpv.observeProperty("sub-text", MPVLib.MpvFormat.MPV_FORMAT_STRING);
            return true;
        } catch (Throwable e) { motivo = "o mpv não funciona neste aparelho: " + e.getClass().getSimpleName(); return false; }
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        try {
            data = new JSONObject(getIntent().getStringExtra("data"));
            sources = data.getJSONArray("sources");
            position = data.optDouble("start", 0);
            aoVivo = data.optBoolean("live");
        } catch (Exception e) { finish(); return; }
        direto = getSharedPreferences("cs", MODE_PRIVATE).getBoolean("direto", ehTv());
        if (!criaMpv()) { fail(); return; }
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF000000);
        video = new SurfaceView(this);
        video.getHolder().addCallback(this);
        root.addView(video, new FrameLayout.LayoutParams(-1, -1));
        legenda = label("", 22 * subScale(), 0xFFFFFFFF);
        legenda.setSingleLine(false);
        legenda.setGravity(Gravity.CENTER);
        legenda.setShadowLayer(6, 0, 2, 0xFF000000);
        FrameLayout.LayoutParams lg = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        lg.setMargins(dp(48), 0, dp(48), dp(32));
        root.addView(legenda, lg);
        LinearLayout top = new LinearLayout(this);
        top.setPadding(dp(24), dp(16), dp(24), 0);
        final JSONArray eps = data.optJSONArray("eps");
        final int ep = data.optInt("ep", -1);
        top.addView(pill("\u2039", v -> finish()));
        top.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
        top.addView(pill("Imagem", v -> panel(IMG)));
        LinearLayout bottom = new LinearLayout(this);
        bottom.setGravity(Gravity.CENTER);
        playPause = pill("Pausar", v -> alterna());
        bottom.addView(playPause);
        bottom.addView(pill("Áudio e legendas", v -> audioSubs()));
        if (eps != null && eps.length() > 0) bottom.addView(pill("Episódios", v -> panel(EPS)));
        bottom.addView(pill("Qualidade", v -> panel(QUAL)));
        if (eps != null && ep >= 0 && ep + 1 < eps.length()) bottom.addView(pill("Próximo episódio", v -> { goTo = ep + 1; finish(); }));
        LinearLayout info = new LinearLayout(this);
        info.setOrientation(LinearLayout.VERTICAL);
        TextView name = label(data.optString("title").toUpperCase(new Locale("pt", "BR")), 22, 0xFFFFFFFF);
        name.setTypeface(null, android.graphics.Typeface.BOLD);
        name.setLetterSpacing(0.1f);
        info.addView(name);
        if (eps != null && ep >= 0) info.addView(label(eps.optString(ep), 13, 0xFFBBBBBB));
        bar = new SeekBar(this);
        bar.getProgressDrawable().setTint(0xFFFFFFFF);
        bar.getThumb().setTint(0xFFFFFFFF);
        bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar x, int v, boolean doUsuario) {
                if (doUsuario && !arrastando) cmd("seek", String.valueOf(v), "absolute");
                if (doUsuario) mostra();
            }
            @Override public void onStartTrackingTouch(SeekBar x) { arrastando = true; }
            @Override public void onStopTrackingTouch(SeekBar x) { arrastando = false; cmd("seek", String.valueOf(x.getProgress()), "absolute"); }
        });
        left = label("", 13, 0xFFFFFFFF);
        over = new FrameLayout(this);
        over.setBackgroundColor(0x55000000);
        FrameLayout.LayoutParams ip = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.START);
        ip.setMargins(dp(24), 0, dp(120), dp(92));
        over.addView(info, ip);
        FrameLayout.LayoutParams tp = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.END);
        tp.setMargins(0, 0, dp(24), dp(92));
        over.addView(left, tp);
        FrameLayout.LayoutParams sp = new FrameLayout.LayoutParams(-1, dp(32), Gravity.BOTTOM);
        sp.setMargins(dp(8), 0, dp(8), dp(54));
        over.addView(bar, sp);
        FrameLayout.LayoutParams bp = new FrameLayout.LayoutParams(-1, dp(44), Gravity.BOTTOM);
        bp.bottomMargin = dp(6);
        over.addView(bottom, bp);
        over.addView(top, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));
        over.setOnClickListener(v -> over.setVisibility(View.GONE));
        video.setOnClickListener(v -> mostra());
        root.addView(over);
        setContentView(root);
        baixaLegendas();
        mostra();
        playPause.post(() -> playPause.requestFocus());
    }

    // o vídeo só começa quando a tela existe
    private boolean abriu = false;
    @Override public void surfaceCreated(SurfaceHolder h) {
        if (mpv == null) return;
        etapa("ligando a tela");
        mpv.attachSurface(h.getSurface());
        mpv.setOptionString("force-window", "yes");
        set("vo", direto ? "mediacodec_embed" : "gpu");
        if (!abriu) { abriu = true; open(); }
    }
    @Override public void surfaceChanged(SurfaceHolder h, int f, int w, int alt) { set("android-surface-size", w + "x" + alt); }
    @Override public void surfaceDestroyed(SurfaceHolder h) {
        if (mpv == null) return;
        set("vo", "null");
        mpv.setOptionString("force-window", "no");
        mpv.detachSurface();
    }

    // ---------- avisos do mpv (chegam fora da tela principal) ----------
    @Override public void eventProperty(String n) {
        if (n.equals("sub-text")) handler.post(() -> { if (legenda != null) legenda.setText(""); });
    }
    @Override public void eventProperty(String n, long v) { }
    @Override public void eventProperty(String n, String v) {
        if (n.equals("sub-text")) handler.post(() -> { if (legenda != null) legenda.setText(direto && v != null ? v : ""); });
    }
    @Override public void eventProperty(String n, double v) {
        handler.post(() -> {
            if (mpv == null || !comecou) return;
            if (n.equals("time-pos")) { tempo = v; if (!arrastando) bar.setProgress((int) v); left.setText(aoVivo ? "AO VIVO" : relogio(duration - v)); if (aoVivo) bar.setVisibility(View.INVISIBLE); }
            else if (n.equals("duration")) { duration = v; bar.setMax((int) v); bar.setKeyProgressIncrement(10); confere(); }
        });
    }
    @Override public void eventProperty(String n, boolean v) {
        handler.post(() -> {
            if (mpv == null) return;
            if (n.equals("pause")) { pausado = v; playPause.setText(v ? "Continuar" : "Pausar"); mostra(); }
            else if (n.equals("paused-for-cache")) esperandoCache = v;
            else if (n.equals("eof-reached") && v && carregou) {
                if (aoVivo) { motivo = "o sinal caiu"; caiu(); }
                else if (jumped()) { Toast.makeText(this, "A fonte falhou.", Toast.LENGTH_SHORT).show(); motivo = "a fonte pulou para o final"; next(); }
                else ended();
            }
        });
    }
    @Override public void event(int id) {
        handler.post(() -> {
            if (mpv == null) return;
            if (id == MPVLib.MpvEvent.MPV_EVENT_START_FILE) comecou = true;
            else if (id == MPVLib.MpvEvent.MPV_EVENT_SEEK) { paradas.clear(); ignoraAte = android.os.SystemClock.elapsedRealtime() + 10000; }
            else if (id == MPVLib.MpvEvent.MPV_EVENT_FILE_LOADED && comecou) {
                carregou = true; tried = 0; tocou = true;
                etapa("tocando " + sources.optJSONObject(index).optString("name"));
                handler.removeCallbacks(timeout);
                for (String[] l : legendas) poeLegenda(l);
                confere();
            } else if (id == MPVLib.MpvEvent.MPV_EVENT_END_FILE && comecou) {   // com keep-open, só acaba assim quando dá erro
                comecou = false;
                motivo = "não abriu (" + sources.optJSONObject(index).optString("name") + ")";
                next();
            }
        });
    }
    // duração errada = não é o filme
    private void confere() {
        long min = data.optLong("min"), max = data.optLong("max");
        if (carregou && duration > 0 && (duration < min || (max > 0 && duration > max))) { carregou = false; comecou = false; motivo = "vídeo com duração errada"; duration = 0; next(); }
    }

    // ---------- legendas online: baixa antes, converte para UTF-8 e entrega o arquivo ao mpv ----------
    private final List<String[]> legendas = new ArrayList<>();
    private void poeLegenda(String[] l) { cmd("sub-add", l[0], "auto", "Online", l[1]); }
    private void baixaLegendas() {
        final JSONArray list = data.optJSONArray("subs");
        if (list == null) return;
        final File cache = getCacheDir();
        new Thread(() -> {
            for (int i = 0; i < list.length(); i++) {
                JSONObject x = list.optJSONObject(i);
                try {
                    java.net.URLConnection c = new java.net.URL(x.optString("url")).openConnection();
                    c.setConnectTimeout(8000); c.setReadTimeout(8000);
                    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                    copia(c.getInputStream(), bytes);
                    String texto;
                    try { texto = java.nio.charset.StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes.toByteArray())).toString(); }
                    catch (java.nio.charset.CharacterCodingException e) { texto = bytes.toString("windows-1252"); }
                    File f = new File(cache, "leg" + i + ".srt");
                    try (Writer w = new OutputStreamWriter(new FileOutputStream(f), "UTF-8")) { w.write(texto); }
                    final String[] l = { f.getAbsolutePath(), x.optString("lang") };
                    handler.post(() -> { if (mpv == null) return; legendas.add(l); if (carregou) poeLegenda(l); });
                } catch (Exception ignored) { }
            }
        }).start();
    }

    private long delayMs = 0;
    private float subScale() { return getSharedPreferences("cs", MODE_PRIVATE).getFloat("subScale", 1f); }

    // ---------- painel: Áudio · Legendas · Qualidade · Imagem ----------
    private static final int AUDIO = 0, SUBS = 1, QUAL = 2, IMG = 3, EPS = 4, SYNC = 5;
    private AlertDialog sheet;
    private LinearLayout tabs, list;

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private android.graphics.drawable.GradientDrawable round(int color, int radius) {
        android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable();
        g.setColor(color); g.setCornerRadius(dp(radius));
        return g;
    }

    // destaque no foco do controle remoto e no toque
    private android.graphics.drawable.StateListDrawable focusable(int normal) {
        android.graphics.drawable.StateListDrawable d = new android.graphics.drawable.StateListDrawable();
        d.addState(new int[] { android.R.attr.state_focused }, round(0x55FFFFFF, 9));
        d.addState(new int[] { android.R.attr.state_pressed }, round(0x44FFFFFF, 9));
        d.addState(new int[] { }, round(normal, 9));
        return d;
    }

    private TextView label(String text, float sp, int color) {
        TextView t = new TextView(this);
        t.setText(text); t.setTextSize(sp); t.setTextColor(color);
        t.setSingleLine(true); t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        return t;
    }

    // botão do player: transparente; escolhido no controle remoto fica branco
    private TextView pill(String text, View.OnClickListener click) {
        TextView t = label(text, 14, 0xFFFFFFFF);
        t.setTypeface(null, android.graphics.Typeface.BOLD);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(18), dp(8), dp(18), dp(8));
        t.setFocusable(true);
        android.graphics.drawable.StateListDrawable bg = new android.graphics.drawable.StateListDrawable();
        bg.addState(new int[] { android.R.attr.state_focused }, round(0xFFFFFFFF, 22));
        bg.addState(new int[] { android.R.attr.state_pressed }, round(0x44FFFFFF, 22));
        bg.addState(new int[] { }, round(0, 22));
        t.setBackground(bg);
        t.setTextColor(new android.content.res.ColorStateList(new int[][] { { android.R.attr.state_focused }, { } }, new int[] { 0xFF000000, 0xFFFFFFFF }));
        t.setOnClickListener(click);
        return t;
    }

    private void audioSubs() {
        if (sheet != null && sheet.isShowing()) sheet.dismiss();
        LinearLayout box = new LinearLayout(this);
        box.setPadding(dp(10), dp(12), dp(10), dp(12));
        box.setBackground(round(0xF5121418, 16));
        LinearLayout old = list;
        for (int c = 0; c < 2; c++) {
            list = new LinearLayout(this);
            list.setOrientation(LinearLayout.VERTICAL);
            TextView h = label(c == 0 ? "ÁUDIO" : "LEGENDAS", 12, 0xFFA8A8A8);
            h.setPadding(dp(12), 0, 0, dp(6));
            list.addView(h);
            trackRows(c == 1);
            if (c == 1) row("Tamanho e sincronia", "", null, false, () -> { sheet.dismiss(); panel(SYNC); });
            else row("Procurar dublado", "", null, false, () -> { sheet.dismiss(); panel(QUAL); });
            ScrollView sc = new ScrollView(this);
            sc.addView(list);
            box.addView(sc, new LinearLayout.LayoutParams(0, -2, 1));
        }
        list = old;
        sheet = new AlertDialog.Builder(this).create();
        sheet.setView(box, 0, 0, 0, 0);
        sheet.show();
        android.view.Window w = sheet.getWindow();
        w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(0));
        w.setGravity(Gravity.BOTTOM | Gravity.END);
        w.setLayout(Math.min(dp(520), getResources().getDisplayMetrics().widthPixels - dp(24)), -2);
        // o painel com abas precisa ser recriado na próxima vez
        sheet.setOnDismissListener(x -> { if (sheet == x) sheet = null; });
    }

    private void panel(int tab) {
        if (sheet == null || !sheet.isShowing()) {
            LinearLayout box = new LinearLayout(this);
            box.setOrientation(LinearLayout.VERTICAL);
            box.setPadding(dp(10), dp(8), dp(10), dp(10));
            box.setBackground(round(0xF5121418, 18));
            tabs = new LinearLayout(this);
            box.addView(tabs, new LinearLayout.LayoutParams(-1, dp(48)));
            View line = new View(this);
            line.setBackgroundColor(0x22FFFFFF);
            box.addView(line, new LinearLayout.LayoutParams(-1, dp(1)));
            ScrollView scroll = new ScrollView(this);
            list = new LinearLayout(this);
            list.setOrientation(LinearLayout.VERTICAL);
            list.setPadding(0, dp(6), 0, 0);
            scroll.addView(list);
            box.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
            sheet = new AlertDialog.Builder(this).create();
            sheet.setView(box, 0, 0, 0, 0);
            sheet.show();
            android.view.Window w = sheet.getWindow();
            android.util.DisplayMetrics m = getResources().getDisplayMetrics();
            w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(0));
            w.setGravity(Gravity.BOTTOM | Gravity.END);
            w.setLayout(Math.min(dp(500), m.widthPixels - dp(24)), Math.min(dp(430), m.heightPixels - dp(40)));
            w.setDimAmount(0.25f);
        }
        fill(tab);
    }

    private void fill(int tab) {
        tabs.removeAllViews();
        list.removeAllViews();
        if (tab == EPS) {
            TextView t = label("Episódios", 19, 0xFFFFFFFF);
            t.setPadding(dp(12), 0, 0, 0);
            t.setGravity(Gravity.CENTER_VERTICAL);
            tabs.addView(t, new LinearLayout.LayoutParams(-1, -1));
        } else {
            String[] names = { "Áudio", "Legendas", "Qualidade", "Imagem" };
            for (int i = 0; i < names.length; i++) {
                final int which = i;
                boolean on = i == (tab == SYNC ? SUBS : tab);
                LinearLayout cell = new LinearLayout(this);
                cell.setOrientation(LinearLayout.VERTICAL);
                cell.setGravity(Gravity.CENTER);
                cell.setFocusable(true);
                cell.setBackground(focusable(0));
                TextView t = label(names[i], 15, on ? 0xFFFFFFFF : 0xFFA8A8A8);
                t.setGravity(Gravity.CENTER);
                cell.addView(t);
                View mark = new View(this);
                mark.setBackgroundColor(on ? 0xFFE50914 : 0);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(48), dp(3));
                lp.topMargin = dp(6);
                cell.addView(mark, lp);
                cell.setOnClickListener(v -> fill(which));
                tabs.addView(cell, new LinearLayout.LayoutParams(0, -1, 1));
            }
        }
        if (tab == AUDIO) trackRows(false);
        else if (tab == SUBS) {
            trackRows(true);
            row("Tamanho e sincronia ›", "", null, false, () -> fill(SYNC));
        } else if (tab == QUAL) {
            for (int i = 0; i < sources.length(); i++) {
                final int n = i;
                List<String> parts = new ArrayList<>(Arrays.asList(sources.optJSONObject(i).optString("name").split(" · ")));
                String badge = parts.get(0).equals("Dublado") || parts.get(0).equals("Talvez dublado") ? parts.remove(0) : null;
                String main = parts.isEmpty() ? "Fonte " + (i + 1) : parts.remove(0);
                row(main, android.text.TextUtils.join("  ·  ", parts), badge, i == index, () -> { sheet.dismiss(); index = n; tried = 0; manual = true; open(); });
            }
        } else if (tab == IMG) {
            String[] names = { "Original", "16:9", "Cinema 21:9", "Preencher a tela" };
            String w = get("video-params/w"), h = get("video-params/h");
            for (int i = 0; i < names.length; i++) {
                final int n = i;
                row(names[i], i == 0 && w != null && h != null ? w + "x" + h : "", null, i == mode, () -> { mode = n; applyShape(); fill(IMG); });
            }
            row("Desempenho", direto ? "Leve (TV)" : "Completo", null, false, () -> {
                getSharedPreferences("cs", MODE_PRIVATE).edit().putBoolean("direto", !direto).apply();
                Toast.makeText(this, "Vale a partir do próximo vídeo.", Toast.LENGTH_SHORT).show();
                sheet.dismiss();
            });
        } else if (tab == EPS) {
            JSONArray eps = data.optJSONArray("eps");
            int ep = data.optInt("ep", -1);
            for (int i = 0; eps != null && i < eps.length(); i++) {
                final int n = i;
                row(eps.optString(i), "", null, i == ep, () -> { sheet.dismiss(); if (n != ep) { goTo = n; finish(); } });
            }
        } else {
            row("‹ Legendas", "", null, false, () -> fill(SUBS));
            row("Aumentar a letra", Math.round(subScale() * 100) + "%", null, false, () -> scaleSubs(subScale() + 0.1f));
            row("Diminuir a letra", "", null, false, () -> scaleSubs(subScale() - 0.1f));
            row("Atrasar a legenda", (delayMs / 1000f) + " s", null, false, () -> atrasa(delayMs + 500));
            row("Adiantar a legenda", "", null, false, () -> atrasa(delayMs - 500));
            row("Voltar ao padrão", "", null, false, () -> { delayMs = 0; set("sub-delay", "0"); scaleSubs(1f); });
        }
        // foco na opção marcada, para o controle remoto
        list.post(() -> {
            for (int i = 0; i < list.getChildCount(); i++) if (list.getChildAt(i).isSelected()) { list.getChildAt(i).requestFocus(); return; }
            if (list.getChildCount() > 0) list.getChildAt(0).requestFocus();
        });
    }

    private void row(String title, String detail, String badge, boolean on, Runnable action) {
        LinearLayout r = new LinearLayout(this);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setPadding(dp(12), 0, dp(12), 0);
        r.setFocusable(true);
        r.setSelected(on);
        r.setBackground(focusable(on ? 0x18FFFFFF : 0));
        View dot = new View(this);
        dot.setBackground(round(on ? 0xFFE50914 : 0, 5));
        LinearLayout.LayoutParams d = new LinearLayout.LayoutParams(dp(8), dp(8));
        d.rightMargin = dp(12);
        r.addView(dot, d);
        r.addView(label(title, 15, 0xFFFFFFFF), new LinearLayout.LayoutParams(-2, -2));
        if (badge != null) {
            TextView b = label(badge, 11, 0xFFFFFFFF);
            b.setPadding(dp(8), dp(2), dp(8), dp(2));
            b.setBackground(round(badge.equals("Dublado") ? 0xFF2E8B3D : 0xFF4A5A6E, 6));
            LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-2, -2);
            bp.leftMargin = dp(10);
            r.addView(b, bp);
        }
        TextView info = label(detail, 13, 0xFFA8A8A8);
        info.setGravity(Gravity.END);
        LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(0, -2, 1);
        ip.leftMargin = dp(10);
        r.addView(info, ip);
        r.setOnClickListener(v -> action.run());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(44));
        lp.bottomMargin = dp(2);
        list.addView(r, lp);
    }

    private String trackName(String lang, String title, int n) {
        if (lang == null || lang.equals("und")) return title != null ? title : "Faixa " + n;
        Locale br = new Locale("pt", "BR");
        String codigo = lang.equals("pob") ? "pt" : lang;
        String name = Locale.forLanguageTag(codigo).getDisplayLanguage(br);
        if (name.isEmpty()) name = lang;
        return name.substring(0, 1).toUpperCase(br) + name.substring(1);
    }

    private void trackRows(boolean text) {
        if (mpv == null) return;
        String tipo = text ? "sub" : "audio", chave = text ? "sid" : "aid";
        String total = get("track-list/count"), atual = get(chave);
        if (text) row("Desativadas", "", null, "no".equals(atual), () -> { set("sid", "no"); sheet.dismiss(); });
        Map<String, Integer> vistos = new HashMap<>();
        int achou = 0;
        for (int i = 0; total != null && i < Integer.parseInt(total); i++) {
            String p = "track-list/" + i + "/";
            if (!tipo.equals(get(p + "type"))) continue;
            final String id = get(p + "id");
            String name = trackName(get(p + "lang"), get(p + "title"), ++achou);
            int vez = vistos.containsKey(name) ? vistos.get(name) + 1 : 1;
            vistos.put(name, vez);
            String codec = get(p + "codec");
            row(vez > 1 ? name + " " + vez : name, codec == null ? "" : codec.toUpperCase(Locale.ROOT), null, id != null && id.equals(atual), () -> { set(chave, id); sheet.dismiss(); });
        }
        if (achou == 0) row("Nada disponível neste vídeo", "", null, false, () -> { });
    }

    private void scaleSubs(float v) {
        float novo = Math.max(0.5f, Math.min(2.5f, v));
        getSharedPreferences("cs", MODE_PRIVATE).edit().putFloat("subScale", novo).apply();
        set("sub-scale", String.valueOf(novo));
        legenda.setTextSize(22 * novo);
        fill(SYNC);
    }

    private void atrasa(long ms) {
        delayMs = ms;
        set("sub-delay", String.valueOf(ms / 1000.0));
        fill(SYNC);
    }

    private void open() {
        parar();
        JSONObject s = sources.optJSONObject(index);
        if (s == null) { fail(); return; }
        etapa("preparando a fonte " + s.optString("name"));
        soltaTorrent();
        if (s.has("hash")) {
            ligaTorrent(s);
            handler.postDelayed(timeout, 45000);
            return;
        }
        toca(s, s.optString("url"));
    }

    private void toca(JSONObject s, String endereco) {
        handler.removeCallbacks(timeout);
        boolean ehTorrent = s.has("hash");
        set("network-timeout", ehTorrent ? "90" : "20");   // no torrent o pedaço pode demorar a chegar
        cmd("change-list", "http-header-fields", "clr", "");
        JSONObject h = s.optJSONObject("headers");
        if (h != null) for (Iterator<String> k = h.keys(); k.hasNext(); ) { String n = k.next(); cmd("change-list", "http-header-fields", "append", n + ": " + h.optString(n)); }
        set("start", aoVivo ? "none" : String.valueOf((long) position));
        set("pause", "no");
        lastPos = -1; run = 0; good = position;
        etapa("abrindo " + s.optString("name"));
        cmd("loadfile", endereco, "replace");
        handler.postDelayed(watch, 2000);
        handler.postDelayed(timeout, ehTorrent ? 45000 : aoVivo ? 15000 : 30000);
    }

    // fim do episódio: conta 8 segundos e vai para o próximo
    private void ended() {
        JSONArray eps = data.optJSONArray("eps");
        int ep = data.optInt("ep", -1);
        if (eps == null || ep < 0 || ep + 1 >= eps.length()) { finish(); return; }
        final int[] left = { 8 };
        AlertDialog dlg = new AlertDialog.Builder(this).setTitle("Próximo episódio").setMessage(eps.optString(ep + 1))
            .setPositiveButton("Assistir agora", null).setNegativeButton("Cancelar", null).setCancelable(false).create();
        Runnable tick = new Runnable() {
            @Override public void run() {
                if (isFinishing()) return;
                if (left[0] <= 0) { dlg.dismiss(); goTo = ep + 1; finish(); return; }
                dlg.setMessage(eps.optString(ep + 1) + "\nComeça em " + left[0]-- + " s");
                handler.postDelayed(this, 1000);
            }
        };
        dlg.show();
        dlg.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> { handler.removeCallbacks(tick); dlg.dismiss(); goTo = ep + 1; finish(); });
        dlg.getButton(AlertDialog.BUTTON_NEGATIVE).setOnClickListener(v -> { handler.removeCallbacks(tick); dlg.dismiss(); finish(); });
        tick.run();
    }

    private void next() {
        if (++tried >= sources.length()) { fail(); return; }
        index = (index + 1) % sources.length();
        Toast.makeText(this, "Tentando outra fonte…", Toast.LENGTH_SHORT).show();
        open();
    }

    private void fail() {
        getSharedPreferences("cs", MODE_PRIVATE).edit().remove("tocando").apply();
        setResult(RESULT_OK, new Intent().putExtra("failed", true).putExtra("why", sources.length() + " fonte(s), última: " + motivo));
        release();
        super.finish();
    }

    // guarda onde parou e limpa o vigia do arquivo atual
    private void parar() {
        handler.removeCallbacks(timeout);
        handler.removeCallbacks(watch);
        paradas.clear();
        conferidas = 0;
        parado = 0; ultimoVivo = -1;
        if (legenda != null) legenda.setText("");
        if (sheet != null && sheet.isShowing()) sheet.dismiss();
        if (carregou && tempo > 0) position = jumped() ? good : tempo;   // salto: volta ao último ponto bom
        comecou = false; carregou = false; esperandoCache = false;
        tempo = 0; duration = 0;   // a duração de uma fonte anterior não pode marcar a próxima como "funcionou"
    }

    private double total = 0;
    private void release() {
        total = duration;
        parar();
        handler.removeCallbacks(esconde);
        if (mpv == null) return;
        mpv.removeObserver(this);
        mpv.removeLogObserver(registro);
        mpv.destroy();
        mpv = null;
    }

    @Override
    public void finish() {
        getSharedPreferences("cs", MODE_PRIVATE).edit().remove("tocando").apply();
        if (mpv != null) release();
        setResult(RESULT_OK, new Intent().putExtra("t", (long) (position * 1000)).putExtra("d", (long) (total * 1000)).putExtra("goto", goTo).putExtra("fonte", total > 0 || (aoVivo && tocou) ? index : -1));
        super.finish();
    }

    @Override protected void onStop() { super.onStop(); set("pause", "yes"); }
    @Override protected void onDestroy() { release(); soltaTorrent(); super.onDestroy(); }

    // controle remoto: com os botões escondidos, esquerda/direita pulam e OK pausa
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        boolean aperta = e.getAction() == KeyEvent.ACTION_DOWN;
        if (k == KeyEvent.KEYCODE_BACK || over == null) return super.dispatchKeyEvent(e);
        if (k == KeyEvent.KEYCODE_MENU) { if (!aperta) panel(QUAL); return true; }
        if (k == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE || k == KeyEvent.KEYCODE_MEDIA_PLAY || k == KeyEvent.KEYCODE_MEDIA_PAUSE) {
            if (aperta && e.getRepeatCount() == 0) { if (k == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE) alterna(); else set("pause", k == KeyEvent.KEYCODE_MEDIA_PAUSE ? "yes" : "no"); }
            return true;
        }
        if (k == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD || k == KeyEvent.KEYCODE_MEDIA_REWIND) {
            if (aperta) { pula(k == KeyEvent.KEYCODE_MEDIA_REWIND ? -10 : 10); mostra(); }
            return true;
        }
        if (over.getVisibility() != View.VISIBLE) {
            if (aperta) {
                if (k == KeyEvent.KEYCODE_DPAD_LEFT || k == KeyEvent.KEYCODE_DPAD_RIGHT) pula(k == KeyEvent.KEYCODE_DPAD_LEFT ? -10 : 10);
                else if ((k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER) && e.getRepeatCount() == 0) alterna();
                mostra();
                playPause.requestFocus();
            }
            return true;
        }
        mostra();
        return super.dispatchKeyEvent(e);
    }
}
