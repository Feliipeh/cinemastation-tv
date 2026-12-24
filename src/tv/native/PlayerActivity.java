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
    private JSONObject data;
    private JSONArray sources;
    private int index = 0, tried = 0;
    private long position = 0, duration = 0;
    private final Handler handler = new Handler();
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
        view.setControllerVisibilityListener((PlayerView.ControllerVisibilityListener) v -> { quality.setVisibility(v); shape.setVisibility(v); });
        view.setResizeMode(androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_FIT);   // proporção original
        Button shape = new Button(this);
        shape.setText("Imagem: original");
        shape.setOnClickListener(v -> {
            boolean fit = view.getResizeMode() == androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_FIT;
            view.setResizeMode(fit ? androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_ZOOM : androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_FIT);
            shape.setText(fit ? "Imagem: preencher" : "Imagem: original");
        });
        root.addView(view);
        root.addView(shape, new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.START));
        root.addView(quality, new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.END));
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
            @Override public void onPlayerError(PlaybackException e) { next(); }
            @Override public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_READY) { handler.removeCallbacks(timeout); tried = 0; }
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
        setResult(RESULT_OK, new Intent().putExtra("t", position).putExtra("d", duration));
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
