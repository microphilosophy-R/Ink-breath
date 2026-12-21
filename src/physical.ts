import { clamp, defaultSmoothness, defaultStartPressure, lerp, type Sample, type Stroke, type Tip } from './model.ts'

export type Vec3 = { x: number, y: number, z: number }
export type Contact = { id: number, x: number, y: number, r: number }
export type BrushPose = {
  root: Vec3, spine: Vec3[], bundles: Vec3[][], contacts: Contact[]
  size: number, pressure: number, ink: number, speed: number, r: number
}
export type PhysicalFrame = {
  t: number, ink: number, speed: number, pressure: number
  // One x, y, radius, saturation tuple per bundle. Zero radius means airborne.
  patches: Float32Array
}
export type PhysicalRecord = {
  frames: PhysicalFrame[], releaseTime: number, duration: number, seed: number, ink: number
  smoothness: number
}

const records = new WeakMap<Stroke, PhysicalRecord>()
const segments = 6
const stepTime = 6
const point = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z })
const chain = () => Array.from({ length: segments + 1 }, () => point())
const response = (dt: number, tau: number) => -Math.expm1(-dt / tau)
const clone = (p: Vec3) => point(p.x, p.y, p.z)

export function initialLoad(pressure = defaultStartPressure) {
  const p = clamp(pressure)
  return 0.014 + 0.976 * (0.09 * p + 0.91 * p ** 6)
}

// A fully spread tuft cannot get any wider. Let the hand move within
// that range before speed begins to raise the handle.
function movingLoad(speed: number) {
  const lift = Math.max(0, speed - 0.38) / 0.40
  return 0.014 + 0.976 / (1 + lift ** 2.5)
}

// With load, the wet outer bundles pack against one another along the
// oblique face of the brush. Follow the same socket order around the rim.
const rim = [
  [0.51, 0.70], [0.19, 0.61], [-0.13, 0.52], [-0.45, 0.43],
  [-0.77, 0.34], [-0.65, -0.02], [-0.53, -0.38], [-0.41, -0.74],
  [-0.02, -0.57], [0.37, -0.40], [0.76, -0.23], [0.64, 0.24]
]
export const firstOuter = 7 // spine contact and six inner bundles precede the rim
export const bundleCount = firstOuter + rim.length

// A sudden pointer jump can exhaust all slack in the hairs before static
// friction releases them. Shorten the deflection along its own direction.
// Pulling a tight hair straight toward the inclined ferrule would kick it
// sideways and split even a wet, lightly loaded tip at high speed.
function constrainReach(tip: Vec3, base: Vec3, length: number, rest: Vec3) {
  const dx = tip.x - base.x, dy = tip.y - base.y, dz = tip.z - base.z
  const limit = length * length - dz * dz
  if (dx * dx + dy * dy <= limit) return
  const ox = rest.x - base.x, oy = rest.y - base.y
  const tx = tip.x - rest.x, ty = tip.y - rest.y
  const a = tx * tx + ty * ty, b = tx * ox + ty * oy
  const spare = limit - ox * ox - oy * oy
  if (spare >= 0 && a > 0) {
    const k = (Math.sqrt(b * b + a * spare) - b) / a
    tip.x = rest.x + tx * k
    tip.y = rest.y + ty * k
  } else {
    const k = Math.sqrt(Math.max(0, limit) / (dx * dx + dy * dy || 1))
    tip.x = base.x + dx * k
    tip.y = base.y + dy * k
  }
}

// The sockets are fixed in the handle's frame, never in the direction of
// travel. Stagger the rings so outer hairs cover spaces between inner ones.
function makeBundles(seed: number) {
  return Array.from({ length: bundleCount }, (_, id) => {
    const ring = id === 0 ? 0 : id < firstOuter ? 0.51 : 1
    const angle = id < firstOuter ? id * Math.PI / 3 : (id - firstOuter + 0.5) * Math.PI / 6
    const u = ring * Math.cos(angle), v = ring * Math.sin(angle)
    const grain = Math.sin(id * 13.7 + seed * 2.3)
    return {
      id, u, v, ring, grain, nodes: chain(),
      // Different free lengths give a staggered first and last contact.
      slack: ring * (0.033 + grain * 0.011 + v * 0.007),
      grip: 1 + 0.18 * grain + u * 0.09 - v * 0.1,
      reserve: 1, touching: false, sliding: false
    }
  })
}

// A tapered elastic rod with a clamped root and a contact-constrained end.
// The curved rest shape carries the bend down the spine. Relax segment
// lengths in both directions while projecting the chain above the sheet.
function bend(nodes: Vec3[], root: Vec3, tip: Vec3, length: number, load: number, flex: number) {
  Object.assign(nodes[0], root)
  Object.assign(nodes[segments], tip)
  for (let j = 1; j < segments; j++) {
    const n = nodes[j], u = j / segments, arch = 4 * u * (1 - u)
    const slow = u * u * (2 - u)
    const bow = length * load * arch
    n.x = lerp(n.x, root.x - 0.5 * length * u + (tip.x - root.x + 0.5 * length) * slow + 0.052 * bow, flex)
    n.y = lerp(n.y, root.y + 0.75 * length * u + (tip.y - root.y - 0.75 * length) * slow - 0.08 * bow, flex)
    n.z = Math.max(0, lerp(n.z, lerp(root.z, tip.z, u) - 0.14 * bow, flex))
  }
  const rest = length * 1.26 / segments
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < segments; j++) {
      const i = pass ? segments - 1 - j : j
      const a = nodes[i], b = nodes[i + 1]
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
      const correction = (1 - rest / distance) * 0.42
      if (i) {
        a.x += correction * dx
        a.y += correction * dy
        a.z = Math.max(0, a.z + correction * dz)
      }
      if (i + 1 < segments) {
        b.x -= correction * dx
        b.y -= correction * dy
        b.z = Math.max(0, b.z - correction * dz)
      }
    }
  }
}

function snapshot(pose: BrushPose): BrushPose {
  return { ...pose, root: clone(pose.root), spine: pose.spine.map(clone),
    bundles: pose.bundles.map(nodes => nodes.map(clone)), contacts: pose.contacts.map(p => ({ ...p })) }
}

// One solver per gesture. It only consumes new input. Screen refreshes never
// rewind the contact path or turn an elapsed pause into fresh brush pressure.
export class PhysicalBrush {
  readonly pose: BrushPose
  readonly record: PhysicalRecord
  // Retain the full chains only for the live lift animation. Sheet history
  // and replay need just the compact paper contacts.
  readonly liftPoses = new Map<number, BrushPose>()
  private stroke: Stroke
  private groups: ReturnType<typeof makeBundles>
  private length: number
  private smooth: number
  private origin = 0
  private count = 0
  private last!: Sample
  private motionAt = 0
  private settled = 0
  private moving = false
  private released = false
  private center = point()
  private sliding = false
  private target = point()
  private travel = 0
  private entry: number
  private recoil = point()
  private plantedSpread = 0
  private pressure: number
  private speed = 0
  private wetness: number

  constructor(stroke: Stroke) {
    this.stroke = stroke
    this.groups = makeBundles(stroke.seed)
    this.length = clamp(stroke.size * 0.98, 36, 84)
    this.smooth = clamp(stroke.smoothness ?? defaultSmoothness)
    this.entry = this.pressure = initialLoad(stroke.startPressure)
    this.wetness = clamp(stroke.ink)
    this.record = { frames: [], releaseTime: 0, duration: 0, seed: stroke.seed, ink: this.wetness, smoothness: this.smooth }
    this.pose = { root: point(), spine: chain(), bundles: this.groups.map(b => b.nodes), contacts: [],
      pressure: this.pressure, size: stroke.size, ink: this.wetness, speed: 0, r: 0 }
  }

  advance(samples: Sample[], now?: number): BrushPose {
    if (this.released) return this.pose
    while (this.count < samples.length) {
      const p = samples[this.count++]
      if (this.count === 1) {
        this.motionAt = this.origin = p.t
        this.center = point(p.x, p.y)
        this.target = point(p.x, p.y)
        this.step(0, 0, 0, true)
      } else this.move(p)
      this.last = p
    }
    if (now !== undefined && this.last) this.rest(now - this.motionAt)
    return this.pose
  }

  private rest(elapsed: number) {
    // Use the same clock ticks during preview, offline reconstruction and
    // release. Repeated, stationary samples add no weight or duplicate ink.
    const ticks = Math.min(28, Math.floor((elapsed - 110) / stepTime))
    while (this.settled < ticks) {
      const t = this.motionAt - this.origin + 110 + ++this.settled * stepTime
      this.speed = 0
      this.step(t, stepTime, 0, false)
    }
  }

  private move(p: Sample) {
    const a = this.last, dx = p.x - a.x, dy = p.y - a.y
    const distance = Math.hypot(dx, dy)
    const gap = Math.max(0, p.t - this.motionAt)
    if (gap > 110) this.rest(gap)
    if (distance < 0.001) return
    this.motionAt = p.t
    // After mouse silence the next short movement is a new pull. Preserve
    // the pressure of the stop and reserve the new sample for that pull.
    const resumed = gap > 200 && distance < 24
    const elapsed = resumed ? 16 : Math.max(0.5, gap)
    const dt = Math.max(Math.min(elapsed, 110), distance / 4)
    const velocity = Math.min(4, distance / elapsed)
    // A planted touch often receives its first movement almost immediately.
    // Don't mistake a single short event interval for an intentional flick.
    if (!this.moving || this.settled) this.speed = Math.min(velocity, 0.40 / this.pressure)
    this.moving = true
    this.settled = 0
    const steps = Math.ceil(Math.max(dt / stepTime, distance / 2.25))
    const h = dt / steps
    const start = Math.max(this.record.duration, p.t - this.origin - dt)
    for (let i = 1; i <= steps; i++) {
      const u = i / steps
      this.target.x = lerp(a.x, p.x, u)
      this.target.y = lerp(a.y, p.y, u)
      this.speed = lerp(this.speed, velocity, response(h, 14 + this.smooth * 22))
      this.travel += distance / steps
      const load = movingLoad(this.speed)
      // Brief changes of pace should not pinch a loaded downstroke. A
      // deliberate flick still unloads quickly enough to expose the tip.
      const unload = (34 + 48 * this.smooth) / (1 + 4 * Math.max(0, this.speed - 0.57))
      const tau = load > this.pressure ? 26 + 50 * this.smooth : unload
      // A light entry opens over distance. A planted brush starts wide,
      // and holding it still never advances this transition.
      const limit = this.entry + this.travel / (this.pose.size * (1.18 - 0.42 * this.smooth))
      this.pressure = Math.min(limit, lerp(this.pressure, load, response(h, tau)))
      this.step(lerp(start, p.t - this.origin, u), h, distance / steps, false)
    }
  }

  // A virtual normal spring sets the load. Tangential deflection creates
  // drag. A bundle sticks until its restoring force exceeds static grip,
  // then slides toward the moving root under slightly lower kinetic friction.
  private step(t: number, dt: number, travel: number, initial: boolean, elevation = 0) {
    const { pose, length, record, smooth } = this
    const { size, root, spine } = pose
    const load = this.pressure - elevation
    const pressure = clamp(load)
    // The handle rises faster than the bent hairs can straighten. As the
    // brush unloads, the last few hairs continue in the direction of pull.
    const responseTime = this.released ? dt * 0.24 : dt + travel * 0.28
    const following = initial ? 1 : response(responseTime, 4 + 11 * smooth)
    const stiffness = initial ? 1 : response(responseTime, 5 + smooth * 9)
    const wet = clamp((this.wetness - 0.06) / 0.58)
    const dryness = 1 - wet
    const radius = 0.5 + pressure * size * 0.49
    // On a stationary lift, spread hairs peel away near their own contact.
    // Pulling every tip to the centre while still touching draws spokes.
    const spread = radius + (this.pressure - pressure) * size * 0.49 * this.plantedSpread
    const packing = (1 - smooth) * wet
    // A slight constant incline gives the brush a preferred side. Reaction
    // at the tip can move the shaft a little without swapping its orientation.
    const flexX = this.center.x - this.target.x, flexY = this.center.y - this.target.y
    const give = Math.min(0.09, 1.5 / (Math.hypot(flexX, flexY) || 1))
    root.x = this.target.x + length * 0.5 + flexX * give
    root.y = this.target.y - length * 0.75 + flexY * give
    root.z = length * 0.88 - load * size * 0.31
    const grip = (size * 0.17 + 2) * pressure
    const center = this.center
    const pull = Math.hypot(flexX, flexY)
    // A slipping contact stays in motion down to the kinetic threshold.
    // Reapplying static friction at every sample makes slow pulls stutter.
    this.sliding = pull > grip * (this.sliding ? 0.82 : 1)
    if (this.sliding) {
      const slip = following * (1 - 0.82 * grip / (pull || 1))
      center.x -= flexX * slip
      center.y -= flexY * slip
    }
    center.z = Math.max(0, -load * size * 0.31)
    constrainReach(center, root, length * 1.36, this.target)
    bend(spine, root, center, length, pressure, stiffness)
    const patches = new Float32Array(this.groups.length * 4)
    const contacts: Contact[] = []
    let maxRadius = 0, transfer = 0
    const prev = record.frames.at(-1)?.patches
    let changed = initial
    for (const g of this.groups) {
      const { u, v, ring, nodes, id, grain } = g
      const tip = nodes[segments]
      const compression = load - g.slack
      const normal = clamp(compression * 5)
      // Dropping cohesion lets individual groups fan out and keep different
      // offsets even while following exactly the same handle trajectory.
      const fan = (compression > 0 ? spread : radius) * (1 + 0.27 * dryness + (0.08 * v + 0.1 * grain) * (1 - packing))
      const side = u * 0.81
      const across = v * 0.60
      let sx = 0.84 * side - 0.54 * across, sy = 0.54 * side + 0.84 * across
      if (ring === 1) {
        sx = lerp(sx, rim[id - firstOuter][0], packing)
        sy = lerp(sy, rim[id - firstOuter][1], packing)
      }
      const gather = 0.12 + 0.58 * wet
      const tx = lerp(this.target.x, center.x, gather) + fan * sx + this.recoil.x
      const ty = lerp(this.target.y, center.y, gather) + fan * sy + this.recoil.y
      const dx = tx - tip.x, dy = ty - tip.y
      const stretch = Math.hypot(dx, dy)
      const resistance = grip * g.grip * (1 - 0.54 * wet) * normal
      const contact = compression > 0
      g.sliding = g.touching && contact && stretch > resistance * (g.sliding ? 0.86 : 1)
      if (initial || !g.touching || !contact) {
        const rate = initial ? 1 : following
        tip.x += dx * rate
        tip.y += dy * rate
      } else if (g.sliding) {
        const rate = response(responseTime, 3 + smooth * 5 + (1 - grain) * dryness * 2)
        const slip = rate * (1 - resistance * 0.86 / stretch)
        tip.x += dx * slip
        tip.y += dy * slip
      }
      tip.z = Math.max(0, -compression * size * 0.31)
      const ferrule = clamp(size * 0.1, 4, 8.5)
      const socket = point(root.x + ferrule * (0.84 * u - 0.25 * v),
        root.y + ferrule * (0.54 * u + 0.39 * v), root.z + ferrule * v * 0.5)
      constrainReach(tip, socket, length * 1.36 + ferrule * ring, this.target)
      bend(nodes, socket, tip, length, pressure, stiffness)
      const i = id * 4
      if (g.touching !== contact) changed = true
      g.touching = contact
      if (!contact) continue

      const strength = Math.min(1, compression / 0.065) ** 0.55
      const r = (0.34 + radius * (0.22 + 0.14 * wet) * (1.07 - 0.13 * ring)) * strength
      const shift = prev?.[i + 2] ? Math.hypot(tip.x - prev[i], tip.y - prev[i + 1]) : 0
      if (shift > 0.008 || Math.abs(r - (prev?.[i + 2] ?? 0)) > 0.008) changed = true
      // Outer contacts run dry first. One supply is shared by all bundles.
      const pigment = clamp(this.wetness * (1.1 - 0.2 * ring + grain * 0.13) * g.reserve)
      patches[i] = tip.x
      patches[i + 1] = tip.y
      patches[i + 2] = r
      patches[i + 3] = pigment
      const used = (initial ? r * r * 0.15 : shift * r) / this.groups.length
      transfer += used
      g.reserve = Math.max(0.36, g.reserve - used * 0.0009)
      contacts.push({ id, x: tip.x, y: tip.y, r })
      maxRadius = Math.max(maxRadius, Math.hypot(tip.x - center.x, tip.y - center.y) + r)
    }

    if (changed) {
      this.wetness = Math.max(0, this.wetness - transfer * 0.000030 - travel * 0.000044)
      record.ink = this.wetness
    }
    pose.contacts = contacts
    pose.speed = this.speed
    pose.pressure = pressure
    pose.ink = this.wetness
    pose.r = maxRadius
    record.duration = Math.max(record.duration, t)
    if (changed || this.released) {
      if (this.released) this.liftPoses.set(record.frames.length, snapshot(pose))
      record.frames.push({ t: record.duration, patches, pressure, speed: this.speed, ink: this.wetness })
    }
  }

  release(samples: Sample[]) {
    if (this.released || !samples.length) return
    this.advance(samples)
    this.released = true
    const start = this.record.releaseTime = Math.max(this.record.duration, this.last.t - this.origin)
    // Raise the handle in place. As normal force vanishes, previously stuck
    // tips slip back under the handle. Only the remaining contacts leave ink.
    const steps = Math.ceil((64 + 40 * this.pressure + 24 * this.smooth) / stepTime)
    const flick = clamp((this.speed - 0.45) / 0.42)
    this.plantedSpread = 1 - flick
    // Recover along the actual bend, even during a reversal. Once the hand
    // stops, the moving lift becomes a broad, stationary release.
    const dx = this.target.x - this.center.x, dy = this.target.y - this.center.y
    const bend = Math.hypot(dx, dy)
    const carry = Math.min(2.6, this.pose.size * 0.30 / (bend || 1)) * flick * (1 - this.smooth * 0.62)
    // Ease the last few millimetres of contact so even a deeply planted
    // brush sheds the shorter outer groups before lifting its centre.
    for (let i = 1; i <= steps + 3; i++) {
      const u = Math.min(1, i / steps)
      const spring = carry * Math.sin(u * Math.PI * 0.58)
      this.recoil.x = dx * spring
      this.recoil.y = dy * spring
      const elevation = this.pressure * lerp((1 - Math.cos(u * Math.PI)) / 2, 1 - (1 - u) ** 3, flick)
        + 0.19 * Math.max(0, (i - steps) / 3)
      this.speed *= 0.79
      this.step(start + i * stepTime, stepTime, 0, false, elevation)
    }
    records.set(this.stroke, this.record)
  }
}

export function physicalRecord(stroke: Stroke) {
  let record = records.get(stroke)
  if (!record) {
    const brush = new PhysicalBrush(stroke)
    brush.release(stroke.samples)
    record = brush.record
  }
  return record
}

// For timing and nominal width comparisons only. Rendering uses actual
// contacts, which can be asymmetric or separated by unpainted paper.
export function physicalTrace(stroke: Stroke, lifted = true): Tip[] {
  const { frames, releaseTime } = physicalRecord(stroke)
  const trace: Tip[] = []
  let distance = 0
  for (const { t, patches, speed, ink } of frames) {
    if (!lifted && t > releaseTime) break
    let x = 0, y = 0, count = 0
    for (let i = 0; i < patches.length; i += 4) {
      if (!patches[i + 2]) continue
      x += patches[i]
      y += patches[i + 1]
      count++
    }
    if (!count) continue
    x /= count
    y /= count
    let r = 0
    for (let i = 0; i < patches.length; i += 4) {
      if (patches[i + 2]) r = Math.max(r, Math.hypot(x - patches[i], y - patches[i + 1]) + patches[i + 2])
    }
    const previous = trace.at(-1)
    if (previous) distance += Math.hypot(x - previous.x, y - previous.y)
    trace.push({ x, y, r, distance, ink, speed })
  }
  return trace
}
