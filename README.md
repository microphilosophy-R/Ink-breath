# 墨韵 · Ink & Breath

Ink & Breath is a local Chinese calligraphy desk for mouse, finger and pen. Practice six characters, write freely or replay one gesture with Natural and Physical. The desk uses TypeScript, Pointer Events, Canvas 2D and Web Audio. It loads its assets locally and sends no handwriting to a server.

## Install on iPhone and iPad · 安装到主屏幕

Open [Ink & Breath](https://microphilosophy-r.github.io/Ink-breath/) in Safari. Tap **Share → Add to Home Screen**, enable **Open as Web App** if shown and tap **Add**. Open the new 永 icon once **while online**. Wait for **Ready offline** beneath the title before disconnecting. The desk, three styles, all six lessons and the illustrated wiki work offline.

Tap **Save PNG** to keep a drawing before closing. The app stores the lessons locally and keeps your strokes only for the session. If you clear website data, open the icon online again to restore the offline files.

用 Safari 打开[墨韵](https://microphilosophy-r.github.io/Ink-breath/)，选择「分享」→「添加到主屏幕」。如有「作为网页 App 打开」选项，请开启，再点「添加」。首次从主屏幕点「永」字图标打开时，请保持联网，直至标题下方显示「可离线书写」。三种书体、六个例字和书法图鉴均可离线使用。退出前请把作品保存为 PNG。清除网站数据后，请重新联网打开一次。

## Single-file web edition · 单文件网页版

[Download ink_breath.html / 下载离线网页版](https://github.com/microphilosophy-R/Ink-breath/releases/latest/download/ink_breath.html) and open it in your browser. The file includes the writing desk and the illustrated wiki. Choose **Style** in **Practice** or **Free write** to try Regular, Clerical and Running. The [wiki images](docs/style-assets/README.md) include material licensed for noncommercial use.

下载后用浏览器打开 `ink_breath.html`，即可离线书写和查阅书法图鉴。在「临帖」或「自由书写」中点「书体」，试写楷书、隶书和行书。图鉴中部分图片仅限非商业使用。

## Android · 安卓版

[Download the signed APK / 下载签名安装包](https://github.com/microphilosophy-R/Ink-breath/releases/latest) for Android 10 or newer with an up-to-date Android System WebView. Choose the `.apk` asset on the release page. The accompanying `.sha256` file lets you check the download.

Tap **中文** or **EN** in the header to switch languages while writing. The desk follows the device language on first use and remembers your choice. Drawings last for the session. Tap **Save PNG** to keep a copy in **Pictures / Ink & Breath** before closing the app. All lessons and drawing tools work offline. The Android package requests no permissions.

墨韵支持 Android 10 及以上版本。请在发布页下载 `.apk` 文件并安装，保持 Android 系统 WebView 为最新版本。应用可离线使用，无需注册。首次打开时，界面会根据系统语言显示简体中文或英文。点击右上角的 **中文** 或 **EN** 即可切换，当前笔迹会保留。退出前请点击工具栏的保存按钮，将作品以 PNG 格式保存到 **图片 / Ink & Breath**。

<p>
  <img src="docs/android-zh.png" width="280" alt="墨韵临帖界面，楷书永字练习" />
  <img src="docs/android-en.png" width="280" alt="Ink &amp; Breath practice desk showing 山 in Running script" />
</p>

The screenshots show the packaged interface at phone size in Chromium. See [Building the Android APK](docs/android.md) for SDK setup, signing and device checks.

## Run

Use Node.js 24 and npm. Node 22.18 or later in the 22.x line also supports the TypeScript tests.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. To make a file that can be opened directly from disk, run `npm run standalone` and open `output/ink_breath.html`. It includes the desk, the wiki and their images. You can write and read the wiki offline.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the brush and sheet regression tests |
| `npm run compare` | Measure contact widths for the bundled gesture |
| `npm run wiki` | Build the bilingual, offline [calligraphy wiki](docs/calligraphy-styles.md) in `output/calligraphy-wiki.html` |
| `npm run build` | Build the desk and its on-demand wiki in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run build:pages` | Build the installable app for `/Ink-breath/` in `output/pages/` |
| `npm run preview:pages` | Test the installable app at [the local Pages preview](http://127.0.0.1:4178/Ink-breath/) |

The [Pages workflow](.github/workflows/pages.yml) tests and publishes the installable edition from `main`. The offline cache updates after you close the previous version’s open windows. For development, use `npm run dev` to work without the service worker. To test the offline build, open the preview or published address in Playwright CLI and run `playwright-cli run-code --filename tests/pwa.browser.js`.

## Calligraphy wiki · 书法图鉴

On the web desk, select **Wiki** beside **Brush lab**. Compare 山, 人 and 水 in regular, clerical and running script. Choose **Practice Clerical** under a comparison to open that character with its clerical guide and brush. **Back to desk** returns to your sheet without changing the style. When studying one of these three characters, the wiki opens on the matching character.

在网页版顶部点「书法图鉴」，对照山、人、水的楷书、隶书和行书。点「返回书桌」继续书写，或点「临写」切换到所选例字。阅读图鉴期间，水写布暂停消退。

The web build loads the artwork only when you open the wiki. Include `dist/docs/wiki/index.html` when serving the built site. The wiki contains noncommercial images. Review the [image credits and usage terms](docs/style-assets/README.md) before distributing the site or offline file. The Android package excludes the wiki.

## Practice

- **Brush sound** is on by default. A dot makes a short rustle. As you write, the sound changes with speed, pressure and ink. The sound button in the header also controls Watch and Brush lab replay. On Android, use the media volume for brush sounds.
- **Practice** starts with 永. Use **Watch** to see its five strokes in order. The reference fades when you put the brush down. Toggle the grid and guide independently. Left and right arrows change characters.
- **Style** works in Practice and Free write. Choose **Regular · 楷书**, **Clerical · 隶书** or **Running · 行书** to shape the ink as you move. All six guides and Watch follow the selected style. Earlier marks keep their settings. Choose **Default** to restore the original brushwork and guides.
- **Free write** has its own blank sheet. Drag with the primary mouse button or touch the paper with a finger or pen. Slow down for a broad line and speed up for a fine line. Lift to finish.
- Open the brush menu from the bottom toolbar or select the illustrated brush on a wide screen. Choose a brush, size and surface. Under **Smoothness**, move toward **Sharp** for tighter turns or **Smooth** for a softer response. The default is 25%.
- With **Natural**, the default brush, use **Speed response** to control how quickly the width follows your movement. Start at 50%. Move toward **Direct** for quicker changes when you accelerate or slow down, or **Gradual** for a gentler transition.
- **Calligraphic assistance** starts at 50% for Default and 100% for the three styles. Each style uses Natural. Try the [same horizontal stroke in three styles](docs/brush.md#three-styles) or choose **Brush lab → Natural assistance** to draw on either sheet. The left sheet stays at 0%. Moving the slider changes the right sheet and future Natural strokes on the desk.
- Choose **Auto**, **Pointed** or **Flat** under **Stroke ends**. Auto responds to how long you pause at either end and the recognized route. Pointed tapers both ends even after a pause. Flat keeps the full brush footprint at both ends.
- **Brush lab** compares Natural and Physical on your last gesture or a bundled example. Draw on either sheet to try a new gesture. Select a model name to choose it for the desk. The lab leaves the desk's ink supply unchanged.
- Hold the inkstone or Space to replenish ink. Xuan paper keeps marks on the current page. Water cloth fades as a group over 30 seconds after the last mark.
- Try the vermilion seal, undo or redo, and a fresh sheet. Ctrl/Cmd Z undoes a mark or clear. Escape closes the brush menu or cancels a pending seal or demonstration.

**Save a PNG before closing or reloading.** Pages for each character, Free write and each surface are separate and live in memory for this session. The PNG contains your marks and seals on a plain sheet. The moving brush, grid and reference strokes stay off the export.

## Try the Physical brush

Choose **Physical** in the brush menu. Slide **Starting pressure** from **Tip** through **Light** (50%, the default) to **Planted**. The preview shows a tap and a short stroke at the current ink level.

For a thick line, choose **Planted** and drag slowly. For a [tapered hook](docs/physical-edges.png), start at **Light**, slow down through the turn, then flick left and release while moving. You steer a slightly inclined handle. The hairs grip the paper and bend through the turn, so one side can spread farther than the other. A pause holds pressure while the hairs settle. Undo removes the gesture and its lift together.

Try the same turn as the ink runs low. Dry bundles separate more readily and leave white channels (飞白). Refill to bring the hairs together again.

## Repository map

- [One character, three scripts · 一字三体](docs/calligraphy-styles.md) pairs nine historical details with guided brush studies. [Wiki integration](src/wiki.ts) connects the study page to the desk.
- [Brush design and experiment](docs/brush.md) explains both brushes and gives a repeatable comparison.
- [Input](src/input.ts) collects positions and times. [Brush](src/brush.ts) simulates Natural and [ink](src/ink.ts) renders the marks.
- [Calligraphy](src/calligraphy.ts) recognizes routes. [Style profiles](src/styleBrush.ts) shape Natural’s ink footprint for each script.
- [Physical simulation](src/physical.ts) computes bristle motion in 3D. [Tuft](src/tuft.ts) projects the moving hairs onto the screen and [physical ink](src/physicalInk.ts) paints their contacts on the sheet.
- [Lessons](src/lessons.ts) contains original hand-authored gesture paths for 永, 水, 山, 人, 心 and 月. These are practice examples, with separately specified contact radii.
- [Brush lab](src/lab.ts) reuses the drawing engine and original event stream.
- [Original prototype](archive/ink_breath.html) preserves the supplied file byte for byte. Its remote dependencies are only used if you open that archive.
- The mountain wash and writing tools in `public/` were generated for this project. The seal is a local SVG. The character guides, practice marks and audio are rendered in the browser.
