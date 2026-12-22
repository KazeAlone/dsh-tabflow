/** The proposed suffix belongs to one specific draft in one conversation. */
export interface Suggestion {
  sessionId: string
  prefix: string
  suffix: string
}

export interface ComposerState {
  sessionId: string
  draft: string
  selectionStart: number
  selectionEnd: number
  composing: boolean
  menuOpen: boolean
}

export type Decision =
  | { action: 'pass' }
  | { action: 'dismiss' }
  | { action: 'accept'; draft: string }

type Key = Pick<KeyboardEvent,
  'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'isComposing' | 'defaultPrevented'
>

/** Only accept an up-to-date suggestion at the end of the input. Never submit. */
export function decideCompletion(
  event: Key,
  state: ComposerState,
  suggestion?: Suggestion,
): Decision {
  if (
    event.defaultPrevented || event.isComposing || state.composing || state.menuOpen ||
    event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
    !suggestion?.suffix.trim() || suggestion.sessionId !== state.sessionId ||
    suggestion.prefix !== state.draft ||
    state.selectionStart !== state.draft.length || state.selectionEnd !== state.draft.length
  ) return { action: 'pass' }

  if (event.key === 'Escape') return { action: 'dismiss' }
  if (event.key === 'ArrowRight') return { action: 'accept', draft: state.draft + firstPiece(suggestion.suffix) }
  if (event.key === 'Tab') return { action: 'accept', draft: state.draft + suggestion.suffix }
  return { action: 'pass' }
}

/** One word including preceding spaces and closing punctuation, without splitting graphemes. */
export function firstPiece(text: string): string {
  const words = new Intl.Segmenter('zh', { granularity: 'word' })
  let word = false
  for (const part of words.segment(text)) {
    if (word && (part.isWordLike || /^\s/u.test(part.segment))) return text.slice(0, part.index)
    if (part.isWordLike || part.segment.trim()) word = true
  }
  return text
}
