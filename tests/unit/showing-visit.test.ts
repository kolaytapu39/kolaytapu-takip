import { expect, it } from 'vitest'
import { saveShowingLabel } from '../../src/lib/showing-visit'

it.each([
  [1, 'Gösterimi kaydet'],
  [2, '2 gösterimi kaydet'],
  [10, '10 gösterimi kaydet'],
])('%i ev için kaydetme düğmesinin metnini oluşturur', (count, label) => {
  expect(saveShowingLabel(count)).toBe(label)
})
