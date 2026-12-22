export interface PredictionRequest {
  draft: string
  history: { role: 'user' | 'assistant'; text: string }[]
  provider: string
  model: string
}

/** Non-sensitive explanation for a successful request with no displayable suffix. */
export type EmptyReason = 'declined' | 'empty' | 'reasoning' | 'truncated' | 'filtered' | 'echo'

export interface Prediction {
  text: string
  reason?: EmptyReason
}

export const limits = { draft: 1024, history: 4, text: 1200, model: 256 } as const
