// EggClaw - Shared Types

export interface Message {
  id: string
  from: string
  to: string
  content: string
  channel: string
  timestamp: number
  metadata?: Record<string, string>
}

export interface Response {
  to: string
  content: string
  channel: string
}
