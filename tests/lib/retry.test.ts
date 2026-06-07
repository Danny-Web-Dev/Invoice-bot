import { describe, it, expect, vi } from 'vitest'
import { withRetry } from '../../src/lib/retry'

describe('withRetry', () => {
  it('returns the result immediately on first success', async () => {
    const fn = vi.fn().mockResolvedValue('ok')

    const result = await withRetry(fn, { maxRetries: 2 })

    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('retries after failure and returns result on next success', async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error('fail')).mockResolvedValue('ok')

    const result = await withRetry(fn, { maxRetries: 2 })

    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('retries up to maxRetries times then throws', async () => {
    const error = new Error('persistent failure')
    const fn = vi.fn().mockRejectedValue(error)

    await expect(withRetry(fn, { maxRetries: 2 })).rejects.toThrow('persistent failure')
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('does not retry when isRetryable returns false', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('non-retryable'))

    await expect(withRetry(fn, { maxRetries: 2, isRetryable: () => false })).rejects.toThrow(
      'non-retryable',
    )
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('calls onRetry with the error and attempt number on each retry', async () => {
    const onRetry = vi.fn()
    const error = new Error('fail')
    const fn = vi.fn().mockRejectedValueOnce(error).mockRejectedValueOnce(error).mockResolvedValue('done')

    await withRetry(fn, { maxRetries: 2, onRetry })

    expect(onRetry).toHaveBeenCalledTimes(2)
    expect(onRetry).toHaveBeenNthCalledWith(1, error, 1)
    expect(onRetry).toHaveBeenNthCalledWith(2, error, 2)
  })

  it('does not call onRetry when the function succeeds on first attempt', async () => {
    const onRetry = vi.fn()
    const fn = vi.fn().mockResolvedValue('ok')

    await withRetry(fn, { maxRetries: 2, onRetry })

    expect(onRetry).not.toHaveBeenCalled()
  })
})