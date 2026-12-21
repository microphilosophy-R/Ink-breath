# Controlling the brush with speed

Drag with the primary mouse button or touch the sheet with a finger or pen. All three devices supply positions and times. With either Natural or Physical, move slowly to widen the line and faster to narrow it.

## Smoothness

Open the brush menu from the bottom toolbar. On wide screens, the illustrated brush opens the same menu. Start at the default **25%**. Move toward **Sharp** for a tighter hook or toward **Smooth** for a softer turn. The menu closes when you begin writing.

## Physical

You move a slightly inclined handle. The hairs can lag behind it, especially when you change direction. Try a slow horizontal stroke followed by a tight turn. Watch the edges separately. Some bundles hold their ground while others slide, so the two sides can have different widths and shapes.

- **Starting pressure** sets the first contact. **Tip** (0%) and **Light** (50%, the default) open gradually as you move. Choose **Planted** (100%) for full width from the first touch. A slow pull keeps that width through small changes of pace.
- **Sharp** gives the wet brush an angled edge. **Smooth** rounds the corners and softens changes in pressure. Pausing holds the current pressure. Once the hairs settle, they stop depositing ink.
- **Ink** helps the hairs cling together. As the brush dries, the bundles spread farther apart and can leave white channels (飞白). Hold the inkstone or Space to refill.
- **Lift** by releasing the mouse button or raising your finger or pen. Pause first for a broad stop. For a fine point, accelerate and release while moving. Bent hairs spring back as the handle rises in place, so the tip can extend slightly beyond the release point. Ink already on the sheet stays where it landed. Undo removes the gesture and its lift together.

![The same planted stroke, sweep and turns before and after the Physical brush changes](physical-edges.png)

Both panels use identical timed gestures with a 56-unit brush, 88% starting ink and 25% smoothing. The top stroke starts at Planted and includes a short increase in speed. Across six measured positions the old line ranged from 32.5 to 44.5 units wide. The revised line ranged from 57 to 59. The other gestures start at Light.

![The same hook in 永 with fresh ink, a dry brush and a refill](physical-brush.png)

Each panel uses the same timed handle path, 60-unit brush, Light starting pressure and 25% smoothing. The percentages above the hooks show the starting ink supply. The hand slows on the downstroke, pauses for 475 ms, then flicks up and left. Follow the white channels through the lower turn in the middle panel.

## Natural

**Smoothness** rounds corners and Auto tips and controls how gently Natural eases into each new width. **Speed response** blends that eased width with a width calculated directly from movement speed. Set **Calligraphic assistance** to 0% to isolate these two adjustments in the comparisons below.

| Speed response | How the brush feels |
| --- | --- |
| 0% · Gradual | The brush takes time to spread and gather. |
| 50% · Blend | The default averages both widths during travel. |
| 100% · Direct | The moving width follows filtered speed. Natural still shapes the corners and both ends. |

Try a slow start, a quick sweep and a slow turn. A higher setting makes the stroke narrow earlier during the sweep and widen earlier at the turn. Taps keep Natural’s original feel. Brush Lab shows the percentage recorded with your stroke.

![Two timed gestures at 0%, 50% and 100% speed response](speed-response.png)

All three columns use the same movements, 80-unit brush, Pointed ends and 25% smoothing. Compare where the line widens again near the right end of the top stroke.

![The same four gestures drawn with Natural and Auto at 0%, 50% and 100% smoothing](stroke-adjustment.png)

The second comparison keeps speed response at 0% and varies smoothing. Follow the hook in the middle row to see how the inside corner and the tip change together.

Natural offers three choices under **Stroke ends**.

| Choice | Effect |
| --- | --- |
| Auto | Move into or out of the stroke for a taper. Rest for about 150 ms to plant either end. Higher smoothing rounds moving tips. |
| Pointed | Taper both ends by distance traveled, even if you pause. Useful for tracing slowly while keeping a fine tip. |
| Flat | Preserve the brush footprint at both ends. Useful for broad horizontal and vertical strokes. |

Dots and dabs shorter than six sheet units keep their contact. A taper stays within the recorded path. The brush spreads the extra width from a planted stop across the last part of the stroke to reduce blotting.

### Three styles

In **Free write**, choose **Style** and draw a long horizontal at a steady speed. Repeat with the other two styles. For the clearest difference, use **Auto** ends and 100% **Calligraphic assistance**.

![Three horizontal strokes on the Free write sheet. Regular has a firm stop, Clerical flares upward and Running narrows to a fine point.](live-styles.png)

From top to bottom, the desk replayed the same timed movement with **Regular · 楷书**, **Clerical · 隶书** and **Running · 行书**. Each stroke started with a full brush.

Choosing a style switches to Natural. The three styles share one assistance setting, initially 100%. **Default** keeps a separate level, initially 50%. Switching to Physical returns the style selector to Default. Earlier strokes keep their settings.

In **Practice**, the guide and **Watch** use the selected style for all six characters. On 山, 人 and 水, writing near a guided stroke also lets the brush borrow its pressure pattern. If you leave the guide, the brush follows your gesture. The guide stays visible at 0% assistance whenever the guide toggle is on.

### Calligraphic assistance · 永字八法

Open **Brush lab → Natural assistance**. Pick a gesture from the 永 menu, or draw on either sheet. Compare the unassisted stroke on the left with the same movement, ink supply, brush settings and bristle seed on the right. The slider also sets the level for future Natural strokes on the desk.

| Gesture in 永 | Methods | Look for |
| --- | --- | --- |
| 1 | 侧 · Dot | A fine entry widening into a rounded body |
| 2 | 勒 · Horizontal → 努 · Vertical → 趯 · Hook | A weighted shoulder and a narrow outgoing flick |
| 3 | 策 · Rise → 掠 · Long sweep | A strong entry and a long taper |
| 4 | 啄 · Short sweep | An early swell followed by a quicker taper |
| 5 | 磔 · Right fall | A lower edge that expands toward the foot and gathers into a point |

The five examples use the lesson coordinates at constant travel speed. Both sheets magnify small examples equally. **Last stroke** restores your gesture and uses the current style and assistance level for comparison.

The recognizer looks for sustained turns, then compares segment directions, lengths and proportions. In 永 practice, nearby lesson endpoints help distinguish a folded dot and a short sweep. A partial route may change interpretation as you continue writing. Ambiguous movements can be misclassified. Taps keep their original edges. When a route has no match, the named styles still adjust the width and shape of the brush contact.

At 100%, each recognized segment has a characteristic width and a small offset for the ink footprint. The brush still follows the original path and retains some speed variation. A quick vertical lift can keep a fine tip. Pointed and Flat take precedence at the endpoints. Assistance leaves ink consumption and the Physical brush unchanged.

## Try it by hand

1. In Free write, choose Natural and Auto. Move the slider to Sharp. Draw a horizontal line, turn down and flick left.
2. Move the slider to Smooth. Repeat the gesture at a similar speed and compare the corner and tip.
3. Keep the same setting and draw another line. Start slowly and accelerate halfway across. Watch how the line narrows.
4. Try Pointed for a finer finish. Compare the same speed change in Brush lab.

## One controlled comparison

Set assistance to 0%, open **Brush lab → Compare brushes** and select **Example**. The gesture lasts 1.261 seconds before lift. Both trials use the same 62-unit brush, 86% ink, bristle seed, coordinates, timestamps and 25% smoothing. Natural uses Auto ends and 50% speed response. Physical starts at Light. Run `npm run compare` to reproduce these nominal diameters.

| Model | Entry | Sweep at 22% | Turn at 44% | Final point |
| --- | ---: | ---: | ---: | ---: |
| Natural | 0.8 | 23.2 | 42.4 | 1.1 |
| Physical | 6.3 | 19.5 | 70.1 | 0.01 |

The percentages measure distance along each model's path on a 640-unit square. Natural reports twice its simulated radius.

For Physical, the path follows the arithmetic mean of the touching tips' positions. For each tip, add its contact radius to its distance from that mean. Double the largest result to get the nominal diameter. It can span gaps between bundles. The final value describes the last contact during lift. The full mark can be much wider.

- **Natural** mixes eased and direct widths along one path before applying the chosen stroke ends.
- **Physical** combines speed, pressure, friction and wetness. The bundles spread in the turn and leave the paper at different times during lift.

The [earlier comparison of stroke ends](stroke-ends.png) records how Auto evolved before the smoothing slider was introduced.

## How a mark is made

A drag captures the primary pointer. The desk records coalesced movement samples when available. Lifting, losing capture or switching away closes the gesture. Each gesture retains its settings for undo, redo and comparison.

### Physical contacts

1. [The solver](../src/physical.ts) advances a flexible spine and 19 bristle bundles in 3D. The grip keeps its incline through a reversal. Speed changes the height of the handle above the paper.
2. Each bundle has its own reach, grip and ink reserve. Its tip sticks until the pull exceeds static friction, then slides. Wet bundles follow the spine more closely. Drier bundles drag more independently.
3. [The renderer](../src/physicalInk.ts) joins successive contacts of each bundle and skips airborne gaps. Where adjacent wet bundles overlap, ink reaches their shared tangent to give the outer edge a clean bevel. It paints new contacts once, including those during lift. Brush lab replays the recorded contacts in order.

### Natural contacts

Natural smooths speed over 28 ms and limits stationary ink uptake to half a second. The positional filter limits lag to 2.2 units. The engine rounds turns by averaging positions along the path. Natural clips the bristles to a footprint that rounds as the slider moves toward Smooth.

While writing, Natural fills the swept outline of wet ink in one pass and draws individual hairs for dry ink. It caches the settled part of an unrecognized stroke and redraws the tip. When it recognizes a route, it revises the entire preview so a late turn can reshape earlier segments.

On release, the desk shows the complete gesture immediately. A local worker renders the detailed bristles while you start the next stroke. Saving finishes pending work first. Browsers without worker or OffscreenCanvas support render the same brush on the main thread.

## Scope

Physical projects the computed 3D brush onto a 2D canvas. The grip is preset. The solver infers pressure from the slider and movement. The desk ignores hardware pen pressure and tilt and provides no haptic feedback. Ink transfer is approximate. Water cloth fades the whole sheet on a timer.

**Watch** uses the original 2D lesson paths and authored widths for Default and the selected script’s teaching paths for the three styles. The moving brush stays on a separate layer. The PNG contains only your marks and seals.

## Further reading

- Chu and Tai explore how paper friction spreads a bent brush in [An Efficient Brush Model for Physically-Based 3D Painting](https://cse.hkust.edu.hk/VCB/PG02.pdf).
- Baxter and Lin show how to simulate a subset of bristles and interpolate the rest in [A Versatile Interactive 3D Brush Model](https://gamma-web.iacs.umd.edu/BRUSH/).
