/** The part of DSH 0.3's host API used here. No second copy of Cordis or DSH at runtime. */
export interface TabFlowHost {
  connection: { fetch: { register(route: PredictionRoute): unknown } }
  llm: ModelService
  effect(setup: () => () => void, label: string): unknown
}

export interface PredictionRoute {
  path: string
  methods: readonly ['POST']
  requestBody: 'buffered'
  fetch(request: Request): Promise<Response>
}

// Preserve DSH's branded effort identifier across the configure callback.
interface Controls<Effort extends string = string> {
  maxTokens?: number
  reasoningEffort?: Effort
}

interface ModelConfig extends Controls {
  provider: string
  model: string
}

interface PreparedCall {
  config: ModelConfig
  stream(options: ModelConfig & {
    purpose?: string
    signal?: AbortSignal
    system?: string
    messages: { role: string; content: readonly { type: string; text?: string }[] }[]
  }): AsyncIterable<
    | { type: 'text-delta'; index: number; text: string }
    | { type: 'block-start'; index: number; blockType: string }
    | { type: 'block-end'; index: number; block: { type: string; text?: string } }
    | { type: 'usage'; usage: { outputTokens: number; reasoningTokens?: number } }
    | { type: 'finish'; reason: { kind: string; failure?: { code: string } } }
    | { type: 'reasoning-delta'; index: number }
    | { type: 'tool-call-delta' }
  >
}

export interface ModelService {
  prepareCall(
    config: ModelConfig,
    signal: AbortSignal,
    configure: <Effort extends string>(controls: Controls<Effort>, model: {
      defaultMaxTokens?: number
      reasoning?: { efforts: readonly { id: Effort }[] }
    }) => Controls<Effort>,
  ): Promise<PreparedCall>
}
