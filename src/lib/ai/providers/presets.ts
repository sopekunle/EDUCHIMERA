/**
 * Named provider presets.
 * Base URLs are the documented production endpoints; admins may override model only.
 * Custom endpoints are supported subject to SSRF validation (see endpoint-validator.ts).
 */

export type ProviderProtocol = 'openai-compatible' | 'anthropic-messages'

export interface ProviderPreset {
  id: string
  label: string
  protocol: ProviderProtocol
  defaultBaseUrl: string
  baseUrlEditable: boolean  // true only for custom endpoints
  keyPlaceholder: string
  keyLabel: string
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'openai',
    label: 'OpenAI API',
    protocol: 'openai-compatible',
    defaultBaseUrl: 'https://api.openai.com/v1',
    baseUrlEditable: false,
    keyPlaceholder: 'sk-...',
    keyLabel: 'OpenAI API key (not a ChatGPT password)',
  },
  {
    id: '1min-ai',
    label: '1min.ai',
    protocol: 'openai-compatible',
    defaultBaseUrl: 'https://api.1min.ai/openai/v1',
    baseUrlEditable: false,
    keyPlaceholder: 'Enter 1min.ai API key',
    keyLabel: '1min.ai API key',
  },
  {
    id: 'gemini',
    label: 'Google Gemini API',
    protocol: 'openai-compatible',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    baseUrlEditable: false,
    keyPlaceholder: 'Enter Gemini API key',
    keyLabel: 'Gemini API key',
  },
  {
    id: 'mistral',
    label: 'Mistral API',
    protocol: 'openai-compatible',
    defaultBaseUrl: 'https://api.mistral.ai/openai/v1',
    baseUrlEditable: false,
    keyPlaceholder: 'Enter Mistral API key',
    keyLabel: 'Mistral API key',
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude API',
    protocol: 'anthropic-messages',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    baseUrlEditable: false,
    keyPlaceholder: 'sk-ant-...',
    keyLabel: 'Anthropic API key',
  },
  // Custom endpoints are disabled until SSRF protection is bound to the
  // actual outbound connection (DNS rebinding / redirect risk).
  // Re-enable once protection is verified at the network layer.
  // {
  //   id: 'custom-openai',
  //   label: 'Custom OpenAI-compatible endpoint',
  //   protocol: 'openai-compatible',
  //   defaultBaseUrl: '',
  //   baseUrlEditable: true,
  //   keyPlaceholder: 'Enter API key',
  //   keyLabel: 'API key',
  // },
  // {
  //   id: 'custom-anthropic',
  //   label: 'Custom Anthropic Messages-compatible endpoint',
  //   protocol: 'anthropic-messages',
  //   defaultBaseUrl: '',
  //   baseUrlEditable: true,
  //   keyPlaceholder: 'Enter API key',
  //   keyLabel: 'API key',
  // },
]

/** IDs of presets whose base URLs are fixed and enforced server-side. */
export const FIXED_PRESET_IDS = new Set(PROVIDER_PRESETS.map((p) => p.id))

export function getPreset(id: string): ProviderPreset | undefined {
  return PROVIDER_PRESETS.find((p) => p.id === id)
}
