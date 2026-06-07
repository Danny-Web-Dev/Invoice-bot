type LogLevel = 'info' | 'warn' | 'error'

type LogEntry = {
  timestamp: string
  level: LogLevel
  message: string
  [key: string]: unknown
}

const log = (level: LogLevel, message: string, meta: Record<string, unknown> = {}) => {
  const entry: LogEntry = { timestamp: new Date().toISOString(), level, message, ...meta }
  const line = JSON.stringify(entry) + '\n'
  if (level === 'error') {
    process.stderr.write(line)
    return
  }
  process.stdout.write(line)
}

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) => log('info', message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => log('warn', message, meta),
  error: (message: string, meta?: Record<string, unknown>) => log('error', message, meta),
}