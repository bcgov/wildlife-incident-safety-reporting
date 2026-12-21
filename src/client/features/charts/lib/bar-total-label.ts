export const BAR_TOTAL_FONT_SIZE = 11

// Lockstep with the Recharts default barCategoryGap of 10% on each side of a bar
const BAR_SHARE_OF_SLOT = 0.8
// Slightly wider than a BC Sans or Noto Sans digit
const CHAR_WIDTH_EM = 0.6
const LABEL_GAP_PX = 2

export function barTotalFits(text: string, barWidth: number): boolean {
  const slotWidth = barWidth / BAR_SHARE_OF_SLOT
  const textWidth = text.length * BAR_TOTAL_FONT_SIZE * CHAR_WIDTH_EM
  return textWidth + LABEL_GAP_PX <= slotWidth
}
