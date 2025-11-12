<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import AppShell from '../AppShell.svelte';
  import * as Card from '$lib/components/ui/card/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Skeleton } from '$lib/components/ui/skeleton/index.js';
  import { toast } from 'svelte-sonner';
  import type { Chart } from 'chart.js/auto';
  import { resolveUrl } from '$lib/utils/api';

  type ChartModule = typeof import('chart.js/auto');

  interface NormalizedUsage {
    model: string;
    totalTokens: number;
    requests: number;
  }

  interface RequestResult {
    ok: boolean;
    status: number;
    json: unknown;
    text: string;
  }

  let stats = $state({
    totalRequests: '—',
    credits: '—',
    usableRequests: '—'
  });

  let loggedIn = $state(false);
  let usageData = $state<NormalizedUsage[]>([]);
  let loadingUsage = $state(true);
  let sessionMessage = $state<string | null>(null);
  let tokenValue = $state<string | null>(null);
  let generatingToken = $state(false);
  let chartCanvas = $state<HTMLCanvasElement | null>(null);
  let chartModule: ChartModule | null = null;
  let chart: Chart | null = null;
  let creditsInterval: ReturnType<typeof setInterval> | null = null;
  let usageInterval: ReturnType<typeof setInterval> | null = null;

  const canvasAttachment = (node: HTMLCanvasElement) => {
    chartCanvas = node;
    updateChart();
    return () => {
      chart?.destroy();
      chart = null;
      chartCanvas = null;
    };
  };

  const request = async (path: string): Promise<RequestResult> => {
    try {
      const response = await fetch(resolveUrl(path), { credentials: 'include' });
      const contentType = response.headers.get('content-type') ?? '';
      const text = await response.text();
      let json: unknown = null;

      if (contentType.includes('application/json')) {
        try {
          json = JSON.parse(text);
        } catch (error) {
          console.warn(`Failed to parse JSON from ${path}`, error);
        }
      }

      return {
        ok: response.ok,
        status: response.status,
        json,
        text
      };
    } catch (error) {
      console.warn(`Network request failed for ${path}`, error);
      return {
        ok: false,
        status: 0,
        json: null,
        text: ''
      };
    }
  };

  const detectSignedOut = (value: unknown) => {
    if (value == null) return true;
    if (typeof value === 'string') {
      const snippet = value.trim().toLowerCase();
      if (!snippet) return true;
      return snippet === 'no' || snippet.includes('sign in') || snippet.includes('signin');
    }
    if (typeof value === 'object') {
      const payload = value as Record<string, unknown>;
      const message = payload.message ?? payload.error;
      return typeof message === 'string' && message.toLowerCase().includes('sign');
    }
    return false;
  };

  const parseCreditsResponse = (payload: unknown) => {
    if (payload == null || detectSignedOut(payload)) {
      return { loggedIn: false, display: '—' };
    }

    if (typeof payload === 'number' && Number.isFinite(payload)) {
      return { loggedIn: true, display: `$${payload.toFixed(2)}` };
    }

    if (typeof payload === 'string') {
      const trimmed = payload.trim();
      const numeric = Number(trimmed.replace(/[^\d.-]/g, ''));
      if (Number.isFinite(numeric)) {
        const formatted = trimmed.startsWith('$') ? trimmed : `$${numeric.toFixed(2)}`;
        return { loggedIn: true, display: formatted };
      }
      return { loggedIn: true, display: trimmed || '—' };
    }

    if (typeof payload === 'object') {
      const objectPayload = payload as Record<string, unknown>;
      const candidate =
        objectPayload.credits ??
        objectPayload.available ??
        objectPayload.balance ??
        objectPayload.credit_balance ??
        objectPayload.data ??
        null;

      if (candidate != null) {
        if (typeof candidate === 'number' && Number.isFinite(candidate)) {
          return { loggedIn: true, display: `$${candidate.toFixed(2)}` };
        }
        if (typeof candidate === 'string') {
          const numeric = Number(candidate.replace(/[^\d.-]/g, ''));
          if (Number.isFinite(numeric)) {
            return { loggedIn: true, display: `$${numeric.toFixed(2)}` };
          }
          return { loggedIn: true, display: candidate };
        }
      }
    }

    return { loggedIn: true, display: '—' };
  };

  const numberOrZero = (value: unknown) => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string') {
      const numeric = Number(value);
      if (Number.isFinite(numeric)) return numeric;
    }
    return 0;
  };

  const normalizeUsage = (payload: unknown): NormalizedUsage[] => {
    if (payload == null || detectSignedOut(payload)) return [];

    if (Array.isArray(payload)) {
      return payload
        .map((entry, index) => {
          if (!entry || typeof entry !== 'object') {
            return {
              model: `Entry ${index + 1}`,
              totalTokens: numberOrZero(entry),
              requests: 0
            };
          }
          const record = entry as Record<string, unknown>;
          return {
            model:
              (record.model as string) ??
              (record.name as string) ??
              (record.id as string) ??
              `Entry ${index + 1}`,
            totalTokens: numberOrZero(
              record.total_tokens ??
                record.totalTokens ??
                record.tokens ??
                record.total ??
                record.token_usage
            ),
            requests: numberOrZero(record.requests ?? record.request_count ?? record.count)
          };
        })
        .filter((entry) => entry.totalTokens > 0 || entry.requests > 0);
    }

    if (typeof payload === 'object') {
      const record = payload as Record<string, unknown>;

      if (Array.isArray(record.usage)) {
        return normalizeUsage(record.usage);
      }

      if (Array.isArray(record.data)) {
        return normalizeUsage(record.data);
      }

      return Object.entries(record)
        .map(([key, value]) => {
          if (value && typeof value === 'object') {
            const usage = value as Record<string, unknown>;
            return {
              model: (usage.model as string) ?? (usage.name as string) ?? key,
              totalTokens: numberOrZero(
                usage.total_tokens ?? usage.totalTokens ?? usage.tokens ?? usage.total ?? usage.token_usage
              ),
              requests: numberOrZero(usage.requests ?? usage.request_count ?? usage.count)
            };
          }

          return {
            model: key,
            totalTokens: numberOrZero(value),
            requests: 0
          };
        })
        .filter((entry) => entry.totalTokens > 0 || entry.requests > 0);
    }

    if (typeof payload === 'string') {
      try {
        const parsed = JSON.parse(payload);
        return normalizeUsage(parsed);
      } catch {
        return [];
      }
    }

    return [];
  };

  async function loadCredits() {
    const result = await request('/user-api/credits');
    if (!result.ok) {
      loggedIn = false;
      sessionMessage = 'Unable to verify your session. Please sign in again.';
      stats = { ...stats, credits: '—' };
      usageData = [];
      chart?.destroy();
      chart = null;
      return;
    }

    const payload = result.json ?? result.text;
    const credits = parseCreditsResponse(payload);
    loggedIn = credits.loggedIn;
    stats = { ...stats, credits: credits.display };

    if (!loggedIn) {
      sessionMessage = 'Sign in to view your dashboard metrics.';
      stats = { ...stats, totalRequests: '—', usableRequests: '—' };
      usageData = [];
      chart?.destroy();
      chart = null;
    }
  }

  async function loadUsage(options?: { quiet?: boolean }) {
    if (!loggedIn) {
      loadingUsage = false;
      usageData = [];
      chart?.destroy();
      chart = null;
      return;
    }

    if (!options?.quiet) {
      loadingUsage = true;
    }

    const result = await request('/user-api/usage');
    if (!result.ok) {
      loadingUsage = false;
      sessionMessage = 'Unable to load usage data right now.';
      return;
    }

    const normalized = normalizeUsage(result.json ?? result.text);
    usageData = normalized.sort((a, b) => b.totalTokens - a.totalTokens).slice(0, 20);
    const totalRequests = usageData.reduce((acc, item) => acc + item.requests, 0);

    stats = {
      ...stats,
      totalRequests: totalRequests ? totalRequests.toLocaleString() : '—'
    };

    if (!usageData.length) {
      sessionMessage = 'No usage recorded yet. Trigger requests to populate this view.';
    } else {
      sessionMessage = null;
    }

    loadingUsage = false;
    await updateChart();
  }

  async function loadPlan() {
    if (!loggedIn) {
      stats = { ...stats, usableRequests: '—' };
      return;
    }

    const result = await request('/user-api/plan');
    if (!result.ok) {
      stats = { ...stats, usableRequests: '—' };
      return;
    }

    const payload = result.json ?? result.text;

    if (typeof payload === 'string') {
      const trimmed = payload.trim();
      if (trimmed) {
        stats = { ...stats, usableRequests: trimmed };
      }
      return;
    }

    if (payload && typeof payload === 'object') {
      const record = payload as Record<string, unknown>;
      const usable = record.usable_requests ?? record.remaining ?? record.usable ?? null;
      const quota = record.requests_plan ?? record.quota ?? record.limit ?? null;
      const planName = record.plan ?? record.tier ?? record.name ?? null;

      if (usable != null && quota != null) {
        stats = { ...stats, usableRequests: `${usable}/${quota}` };
        return;
      }

      if (usable != null) {
        stats = { ...stats, usableRequests: String(usable) };
        return;
      }

      if (planName != null) {
        stats = { ...stats, usableRequests: String(planName) };
        return;
      }
    }

    stats = { ...stats, usableRequests: '—' };
  }

  async function generateToken() {
    generatingToken = true;
    const result = await request('/user_api_create-token');

    try {
      if (!result.ok) {
        throw new Error(result.text || 'Token generation failed');
      }

      const payload = result.json ?? result.text;
      const token =
        (payload && typeof payload === 'object' && 'token' in payload
          ? (payload as Record<string, unknown>).token
          : null) ?? payload;

      if (typeof token !== 'string' || !token) {
        throw new Error('Token not provided');
      }

      tokenValue = token;
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(token);
        toast.success('Token generated and copied');
      } else {
        toast.success('Token generated. Copy it manually.');
      }
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Failed to generate token');
    } finally {
      generatingToken = false;
    }
  }

  async function updateChart() {
    if (!chartCanvas || usageData.length === 0) {
      chart?.destroy();
      chart = null;
      return;
    }

    await tick();

    if (!chartModule) {
      chartModule = await import('chart.js/auto');
    }

    const context = chartCanvas.getContext('2d');
    if (!context) {
      return;
    }

    chart?.destroy();

    chart = new chartModule.Chart(context, {
      type: 'bar',
      data: {
        labels: usageData.map((item) => item.model),
        datasets: [
          {
            label: 'Total tokens',
            data: usageData.map((item) => item.totalTokens),
            backgroundColor: 'rgba(110, 72, 170, 0.45)',
            borderColor: 'rgba(110, 72, 170, 1)',
            borderWidth: 1,
            borderRadius: 8
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            ticks: { color: 'rgba(255,255,255,0.75)' },
            grid: { color: 'rgba(148, 103, 219, 0.18)' }
          },
          y: {
            ticks: { color: 'rgba(255,255,255,0.75)' },
            grid: { color: 'rgba(148, 103, 219, 0.18)' }
          }
        },
        plugins: {
          legend: { labels: { color: 'rgba(255,255,255,0.75)' } }
        }
      }
    });
  }

  onMount(() => {
    let disposed = false;

    (async () => {
      await loadCredits();
      if (!disposed) {
        await Promise.allSettled([loadPlan(), loadUsage()]);
      }
    })();

    creditsInterval = setInterval(() => {
      loadCredits();
    }, 15000);

    usageInterval = setInterval(() => {
      loadUsage({ quiet: true });
    }, 60000);

    return () => {
      disposed = true;
      creditsInterval && clearInterval(creditsInterval);
      usageInterval && clearInterval(usageInterval);
    };
  });

  onDestroy(() => {
    creditsInterval && clearInterval(creditsInterval);
    usageInterval && clearInterval(usageInterval);
    chart?.destroy();
  });

  const formatNumber = (value: number) => value.toLocaleString();
  const compactNumber = (value: number) =>
    new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
</script>

<AppShell
  currentPath="/dashboard"
  heading="Usage dashboard"
  description="Track your requests, credits, and per-model token consumption."
>
  <div class="grid gap-6">
    <div class="grid gap-4 md:grid-cols-3">
      <Card.Root class="border border-white/10 bg-black/40">
        <Card.Header>
          <Card.Title class="text-sm uppercase tracking-wide text-[var(--text-muted)]">
            Total requests
          </Card.Title>
          <Card.Description class="text-3xl font-semibold text-white">
            {stats.totalRequests}
          </Card.Description>
        </Card.Header>
      </Card.Root>
      <Card.Root class="border border-white/10 bg-black/40">
        <Card.Header>
          <Card.Title class="text-sm uppercase tracking-wide text-[var(--text-muted)]">
            Available credits
          </Card.Title>
          <Card.Description class="text-3xl font-semibold text-white">
            {stats.credits}
          </Card.Description>
        </Card.Header>
      </Card.Root>
      <Card.Root class="border border-white/10 bg-black/40">
        <Card.Header>
          <Card.Title class="text-sm uppercase tracking-wide text-[var(--text-muted)]">
            Usable requests
          </Card.Title>
          <Card.Description class="text-3xl font-semibold text-white">
            {stats.usableRequests}
          </Card.Description>
        </Card.Header>
      </Card.Root>
    </div>

    {#if sessionMessage}
      <div class="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
        {sessionMessage}
      </div>
    {/if}

    <Card.Root class="border border-white/10 bg-black/40">
      <Card.Header>
        <div class="flex items-center justify-between">
          <div>
            <Card.Title class="text-white">Monthly usage</Card.Title>
            <Card.Description class="text-[var(--text-muted)]">
              Token totals grouped by model. Updates every few minutes.
            </Card.Description>
          </div>
          <Button variant="ghost" size="sm" onclick={loadUsage}>
            Refresh
          </Button>
        </div>
      </Card.Header>
      <Card.Content class="space-y-6 rounded-xl border border-white/5 bg-black/30 p-6">
        <div class="h-[320px] overflow-hidden rounded-lg border border-white/10 bg-black/40 p-4">
          {#if loadingUsage}
            <div class="flex h-full flex-col gap-4">
              <Skeleton class="h-6 w-1/4" />
              <Skeleton class="h-full w-full" />
            </div>
          {:else if usageData.length === 0}
            <div class="flex h-full items-center justify-center text-sm text-[var(--text-muted)]">
              No usage data for this month yet.
            </div>
          {:else}
            <canvas {@attach canvasAttachment}></canvas>
          {/if}
        </div>

        {#if !loadingUsage && usageData.length > 0}
          <div class="overflow-hidden rounded-xl border border-white/10 bg-black/35">
            <table class="w-full table-fixed text-sm">
              <thead class="bg-white/5 text-left uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th class="px-4 py-3">Model</th>
                  <th class="px-4 py-3">Total tokens</th>
                  <th class="px-4 py-3">Requests</th>
                </tr>
              </thead>
              <tbody>
                {#each usageData as entry, index}
                  <tr class={index % 2 === 0 ? 'bg-black/30' : 'bg-black/20'}>
                    <td class="truncate px-4 py-3 text-sm text-white">{entry.model}</td>
                    <td class="px-4 py-3 text-sm text-[var(--text-muted)]">{compactNumber(entry.totalTokens)}</td>
                    <td class="px-4 py-3 text-sm text-[var(--text-muted)]">{formatNumber(entry.requests)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      </Card.Content>
    </Card.Root>

    <Card.Root class="border border-white/10 bg-black/40">
      <Card.Header>
        <Card.Title class="text-white">API token</Card.Title>
        <Card.Description class="text-[var(--text-muted)]">
          Generate a new token. It will only be shown once, so copy it immediately.
        </Card.Description>
      </Card.Header>
      <Card.Content class="space-y-4">
        <div class="flex flex-wrap items-center gap-3">
          <Button disabled={generatingToken} onclick={generateToken}>
            {generatingToken ? 'Generating…' : 'Generate token'}
          </Button>
          <Button
            variant="outline"
            disabled={!tokenValue}
            onclick={async () => {
              if (!tokenValue) return;
              if (typeof navigator !== 'undefined' && navigator.clipboard) {
                await navigator.clipboard.writeText(tokenValue);
                toast.success('Token copied');
              } else {
                toast('Copy not supported. Select the token manually.');
              }
            }}
          >
            Copy token
          </Button>
        </div>
        {#if tokenValue}
          <div class="rounded-lg border border-white/10 bg-black/60 p-4 font-mono text-sm text-white">
            {tokenValue}
          </div>
        {/if}
      </Card.Content>
    </Card.Root>
  </div>
</AppShell>
