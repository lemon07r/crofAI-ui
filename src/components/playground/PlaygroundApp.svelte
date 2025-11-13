<svelte:options runes={false} />

<script lang="ts">
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import Showdown from 'showdown';
  import DOMPurify from 'dompurify';
  import { parseSSE } from '$lib/utils/sse';
  import { resolveUrl } from '$lib/utils/api';
  import { request, parseModels, detectSignedOut } from '$lib/utils/backend';
  import { Textarea } from '$lib/components/ui/textarea/index.js';
  import * as Select from '$lib/components/ui/select/index.js';
  import { Slider } from '$lib/components/ui/slider/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Card from '$lib/components/ui/card/index.js';
  import { Skeleton } from '$lib/components/ui/skeleton/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as Tabs from '$lib/components/ui/tabs/index.js';
  import * as Sheet from '$lib/components/ui/sheet/index.js';
  import { Separator } from '$lib/components/ui/separator/index.js';
  import Send from '@lucide/svelte/icons/send';
  import Square from '@lucide/svelte/icons/square';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import HistoryIcon from '@lucide/svelte/icons/history';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Copy from '@lucide/svelte/icons/copy';

  interface ModelInfo {
    id: string;
    context_length?: number | string;
    quantization?: string;
  }

  interface HistoryEntry {
    id: string;
    createdAt: number;
    model: string;
    prompt: string;
    systemPrompt: string;
    response: string;
    temperature: number;
    topP: number;
    maxTokens: number | null;
  }

  const DEFAULT_TEMPERATURE = 0.7;
  const DEFAULT_TOP_P = 0.9;
  const DEFAULT_MAX_TOKENS = '1024';
  const HISTORY_KEY = 'crofai-playground-history';

  const converter = new Showdown.Converter({
    simplifiedAutoLink: true,
    tables: true,
    strikethrough: true,
    tasklists: true,
    smartIndentationFix: true,
    literalMidWordUnderscores: true,
    sanitize: true
  });

  let models: ModelInfo[] = [];
  let selectedModel = '';
  let temperature = DEFAULT_TEMPERATURE;
  let topP = DEFAULT_TOP_P;
  let maxTokensInput = DEFAULT_MAX_TOKENS;
  let prompt = '';
  let systemPrompt = '';
  let activeTab: 'prompt' | 'instructions' = 'prompt';
  let isLoading = false;
  let responseText = '';
  let reasoningText = '';
  let tokensPerSecond: number | null = null;
  let abortController: AbortController | null = null;
  let history: HistoryEntry[] = [];
  let isHistoryOpen = false;
  let modelsError: string | null = null;
  let responseError: string | null = null;
  type PlaygroundMode = 'complete' | 'insert' | 'edit';
  let mode: PlaygroundMode = 'complete';

  const modeButtonClasses = (value: PlaygroundMode, disabled = false) => {
    const base =
      value === mode
        ? 'border-white/40 bg-white/10 text-white shadow-[0_0_20px_rgba(148,163,184,0.35)]'
        : 'border-white/10 text-[var(--text-muted)] hover:border-white/25 hover:text-white';
    const disabledStyles = disabled
      ? 'cursor-not-allowed opacity-50 hover:border-white/10 hover:text-[var(--text-muted)]'
      : '';
    return `h-10 rounded-full border text-sm font-medium transition ${base} ${disabledStyles}`;
  };

  const parseMaxTokens = () => {
    const parsed = parseInt(maxTokensInput, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };

  const formatTimestamp = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  };

  const truncate = (value: string, length = 220) => {
    if (!value) return '';
    return value.length > length ? `${value.slice(0, length)}…` : value;
  };

  const persistHistory = () => {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch (error) {
      console.warn('Failed to persist history', error);
    }
  };

  const pushHistoryEntry = (entry: HistoryEntry) => {
    history = [entry, ...history].slice(0, 12);
    persistHistory();
  };

  const loadHistory = () => {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        history = parsed
          .map((item) => ({
            id: typeof item.id === 'string' ? item.id : crypto.randomUUID(),
            createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
            model: typeof item.model === 'string' ? item.model : '',
            prompt: typeof item.prompt === 'string' ? item.prompt : '',
            systemPrompt: typeof item.systemPrompt === 'string' ? item.systemPrompt : '',
            response: typeof item.response === 'string' ? item.response : '',
            temperature: Number.isFinite(item.temperature) ? item.temperature : DEFAULT_TEMPERATURE,
            topP: Number.isFinite(item.topP) ? item.topP : DEFAULT_TOP_P,
            maxTokens: Number.isFinite(item.maxTokens) ? item.maxTokens : null
          }))
          .filter((entry) => entry.prompt);
      }
    } catch (error) {
      console.warn('Failed to restore history', error);
    }
  };

  const clearHistoryRecords = () => {
    history = [];
    persistHistory();
    toast('History cleared.');
  };

  const loadHistoryEntry = (entry: HistoryEntry) => {
    prompt = entry.prompt;
    systemPrompt = entry.systemPrompt;
    selectedModel = entry.model || selectedModel;
    temperature = entry.temperature;
    topP = entry.topP;
    maxTokensInput = entry.maxTokens ? String(entry.maxTokens) : '';
    responseText = entry.response;
    reasoningText = '';
    tokensPerSecond = null;
    isHistoryOpen = false;
  };

  async function loadModels() {
    modelsError = null;
    try {
      const result = await request('/v2/models');
      if (!result.ok) {
        throw new Error(result.text || 'Unable to load models');
      }

      const payload = result.json ?? result.text;

      if (detectSignedOut(payload, { status: result.status })) {
        models = [];
        modelsError = 'Sign in to view available models.';
        selectedModel = '';
        return;
      }

      const parsed = parseModels(payload);

      const rawRecords: Record<string, Record<string, unknown>> = {};

      const registerRaw = (id: unknown, source: unknown) => {
        if (typeof id !== 'string' || !id.trim()) return;
        if (!source || typeof source !== 'object') return;
        if (!(id.trim() in rawRecords)) {
          rawRecords[id.trim()] = source as Record<string, unknown>;
        }
      };

      const traverse = (input: unknown) => {
        if (Array.isArray(input)) {
          for (const item of input) {
            if (item && typeof item === 'object') {
              const record = item as Record<string, unknown>;
              registerRaw(record.id ?? record.name, record);
              traverse(record);
            }
          }
          return;
        }

        if (input && typeof input === 'object') {
          const obj = input as Record<string, unknown>;
          registerRaw(obj.id ?? obj.name, obj);

          for (const [key, value] of Object.entries(obj)) {
            if (key === 'totals' || key === 'summary' || key === 'meta') continue;
            if (Array.isArray(value) || (value && typeof value === 'object')) {
              traverse(value);
            }
          }
        }
      };

      traverse(payload);

      const normalizeContext = (ctx: unknown): number | string | undefined => {
        if (ctx == null) return undefined;
        if (typeof ctx === 'number' && Number.isFinite(ctx)) return ctx;
        if (typeof ctx === 'string' && ctx.trim()) {
          const numeric = Number(ctx);
          return Number.isFinite(numeric) ? numeric : ctx.trim();
        }
        return undefined;
      };

      const enriched = parsed.map((model) => {
        const raw = rawRecords[model.id] ?? {};
        const ctxSource =
          normalizeContext(
            model.context_length ?? raw.context_length ?? raw.context ?? raw.ctx ?? raw.contextLength
          );

        const quantization =
          model.quantization ??
          (typeof raw.quantization === 'string' && raw.quantization.trim() ? raw.quantization.trim() : undefined);

        return {
          id: model.id,
          context_length: ctxSource,
          quantization
        } satisfies ModelInfo;
      });

      models = enriched;

      if (!enriched.length) {
        modelsError = 'No models available for your workspace yet.';
        selectedModel = '';
        return;
      }

      if (!selectedModel || !enriched.some((model) => model.id === selectedModel)) {
        selectedModel = enriched[0].id;
      }
    } catch (error) {
      console.warn('Failed to load models', error);
      models = [];
      modelsError = 'Unable to load models. Please refresh or try again later.';
      selectedModel = '';
    } finally {
      if (!selectedModel && models.length > 0) {
        selectedModel = models[0].id;
      }
    }
  }

  const extractTextFromPayload = (payload: any) => {
    const choices = Array.isArray(payload?.choices) ? payload.choices : [];
    const primary = choices[0];

    if (primary?.message) {
      const message = primary.message;
      if (typeof message.content === 'string') return message.content;
      if (Array.isArray(message.content)) {
        return message.content
          .map((part) => {
            if (typeof part === 'string') return part;
            if (typeof part?.text === 'string') return part.text;
            return '';
          })
          .filter(Boolean)
          .join('\n\n');
      }
    }

    if (typeof primary?.text === 'string') {
      return primary.text;
    }

    if (typeof payload?.response === 'string') {
      return payload.response;
    }

    if (typeof payload?.output === 'string') {
      return payload.output;
    }

    return null;
  };

  const extractReasoningFromPayload = (payload: any) => {
    const choices = Array.isArray(payload?.choices) ? payload.choices : [];
    const primary = choices[0];
    const reasoning = primary?.message?.reasoning ?? payload?.reasoning;

    if (typeof reasoning === 'string') return reasoning;
    if (Array.isArray(reasoning)) {
      return reasoning.map((item) => (typeof item === 'string' ? item : item?.text ?? '')).join('\n');
    }

    return null;
  };

  const tokensPerSecondFromPayload = (payload: any) => {
    const usage = payload?.usage ?? payload?.metrics;
    const raw = usage?.tokens_per_second ?? usage?.speed ?? usage?.tokensPerSecond;
    const numeric = Number(raw);
    return Number.isFinite(numeric) ? numeric : null;
  };

  async function sendPrompt() {
    if (!prompt.trim()) {
      toast('Add a prompt to generate a response.');
      return;
    }
    if (!selectedModel) {
      toast('Select a model to continue.');
      return;
    }

    abortController?.abort();
    abortController = new AbortController();
    responseText = '';
    reasoningText = '';
    tokensPerSecond = null;
    responseError = null;
    isLoading = true;

    const messages = [] as Array<{ role: string; content: string }>;
    if (systemPrompt.trim()) {
      messages.push({ role: 'system', content: systemPrompt.trim() });
    }
    messages.push({ role: 'user', content: prompt });

    const payload: Record<string, unknown> = {
      model: selectedModel,
      stream: true,
      temperature,
      top_p: topP,
      messages
    };

    const maxTokens = parseMaxTokens();
    if (maxTokens) {
      payload.max_tokens = maxTokens;
    }

    let aborted = false;

    try {
      const response = await fetch(resolveUrl('/v2/chat/completions'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
        signal: abortController.signal
      });

      if (!response.ok) {
        const text = await response.text().catch(() => response.statusText);
        throw new Error(text || 'Request failed');
      }

      const contentType = response.headers.get('content-type') ?? '';

      if (contentType.includes('text/event-stream')) {
        if (!response.body) {
          throw new Error('Streaming is not supported in this environment.');
        }

        for await (const chunk of parseSSE(response)) {
          if (chunk.type === 'content' && chunk.data) {
            responseText += chunk.data;
          }
          if (chunk.type === 'reasoning' && chunk.data) {
            reasoningText += chunk.data;
          }
          if (chunk.type === 'speed' && chunk.tokensPerSecond) {
            tokensPerSecond = chunk.tokensPerSecond;
          }
          if (chunk.type === 'error' && chunk.error) {
            throw new Error(chunk.error);
          }
        }
      } else if (contentType.includes('application/json')) {
        const payloadJson = await response.json();
        const apiError = payloadJson?.error;
        if (apiError) {
          throw new Error(apiError.message ?? 'Model returned an error');
        }
        const text = extractTextFromPayload(payloadJson);
        const reasoning = extractReasoningFromPayload(payloadJson);
        const speed = tokensPerSecondFromPayload(payloadJson);

        if (text) {
          responseText = text;
        }
        if (reasoning) {
          reasoningText = reasoning;
        }
        if (speed != null) {
          tokensPerSecond = speed;
        }

        if (!text) {
          responseError = 'The model response did not include any text output.';
        }
      } else {
        const text = await response.text();
        responseText = text;
        if (!text.trim()) {
          responseError = 'The model returned an empty response.';
        }
      }

      if (responseText.trim()) {
        pushHistoryEntry({
          id: crypto.randomUUID(),
          createdAt: Date.now(),
          model: selectedModel,
          prompt,
          systemPrompt,
          response: responseText,
          temperature,
          topP,
          maxTokens
        });
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        aborted = true;
        toast('Generation cancelled');
      } else {
        const message = error instanceof Error ? error.message : 'Failed to generate response';
        responseError = message;
        toast.error(message);
      }
    } finally {
      isLoading = false;
      if (aborted) {
        tokensPerSecond = null;
      }
    }
  }

  function stopGeneration() {
    abortController?.abort();
  }

  function resetPlayground() {
    abortController?.abort();
    abortController = null;
    prompt = '';
    systemPrompt = '';
    responseText = '';
    reasoningText = '';
    tokensPerSecond = null;
    responseError = null;
    temperature = DEFAULT_TEMPERATURE;
    topP = DEFAULT_TOP_P;
    maxTokensInput = DEFAULT_MAX_TOKENS;
  }

  async function copyResponse() {
    if (!responseText.trim()) return;
    try {
      await navigator.clipboard.writeText(responseText);
      toast.success('Response copied');
    } catch (error) {
      console.warn('Copy failed', error);
      toast('Copy failed. Select text manually.');
    }
  }

  function renderMarkdown(markdown: string) {
    return (node: HTMLElement) => {
      const content = markdown ?? '';
      node.innerHTML = content
        ? DOMPurify.sanitize(converter.makeHtml(content))
        : '';

      return () => {
        node.innerHTML = '';
      };
    };
  }

  onMount(() => {
    loadModels();
    loadHistory();

    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        sendPrompt();
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

</script>

<section class="playground-shell relative mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 lg:px-6">
  <div aria-hidden="true" class="pointer-events-none absolute inset-0 overflow-hidden">
    <div class="absolute -top-32 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.35),transparent_70%)] blur-3xl"></div>
    <div class="absolute bottom-0 right-0 h-[360px] w-[360px] translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_center,rgba(94,234,212,0.28),transparent_70%)] blur-3xl"></div>
  </div>

  <div class="relative flex flex-col gap-8">
  <div class="space-y-4">
    <span class="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-white/60">
      <Sparkles class="h-3.5 w-3.5" /> Playground
    </span>
    <div class="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div class="space-y-2">
        <h1 class="text-3xl font-semibold text-white sm:text-4xl">Prompt playground</h1>
        <p class="max-w-2xl text-sm text-[var(--text-muted)]">
          Prototype instructions, tweak sampling parameters, and stream completions in real time without leaving your browser.
        </p>
      </div>
    </div>
  </div>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,360px)]">
    <Card.Root class="rounded-3xl border border-white/10 bg-[var(--surface)]/95 shadow-[0_25px_80px_rgba(15,23,42,0.35)] backdrop-blur-sm">
      <Card.Header class="border-b border-white/10 px-6 py-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Card.Title class="text-lg text-white">Compose prompt</Card.Title>
            <Card.Description class="text-sm text-[var(--text-muted)]">
              Switch between user prompt and system guidance.
            </Card.Description>
          </div>
          <div class="flex flex-wrap items-center gap-2">
          {#if isLoading}
            <Button variant="outline" size="sm" onclick={stopGeneration}>
                <Square class="h-4 w-4" />
                Stop
              </Button>
            {/if}
          <Button variant="ghost" size="sm" onclick={resetPlayground}>
              <RotateCcw class="h-4 w-4" />
              Reset
            </Button>
            <Sheet.Root bind:open={isHistoryOpen}>
              <Sheet.Trigger asChild>
                <Button variant="outline" size="sm" type="button">
                  <HistoryIcon class="h-4 w-4" />
                  History
                </Button>
              </Sheet.Trigger>
              <Sheet.Content side="right" class="gap-6 border-l border-white/10 bg-[var(--surface)]/95 p-6 text-white sm:max-w-lg">
                <Sheet.Header class="space-y-2 p-0">
                  <Sheet.Title class="text-xl font-semibold">Recent runs</Sheet.Title>
                  <Sheet.Description class="text-sm text-[var(--text-muted)]">Revisit up to twelve of your latest generations.</Sheet.Description>
                </Sheet.Header>
                <div class="flex max-h-[60vh] flex-col gap-4 overflow-y-auto pr-1">
                  {#if history.length === 0}
                    <p class="text-sm text-[var(--text-muted)]">No runs yet. Generate a response to populate history.</p>
                  {:else}
                    {#each history as entry (entry.id)}
                      <div class="rounded-xl border border-white/10 bg-black/30 p-4">
                        <div class="flex items-start justify-between gap-3">
                          <div>
                            <p class="text-sm font-semibold text-white">{entry.model}</p>
                            <p class="text-xs text-[var(--text-muted)]">{formatTimestamp(entry.createdAt)}</p>
                          </div>
                        <Button variant="ghost" size="sm" onclick={() => loadHistoryEntry(entry)}>
                            Load
                          </Button>
                        </div>
                        <div class="mt-3 space-y-2 text-xs text-[var(--text-muted)]">
                          <div class="rounded-lg bg-white/5 p-3">
                            <p class="font-medium text-white/70">Prompt</p>
                            <p class="mt-1 whitespace-pre-wrap">{truncate(entry.prompt)}</p>
                          </div>
                          {#if entry.systemPrompt}
                            <div class="rounded-lg bg-white/5 p-3">
                              <p class="font-medium text-white/70">Instructions</p>
                              <p class="mt-1 whitespace-pre-wrap">{truncate(entry.systemPrompt, 180)}</p>
                            </div>
                          {/if}
                          {#if entry.response}
                            <div class="rounded-lg bg-white/5 p-3">
                              <p class="font-medium text-white/70">Response</p>
                              <p class="mt-1 line-clamp-4 whitespace-pre-wrap">{truncate(entry.response, 320)}</p>
                            </div>
                          {/if}
                        </div>
                      </div>
                    {/each}
                  {/if}
                </div>
                <Sheet.Footer class="flex flex-row items-center justify-between p-0 pt-2">
                  <p class="text-xs text-[var(--text-muted)]">Stored locally in your browser.</p>
                <Button variant="ghost" size="sm" onclick={clearHistoryRecords} disabled={history.length === 0}>
                    Clear history
                  </Button>
                </Sheet.Footer>
              </Sheet.Content>
            </Sheet.Root>
          </div>
        </div>
      </Card.Header>
      <Card.Content class="space-y-6 px-6 py-5">
        <Tabs.Root bind:value={activeTab} class="flex flex-col gap-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <Tabs.List class="grid grid-cols-2 gap-2 rounded-full border border-white/10 bg-black/30 p-1">
              <Tabs.Trigger value="prompt">Prompt</Tabs.Trigger>
              <Tabs.Trigger value="instructions">Instructions</Tabs.Trigger>
            </Tabs.List>
            <span class="rounded-full border border-white/10 px-3 py-1 text-xs text-[var(--text-muted)]">Cmd/Ctrl + Enter</span>
          </div>
          <Tabs.Content value="prompt" class="flex-1">
            <Textarea
              class="mt-3 h-full min-h-[260px] resize-none rounded-2xl border border-white/20 bg-white/95 p-4 text-sm text-[var(--text)] shadow-inner dark:border-white/10 dark:bg-black/35"
              placeholder="Describe your task or paste the prompt you want to evaluate."
              bind:value={prompt}
            />
          </Tabs.Content>
          <Tabs.Content value="instructions" class="flex-1">
            <Textarea
              class="mt-3 h-full min-h-[220px] resize-none rounded-2xl border border-white/20 bg-white/95 p-4 text-sm text-[var(--text)] shadow-inner dark:border-white/10 dark:bg-black/35"
              placeholder="Optional system instructions. Explain tone, constraints, or role guidance."
              bind:value={systemPrompt}
            />
          </Tabs.Content>
        </Tabs.Root>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-xs text-[var(--text-muted)]">
            Streaming output appears in the panel below. History stores the twelve most recent runs locally.
          </p>
          <Button size="sm" onclick={sendPrompt} disabled={isLoading || !selectedModel}>
            <Send class="h-4 w-4" />
            {isLoading ? 'Streaming' : 'Generate'}
          </Button>
        </div>
      </Card.Content>
    </Card.Root>

    <Card.Root class="rounded-3xl border border-white/10 bg-[var(--surface)]/95 shadow-[0_25px_80px_rgba(15,23,42,0.35)] backdrop-blur-sm">
      <Card.Header class="border-b border-white/10 px-6 py-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Card.Title class="text-lg text-white">Parameters</Card.Title>
            <Card.Description class="text-sm text-[var(--text-muted)]">
              Adjust model selection and sampling controls.
            </Card.Description>
          </div>
          <span class="rounded-full border border-white/10 px-3 py-1 text-xs text-[var(--text-muted)]">
            {models.length ? `${models.length} models` : 'Loading models…'}
          </span>
        </div>
      </Card.Header>
      <Card.Content class="space-y-6 px-6 py-5">
        <div class="space-y-2">
          <Label class="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">Mode</Label>
          <div class="grid grid-cols-3 gap-2">
            <button type="button" class={modeButtonClasses('complete')} onclick={() => (mode = 'complete')}>
              Complete
            </button>
            <button type="button" class={modeButtonClasses('insert', true)} disabled aria-disabled="true">
              Insert
            </button>
            <button type="button" class={modeButtonClasses('edit', true)} disabled aria-disabled="true">
              Edit
            </button>
          </div>
          <p class="text-xs text-[var(--text-muted)]">Insert and edit interfaces are in development.</p>
        </div>

        <div class="space-y-2">
          <Label class="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">Model</Label>
          <Select.Root type="single" bind:value={selectedModel}>
            <Select.Trigger class="h-11 w-full" placeholder="Select a model" disabled={models.length === 0} />
            <Select.Content class="max-h-72">
              <Select.Group>
                <Select.Label>Available models</Select.Label>
                {#if models.length === 0}
                  <div class="p-3 text-sm text-[var(--text-muted)]">
                    {modelsError ?? 'Loading models…'}
                  </div>
                {:else}
                  {#each models as model (model.id)}
                    <Select.Item value={model.id} label={model.id}>
                      <div class="flex flex-col">
                        <span class="font-medium">{model.id}</span>
                        {#if model.quantization || model.context_length}
                          <span class="text-xs text-[var(--text-muted)]">
                            {#if model.quantization}
                              {model.quantization}
                              {#if model.context_length}
                                <span aria-hidden="true" class="px-1">•</span>
                              {/if}
                            {/if}
                            {#if model.context_length}
                              ctx {typeof model.context_length === 'number'
                                ? model.context_length.toLocaleString()
                                : model.context_length}
                            {/if}
                          </span>
                        {/if}
                      </div>
                    </Select.Item>
                  {/each}
                {/if}
              </Select.Group>
            </Select.Content>
          </Select.Root>
          {#if modelsError}
            <p class="text-xs text-rose-200">{modelsError}</p>
          {/if}
        </div>

        <div class="space-y-2">
          <Label class="flex items-center justify-between text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">
            <span>Temperature</span>
            <span class="text-[var(--text)]">{temperature.toFixed(2)}</span>
          </Label>
          <Slider min={0} max={1.5} step={0.05} bind:value={temperature} type="single" />
        </div>

        <div class="space-y-2">
          <Label class="flex items-center justify-between text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">
            <span>Top P</span>
            <span class="text-[var(--text)]">{topP.toFixed(2)}</span>
          </Label>
          <Slider min={0} max={1} step={0.05} bind:value={topP} type="single" />
        </div>

        <div class="space-y-2">
          <Label for="maxTokens" class="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">Max tokens</Label>
          <Input
            id="maxTokens"
            class="h-11 bg-black/40 text-sm"
            type="number"
            min="0"
            max="32768"
            step="64"
            value={maxTokensInput}
            oninput={(event) => (maxTokensInput = (event.currentTarget as HTMLInputElement).value)}
            placeholder="Auto"
          />
          <p class="text-xs text-[var(--text-muted)]">
            Leave blank to let the model decide. Values above the context window will be clamped.
          </p>
        </div>

        <Separator class="bg-white/10" />

        <div class="rounded-2xl border border-white/10 bg-black/30 p-4 text-xs text-[var(--text-muted)]">
          <p class="font-medium text-white/80">Session tips</p>
          <p class="mt-2 flex items-center gap-2 text-sm text-white/80">
            <HistoryIcon class="h-4 w-4 text-white/60" />
            {history.length
              ? `${history.length} recent ${history.length === 1 ? 'run' : 'runs'} stored locally`
              : 'History updates after your first successful run'}
          </p>
          <p class="mt-2">
            Keep this tab open to stream responses in real time. Your settings persist while this page remains open.
          </p>
        </div>
      </Card.Content>
    </Card.Root>
  </div>

  <Card.Root class="rounded-3xl border border-white/10 bg-[var(--surface)]/95 shadow-[0_25px_80px_rgba(15,23,42,0.35)] backdrop-blur-sm">
    <Card.Header class="border-b border-white/10 px-6 py-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Card.Title class="text-lg text-white">Response</Card.Title>
          <Card.Description class="text-sm text-[var(--text-muted)]">Markdown is sanitized and formatted as it streams.</Card.Description>
        </div>
        <div class="flex items-center gap-2">
          {#if tokensPerSecond}
            <span class="rounded-full border border-white/10 px-3 py-1 text-xs text-[var(--text-muted)]">{tokensPerSecond.toFixed(1)} tokens/s</span>
          {/if}
          <Button variant="outline" size="icon" class="h-9 w-9" onclick={copyResponse} disabled={!responseText.trim()}>
            <Copy class="h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card.Header>
    <Card.Content class="relative px-6 py-6">
      {#if responseError}
        <div class="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/15 px-4 py-3 text-sm text-rose-100">
          {responseError}
        </div>
      {/if}
      <div class="h-full min-h-[320px] overflow-y-auto rounded-2xl border border-white/20 bg-white/95 p-5 text-[var(--text)] shadow-inner dark:border-white/10 dark:bg-black/40">
        {#if reasoningText}
          <details class="mb-4 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-[var(--text-muted)]" open>
            <summary class="cursor-pointer text-xs font-semibold uppercase tracking-[0.28em] text-white">Reasoning trace</summary>
            <pre class="mt-3 whitespace-pre-wrap text-xs">{reasoningText}</pre>
          </details>
        {/if}
        {#if responseText}
          <article
            class="flex flex-col gap-3 text-sm leading-relaxed text-white"
            class:opacity-60={isLoading}
            oncopy={() => toast.success('Copied from response')}
            {@attach renderMarkdown(responseText)}
          ></article>
        {:else if isLoading}
          <div class="flex flex-col gap-3">
            <Skeleton class="h-5 w-2/5" />
            <Skeleton class="h-4 w-full" />
            <Skeleton class="h-4 w-3/4" />
            <Skeleton class="h-4 w-2/3" />
            <Skeleton class="h-4 w-1/2" />
          </div>
        {:else}
          <div class="flex h-full flex-col items-center justify-center gap-3 text-center text-sm text-[var(--text-muted)]">
            <p>Run a prompt to see streamed output, or load a previous run from history.</p>
          </div>
        {/if}
      </div>
    </Card.Content>
  </Card.Root>
</div>
</section>

<style>
  .playground-shell {
    position: relative;
  }

  article :global(code) {
    background: rgba(255, 255, 255, 0.08);
    border-radius: 0.5rem;
    padding: 0.25rem 0.45rem;
    font-family: 'JetBrains Mono', 'Fira Code', monospace;
    font-size: 0.85rem;
  }

  article :global(pre) {
    background: rgba(0, 0, 0, 0.65);
    border-radius: 0.75rem;
    padding: 1.1rem;
    overflow-x: auto;
  }

  article :global(ul),
  article :global(ol) {
    padding-left: 1.2rem;
  }
</style>
