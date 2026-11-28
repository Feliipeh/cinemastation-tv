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
