# 墨韵 · Ink & Breath

Ink & Breath is a local Chinese calligraphy desk for mouse, finger and pen. Practice six characters, write freely or compare the same gesture across five brushes. The desk uses TypeScript, Pointer Events, Canvas 2D and Web Audio. It loads its assets locally and sends no handwriting to a server.

## Install on iPhone and iPad · 安装到主屏幕

Open [Ink & Breath](https://microphilosophy-r.github.io/Ink-breath/) in Safari. Tap **Share → Add to Home Screen**, enable **Open as Web App** if shown and tap **Add**. Open the new 永 icon once **while online**. Wait for **Ready offline** beneath the title before disconnecting. The desk, three styles, all six lessons and the illustrated wiki work offline.

Tap **Save PNG** to keep a drawing before closing. The app stores the lessons locally and keeps your strokes only for the session. If you clear website data, open the icon online again to restore the offline files.

用 Safari 打开[墨韵](https://microphilosophy-r.github.io/Ink-breath/)，选择「分享」→「添加到主屏幕」。如有「作为网页 App 打开」选项，请开启，再点「添加」。首次从主屏幕点「永」字图标打开时，请保持联网，直至标题下方显示「可离线书写」。三种书体、六个例字和书法图鉴均可离线使用。退出前请把作品保存为 PNG。清除网站数据后，请重新联网打开一次。

## Single-file web edition · 单文件网页版

[Download ink_breath.html / 下载离线网页版](https://github.com/microphilosophy-R/Ink-breath/releases/latest/download/ink_breath.html) and open it in your browser. The file includes the writing desk and the illustrated wiki. In **Practice** or **Free write**, pick a brush from the rack to try Regular, Clerical and Running on the same sheet. The [wiki images](docs/style-assets/README.md) include material licensed for noncommercial use.

下载后用浏览器打开 `ink_breath.html`，即可离线书写和查阅书法图鉴。图鉴中部分图片仅限非商业使用。

在「临帖」或「自由书写」中，直接从笔架选笔。笔架在电脑上位于纸张右侧，在手机上位于纸张下方。自然、楷书、隶书、行书和仿真五支笔可以在同一张纸上混用。

「试笔」默认展示五张试纸。在任一张纸上写一笔，就能比较各支笔沿同一轨迹写出的效果。点试纸上的笔名调笔，回到书桌后继续用这支笔。打开「对比用笔」可勾选要显示的笔，当前笔始终保留。每支笔在本次使用中单独保留设置。

进入「试笔」会带入上一笔，还没写过时显示示例。在试纸下方可回放当前笔画、切换到示例或上一笔，也可以从「永字八法」中选取「永」的一笔。切换试写内容会保留各支笔的设置。

使用自然、楷书、隶书或行书时，勾选「显示无辅助对照」可查看关闭辅助后的笔迹。将「笔法辅助」调到 0% 才能手动选择随手势、尖锋或平锋。重新开启辅助后，起收笔随笔法和手势变化。

### 仿真笔的两步写法

从笔架选「仿真」。在「试笔」里，先点「仿真」的笔名，就能在任一张试纸上用两步写法。每笔都从「落笔力度」设定的轻重开始，默认 50% 为中等力度，2% 为笔尖轻触，100% 为重按。提到 0% 时离纸。

1. **画轨迹**　按自己的节奏写一横，松手后纸上只留一条虚线，还没落墨。
2. **沿线运笔**　按住下表中任一屏幕按钮或对应按键，毛笔才会沿线前进。轻点可以只走一小步。松开后笔尖停在原处，力度也保持不变，想好下一步再继续。

| 屏幕按钮 | 键盘 | 沿线前进时的变化 |
| --- | --- | --- |
| 提笔 | **D** | 逐渐减轻力度 |
| 行笔 | **空格** | 保持当前力度 |
| 下压 | **F** | 逐渐加重力度 |

试着按住「行笔」走到横画末段，松手观察，再轻点几次「提笔」缓缓收锋。从重按提到离纸需要 2 秒，从默认力度提到离纸需要 1 秒。即使轨迹很短，走完全程也至少有 3.6 秒的操作时间。中途暂停不限时，回放会跳过等待。

笔尖离纸或走到终点时自动收笔。收笔前，点「重来」可沿原轨迹再试，点「取消」或按 **Esc** 可放弃这一笔。书桌上没有待写轨迹时，按住空格仍可蘸墨。

## Android · 安卓版

[Download the signed APK / 下载签名安装包](https://github.com/microphilosophy-R/Ink-breath/releases/latest) for Android 10 or newer with an up-to-date Android System WebView. Choose the `.apk` asset on the release page. The accompanying `.sha256` file lets you check the download.

Tap **中文** or **EN** in the header to switch languages while writing. The desk follows the device language on first use and remembers your choice. Drawings last for the session. Tap **Save PNG** to keep a copy in **Pictures / Ink & Breath** before closing the app. All lessons and drawing tools work offline. The Android package requests no permissions.

墨韵支持 Android 10 及以上版本。请在发布页下载 `.apk` 文件并安装，保持 Android 系统 WebView 为最新版本。应用可离线使用，无需注册。首次打开时，界面会根据系统语言显示简体中文或英文。点击右上角的 **中文** 或 **EN** 即可切换，当前笔迹会保留。安卓浏览器和应用都支持[仿真笔的两步写法](#仿真笔的两步写法)，全程可用触屏操作。退出前请点击工具栏的保存按钮，将作品以 PNG 格式保存到 **图片 / Ink & Breath**。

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
- Pick **Natural**, **Regular · 楷书**, **Clerical · 隶书**, **Running · 行书** or **Physical** from the rack on the right. On phones, look below the paper. Switch brushes between strokes to mix styles on one sheet. All six guides and **Watch** follow your choice. Earlier marks keep their settings.
- **Free write** has its own blank sheet. Drag with the primary mouse button or touch the paper with a finger or pen. With Natural, Regular, Clerical and Running, slow down for a broad line and speed up for a fine line. Lift to finish. [Physical](#try-the-physical-brush) lets you trace a path first, then control pressure separately.
- **Brush lab** shows all five brushes by default. It opens with your last stroke or an example if you haven't written yet. Draw on any sheet. Use the controls below the sheets to replay the movement or switch between your last stroke, the example and the strokes of 永. Open **Brushes** to choose which sheets to show. The active brush stays visible. The lab leaves the desk's ink supply unchanged.
- Select a brush name on a sheet to adjust it and use it on the desk. Each brush remembers its settings for the session. **Reset brush** restores just that brush. All five start at size 56 and 25% **Smoothness**. Move toward **Sharp** for tighter turns or **Smooth** for a softer response.
- **Speed response** starts at 50% for Natural, Regular, Clerical and Running. Move toward **Direct** for quicker width changes when you accelerate or slow down, or **Gradual** for a gentler transition.
- **Calligraphic assistance** starts at 50% for Natural and 100% for Regular, Clerical and Running. Try the [same horizontal stroke in three styles](docs/brush.md#three-styles). Check **Show unassisted** to add a copy of the active brush at 0% without changing its settings.
- With assistance on, the brush and your gesture shape both ends. Set assistance to **0%** to choose **Gesture**, **Pointed** or **Flat** under **Stroke ends**. Turning assistance back on restores automatic ends.
- Hold the inkstone to replenish ink. You can also hold Space at the desk when no traced path is waiting. Use the toolbar to switch surfaces. Xuan paper keeps marks on the current page. Water cloth fades as a group over 30 seconds after the last mark.
- Try the vermilion seal, undo or redo, and a fresh sheet. Ctrl/Cmd Z undoes a mark or clear. Escape cancels a pending seal or demonstration.

**Save a PNG before closing or reloading.** Pages for each character, Free write and each surface are separate and live in memory for this session. The PNG contains your marks and seals on a plain sheet. The moving brush, grid and reference strokes stay off the export.

## Try the Physical brush

Select **Physical** on the rack. In **Brush lab**, select its name first, then use any comparison sheet. **Starting pressure** in the lab sets each new stroke’s first contact, from a light touch at 2% through medium pressure at 50% (the default) to a full press at 100%.

1. Trace a horizontal line and release. A dashed path appears without using ink.
2. Hold any of the on-screen buttons below or the matching key to move along the path. Tap for a small step. Release to pause at the current position and pressure for as long as you like.

| On-screen button | Key | While moving |
| --- | --- | --- |
| Lift | **D** | Gradually reduce pressure |
| Advance | **Space** | Keep pressure steady |
| Press | **F** | Gradually increase pressure |

Hold **Advance** until you near the end of the line, release to look at the stroke, then tap **Lift** a few times to taper the end. Lifting clear takes 2 seconds from full pressure or 1 second from the default. Following even a short path to its end gives you at least 3.6 seconds of active control. Replay skips the time spent waiting between presses.

The stroke ends when the tip leaves the paper or reaches the end of the path. Before it ends, choose **Retry** to try the same path again. Choose **Cancel** or press Esc to discard it.

Repeat the line as the ink runs low. Dry bundles separate more readily and leave white channels (飞白). Refill to bring the hairs together again.

## Repository map

- [One character, three scripts · 一字三体](docs/calligraphy-styles.md) pairs nine historical details with guided brush studies. [Wiki integration](src/wiki.ts) connects the study page to the desk.
- [Brush design and experiment](docs/brush.md) explains the two brush models and gives a repeatable comparison.
- [Input](src/input.ts) collects positions and times. [Brush](src/brush.ts) simulates Natural and [ink](src/ink.ts) renders the marks.
- [Pressure controls](src/pressure.ts) let you trace a path and adjust pressure as the brush follows it. [Pressure timing](src/pressureRun.ts) combines the path with your key or button presses.
- [Calligraphy](src/calligraphy.ts) recognizes routes. [Style profiles](src/styleBrush.ts) shape Natural’s ink footprint for each script.
- [Physical simulation](src/physical.ts) computes bristle motion in 3D. [Tuft](src/tuft.ts) projects the moving hairs onto the screen and [physical ink](src/physicalInk.ts) paints their contacts on the sheet.
- [Lessons](src/lessons.ts) contains original hand-authored gesture paths for 永, 水, 山, 人, 心 and 月. These are practice examples, with separately specified contact radii.
- [Brush lab](src/lab.ts) reuses the drawing engine and original event stream.
- [Original prototype](archive/ink_breath.html) preserves the supplied file byte for byte. Its remote dependencies are only used if you open that archive.
- The mountain wash and writing tools in `public/` were generated for this project. The seal is a local SVG. The character guides, practice marks and audio are rendered in the browser.
