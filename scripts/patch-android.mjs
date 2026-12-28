// Depois do "cap add android": transforma o app em app de TV (aparece no menu da Android TV / Google TV).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const man = path.join(root, 'android/app/src/main/AndroidManifest.xml');
let x = fs.readFileSync(man, 'utf8');

if (!x.includes('android.software.leanback'))
  x = x.replace(/<application/, '<uses-feature android:name="android.software.leanback" android:required="false" />\n    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />\n\n    <application');
if (!x.includes('android:banner'))
  x = x.replace(/<application/, '<application\n        android:banner="@drawable/banner"');
if (!x.includes('LEANBACK_LAUNCHER'))
  x = x.replace(/(<category android:name="android\.intent\.category\.LAUNCHER"\s*\/>)/, '$1\n                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />');

for (const must of ['android.software.leanback', 'android.hardware.touchscreen', 'android:banner', 'LEANBACK_LAUNCHER'])
  if (!x.includes(must)) throw new Error('Não consegui ajustar o AndroidManifest.xml (faltou: ' + must + '). O modelo do Capacitor pode ter mudado.');
fs.writeFileSync(man, x);

const dr = path.join(root, 'android/app/src/main/res/drawable'); fs.mkdirSync(dr, { recursive: true });
fs.copyFileSync(path.join(root, 'assets/banner.png'), path.join(dr, 'banner.png'));
console.log('AndroidManifest ajustado para Android TV / Google TV');

// ícone do app: o logo do CinemaStation no lugar do padrão do Capacitor
fs.copyFileSync(path.join(root, 'src/renderer/icon.png'), path.join(dr, 'cs_icon.png'));
x = x.replace(/android:(icon|roundIcon)="[^"]*"/g, 'android:$1="@drawable/cs_icon"');
if (!x.includes('@drawable/cs_icon')) throw new Error('Não consegui trocar o ícone no AndroidManifest.xml');
fs.writeFileSync(man, x);

// tela "larga" (1600 px), para os itens não ficarem gigantes na TV
const act = path.join(root, 'android/app/src/main/java/com/cinemastation/tv/MainActivity.java');
fs.writeFileSync(act, `package com.cinemastation.tv;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PlayerPlugin.class);
        super.onCreate(savedInstanceState);
        android.webkit.WebSettings s = getBridge().getWebView().getSettings();
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100);
        getBridge().getWebView().requestFocus();   // o controle remoto fala direto com a tela
    }
}
`);
// cada APK tem um número maior: ao instalar um APK novo, ele usa os próprios arquivos
const gradle = path.join(root, 'android/app/build.gradle');
let g = fs.readFileSync(gradle, 'utf8');
if (!/versionCode \d+/.test(g)) throw new Error('versionCode não encontrado no build.gradle');
fs.writeFileSync(gradle, g.replace(/versionCode \d+/, 'versionCode ' + (process.env.GITHUB_RUN_NUMBER || 1)));

// player próprio (mpv, o mesmo do PC)
for (const f of ['PlayerPlugin.java', 'PlayerActivity.java', 'TorrentServer.java', 'TorrentService.java']) fs.copyFileSync(path.join(root, 'src/tv/native', f), path.join(path.dirname(act), f));
// o mpv exige Android 8 ou mais novo
const vars = path.join(root, 'android/variables.gradle');
const v = fs.readFileSync(vars, 'utf8');
if (!/minSdkVersion\s*=\s*\d+/.test(v)) throw new Error('minSdkVersion não encontrado no variables.gradle');
fs.writeFileSync(vars, v.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 26'));
fs.appendFileSync(gradle, `
dependencies {
    implementation 'dev.jdtech.mpv:libmpv:1.0.0'
    implementation 'org.libtorrent4j:libtorrent4j:2.1.0-39'
    implementation 'org.libtorrent4j:libtorrent4j-android-arm:2.1.0-39'
    implementation 'org.libtorrent4j:libtorrent4j-android-arm64:2.1.0-39'
}
// sem modo de depuração: nele o Android derruba o app por falhas pequenas da parte nativa
android.buildTypes.debug.debuggable false
// só os processadores de TV e celular, para o APK não ficar gigante
android.defaultConfig.ndk.abiFilters 'armeabi-v7a', 'arm64-v8a'
`);
let m2 = fs.readFileSync(man, 'utf8');
m2 = m2.replace('</application>', '    <service android:name=".TorrentService" android:process=":torrent" android:exported="false" />\n    </application>');
m2 = m2.replace('</application>', '    <activity android:name=".PlayerActivity" android:theme="@style/Theme.AppCompat.NoActionBar" android:screenOrientation="sensorLandscape" android:configChanges="orientation|screenSize|keyboardHidden" />\n    </application>');
if (!m2.includes('usesCleartextTraffic')) m2 = m2.replace('<application', '<application android:usesCleartextTraffic="true"');
if (!m2.includes('REQUEST_INSTALL_PACKAGES')) m2 = m2.replace('<application', '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <application');
if (!m2.includes('android:largeHeap')) m2 = m2.replace('<application', '<application android:largeHeap="true"');
fs.writeFileSync(man, m2);

// assina sempre com a MESMA chave do repositório (senão a atualização não instala por cima)
if (!fs.existsSync(path.join(root, 'assets/debug.keystore'))) throw new Error('assets/debug.keystore não encontrado');
fs.appendFileSync(gradle, `
android.signingConfigs.debug.storeFile = file('../../assets/debug.keystore')
android.signingConfigs.debug.storePassword = 'android'
android.signingConfigs.debug.keyAlias = 'androiddebugkey'
android.signingConfigs.debug.keyPassword = 'android'
`);
