type RetryOptions = {
  maxRetries: number
  isRetryable?: (error: unknown) => boolean
  onRetry?: (error: unknown, attempt: number) => void
}

export const withRetry = async <T>(
  fn: () => Promise<T>,
  { maxRetries, isRetryable = () => true, onRetry }: RetryOptions,
): Promise<T> => {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      if (attempt === maxRetries || !isRetryable(error)) throw error
      onRetry?.(error, attempt + 1)
    }
  }
  throw new Error('Unreachable: retry loop exhausted without returning or throwing')
}