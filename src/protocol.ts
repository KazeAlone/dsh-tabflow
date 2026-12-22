export interface PredictionRequest {
  draft: string
  history: { role: 'user' | 'assistant'; text: string }[]
  provider: string
  model: string
}

export interface Prediction {
  text: string
}

export const limits = { draft: 1024, history: 4, text: 1200, model: 256 } as const
