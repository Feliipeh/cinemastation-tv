// Monta a pasta www/ (a interface que vai dentro do APK) a partir do renderer do desktop.
// - ajusta a sintaxe para WebViews mais antigas (as de TVs simples costumam ser)
// - liga o "Assistir" da TV e injeta a camada window.api
import { build, transform } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const R = p => path.join(root, p), out = R('www');
const pkg = JSON.parse(fs.readFileSync(R('package.json'), 'utf8'));
const version = `${pkg.version}${process.env.GITHUB_RUN_NUMBER ? '.' + process.env.GITHUB_RUN_NUMBER : ''}`;
const TARGET = 'chrome70';
const must = (s, a, b) => { if (!s.includes(a)) throw new Error('Trecho esperado não encontrado no app.js: ' + a.slice(0, 60)); return s.replace(a, b); };

fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

// 1) app.js (igual ao do desktop + gancho do "Assistir")
let app = fs.readFileSync(R('src/renderer/app.js'), 'utf8');
app = must(app, 'async function play(it, s = 1, e = 1) {\n', 'async function play(it, s = 1, e = 1) {\n  if (window.TV_PLAY) return window.TV_PLAY(it, s, e);   // TV: abre o Stremio da própria TV\n');
fs.writeFileSync(path.join(out, 'app.js'), (await transform(app, { loader: 'js', target: TARGET })).code);

// 2) estilos
for (const [src, dst] of [['src/renderer/style.css', 'style.css'], ['src/tv/tv.css', 'tv.css']])
  fs.writeFileSync(path.join(out, dst), (await transform(fs.readFileSync(R(src), 'utf8'), { loader: 'css', target: TARGET })).code);

// 3) camada da TV (junta o código com os plugins do Capacitor)
const stubs = process.env.TV_STUBS === '1';   // só nos testes sem Android
await build({
  entryPoints: [R('src/tv/tv-entry.js')], bundle: true, format: 'iife', target: TARGET, outfile: path.join(out, 'tv.js'),
  define: { __TV_VERSION__: JSON.stringify(version) }, logLevel: 'warning',
  alias: stubs ? { '@capacitor/core': R('test/stubs/core.js'), '@capacitor/app': R('test/stubs/app.js'), '@capacitor/app-launcher': R('test/stubs/app-launcher.js') } : {},
});

// 4) página
let html = fs.readFileSync(R('src/renderer/index.html'), 'utf8');
html = must(html, '<meta charset="utf-8">', '<meta charset="utf-8"><meta name="viewport" content="width=1600">');
html = must(html, '<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="tv.css">');
html = must(html, '<script src="app.js"></script>', '<script src="tv.js"></script>\n<script src="app.js"></script>');
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.copyFileSync(R('src/renderer/icon.png'), path.join(out, 'icon.png'));

// 5) config (a chave do TMDB vem do segredo TMDB_KEY do GitHub; sem ela o app pede a chave na primeira vez)
fs.writeFileSync(path.join(out, 'config.json'), JSON.stringify({ tmdbKey: process.env.TMDB_KEY || '', build: version }));
console.log(`www/ pronto — versão ${version}${process.env.TMDB_KEY ? ' (com chave do TMDB embutida)' : ' (sem chave embutida)'}`);

// 6) pacote que a TV baixa sozinha (vai junto nas Releases)
const files = {};
for (const f of fs.readdirSync(out)) files[f] = fs.readFileSync(path.join(out, f)).toString(f.endsWith('.png') ? 'base64' : 'utf8');
fs.writeFileSync(R('web.json'), JSON.stringify({ build: version, files }));
fs.writeFileSync(R('tv-version.json'), JSON.stringify({ build: version, shell: Number(fs.readFileSync(R('src/tv/native/PlayerPlugin.java'), 'utf8').match(/SHELL = (\d+)/)[1]) }));
