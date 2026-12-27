package com.cinemastation.tv;

// Baixa o torrent e entrega ao player como um vídeo normal (http://127.0.0.1), enquanto baixa.
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import org.libtorrent4j.*;

class TorrentServer {
    private static SessionManager session;
    private static final HashMap<String, Integer> usos = new HashMap<>();

    final String chave, hash;
    private final int indice;
    private final File pasta;
    private final ServerSocket server;
    private volatile boolean fechado;
    private volatile TorrentHandle th;
    private int arquivo = -1;
    volatile String aviso = "Procurando quem tem o filme…";

    TorrentServer(String hash, int indice, String[] trackers, File cache) throws IOException {
        this.hash = hash.toLowerCase();
        this.indice = indice;
        this.chave = this.hash + ":" + indice;
        this.pasta = new File(cache, "torrent");
        this.server = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));
        synchronized (TorrentServer.class) {
            if (session == null) {
                apaga(pasta);   // sobras de uma vez em que o app fechou no meio
                session = new SessionManager();
                session.start();
                session.uploadRateLimit(200 * 1024);   // não deixa o envio atrapalhar a internet
            }
            pasta.mkdirs();
            usos.put(this.hash, usos.containsKey(this.hash) ? usos.get(this.hash) + 1 : 1);
        }
        StringBuilder m = new StringBuilder("magnet:?xt=urn:btih:").append(this.hash);
        for (String t : trackers) m.append("&tr=").append(URLEncoder.encode(t, "UTF-8"));
        for (String t : new String[]{"udp://tracker.opentrackr.org:1337/announce", "udp://open.stealth.si:80/announce", "udp://tracker.torrent.eu.org:451/announce"})
            m.append("&tr=").append(URLEncoder.encode(t, "UTF-8"));
        session.download(m.toString(), pasta, TorrentFlags.SEQUENTIAL_DOWNLOAD);
        new Thread(() -> {
            while (!fechado) {
                try {
                    Socket s = server.accept();
                    new Thread(() -> atende(s)).start();
                } catch (IOException e) { break; }
            }
        }).start();
    }

    String url() { return "http://127.0.0.1:" + server.getLocalPort() + "/video"; }

    String andamento() {
        TorrentHandle h = th;
        if (h == null || !h.isValid()) return aviso;
        TorrentStatus st = h.status();
        return "Baixando torrent: " + st.numPeers() + " pessoa(s), " + String.format("%.1f", st.downloadRate() / 1048576f) + " MB/s";
    }

    // espera os dados do torrent (nomes e tamanhos) e escolhe o arquivo do filme
    private synchronized boolean prepara() throws InterruptedException {
        if (arquivo >= 0) return true;
        for (int i = 0; i < 300 && !fechado; i++, Thread.sleep(300)) {
            TorrentHandle h = session.find(Sha1Hash.parseHex(hash));
            if (h == null || !h.isValid()) continue;
            TorrentInfo ti = h.torrentFile();
            if (ti == null) continue;
            FileStorage fs = ti.files();
            int alvo = indice;
            if (alvo < 0 || alvo >= fs.numFiles()) {   // sem número do arquivo: o maior é o filme
                alvo = 0;
                for (int f = 1; f < fs.numFiles(); f++) if (fs.fileSize(f) > fs.fileSize(alvo)) alvo = f;
            }
            if (pasta.getUsableSpace() < fs.fileSize(alvo) + 300L * 1048576) { aviso = "Sem espaço livre no aparelho para este arquivo"; return false; }
            Priority[] p = new Priority[fs.numFiles()];
            for (int f = 0; f < p.length; f++) p[f] = f == alvo ? Priority.DEFAULT : Priority.IGNORE;
            h.prioritizeFiles(p);
            th = h;
            arquivo = alvo;
            return true;
        }
        aviso = "Ninguém compartilhando este torrent agora";
        return false;
    }

    private void atende(Socket s) {
        try (Socket sock = s) {
            BufferedReader in = new BufferedReader(new InputStreamReader(sock.getInputStream(), StandardCharsets.ISO_8859_1));
            String pedido = in.readLine(), linha;
            if (pedido == null) return;
            long ini = 0, fim = -1;
            boolean parcial = false;
            while ((linha = in.readLine()) != null && !linha.isEmpty()) {
                if (!linha.toLowerCase().startsWith("range:")) continue;
                String[] r = linha.substring(linha.indexOf('=') + 1).trim().split("-", 2);
                if (!r[0].isEmpty()) ini = Long.parseLong(r[0]);
                if (r.length > 1 && !r[1].isEmpty()) fim = Long.parseLong(r[1]);
                parcial = true;
            }
            OutputStream out = sock.getOutputStream();
            if (!prepara()) { cabecalho(out, "503 Service Unavailable\r\nContent-Length: 0"); return; }
            TorrentInfo ti = th.torrentFile();
            FileStorage fs = ti.files();
            long tamanho = fs.fileSize(arquivo), base = fs.fileOffset(arquivo), parte = ti.pieceLength();
            if (fim < 0 || fim >= tamanho) fim = tamanho - 1;
            if (ini >= tamanho) { cabecalho(out, "416 Range Not Satisfiable\r\nContent-Length: 0"); return; }
            String nome = fs.filePath(arquivo).toLowerCase();
            cabecalho(out, (parcial ? "206 Partial Content\r\nContent-Range: bytes " + ini + "-" + fim + "/" + tamanho : "200 OK")
                + "\r\nAccept-Ranges: bytes\r\nContent-Type: " + (nome.endsWith(".mkv") ? "video/x-matroska" : "video/mp4")
                + "\r\nContent-Length: " + (fim - ini + 1));
            if (pedido.startsWith("HEAD")) return;
            File f = new File(fs.filePath(arquivo, pasta.getAbsolutePath()));
            int ultima = (int) ((base + tamanho - 1) / parte);
            byte[] buf = new byte[64 * 1024];
            th.clearPieceDeadlines();   // o player pulou para outro ponto: baixa a partir dele
            int pedida = -1;
            RandomAccessFile raf = null;
            try {
                for (long pos = ini; pos <= fim && !fechado; ) {
                    int p = (int) ((base + pos) / parte);
                    if (p != pedida) {
                        pedida = p;
                        for (int i = 0; i < 12 && p + i <= ultima; i++) th.setPieceDeadline(p + i, 1000 + i * 500);
                    }
                    while (!th.havePiece(p)) { if (fechado || sock.isClosed()) return; Thread.sleep(150); }
                    if (raf == null) raf = new RandomAccessFile(f, "r");
                    long ateFimDaParte = (p + 1) * parte - (base + pos);
                    int n = (int) Math.min(buf.length, Math.min(ateFimDaParte, fim - pos + 1));
                    raf.seek(pos);
                    int lido = raf.read(buf, 0, n);
                    if (lido <= 0) { Thread.sleep(150); continue; }   // ainda indo para o disco
                    out.write(buf, 0, lido);
                    pos += lido;
                }
            } finally { if (raf != null) raf.close(); }
        } catch (Exception ignored) { }   // o player fecha a conexão sempre que pula o vídeo
    }

    private static void cabecalho(OutputStream out, String h) throws IOException {
        out.write(("HTTP/1.1 " + h + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.ISO_8859_1));
        out.flush();
    }

    // para de baixar e apaga o filme do aparelho
    void fecha() {
        if (fechado) return;
        fechado = true;
        try { server.close(); } catch (IOException ignored) { }
        synchronized (TorrentServer.class) {
            int n = usos.get(hash) - 1;
            if (n > 0) { usos.put(hash, n); return; }
            usos.remove(hash);
        }
        TorrentHandle h = session.find(Sha1Hash.parseHex(hash));
        if (h != null && h.isValid()) session.remove(h, SessionHandle.DELETE_FILES);
    }

    private static void apaga(File f) {
        File[] filhos = f.listFiles();
        if (filhos != null) for (File c : filhos) apaga(c);
        f.delete();
    }
}
