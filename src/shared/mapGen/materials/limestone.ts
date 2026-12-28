import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'limestone',
  label: 'Limestone',
  description: 'Pale marble and limestone cliffs or ruins.',
  tags: ['solid'],
  code: 36,
  color: [0.78, 0.77, 0.73, 1],
  order: 315
})
