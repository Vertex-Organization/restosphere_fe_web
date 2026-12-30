const GAP = 4
const EDGE = 8
const OPTION_HEIGHT = 44
const LIST_WIDTH = 240

export interface MenuPlacement {
  left?: number
  right?: number
  top?: number
  bottom?: number
  minWidth: number
  maxWidth: number
  maxHeight: number
}

interface Button {
  left: number
  right: number
  top: number
  bottom: number
}

/**
 * Where a list of options opens so that all of it stays on screen: under its button, or above it when
 * there is more room there. A list longer than the room it gets scrolls inside `maxHeight`.
 */
export function menuPlacement(
  button: Button,
  options: number,
  view: { width: number; height: number },
): MenuPlacement {
  const width = button.right - button.left
  const below = view.height - button.bottom - GAP - EDGE
  const above = button.top - GAP - EDGE
  const up = options * OPTION_HEIGHT > below && above > below
  const toRight = view.width - button.left - EDGE
  const toLeft = button.right - EDGE
  const alignRight = Math.max(width, LIST_WIDTH) > toRight && toLeft > toRight
  const maxWidth = alignRight ? toLeft : toRight
  return {
    ...(up ? { bottom: view.height - button.top + GAP } : { top: button.bottom + GAP }),
    ...(alignRight ? { right: view.width - button.right } : { left: button.left }),
    minWidth: Math.min(Math.max(width, 200), maxWidth),
    maxWidth,
    maxHeight: Math.max(0, up ? above : below),
  }
}

/** Scrolls only the list, never the page behind it, until the option is in sight. */
export function revealOption(list: HTMLElement | null, index: number) {
  const option = list?.children[index]
  if (!list || !option) return
  const box = list.getBoundingClientRect()
  const row = option.getBoundingClientRect()
  if (row.top < box.top) list.scrollTop -= box.top - row.top + GAP
  else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom + GAP
}
