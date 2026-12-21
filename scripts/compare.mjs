import { models, simulate } from '../src/brush.ts'
import { example } from '../src/lessons.ts'

// Sample by traveled distance so different pointer/report rates are comparable.
console.log('Brush lab example · nominal contact diameter on a 640-unit sheet')
console.table(models.map(model => {
  const path = simulate({ ...example, model })
  const total = path.at(-1).distance
  const width = fraction => {
    const diameter = 2 * path.find(p => p.distance >= fraction * total).r
    return diameter.toFixed(diameter < 0.05 ? 2 : 1)
  }
  return { model, entry: width(0), sweep: width(0.22), turn: width(0.44), lift: width(1) }
}))
