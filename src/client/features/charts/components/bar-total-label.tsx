import type { LabelProps } from 'recharts'
import { BAR_TOTAL_FONT_SIZE, barTotalFits } from '../lib/bar-total-label'

const LABEL_OFFSET = 6

export function BarTotalLabel({ viewBox, value }: LabelProps) {
  if (!viewBox || !('width' in viewBox)) return null

  const { x = 0, y = 0, width = 0 } = viewBox
  const text = Number(value).toLocaleString()
  if (!barTotalFits(text, width)) return null

  return (
    <text
      x={x + width / 2}
      y={y - LABEL_OFFSET}
      textAnchor="middle"
      fontSize={BAR_TOTAL_FONT_SIZE}
      className="fill-foreground font-medium tabular-nums"
    >
      {text}
    </text>
  )
}
