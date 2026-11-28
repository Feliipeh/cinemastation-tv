# CinemaStation TV (Android TV / Google TV)

Esta é a **primeira etapa** do app da TV: a mesma interface do CinemaStation, navegável só com o
controle remoto, mais um botão **ℹ️ Diagnóstico** que mostra como é a sua TV.

O botão **Assistir** ainda abre o app do **Stremio da própria TV** (o player integrado vem nas próximas etapas).
O histórico começa vazio; a sincronização com o desktop também vem depois.

## 1. Colocar no GitHub e gerar o APK (sem Android Studio)

1. Crie um repositório novo no GitHub (ex.: `cinemastation-tv`).
2. Envie todo o conteúdo desta pasta (Add file → Upload files).
   - A pasta `.github` é "escondida" em alguns sistemas. Se ela não subir, use
     Add file → Create new file, escreva o nome `.github/workflows/build-apk.yml` e cole o conteúdo do arquivo.
3. (Opcional) Chave do TMDB embutida: Settings → Secrets and variables → Actions → New repository secret,
   nome `TMDB_KEY`, valor = a sua chave. Sem ela, o app pede a chave na primeira abertura.
   Atenção: quem baixar o APK consegue extrair essa chave. Se o repositório for público, prefira não embutir
   (ou troque a chave se isso for um problema).
4. Aba **Actions** → "Gerar APK da TV" → **Run workflow**. Leva alguns minutos.
5. Quando terminar, o APK fica em **Releases** (arquivo `CinemaStation-TV.apk`).

## 2. Instalar na TV

1. Na TV, instale o app **Downloader** (Play Store da TV) e permita "instalar apps desconhecidos" para ele
   (Configurações da TV → Apps → Segurança e restrições, ou o aviso que a própria TV mostra).
2. No Downloader, digite o endereço do APK. O link fixo do último build é:
   `https://github.com/SEU_USUARIO/SEU_REPOSITORIO/releases/latest/download/CinemaStation-TV.apk`
3. Instale e abra "CinemaStation" no menu da TV. Para atualizar depois, repita o passo 2 (a assinatura é a
   mesma, então instala por cima).

## 3. Me contar como é a sua TV

Abra o app, vá até o botão **ℹ️** (no topo, ao lado do perfil) e me envie uma foto da tela. Nela aparecem
versão do Android, versão da WebView, tamanho da tela, codecs e o teste de fluidez. Também tem os botões
**Abrir o Stremio** e **Testar filme no Stremio**, que dizem se o link abre direto no título.

## Se o build falhar
Abra a execução com erro na aba Actions e me mande o final do log.

## Atenção
- TCL com **Roku TV** (modelos RP/RS) não instala APK. Android TV e Google TV instalam.
- Esta etapa foi testada num navegador simulando a TV. O build do APK e a instalação na TCL ainda não foram testados.
