package com.cinemastation.tv;

// O torrent roda num processo separado (:torrent): se ele cair, o app e o player continuam abertos.
import android.app.Service;
import android.content.Intent;
import android.os.*;

public class TorrentService extends Service {
    static final int ABRIR = 1, PRONTO = 2, ANDAMENTO = 3, FALHOU = 4;
    private TorrentServer torrent;
    private Messenger cliente;
    private final Handler handler = new Handler(Looper.getMainLooper()) {
        @Override public void handleMessage(Message m) {
            if (m.what != ABRIR) return;
            fecha();
            cliente = m.replyTo;
            Bundle b = m.getData();
            try {
                torrent = new TorrentServer(b.getString("hash"), b.getInt("idx", -1), b.getStringArray("trackers"),
                    getExternalCacheDir() != null ? getExternalCacheDir() : getCacheDir());
                manda(PRONTO, torrent.url());
                postDelayed(andamento, 5000);
            } catch (Throwable e) { manda(FALHOU, e.getClass().getSimpleName()); }
        }
    };
    private final Runnable andamento = new Runnable() {
        @Override public void run() {
            if (torrent == null) return;
            manda(ANDAMENTO, torrent.andamento());
            handler.postDelayed(this, 5000);
        }
    };

    private void manda(int tipo, String texto) {
        Message m = Message.obtain(null, tipo);
        Bundle b = new Bundle();
        b.putString("texto", texto);
        m.setData(b);
        try { if (cliente != null) cliente.send(m); } catch (RemoteException ignored) { }
    }

    private void fecha() {
        handler.removeCallbacks(andamento);
        if (torrent != null) { torrent.fecha(); torrent = null; }
    }

    @Override public IBinder onBind(Intent i) { return new Messenger(handler).getBinder(); }
    @Override public boolean onUnbind(Intent i) { fecha(); return false; }
    @Override public void onDestroy() { fecha(); super.onDestroy(); }
}
