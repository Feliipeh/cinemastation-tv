package com.cinemastation.tv;

import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.view.*;
import android.widget.*;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.media3.common.*;
import androidx.media3.datasource.*;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.PlayerView;
import org.json.*;
import java.util.*;

public class PlayerActivity extends AppCompatActivity {
    private ExoPlayer player;
    private PlayerView view;
    private int goTo = -1;
    private JSONObject data;
    private JSONArray sources;
    private int index = 0, tried = 0;
    private long position = 0, duration = 0;
    private final Handler handler = new Handler();
    private Button shape;
    private int mode = 0;
    private VideoSize size = VideoSize.UNKNOWN;

    // proporção calculada pelo tamanho real do vídeo; os outros modos forçam um formato
    private void applyShape() {
        androidx.media3.ui.AspectRatioFrameLayout frame = view.findViewById(androidx.media3.ui.R.id.exo_content_frame);
        float real = size.height > 0 ? size.width * size.pixelWidthHeightRatio / size.height : 0;
        view.setResizeMode(mode == 3 ? androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_ZOOM : androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_FIT);
        float ratio = mode == 1 ? 16f / 9 : mode == 2 ? 2.39f : real;
        if (frame != null && ratio > 0) frame.setAspectRatio(ratio);
        shape.setText("Imagem");
    }
    private String motivo = "";
    private TorrentServer torrent;
    // enquanto o torrent não começa, mostra o andamento na tela
    private final Runnable baixando = new Runnable() {
        @Override public void run() {
            if (torrent == null || player == null || player.getPlaybackState() == Player.STATE_READY) return;
            Toast.makeText(PlayerActivity.this, torrent.andamento(), Toast.LENGTH_SHORT).show();
            handler.postDelayed(this, 5000);
        }
    };

    private void soltaTorrent() { if (torrent != null) { torrent.fecha(); torrent = null; } }

    // fonte com "hash" é torrent: liga o baixador e troca pelo endereço local
    private boolean preparaTorrent(JSONObject s) {
        String hash = s.optString("hash");
        if (hash.isEmpty()) { soltaTorrent(); return true; }
        try {
            int idx = s.optInt("idx", -1);
            if (torrent == null || !torrent.chave.equals(hash.toLowerCase() + ":" + idx)) {
                soltaTorrent();
                JSONArray t = s.optJSONArray("trackers");
                String[] trackers = new String[t == null ? 0 : t.length()];
                for (int i = 0; i < trackers.length; i++) trackers[i] = t.optString(i);
                torrent = new TorrentServer(hash, idx, trackers, getExternalCacheDir() != null ? getExternalCacheDir() : getCacheDir());
            }
            s.put("url", torrent.url());
            return true;
        } catch (Throwable e) { motivo = "torrent não funciona neste aparelho: " + e.getClass().getSimpleName(); return false; }
    }
    private final Runnable timeout = () -> { motivo = "demorou demais para abrir"; next(); };

    // fonte quebrada pula direto para o final: só vale como "cheguei ao fim" se o vídeo vinha tocando
    private long lastPos = -1, run = 0, good = 0;
    private boolean jumped() {
        long d = player.getDuration(), p = player.getCurrentPosition(), step = p - lastPos;
        run = lastPos < 0 || step < -1000 || step > 8000 ? 0 : run + Math.max(0, step);
        lastPos = p;
        boolean bad = d > 0 && p >= d * 0.9 && run < Math.min(60000, (long) (d * 0.3));
        if (!bad && p > 0) good = p;
        return bad;
    }
    // travou várias vezes (10 marcas de 2 s em 90 s, sem pausa nem pulo): troca de fonte sozinho
    private boolean tocou = false, manual = false;
    private int trocas = 0;
    private long ignoraAte = 0;
    private final ArrayDeque<Long> paradas = new ArrayDeque<>();
    private boolean travando() {
        long agora = android.os.SystemClock.elapsedRealtime();
        if (manual || trocas >= 3 || !tocou || sources.length() < 2 || agora < ignoraAte || !player.getPlayWhenReady() || player.getPlaybackState() != Player.STATE_BUFFERING) return false;
        paradas.add(agora);
        while (agora - paradas.peek() > 90000) paradas.remove();
        return paradas.size() >= 10;   // cerca de 20 s parado em 90 s
    }
    private final Runnable watch = new Runnable() {
        @Override public void run() {
            if (player != null && player.getPlaybackState() == Player.STATE_READY) jumped();
            if (player != null && travando()) {
                trocas++;
                Toast.makeText(PlayerActivity.this, "Essa fonte está travando. Trocando…", Toast.LENGTH_SHORT).show();
                next();   // o open() já liga o vigia de novo
                return;
            }
            handler.postDelayed(this, 2000);
        }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        try {
            data = new JSONObject(getIntent().getStringExtra("data"));
            sources = data.getJSONArray("sources");
            position = (long) (data.optDouble("start", 0) * 1000);
        } catch (Exception e) { finish(); return; }
        FrameLayout root = new FrameLayout(this);
        view = new PlayerView(this);
        view.setShowSubtitleButton(false);
        View gear = view.findViewById(androidx.media3.ui.R.id.exo_settings);
        // some com a engrenagem padrão (o painel substitui); tamanho zero porque o player religa a visibilidade sozinho
        if (gear != null) { gear.getLayoutParams().width = 0; gear.getLayoutParams().height = 0; gear.setPadding(0, 0, 0, 0); gear.setFocusable(false); }
        view.setShowNextButton(false);
        view.setShowPreviousButton(false);
        view.setShowBuffering(PlayerView.SHOW_BUFFERING_ALWAYS);
        view.setResizeMode(androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_FIT);
        shape = new Button(this);
        applyShape();
        android.widget.LinearLayout top = new android.widget.LinearLayout(this);
        top.setPadding(dp(24), dp(16), dp(24), 0);
        final org.json.JSONArray eps = data.optJSONArray("eps");
        final int ep = data.optInt("ep", -1);
        top.addView(pill("\u2039", v -> finish()));
        top.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
        top.addView(pill("Imagem", v -> panel(IMG)));
        LinearLayout bottom = new LinearLayout(this);
        bottom.setGravity(Gravity.CENTER);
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
        androidx.media3.ui.DefaultTimeBar bar = view.findViewById(androidx.media3.ui.R.id.exo_progress);
        if (bar != null) { bar.setPlayedColor(0xFFFFFFFF); bar.setScrubberColor(0xFFFFFFFF); }
        View foot = view.findViewById(androidx.media3.ui.R.id.exo_bottom_bar);
        if (foot != null) foot.setAlpha(0f);
        TextView left = label("", 13, 0xFFFFFFFF);
        handler.post(new Runnable() { @Override public void run() {
            if (isDestroyed()) return;
            if (player != null && player.getDuration() > 0) {
                long s = Math.max(0, player.getDuration() - player.getCurrentPosition()) / 1000;
                left.setText(s >= 3600 ? String.format(Locale.US, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60) : String.format(Locale.US, "%d:%02d", s / 60, s % 60));
            }
            handler.postDelayed(this, 500);
        } });
        FrameLayout over = new FrameLayout(this);
        FrameLayout.LayoutParams ip = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.START);
        ip.setMargins(dp(24), 0, dp(120), dp(84));
        over.addView(info, ip);
        FrameLayout.LayoutParams tp = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.END);
        tp.setMargins(0, 0, dp(24), dp(84));
        over.addView(left, tp);
        FrameLayout.LayoutParams bp = new FrameLayout.LayoutParams(-1, dp(44), Gravity.BOTTOM);
        bp.bottomMargin = dp(6);
        over.addView(bottom, bp);
        over.addView(top, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));
        view.setControllerVisibilityListener((PlayerView.ControllerVisibilityListener) v -> over.setVisibility(v));
        root.addView(view);
        root.addView(over);
        setContentView(root);
        open();
    }

    private long delayMs = 0;
    private String textLang;
    private final Map<String, String> shifted = new HashMap<>();   // legenda original -> arquivo com atraso

    private float subScale() { return getSharedPreferences("cs", MODE_PRIVATE).getFloat("subScale", 1f); }

    private void applySubSize() {
        if (view.getSubtitleView() == null) return;
        view.getSubtitleView().setApplyEmbeddedFontSizes(false);
        view.getSubtitleView().setFractionalTextSize(androidx.media3.ui.SubtitleView.DEFAULT_TEXT_SIZE_FRACTION * subScale());
    }

    // ---------- painel: Áudio · Legendas · Qualidade · Imagem ----------
    private static final int AUDIO = 0, SUBS = 1, QUAL = 2, IMG = 3, EPS = 4, SYNC = 5;
    private AlertDialog sheet;
    private LinearLayout tabs, list;
    private boolean subsOff = false;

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
            trackRows(c == 0 ? C.TRACK_TYPE_AUDIO : C.TRACK_TYPE_TEXT);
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
        if (tab == AUDIO) trackRows(C.TRACK_TYPE_AUDIO);
        else if (tab == SUBS) {
            trackRows(C.TRACK_TYPE_TEXT);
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
            for (int i = 0; i < names.length; i++) {
                final int n = i;
                row(names[i], i == 0 && size.height > 0 ? size.width + "x" + size.height : "", null, i == mode, () -> { mode = n; applyShape(); fill(IMG); });
            }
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
            row("Atrasar a legenda", (delayMs / 1000f) + " s", null, false, () -> { sheet.dismiss(); shiftSubs(delayMs + 500); });
            row("Adiantar a legenda", "", null, false, () -> { sheet.dismiss(); shiftSubs(delayMs - 500); });
            row("Voltar ao padrão", "", null, false, () -> { scaleSubs(1f); if (delayMs != 0) { sheet.dismiss(); shiftSubs(0); } });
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

    private String trackName(Format f, int n) {
        if (f.language == null || f.language.equals("und")) return f.label != null ? f.label : "Faixa " + n;
        Locale br = new Locale("pt", "BR");
        String name = Locale.forLanguageTag(f.language).getDisplayLanguage(br);
        return name.isEmpty() ? f.language : name.substring(0, 1).toUpperCase(br) + name.substring(1);
    }

    private void trackRows(int type) {
        if (player == null) return;
        List<Tracks.Group> groups = new ArrayList<>();
        List<Integer> spots = new ArrayList<>();
        for (Tracks.Group g : player.getCurrentTracks().getGroups())
            if (g.getType() == type)
                for (int j = 0; j < g.length; j++) if (g.isTrackSupported(j)) { groups.add(g); spots.add(j); }
        Map<String, Integer> total = new HashMap<>(), seen = new HashMap<>();
        for (int i = 0; i < groups.size(); i++) {
            String key = trackName(groups.get(i).getTrackFormat(spots.get(i)), i + 1);
            total.put(key, total.containsKey(key) ? total.get(key) + 1 : 1);
        }
        boolean text = type == C.TRACK_TYPE_TEXT;
        if (text) {
            boolean any = false;
            for (int i = 0; i < groups.size(); i++) any |= groups.get(i).isTrackSelected(spots.get(i));
            row("Desativadas", "", null, !any, () -> {
                subsOff = true;
                player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build());
                sheet.dismiss();
            });
        }
        for (int i = 0; i < groups.size(); i++) {
            Tracks.Group g = groups.get(i);
            int j = spots.get(i);
            String name = trackName(g.getTrackFormat(j), i + 1);
            seen.put(name, seen.containsKey(name) ? seen.get(name) + 1 : 1);
            row(total.get(name) > 1 ? name + " " + seen.get(name) : name, "", null, g.isTrackSelected(j), () -> {
                if (text) subsOff = false;
                player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon()
                    .setTrackTypeDisabled(type, false)
                    .setOverrideForType(new TrackSelectionOverride(g.getMediaTrackGroup(), j)).build());
                sheet.dismiss();
            });
        }
        if (groups.isEmpty()) row("Nada disponível neste vídeo", "", null, false, () -> { });
    }

    private void scaleSubs(float v) {
        getSharedPreferences("cs", MODE_PRIVATE).edit().putFloat("subScale", Math.max(0.5f, Math.min(2.5f, v))).apply();
        applySubSize();
        fill(SYNC);
    }

    // o player do Android não atrasa legenda: baixa o .srt, soma o atraso aos tempos e recarrega
    private void shiftSubs(long ms) {
        final JSONArray list = data.optJSONArray("subs");
        if (list == null || list.length() == 0) { Toast.makeText(this, "Só dá para ajustar o tempo das legendas online", Toast.LENGTH_LONG).show(); return; }
        Toast.makeText(this, "Ajustando a legenda…", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            Map<String, String> out = new HashMap<>();
            for (int i = 0; ms != 0 && i < Math.min(list.length(), 8); i++) {
                String url = list.optJSONObject(i).optString("url");
                try {
                    java.net.URLConnection c = new java.net.URL(url).openConnection();
                    c.setConnectTimeout(8000); c.setReadTimeout(8000);
                    java.io.File f = new java.io.File(getCacheDir(), "leg" + i + "_" + ms + ".srt");
                    // ISO-8859-1 na ida e na volta mantém os bytes (acentos) como vieram
                    try (java.io.BufferedReader in = new java.io.BufferedReader(new java.io.InputStreamReader(c.getInputStream(), "ISO-8859-1"));
                         java.io.Writer w = new java.io.OutputStreamWriter(new java.io.FileOutputStream(f), "ISO-8859-1")) {
                        java.util.regex.Pattern t = java.util.regex.Pattern.compile("(\\d+):(\\d\\d):(\\d\\d)[,.](\\d{3})");
                        for (String line; (line = in.readLine()) != null; ) {
                            if (line.contains("-->")) {
                                java.util.regex.Matcher m = t.matcher(line);
                                StringBuffer b = new StringBuffer();
                                while (m.find()) {
                                    long v = Math.max(0, Long.parseLong(m.group(1)) * 3600000 + Long.parseLong(m.group(2)) * 60000 + Long.parseLong(m.group(3)) * 1000 + Long.parseLong(m.group(4)) + ms);
                                    m.appendReplacement(b, String.format(java.util.Locale.ROOT, "%02d:%02d:%02d,%03d", v / 3600000, v / 60000 % 60, v / 1000 % 60, v % 1000));
                                }
                                m.appendTail(b);
                                line = b.toString();
                            }
                            w.write(line + "\n");
                        }
                    }
                    out.put(url, Uri.fromFile(f).toString());
                } catch (Exception ignored) { }
            }
            runOnUiThread(() -> {
                if (isFinishing() || player == null) return;
                if (ms != 0 && out.isEmpty()) { Toast.makeText(this, "Não consegui ajustar essa legenda", Toast.LENGTH_LONG).show(); return; }
                delayMs = ms; shifted.clear(); shifted.putAll(out); open();
            });
        }).start();
    }

    private void open() {
        release();
        tocou = false; paradas.clear();
        duration = 0;   // a duração de uma fonte anterior não pode marcar a próxima como "funcionou"
        JSONObject s = sources.optJSONObject(index);
        if (s == null) { fail(); return; }
        getSharedPreferences("cs", MODE_PRIVATE).edit().putString("tocando", data.optString("title") + " | " + s.optString("name")).commit();
        if (!preparaTorrent(s)) { view.post(() -> next()); return; }
        boolean ehTorrent = s.has("hash");
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory().setAllowCrossProtocolRedirects(true).setConnectTimeoutMs(15000).setReadTimeoutMs(30000);
        if (ehTorrent) http.setReadTimeoutMs(90000);   // o pedaço pode demorar a chegar
        JSONObject h = s.optJSONObject("headers");
        if (h != null) {
            Map<String, String> m = new HashMap<>();
            for (Iterator<String> k = h.keys(); k.hasNext(); ) { String n = k.next(); m.put(n, h.optString(n)); }
            http.setDefaultRequestProperties(m);
        }
        // limite de memória para o vídeo adiantado: baixo para o app não ser fechado (o torrent também gasta memória)
        int reserva = (int) Math.min((ehTorrent ? 48L : 96L) * 1048576, Runtime.getRuntime().maxMemory() / 4);
        androidx.media3.exoplayer.DefaultLoadControl carga = new androidx.media3.exoplayer.DefaultLoadControl.Builder()
            .setBufferDurationsMs(60000, 120000, 3000, 10000)
            .setTargetBufferBytes(reserva)
            .setPrioritizeTimeOverSizeThresholds(false)
            .build();
        // se o decodificador principal do aparelho falhar, tenta o próximo em vez de desistir
        androidx.media3.exoplayer.DefaultRenderersFactory render = new androidx.media3.exoplayer.DefaultRenderersFactory(this).setEnableDecoderFallback(true);
        player = new ExoPlayer.Builder(this, render).setLoadControl(carga).setMediaSourceFactory(new DefaultMediaSourceFactory(new DefaultDataSource.Factory(this, http))).build();
        player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon().setPreferredAudioLanguage("pt").setPreferredTextLanguage(textLang).setTrackTypeDisabled(C.TRACK_TYPE_TEXT, subsOff).build());
        applySubSize();
        List<MediaItem.SubtitleConfiguration> subs = new ArrayList<>();
        JSONArray list = data.optJSONArray("subs");
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject x = list.optJSONObject(i);
            subs.add(new MediaItem.SubtitleConfiguration.Builder(Uri.parse(shifted.containsKey(x.optString("url")) ? shifted.get(x.optString("url")) : x.optString("url")))
                .setMimeType(MimeTypes.APPLICATION_SUBRIP).setLanguage(x.optString("lang")).build());
        }
        view.setPlayer(player);
        player.addListener(new Player.Listener() {
            @Override public void onPositionDiscontinuity(Player.PositionInfo de, Player.PositionInfo para, int razao) {
                if (razao == Player.DISCONTINUITY_REASON_SEEK) { paradas.clear(); ignoraAte = android.os.SystemClock.elapsedRealtime() + 10000; }
            }
            @Override public void onVideoSizeChanged(VideoSize v) { size = v; view.post(() -> applyShape()); }
            @Override public void onPlayerError(PlaybackException e) {
                motivo = e.getErrorCodeName() + " (" + s.optString("name") + ")";
                // link de streaming sem ".m3u8" no fim: o player não reconhece, então tenta a mesma fonte como HLS
                if (e.errorCode == PlaybackException.ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED && !s.has("mime") && !ehTorrent) {
                    try { s.put("mime", MimeTypes.APPLICATION_M3U8); view.post(() -> open()); return; } catch (org.json.JSONException ignored) { }
                }
                next();
            }
            @Override public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_READY) {
                    long seg = player.getDuration() / 1000, min = data.optLong("min"), max = data.optLong("max");
                    if (seg > 0 && (seg < min || (max > 0 && seg > max))) { handler.removeCallbacks(timeout); motivo = "vídeo com duração errada"; view.post(() -> next()); return; }   // não é o filme
                    handler.removeCallbacks(timeout); tried = 0; tocou = true;
                }
                if (state == Player.STATE_ENDED) {
                    if (jumped()) { Toast.makeText(PlayerActivity.this, "A fonte falhou.", Toast.LENGTH_SHORT).show(); view.post(() -> next()); }
                    else ended();
                }
            }
        });
        player.setMediaItem(new MediaItem.Builder().setUri(s.optString("url")).setMimeType(s.has("mime") ? s.optString("mime") : null).setSubtitleConfigurations(subs).build(), position);
        player.prepare();
        player.play();
        lastPos = -1; run = 0; good = position;
        handler.postDelayed(watch, 2000);
        handler.postDelayed(timeout, ehTorrent ? 45000 : 50000);
        handler.removeCallbacks(baixando);
        if (ehTorrent) handler.post(baixando);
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

    private void release() {
        handler.removeCallbacks(timeout);
        handler.removeCallbacks(watch);
        if (sheet != null && sheet.isShowing()) sheet.dismiss();
        if (player == null) return;
        for (androidx.media3.common.Tracks.Group g : player.getCurrentTracks().getGroups())
            if (g.getType() == androidx.media3.common.C.TRACK_TYPE_TEXT && g.isSelected()) textLang = g.getTrackFormat(0).language;
        if (player.getCurrentPosition() > 0) position = jumped() ? good : player.getCurrentPosition();   // salto: volta ao último ponto bom
        if (player.getDuration() > 0) duration = player.getDuration();
        player.release();
        player = null;
    }

    @Override
    public void finish() {
        getSharedPreferences("cs", MODE_PRIVATE).edit().remove("tocando").apply();
        release();
        setResult(RESULT_OK, new Intent().putExtra("t", position).putExtra("d", duration).putExtra("goto", goTo).putExtra("fonte", duration > 0 ? index : -1));
        super.finish();
    }

    @Override protected void onStop() { super.onStop(); if (player != null) player.pause(); }
    @Override protected void onDestroy() { handler.removeCallbacks(baixando); release(); soltaTorrent(); super.onDestroy(); }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (e.getKeyCode() == KeyEvent.KEYCODE_MENU) { if (e.getAction() == KeyEvent.ACTION_UP) panel(QUAL); return true; }
        return (e.getKeyCode() != KeyEvent.KEYCODE_BACK && view.dispatchKeyEvent(e)) || super.dispatchKeyEvent(e);
    }
}
