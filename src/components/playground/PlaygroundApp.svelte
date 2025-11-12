<svelte:options runes={false} />

<script lang="ts">
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import Showdown from 'showdown';
  import DOMPurify from 'dompurify';
  import { parseSSE } from '$lib/utils/sse';
  import { resolveUrl } from '$lib/utils/api';
  import { Textarea } from '$lib/components/ui/textarea/index.js';
  import * as Select from '$lib/components/ui/select/index.js';
  import { Slider } from '$lib/components/ui/slider/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Card from '$lib/components/ui/card/index.js';
  import * as Resizable from '$lib/components/ui/resizable/index.js';
  import { Skeleton } from '$lib/components/ui/skeleton/index.js';

  interface ModelInfo {
    id: string;
    context_length?: number;
    quantization?: string;
  }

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
  let temperature = 0.7;
  let prompt = '';
  let isLoading = false;
  let responseText = '';
  let reasoningText = '';
  let tokensPerSecond: number | null = null;
  let abortController: AbortController | null = null;

  const defaultModels: ModelInfo[] = [
    { id: 'gpt-4o-mini' },
    { id: 'gpt-4o' },
    { id: 'crofai-turbo' }
  ];

  async function loadModels() {
    try {
      const res = await fetch(resolveUrl('/v2/models'), { credentials: 'include' });
      if (!res.ok) throw new Error('Unable to load models');
      const payload = await res.json();
      const list: ModelInfo[] = payload?.data ?? payload?.models ?? [];
      if (!Array.isArray(list) || list.length === 0) {
        models = defaultModels;
      } else {
        models = list.map((model: any) => ({
          id: model.id ?? model.name ?? 'unknown-model',
          context_length: model.context_length ?? model.contextLength,
          quantization: model.quantization ?? model.q
        }));
      }
    } catch (error) {
      console.warn('Falling back to default models', error);
      models = defaultModels;
    } finally {
      if (!selectedModel && models.length > 0) {
        selectedModel = models[0].id;
      }
    }
  }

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
    isLoading = true;

    try {
      const response = await fetch(resolveUrl('/v2/chat/completions'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          model: selectedModel,
          stream: true,
          temperature,
          messages: [{ role: 'user', content: prompt }]
        }),
        signal: abortController.signal
      });

      if (!response.ok || !response.body) {
        const text = await response.text().catch(() => response.statusText);
        throw new Error(text || 'Request failed');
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
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        toast('Generation cancelled');
      } else {
        toast.error(error instanceof Error ? error.message : 'Failed to generate response');
      }
    } finally {
      isLoading = false;
    }
  }

  function stopGeneration() {
    abortController?.abort();
  }

  function clearPrompt() {
    prompt = '';
    responseText = '';
    reasoningText = '';
    tokensPerSecond = null;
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

<Resizable.PaneGroup direction="horizontal" class="h-full min-h-[65vh] rounded-3xl border border-white/5 bg-white/5/40 p-1">
  <Resizable.Pane defaultSize={45} minSize={30} class="flex flex-col overflow-hidden">
    <Card.Root class="flex h-full flex-col space-y-4 bg-[var(--surface)]/90">
      <Card.Header class="space-y-2">
        <Card.Title class="text-lg text-white">Write a prompt</Card.Title>
        <Card.Description class="text-[var(--text-muted)]">
          Cmd/Ctrl + Enter to send. Temperature controls creativity.
        </Card.Description>
      </Card.Header>
      <Card.Content class="flex flex-col gap-4">
        <form class="flex h-full flex-col gap-4" on:submit|preventDefault={sendPrompt}>
          <div class="flex flex-col gap-2">
            <p class="text-xs uppercase tracking-wide text-[var(--text-muted)]">Model</p>
            <Select.Root type="single" bind:value={selectedModel}>
              <Select.Trigger class="w-full" placeholder="Select a model" />
              <Select.Content class="max-h-64">
                <Select.Group>
                  <Select.Label>Available models</Select.Label>
                  {#if models.length === 0}
                    <div class="p-3 text-sm text-[var(--text-muted)]">Loading models…</div>
                  {:else}
                    {#each models as model (model.id)}
                      <Select.Item value={model.id} label={model.id}>
                        <div class="flex flex-col">
                          <span class="font-medium">{model.id}</span>
                          {#if model.quantization || model.context_length}
                            <span class="text-xs text-[var(--text-muted)]">
                              {model.quantization ?? 'fp16'} • ctx {model.context_length ?? '—'}
                            </span>
                          {/if}
                        </div>
                      </Select.Item>
                    {/each}
                  {/if}
                </Select.Group>
              </Select.Content>
            </Select.Root>
          </div>

          <div class="flex flex-col gap-2">
            <p class="flex items-center justify-between text-xs uppercase tracking-wide text-[var(--text-muted)]">
              <span>Temperature</span>
              <span class="text-[var(--text)]">{temperature.toFixed(1)}</span>
            </p>
            <Slider min={0} max={1} step={0.1} bind:value={temperature} type="single" />
          </div>

          <div class="flex-1">
            <Textarea
              class="h-full min-h-[220px] resize-none bg-black/40"
              placeholder="Describe your task or paste a prompt to test."
              bind:value={prompt}
            />
          </div>

          <div class="flex flex-wrap justify-between gap-2">
            <div class="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <span class="rounded-full border border-white/10 px-2 py-1">Cmd/Ctrl + Enter</span>
              {#if tokensPerSecond}
                <span class="rounded-full border border-white/10 px-2 py-1">{tokensPerSecond.toFixed(1)} t/s</span>
              {/if}
            </div>
            <div class="flex gap-2">
              {#if isLoading}
                <Button variant="outline" size="sm" type="button" on:click={stopGeneration}>
                  Stop
                </Button>
              {/if}
              <Button variant="ghost" size="sm" type="button" on:click={clearPrompt}>
                Clear
              </Button>
              <Button size="sm" type="submit" disabled={isLoading}>
                {isLoading ? 'Generating…' : 'Send prompt'}
              </Button>
            </div>
          </div>
        </form>
      </Card.Content>
    </Card.Root>
  </Resizable.Pane>

  <Resizable.Handle withHandle class="mx-1" />

  <Resizable.Pane defaultSize={55} minSize={35} class="flex flex-col overflow-hidden">
    <Card.Root class="flex h-full flex-col bg-[var(--surface)]/90">
      <Card.Header>
        <Card.Title class="text-lg text-white">Response</Card.Title>
        <Card.Description class="text-[var(--text-muted)]">
          Streams render as they are received. Markdown is formatted automatically.
        </Card.Description>
      </Card.Header>
      <Card.Content class="relative h-full overflow-y-auto rounded-md border border-white/5 bg-black/40 p-4">
        {#if reasoningText}
          <details class="mb-4 rounded-md border border-white/10 bg-white/5 p-3 text-sm text-[var(--text-muted)]" open>
            <summary class="cursor-pointer text-xs font-semibold uppercase tracking-wide text-white">Reasoning trace</summary>
            <pre class="mt-2 whitespace-pre-wrap text-xs">{reasoningText}</pre>
          </details>
        {/if}

        {#if responseText}
          <article
            class="flex flex-col gap-3 text-sm leading-relaxed text-white"
            class:opacity-60={isLoading}
            on:copy={() => toast.success('Copied from response')}
            {@attach renderMarkdown(responseText)}
          ></article>
        {:else if isLoading}
          <div class="flex flex-col gap-3">
            <Skeleton class="h-5 w-1/3" />
            <Skeleton class="h-4 w-full" />
            <Skeleton class="h-4 w-2/3" />
            <Skeleton class="h-4 w-1/2" />
          </div>
        {:else}
          <p class="text-sm text-[var(--text-muted)]">
            Responses will appear here. Try a creative prompt or benchmark output speed.
          </p>
        {/if}
      </Card.Content>
    </Card.Root>
  </Resizable.Pane>
</Resizable.PaneGroup>

<style>
  article :global(code) {
    background: rgba(255, 255, 255, 0.08);
    border-radius: 0.5rem;
    padding: 0.2rem 0.4rem;
    font-family: 'JetBrains Mono', 'Fira Code', monospace;
    font-size: 0.85rem;
  }

  article :global(pre) {
    background: rgba(0, 0, 0, 0.65);
    border-radius: 0.75rem;
    padding: 1rem;
    overflow-x: auto;
  }

  article :global(ul),
  article :global(ol) {
    padding-left: 1.2rem;
  }
</style>
