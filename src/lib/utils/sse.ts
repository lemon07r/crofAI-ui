const textDecoder = new TextDecoder();

export interface ChatStreamChunk {
  type: 'content' | 'reasoning' | 'speed' | 'done' | 'error';
  data?: string;
  tokensPerSecond?: number;
  error?: string;
}

export async function* parseSSE(response: Response): AsyncGenerator<ChatStreamChunk, void, undefined> {
  const reader = response.body?.getReader();
  if (!reader) {
    yield { type: 'error', error: 'Stream reader unavailable' };
    return;
  }

  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += textDecoder.decode(value, { stream: true });

    const segments = buffer.split('\n\n');
    buffer = segments.pop() ?? '';

    for (const segment of segments) {
      if (!segment.startsWith('data:')) continue;
      const payload = segment.replace(/^data:\s*/, '').trim();
      if (!payload) continue;
      if (payload === '[DONE]') {
        yield { type: 'done' };
        return;
      }

      try {
        const parsed = JSON.parse(payload);
        const delta = parsed?.choices?.[0]?.delta;

        if (delta?.reasoning_content) {
          yield { type: 'reasoning', data: delta.reasoning_content };
        }

        if (delta?.content) {
          yield { type: 'content', data: delta.content };
        }

        if (parsed?.usage?.tokens_per_second) {
          yield { type: 'speed', tokensPerSecond: parsed.usage.tokens_per_second };
        }

        if (parsed?.error) {
          yield {
            type: 'error',
            error: parsed.error.message ?? 'Unknown API error'
          };
        }
      } catch (error) {
        console.error('Failed to parse SSE chunk', error, payload);
      }
    }
  }

  yield { type: 'done' };
}
