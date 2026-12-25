import { palette } from '../palette.ts'
import { assemble, ball, band, hull, part } from '../shape.ts'
import type { Model } from './model.ts'

const { accent, bone, iron, glass } = palette

const ringkeeper = (): Model => {
  const ring = (radius: number, blades: number, color: number, rate: number) => [
    ...Array.from({ length: blades }, (_, i) => {
      const angle = (i / blades) * Math.PI * 2
      return part(
        hull([{ z: -0.17, width: 0, up: 0 }, { z: -0.03, width: 0.11, up: 0.04 }, { z: 0.26, width: 0, up: 0 }])
          .rotateY(angle + 0.75).translate(Math.sin(angle) * radius, 0, Math.cos(angle) * radius),
        color, { turn: [0, Math.sign(rate), 0], rate: Math.abs(rate), spin: true }, 0.05)
    }),
    part(band(radius, 0.009), accent, {}, 1.2),
  ]
  return {
    geometry: assemble([
      part(ball(0.24, 20), glass),
      part(ball(0.12).translate(0, 0.16, 0.07), accent, {}, 1.2),
      ...ring(0.54, 12, bone, 0.08),
      ...ring(0.8, 18, iron, -0.05),
    ]),
    gait: 'hover',
    lights: [{ at: [0, 0.2, 0.05], size: 1.6, color: accent }],
  }
}

export const titanModels = { eye: ringkeeper, ringkeeper, matriarch: ringkeeper }
