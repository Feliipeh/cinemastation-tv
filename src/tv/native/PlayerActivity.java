package com.cinemastation.tv;

import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.view.*;
import android.widget.*;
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
        String name = new String[] { "original", "16:9", "cinema 21:9", "preencher" }[mode];
        shape.setText("Imagem: " + name + (size.height > 0 ? " (" + size.width + "x" + size.height + ")" : ""));
    }
    private final Runnable timeout = () -> next();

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
        view.setShowSubtitleButton(true);
        view.setShowNextButton(false);
        view.setShowPreviousButton(false);
        Button quality = new Button(this);
        quality.setText("Qualidade");
        quality.setOnClickListener(v -> choose());
        view.setResizeMode(androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_FIT);   // proporção original
        shape = new Button(this);
        shape.setOnClickListener(v -> { mode = (mode + 1) % 4; applyShape(); });
        applyShape();
        android.widget.LinearLayout top = new android.widget.LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(24, 16, 24, 16);
        Button back = new Button(this);
        back.setText("\u2190");
        back.setTextSize(26);
        back.setOnClickListener(v -> finish());
        android.widget.TextView name = new android.widget.TextView(this);
        name.setText(data.optString("title"));
        name.setTextColor(0xFFFFFFFF);
        name.setTextSize(18);
        final String logo = data.optString("logo");
        if (!logo.isEmpty()) new Thread(() -> {
            try (java.io.InputStream in = new java.net.URL(logo).openStream()) {
                android.graphics.Bitmap bmp = android.graphics.BitmapFactory.decodeStream(in);
                if (bmp == null) return;
                float dp = getResources().getDisplayMetrics().density;
                float k = Math.min(40 * dp / bmp.getHeight(), 160 * dp / bmp.getWidth());
                android.graphics.drawable.BitmapDrawable art = new android.graphics.drawable.BitmapDrawable(getResources(), bmp);
                art.setBounds(0, 0, Math.round(bmp.getWidth() * k), Math.round(bmp.getHeight() * k));
                runOnUiThread(() -> { name.setText(""); name.setCompoundDrawables(art, null, null, null); });
            } catch (Exception ignored) { }   // sem logo, fica o nome
        }).start();
        top.addView(back);
        top.addView(name, new android.widget.LinearLayout.LayoutParams(0, -2, 1));
        final org.json.JSONArray eps = data.optJSONArray("eps");
        final int ep = data.optInt("ep", -1);
        if (eps != null && eps.length() > 0) {
            Button list = new Button(this);
            list.setText("Episódios");
            list.setOnClickListener(v -> {
                String[] names = new String[eps.length()];
                for (int i = 0; i < names.length; i++) names[i] = eps.optString(i);
                new android.app.AlertDialog.Builder(this).setTitle("Episódios")
                    .setSingleChoiceItems(names, ep, (dlg, i) -> { dlg.dismiss(); if (i != ep) { goTo = i; finish(); } }).show();
            });
            Button nextEp = new Button(this);
            nextEp.setText("Próximo ▸");
            nextEp.setOnClickListener(v -> { goTo = ep + 1; finish(); });
            for (Button x : new Button[] { list, nextEp }) {
                x.setBackgroundResource(android.R.drawable.list_selector_background);
                x.setTextColor(0xFFFFFFFF);
            }
            top.addView(list);
            if (ep >= 0 && ep + 1 < eps.length()) top.addView(nextEp);
        }
        top.addView(shape);
        top.addView(quality);
        for (Button x : new Button[] { back, shape, quality }) { x.setBackgroundResource(android.R.drawable.list_selector_background); x.setTextColor(0xFFFFFFFF); }
        androidx.media3.ui.DefaultTimeBar bar = view.findViewById(androidx.media3.ui.R.id.exo_progress);
        if (bar != null) { bar.setPlayedColor(0xFFFFFFFF); bar.setScrubberColor(0xFFFFFFFF); }
        view.setControllerVisibilityListener((PlayerView.ControllerVisibilityListener) v -> top.setVisibility(v));
        root.addView(view);
        root.addView(top, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));
        setContentView(root);
        open();
    }

    private void open() {
        release();
        JSONObject s = sources.optJSONObject(index);
        if (s == null) { fail(); return; }
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory().setAllowCrossProtocolRedirects(true);
        JSONObject h = s.optJSONObject("headers");
        if (h != null) {
            Map<String, String> m = new HashMap<>();
            for (Iterator<String> k = h.keys(); k.hasNext(); ) { String n = k.next(); m.put(n, h.optString(n)); }
            http.setDefaultRequestProperties(m);
        }
        player = new ExoPlayer.Builder(this).setMediaSourceFactory(new DefaultMediaSourceFactory(new DefaultDataSource.Factory(this, http))).build();
        player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon().setPreferredAudioLanguage("pt").build());
        List<MediaItem.SubtitleConfiguration> subs = new ArrayList<>();
        JSONArray list = data.optJSONArray("subs");
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject x = list.optJSONObject(i);
            subs.add(new MediaItem.SubtitleConfiguration.Builder(Uri.parse(x.optString("url")))
                .setMimeType(MimeTypes.APPLICATION_SUBRIP).setLanguage(x.optString("lang")).build());
        }
        view.setPlayer(player);
        player.addListener(new Player.Listener() {
            @Override public void onVideoSizeChanged(VideoSize v) { size = v; view.post(() -> applyShape()); }
            @Override public void onPlayerError(PlaybackException e) { next(); }
            @Override public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_READY) {
                    long seg = player.getDuration() / 1000, min = data.optLong("min"), max = data.optLong("max");
                    if (seg > 0 && (seg < min || (max > 0 && seg > max))) { handler.removeCallbacks(timeout); view.post(() -> next()); return; }   // não é o filme
                    handler.removeCallbacks(timeout); tried = 0;
                }
                if (state == Player.STATE_ENDED) finish();
            }
        });
        player.setMediaItem(new MediaItem.Builder().setUri(s.optString("url")).setSubtitleConfigurations(subs).build(), position);
        player.prepare();
        player.play();
        handler.postDelayed(timeout, 15000);
    }

    private void next() {
        if (++tried >= sources.length()) { fail(); return; }
        index = (index + 1) % sources.length();
        Toast.makeText(this, "Tentando outra fonte…", Toast.LENGTH_SHORT).show();
        open();
    }

    private void choose() {
        String[] names = new String[sources.length()];
        for (int i = 0; i < names.length; i++) names[i] = (i == index ? "● " : "") + sources.optJSONObject(i).optString("name");
        new AlertDialog.Builder(this).setTitle("Qualidade").setItems(names, (d, i) -> { index = i; tried = 0; open(); }).show();
    }

    private void fail() {
        setResult(RESULT_OK, new Intent().putExtra("failed", true));
        release();
        super.finish();
    }

    private void release() {
        handler.removeCallbacks(timeout);
        if (player == null) return;
        if (player.getCurrentPosition() > 0) position = player.getCurrentPosition();
        if (player.getDuration() > 0) duration = player.getDuration();
        player.release();
        player = null;
    }

    @Override
    public void finish() {
        release();
        setResult(RESULT_OK, new Intent().putExtra("t", position).putExtra("d", duration).putExtra("goto", goTo));
        super.finish();
    }

    @Override protected void onStop() { super.onStop(); if (player != null) player.pause(); }
    @Override protected void onDestroy() { release(); super.onDestroy(); }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (e.getKeyCode() == KeyEvent.KEYCODE_MENU) { if (e.getAction() == KeyEvent.ACTION_UP) choose(); return true; }
        return (e.getKeyCode() != KeyEvent.KEYCODE_BACK && view.dispatchKeyEvent(e)) || super.dispatchKeyEvent(e);
    }
}
