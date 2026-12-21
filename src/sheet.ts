import { clear, drawMark, type Mark } from './ink.ts'

type Page = { marks: Mark[], born: number }
const blank = (): Page => ({ marks: [], born: 0 })
const lifetime = 30000

// A cleared sheet is a reversible step. Each desk and surface keeps its
// own history. Only the current water sheet requires a timer.
export class Sheet {
  private history: (Page | Mark)[] = []
  private future: (Page | Mark)[] = []
  page = blank()
  get canUndo() { return this.history.length > 0 }
  get canRedo() { return this.future.length > 0 }
  get empty() { return !this.page.marks.length }

  add(mark: Mark) {
    this.history.push(mark)
    this.page.marks.push(mark)
    this.page.born = performance.now()
    this.future.length = 0
  }

  fresh() {
    if (this.empty) return
    this.history.push(this.page)
    this.future.length = 0
    this.page = blank()
  }

  undo() {
    const item = this.history.pop()
    if (!item) return
    this.future.push(item)
    if ('marks' in item) this.page = item
    else this.page.marks.pop()
  }

  redo() {
    const item = this.future.pop()
    if (!item) return
    this.history.push(item)
    if ('marks' in item) this.page = blank()
    else this.page.marks.push(item)
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx)
    for (const mark of this.page.marks) drawMark(ctx, mark)
  }

  opacity(now: number) {
    const age = (now - this.page.born) / lifetime
    return Math.min(1, Math.max(0, (1 - age) * 1.2))
  }

  evaporate(now: number) {
    if (this.empty || this.opacity(now) > 0) return false
    this.page = blank()
    this.history.length = this.future.length = 0
    return true
  }
}
