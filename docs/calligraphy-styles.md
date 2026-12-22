# One character, three scripts · 一字三体

Each pair shows a historical detail on the left and a brush study on the right. Read the rows from top to bottom as **山 shān** (mountain), **人 rén** (person) and **水 shuǐ** (water). The first two columns show stone rubbings. The third shows the Shenlong copy of the *Orchid Pavilion Preface*.

![Nine pairs with a rubbing or handscroll detail on the left and the guided study on the right](style-assets/guided.png)

Images from the [Tokyo National Museum via Shuge](https://www.shuge.org/view/song_ta_duo_bao_ta_bei/) ([CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)), [University of Tokyo General Library](https://da.dl.itc.u-tokyo.ac.jp/portal/assets/387b7d37-6cae-7fb2-0de7-83eaf8b563e3) and [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:LantingXu.jpg). The views crop and scale the photographs. [Image credits, usage terms and original files](style-assets/README.md).

## Compare the assistance

Open **Wiki** in the web desk. Choose **All nine** for the full sheet or select a character and enlarge any pair. **Stroke paths** marks each start in red. Scroll to the field notes to find the character on its page. Select **Practice** under a pair to try that character and style, or **Back to desk** to resume your sheet unchanged.

在网页版打开「书法图鉴」。点「九组对照」浏览全表，或选一个字，逐组放大。打开「笔画路径」看起笔和行笔，再到「读帖笔记」里看这个字在碑帖中的位置。点对照图下方的「临写隶书」等按钮，就能用相应的书体练习这个字。点「返回书桌」可继续原来的练习。

For offline use, `npm run standalone` creates the combined desk and wiki at `output/ink_breath.html`. For the wiki alone, run `npm run wiki` and open `output/calligraphy-wiki.html`.

| View | What changes | What to check |
| --- | --- | --- |
| [First study](style-assets/first.png) | The previous comparison at 100% assistance, saved from the original canvases | The three versions of 山 have almost the same silhouette. |
| [Brush only](style-assets/brush.png) | The same [lesson gesture](../src/lessons.ts) and speed across all three scripts, with different contact width and tip shape | Compare the weight of the three uprights and the taper at each exit. |
| [Guided study](style-assets/guided.png) | The same new brushes follow nine hand-authored practice paths | Look for the fork in clerical 山, the shortened left leg of clerical 人 and the compact centre of running 水. |

Both new views use the desk’s [Natural simulation](../src/brush.ts), [style profiles](../src/styleBrush.ts) and [bristle renderer](../src/ink.ts). The [guided studies](../src/studies.ts) illustrate one way to produce the shapes in the scans. A still image leaves the actual order, pressure and speed uncertain.

## How to begin

Start with **人 rén · person**. Draw down and left, lift, then sweep down and right. Repeat it in three styles. The writer decides how far the two legs open and how the character leans. The brush helps the ink gather and release, even when a finger travels at a steady speed.

These examples study one work per script. Other writers use different forms. The [Asian Art Museum’s comparison of 龍](https://education.asianart.org/wp-content/uploads/sites/6/2019/09/Chinese_Calligraphy_Scripts.pdf#page=1) shows further variation in structure and brushwork.

## 1. 楷书 Kǎishū · Regular

**First invitation** — “Give each stroke a clear beginning and end.” · 一笔一画，起收分明。

**Study** — Yan Zhenqing’s 多宝塔碑, the Duobao Pagoda Stele. The [Palace Museum](https://www.dpm.org.cn/collection/impres/261924.html) describes the rounded, strong brushwork and careful structure of this early work. Look for a change of weight where a line turns.

**Brush proposal** — Start with a gathered tip, widen at the shoulder of a turn and narrow smoothly on the way out. On 人, let the left sweep taper and the right sweep gain weight before it lifts. Infer these changes from distance along the gesture. A pause or a precise burst of speed should be optional.

**Next exercise** — 山 shān · mountain. Follow the second stroke down and across in one motion. Feel the corner without having to stop.

## 2. 隶书 Lìshū · Clerical

**First invitation** — “Let the final stroke open out.” · 最后一笔，向外舒展。

**Study** — The Eastern Han 曹全碑, the Cao Quan Stele. The [Xi’an Beilin Museum](https://www.beilin-museum.com/index.php?a=index&aid=2996&c=View&lang=en&m=home) points out the low, broad structures and the distinctive rounded start and spreading tail called 蚕头燕尾.

**Brush proposal** — Give the bristles a broad contact and a quieter response to small changes of speed. On a principal rightward sweep, settle the brush, fan it near the end and gather to a lifted tip. On 人, reserve that accent for the second stroke. An ordinary short bar should stay quiet.

**Next exercise** — Draw one long horizontal. Repeat it next to a short one and compare their endings. Offer a wider example in the guide. Keep the learner’s own height and width.

## 3. 行书 Xíngshū · Running

**First invitation** — “Lift lightly and carry the motion into the next stroke.” · 轻轻提笔，让下一笔接住笔意。

**Study** — 王羲之《兰亭序》, Wang Xizhi’s *Orchid Pavilion Preface*. The original is lost. Compare the [Dingwu rubbing](https://digitalarchive.npm.gov.tw/Collection/Detail/14853?dep=P) with the [Shenlong copy traditionally attributed to Feng Chengsu](https://www.dpm.org.cn/collection/handwriting/228279.html). Notice the spacing between strokes as well as the fine lines that sometimes join them.

**Brush proposal** — Let the bristles gather earlier at an exit, bend through turns and spread again on a slower return. Give even a steady gesture a fine exit. Follow a continuous stroke when the writer draws one. Always respect a lift, leaving the space between strokes untouched.

**Next exercise** — 水 shuǐ · water. Write the last pair of strokes as one rhythm with a real lift in between. The direction of the first exit can suggest where the second begins.

## Further reading in related copies

The National Palace Museum in Taipei provides images and transcriptions of other copies. Each cell below gives a short search phrase from the corresponding 釋文. The [picture credits](style-assets/README.md) identify the actual editions in the wiki.

| Character | [Regular · 多宝塔碑](https://digitalarchive.npm.gov.tw/Collection/Detail/33063?dep=P) | [Clerical · 曹全碑](https://digitalarchive.npm.gov.tw/Collection/Detail/34589?dep=P) | [Running · 定武兰亭](https://digitalarchive.npm.gov.tw/Collection/Detail/14853?dep=P) |
| --- | --- | --- | --- |
| 人 rén · person | 廣平**人**也 | 敦煌效穀**人**也 | 夫**人**之相與 |
| 山 shān · mountain | 直詣寳**山** | 望華**山** | 崇**山**峻領 |
| 水 shuǐ · water | 若注瓶**水** | 白茅谷**水**灾 | 流觴曲**水** |

## Try the styles at the writing desk

1. In **Practice**, choose 人 and pick **Regular** from the brush rack. Press **Watch**. Look at the weight of the right leg just before the brush lifts.
2. Switch to **Clerical**, then **Running**. Compare the distance between the feet and the way each stroke ends. The guide changes while your own marks stay on the sheet.
3. In **Free write**, try [one horizontal stroke in each style](brush.md#three-styles). Move at the same pace each time. The brush varies the weight and release while you choose the route and where to lift.
4. Open **Brush lab** and replay the last stroke. Use **Brushes** to keep Regular, Clerical and Running in view. Select one brush by name and check **Show unassisted** to see how it shapes the ending. At 0% assistance you can choose **Gesture**, **Pointed** or **Flat**. The guide still follows the selected brush in **Practice**.

在「临帖」或「自由书写」中，从笔架上依次选取楷书、隶书和行书，在同一张纸上各写一横。进入「试笔」，在「对比用笔」中保留这三支笔，回放上一笔，比较收笔时的轻重和方向。点试纸上的笔名，勾选「显示无辅助对照」，就能看出这支笔如何修饰收锋。将「笔法辅助」调到 0% 后，可手动选择随手势、尖锋或平锋。回到「临帖」仍可观察所选书体的范字和示范。
