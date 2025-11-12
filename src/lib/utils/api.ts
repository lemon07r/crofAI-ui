const base = (import.meta.env.PUBLIC_API_URL ?? '').replace(/\/$/, '');

export const resolveUrl = (input: string) => {
  if (/^https?:\/\//i.test(input)) return input;
  if (!base) return input;
  if (!input.startsWith('/')) return `${base}/${input}`;
  return `${base}${input}`;
};

export async function apiFetch<T = unknown>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(resolveUrl(input), {
    credentials: init?.credentials ?? 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    },
    ...init
  });

  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    throw new Error(text || `Request failed with status ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }

  return (await response.text()) as T;
}

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
