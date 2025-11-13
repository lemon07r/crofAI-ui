import { resolveUrl } from './api';

export interface RequestResult {
  ok: boolean;
  status: number;
  text: string;
  json: unknown;
  contentType: string;
  error?: unknown;
  preview?: string;
}

const readBody = async (response: Response) => {
  const contentType = response.headers.get('content-type') ?? '';
  const text = await response.text().catch(() => '');
  let json: unknown = null;

  if (contentType.includes('application/json') && text) {
    try {
      json = JSON.parse(text);
    } catch (error) {
      console.warn('Failed to parse JSON response', error);
    }
  }

  if (json == null && text) {
    const trimmed = text.trim();
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        json = JSON.parse(trimmed);
      } catch (error) {
        console.warn('Failed to coerce JSON response', error);
      }
    }
  }

  return { text, json, contentType };
};

export const request = async (path: string, init: RequestInit = {}): Promise<RequestResult> => {
  try {
    const response = await fetch(resolveUrl(path), {
      credentials: init.credentials ?? 'include',
      ...init
    });

    const { text, json, contentType } = await readBody(response);
    const preview = import.meta.env?.DEV ? text.slice(0, 160) : undefined;

    return {
      ok: response.ok,
      status: response.status,
      text,
      json,
      contentType,
      preview
    };
  } catch (error) {
    console.warn(`Network request failed for ${path}`, error);
    return {
      ok: false,
      status: 0,
      text: '',
      json: null,
      contentType: '',
      error
    };
  }
};

const toLower = (input: string) => input.toLowerCase();

export const detectSignedOut = (value: unknown, meta: { status?: number } = {}): boolean => {
  const status = meta.status;
  if (status === 401 || status === 403) return true;
  if (value == null) return false;

  const isHtml = (input: string) => /^\s*<!doctype\s+html/i.test(input) || input.toLowerCase().includes('<html');

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return false;

    const snippet = toLower(trimmed);
    if (snippet === 'no') return true;
    if (isHtml(trimmed)) return true;
    if (snippet.includes('sign in') || snippet.includes('signin')) return true;
    if (snippet.includes('log in') || snippet.includes('login')) return true;
    if (snippet.includes('wrong password') || snippet.includes('unauthorized') || snippet.includes('forbidden')) {
      return true;
    }

    return false;
  }

  if (typeof value === 'object') {
    const payload = value as Record<string, unknown>;
    const payloadStatus = typeof payload.status === 'number' ? payload.status : undefined;
    if (payloadStatus === 401 || payloadStatus === 403) return true;

    const message = payload.message ?? payload.error ?? payload.detail ?? payload.reason ?? null;
    if (typeof message === 'string') {
      const snippet = toLower(message);
      if (snippet.includes('sign in') || snippet.includes('signin')) return true;
      if (snippet.includes('log in') || snippet.includes('login')) return true;
      if (snippet.includes('wrong password') || snippet.includes('unauthorized') || snippet.includes('forbidden')) {
        return true;
      }
      if (snippet.includes('session') && snippet.includes('expired')) return true;
    }

    const code = payload.code ?? payload.error_code ?? payload.type;
    if (typeof code === 'string') {
      const normalized = toLower(code);
      if (normalized.includes('unauthorized') || normalized.includes('not_authorized')) return true;
      if (normalized.includes('not_authenticated') || normalized.includes('auth')) return true;
    }

    const html = payload.html ?? payload.body;
    if (typeof html === 'string' && detectSignedOut(html, meta)) return true;

    return false;
  }

  return false;
};

export const parseCreditsResponse = (
  value: unknown
): { loggedIn: boolean; display: string; amount: number | null } => {
  if (detectSignedOut(value)) {
    return { loggedIn: false, display: '—', amount: null };
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return { loggedIn: true, display: `$${value.toFixed(2)}`, amount: value };
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return { loggedIn: true, display: '—', amount: null };
    const numeric = Number(trimmed.replace(/[^\d.-]/g, ''));
    if (Number.isFinite(numeric)) {
      const formatted = trimmed.startsWith('$') ? trimmed : `$${numeric.toFixed(2)}`;
      return { loggedIn: true, display: formatted, amount: numeric };
    }
    return { loggedIn: true, display: trimmed, amount: null };
  }

  if (typeof value === 'object' && value !== null) {
    const payload = value as Record<string, unknown>;
    const candidate =
      payload.credits ??
      payload.available ??
      payload.balance ??
      payload.credit_balance ??
      payload.data ??
      null;

    if (candidate != null) {
      return parseCreditsResponse(candidate);
    }
  }

  return { loggedIn: true, display: '—', amount: null };
};

const numberOrZero = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return 0;
};

const numberOrNull = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return null;
};

export interface NormalizedUsageEntry {
  model: string;
  totalTokens: number;
  requests: number;
}

export interface UsageTotals {
  requests?: number;
  tokens?: number;
}

export type NormalizedUsage = NormalizedUsageEntry[] & { totals?: UsageTotals };

export const normalizeUsage = (value: unknown): NormalizedUsage => {
  const result = [] as unknown as NormalizedUsage;
  if (detectSignedOut(value)) return result;

  const entries = new Map<string, NormalizedUsageEntry>();
  const totals: UsageTotals = {};

  const assignTotalsFrom = (candidate: Record<string, unknown>) => {
    if ('model' in candidate || 'name' in candidate || 'id' in candidate) return;

    const tokensCandidate =
      numberOrNull(candidate.total_tokens ?? candidate.tokens ?? candidate.totalTokens ?? candidate.total);
    const requestsCandidate =
      numberOrNull(
        candidate.total_requests ??
          candidate.requests ??
          candidate.request_count ??
          candidate.count ??
          candidate.totalRequests
      );
    const monthlyRequests = numberOrNull(candidate.monthly_requests ?? candidate.requests_month ?? candidate.month_requests);
    const monthlyTokens = numberOrNull(candidate.monthly_tokens ?? candidate.tokens_month ?? candidate.month_tokens);

    if (tokensCandidate != null && tokensCandidate >= 0) totals.tokens = tokensCandidate;
    else if (monthlyTokens != null && monthlyTokens >= 0) totals.tokens = monthlyTokens;

    if (requestsCandidate != null && requestsCandidate >= 0) totals.requests = requestsCandidate;
    else if (monthlyRequests != null && monthlyRequests >= 0) totals.requests = monthlyRequests;
  };

  const addEntry = (modelId: unknown, tokens: number, requests: number) => {
    const model = typeof modelId === 'string' && modelId.trim() ? modelId.trim() : 'Unknown';
    const existing = entries.get(model);
    if (existing) {
      existing.totalTokens += tokens;
      existing.requests += requests;
    } else {
      entries.set(model, {
        model,
        totalTokens: tokens,
        requests
      });
    }
  };

  const parseObjectEntry = (record: Record<string, unknown>, fallbackModel: string) => {
    const model = (typeof record.model === 'string' && record.model.trim())
      || (typeof record.name === 'string' && record.name.trim())
      || (typeof record.id === 'string' && record.id.trim())
      || fallbackModel;

    const tokens = numberOrZero(
      record.total_tokens ??
        record.totalTokens ??
        record.tokens ??
        record.total ??
        record.token_usage ??
        record.monthly_tokens ??
        record.daily_tokens
    );
    const requests = numberOrZero(
      record.requests ??
        record.request_count ??
        record.count ??
        record.total_requests ??
        record.invocations ??
        record.calls
    );

    if (tokens > 0 || requests > 0) {
      addEntry(model, tokens, requests);
    }
  };

  const coerceItem = (item: unknown, fallbackModel: string) => {
    if (item == null) return;
    if (Array.isArray(item)) {
      handleArray(item, fallbackModel);
      return;
    }

    if (typeof item === 'number') {
      if (Number.isFinite(item) && item > 0) {
        addEntry(fallbackModel, item, 0);
      }
      return;
    }

    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (!trimmed) return;

      const numeric = Number(trimmed);
      if (Number.isFinite(numeric) && numeric > 0) {
        addEntry(fallbackModel, numeric, 0);
        return;
      }

      addEntry(trimmed, 0, 0);
      return;
    }

    if (typeof item === 'object') {
      const record = item as Record<string, unknown>;
      if (detectSignedOut(record)) return;

      parseObjectEntry(record, fallbackModel);
    }
  };

  const handleArray = (arr: unknown[], fallbackPrefix: string) => {
    arr.forEach((entry, index) => coerceItem(entry, `${fallbackPrefix} ${index + 1}`));
  };

  const handleObject = (obj: Record<string, unknown>, fallbackPrefix: string) => {
    const totalsKeys = ['totals', 'summary', 'overall', 'aggregate'];
    for (const key of totalsKeys) {
      const candidate = obj[key];
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        assignTotalsFrom(candidate as Record<string, unknown>);
      }
    }

    assignTotalsFrom(obj);

    const arrayKeys = [
      'usage',
      'data',
      'daily',
      'monthly',
      'history',
      'entries',
      'models',
      'records',
      'items'
    ];

    for (const key of arrayKeys) {
      const candidate = obj[key];
      if (Array.isArray(candidate)) {
        handleArray(candidate, key.charAt(0).toUpperCase() + key.slice(1));
      }
    }

    const skipKeys = new Set([...totalsKeys, ...arrayKeys, 'meta']);

    for (const [key, entry] of Object.entries(obj)) {
      if (skipKeys.has(key)) continue;
      const fallbackLabel = fallbackPrefix ? `${fallbackPrefix} ${key}`.trim() : key;
      coerceItem(entry, fallbackLabel);
    }
  };

  const handleValue = (input: unknown, fallbackPrefix = 'Entry') => {
    if (Array.isArray(input)) {
      handleArray(input, fallbackPrefix);
      return;
    }

    if (typeof input === 'string') {
      const trimmed = input.trim();
      if (!trimmed) return;
      try {
        const parsed = JSON.parse(trimmed);
        handleValue(parsed, fallbackPrefix);
      } catch {
        // Treat plain string as model identifier
        addEntry(trimmed, 0, 0);
      }
      return;
    }

    if (typeof input === 'object' && input !== null) {
      handleObject(input as Record<string, unknown>, fallbackPrefix);
    }
  };

  handleValue(value);

  const aggregated = Array.from(entries.values()).filter((entry) => entry.totalTokens > 0 || entry.requests > 0);
  const sums = aggregated.reduce(
    (acc, entry) => {
      acc.tokens += entry.totalTokens;
      acc.requests += entry.requests;
      return acc;
    },
    { tokens: 0, requests: 0 }
  );

  if (totals.tokens == null && sums.tokens > 0) totals.tokens = sums.tokens;
  if (totals.requests == null && sums.requests > 0) totals.requests = sums.requests;

  const finalResult = aggregated as NormalizedUsage;
  if (totals.tokens != null || totals.requests != null) {
    finalResult.totals = totals;
  }

  return finalResult;
};

export interface ParsedModel {
  id: string;
  context_length?: number | string;
  quantization?: string;
}

export const parseModels = (value: unknown): ParsedModel[] => {
  if (detectSignedOut(value)) return [];

  const models = new Map<string, ParsedModel>();

  const coerceContext = (input: unknown): number | string | undefined => {
    if (typeof input === 'number' && Number.isFinite(input)) return input;
    if (typeof input === 'string' && input.trim()) {
      const numeric = Number(input);
      return Number.isFinite(numeric) ? numeric : input.trim();
    }
    return undefined;
  };

  const coerceQuantization = (input: unknown): string | undefined => {
    if (typeof input === 'string' && input.trim()) return input.trim();
    return undefined;
  };

  const registerModel = (id: unknown, context: unknown, quantization: unknown) => {
    if (typeof id !== 'string' || !id.trim()) return;
    const key = id.trim();
    const existing = models.get(key) ?? { id: key };

    if (existing.context_length == null) {
      const ctx = coerceContext(context);
      if (ctx != null) existing.context_length = ctx;
    }

    if (!existing.quantization) {
      const quant = coerceQuantization(quantization);
      if (quant) existing.quantization = quant;
    }

    models.set(key, existing);
  };

  const handleEntry = (entry: unknown, fallbackId: string) => {
    if (entry == null) return;

    if (typeof entry === 'string') {
      registerModel(entry, undefined, undefined);
      return;
    }

    if (typeof entry === 'object') {
      const record = entry as Record<string, unknown>;
      const rawId = record.id ?? record.name ?? fallbackId;
      const context =
        record.context_length ??
        record.contextLength ??
        record.context ??
        record.ctx ??
        record.max_context;
      const quantization = record.quantization ?? record.q ?? record.dtype ?? record.format;

      registerModel(rawId, context, quantization);
      return;
    }

    if (typeof entry === 'number' && entry > 0) {
      registerModel(fallbackId, entry, undefined);
    }
  };

  const handleArray = (arr: unknown[], fallbackPrefix: string) => {
    arr.forEach((item, index) => handleEntry(item, `${fallbackPrefix}-${index + 1}`));
  };

  const traverse = (input: unknown, fallbackPrefix = 'model') => {
    if (Array.isArray(input)) {
      handleArray(input, fallbackPrefix);
      return;
    }

    if (typeof input === 'object' && input !== null) {
      const record = input as Record<string, unknown>;

      const arrayCandidates = ['models', 'data', 'items', 'list', 'available', 'results'];
      for (const key of arrayCandidates) {
        const candidate = record[key];
        if (Array.isArray(candidate)) {
          handleArray(candidate, key);
        }
      }

      const skipKeys = new Set([...arrayCandidates, 'totals', 'summary', 'meta']);

      for (const [key, value] of Object.entries(record)) {
        if (skipKeys.has(key)) continue;

        if (Array.isArray(value)) {
          handleArray(value, key);
          continue;
        }

        if (typeof value === 'object' && value !== null) {
          const candidate = value as Record<string, unknown>;
          if ('id' in candidate || 'name' in candidate || 'context_length' in candidate || 'quantization' in candidate) {
            handleEntry(candidate, key);
            continue;
          }
        }

        if (typeof value === 'string') {
          registerModel(value, undefined, undefined);
          continue;
        }

        if (typeof value === 'object' && value !== null) {
          traverse(value, key);
        }
      }
    }
  };

  traverse(value);

  return Array.from(models.values()).sort((a, b) => a.id.localeCompare(b.id));
};

export type PlanId = 'free' | 'hobby' | 'pro';

export const toPlanId = (value: unknown): PlanId => {
  if (typeof value !== 'string') return 'free';
  const normalized = value.trim().toLowerCase();
  if (normalized === 'hobby' || normalized === 'pro') return normalized;
  return 'free';
};

export { resolveUrl };
