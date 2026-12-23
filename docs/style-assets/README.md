# Image register · 书法图鉴图源

The noncommercial wiki pairs these photographs with practice examples drawn by the desk. The web desk opens the wiki on demand. The combined offline file includes this page too. The Android build excludes it. Keep the source credits and noncommercial terms with the wiki and archived comparison sheets.

The [catalogue](../wiki/catalogue.ts) records each detail as x, y, width and height in pixels from the top left of the local file. The wiki displays the original tones, scales uniformly and adds a red locator frame only in the context view. The display size of a character does not indicate the size of the original work.

## 楷书 · 多宝塔碑

Yan Zhenqing 顏真卿, *Duobao Pagoda Stele*, Tang inscription of 752. [Tokyo National Museum, TB-1371](https://www.tnm.jp/modules/r_exhibition/index.php?controller=item&id=2370), Northern Song rubbing. Reproduced from [Shuge 书格](https://www.shuge.org/view/song_ta_duo_bao_ta_bei/) under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Shuge’s plates are stored as supplied. The details in the wiki and comparison sheets are crops.

| Plate | Passage | Local image | Source |
| --- | --- | --- | --- |
| 05 | 廣平**人**也 | [Rubbing](regular/duobaota-05.jpg) | [Shuge 05](https://www.shuge.org/wp-content/uploads/2023/06/song_ta_duo_bao_ta_bei05.jpg) |
| 06 | 直詣寶**山** · 若注瓶**水** | [Rubbing](regular/duobaota-06.jpg) | [Shuge 06](https://www.shuge.org/wp-content/uploads/2023/06/song_ta_duo_bao_ta_bei06.jpg) |

## 隶书 · 曹全碑

Eastern Han, *Cao Quan Stele*. Images courtesy of the University of Tokyo General Library, 東京大学総合図書館所蔵 [曹全碑 A006263](https://da.dl.itc.u-tokyo.ac.jp/portal/assets/387b7d37-6cae-7fb2-0de7-83eaf8b563e3). Each local JPEG is a region cropped and resized by the library’s IIIF server. [Library terms](https://www.lib.u-tokyo.ac.jp/ja/library/contents/archives-top/reuse).

| Canvas | Passage | Local excerpt | Source |
| --- | --- | --- | --- |
| 17 | 華**山**鄉 | [Rubbing](clerical/cao-quan-17.jpg) | [IIIF 17](https://iiif.dl.itc.u-tokyo.ac.jp/iiif/asia2021/A006263/tiff/AA006263-00-0017.tif/1590,2175,2000,2000/1050,/0/default.jpg) |
| 03 | 穀**人**也 | [Rubbing](clerical/cao-quan-03.jpg) | [IIIF 03](https://iiif.dl.itc.u-tokyo.ac.jp/iiif/asia2021/A006263/tiff/AA006263-00-0003.tif/4460,2160,1980,1980/1050,/0/default.jpg) |
| 14 | **水**灾害 | [Rubbing](clerical/cao-quan-14.jpg) | [IIIF 14](https://iiif.dl.itc.u-tokyo.ac.jp/iiif/asia2021/A006263/tiff/AA006263-00-0014.tif/3870,675,2000,2000/1050,/0/default.jpg) |

## 行书 · 兰亭序

Wang Xizhi 王羲之, *Orchid Pavilion Preface*, 353. The original is lost. The [Palace Museum, Beijing](https://www.dpm.org.cn/collection/handwriting/228279.html) holds the Shenlong copy 神龍本, a Tang copy traditionally attributed to Feng Chengsu 馮承素.

[Local photograph](running/lantingxu.jpg) of the main text, 4513 × 1480 pixels. [Wikimedia Commons, LantingXu.jpg](https://commons.wikimedia.org/wiki/File:LantingXu.jpg), public domain, retrieved through the [BHCC mirror](https://github.com/Lingggao/BHCC). The three excerpts are 會稽**山**陰, 夫**人**之相與 and 流觴曲**水**.

## Study archive

The wiki uses nine [hand-authored practice paths](../../src/studies.ts), one for each character and script. The following files document how the comparison developed.

- [First study](first.png) preserves the first pressure comparison at full assistance. Each [saved PNG](first-study/) retains its transparent background and original 600 × 600 canvas dimensions.
- [Brush only](brush.png) holds the [lesson gesture](../../src/lessons.ts) and speed constant across the three scripts to isolate the effects of contact width and tip shape.
- [Guided study](guided.png) shows the nine paths used in the wiki. Compare the fork in clerical 山, the shortened left leg of clerical 人 and the compact centre of running 水.

The last two sheets use the desk’s [Natural simulation](../../src/brush.ts), [style profiles](../../src/styleBrush.ts) and [bristle renderer](../../src/ink.ts).

After `npm run wiki`, run `playwright-cli run-code --filename tests/wiki.browser.js` in an open local Playwright CLI session to check the standalone page.
