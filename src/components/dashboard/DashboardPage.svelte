<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import AppShell from '../AppShell.svelte';
  import * as Card from '$lib/components/ui/card/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Skeleton } from '$lib/components/ui/skeleton/index.js';
  import { toast } from 'svelte-sonner';
  import type { Chart } from 'chart.js/auto';

  interface UsageEntry {
    total_tokens?: number;
    requests?: number;
  }

  type ChartModule = typeof import('chart.js/auto');

  let stats = {
    totalRequests: '—',
    credits: '—',
    usableRequests: '—'
  };

  let usageData: Array<{ model: string; totalTokens: number; requests: number }> = [];
  let loadingUsage = true;
  let tokenValue: string | null = null;
  let generatingToken = false;
  let chartCanvas: HTMLCanvasElement | null = null;
  let chartModule: ChartModule | null = null;
  let chart: Chart | null = null;
    ? import('chart.js/auto').Chart
    : import('chart.js/auto').Chart;
  let chart: ChartInstance | null = null;

  const fetchJSON = async (url: string) => {
    try {
      const response = await fetch(url, { credentials: 'include' });
      const text = await response.text();
      if (!response.ok) {
        throw new Error(text || response.statusText);
      }
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    } catch (error) {
      console.warn(`Failed to fetch ${url}`, error);
      return null;
    }
  };

  async function loadCredits() {
    const data = await fetchJSON('/user-api/credits');
    if (data === null || data === undefined) return;
    if (typeof data === 'number') {
      stats.credits = data.toFixed(3);
    } else if (typeof data === 'string') {
      stats.credits = data;
    } else {
      stats.credits = data.credits ?? data.available ?? '—';
    }
  }

  async function loadUsage() {
    loadingUsage = true;
    const data = await fetchJSON('/user-api/usage');
    if (!data || typeof data !== 'object') {
      usageData = [];
      loadingUsage = false;
      return;
    }

    const entries = Object.entries(data as Record<string, UsageEntry>).map(([model, value]) => ({
      model,
      totalTokens: value.total_tokens ?? 0,
      requests: value.requests ?? 0
    }));

    usageData = entries.sort((a, b) => b.totalTokens - a.totalTokens);
    const totalRequests = usageData.reduce((acc, item) => acc + item.requests, 0);
    stats.totalRequests = totalRequests ? totalRequests.toString() : '—';
    loadingUsage = false;
    await renderChart();
  }

  async function loadPlan() {
    const data = await fetchJSON('/user-api/plan');
    if (!data || typeof data !== 'object') return;
    const usable = data.usable_requests ?? data.remaining ?? null;
    const quota = data.requests_plan ?? data.quota ?? null;
    if (usable !== null && quota !== null) {
      stats.usableRequests = `${usable}/${quota}`;
    } else if (usable !== null) {
      stats.usableRequests = `${usable}`;
    }
  }

  async function generateToken() {
    generatingToken = true;
    try {
      const data = await fetchJSON('/user_api_create-token');
      const newToken = data?.token ?? data?.api_token ?? data;
      if (!newToken) throw new Error('Token not provided');
      tokenValue = newToken;
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(newToken);
        toast.success('Token generated and copied');
      } else {
        toast.success('Token generated. Copy it manually.');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to generate token');
    } finally {
      generatingToken = false;
    }
  }

  async function renderChart() {
    if (!chartCanvas || usageData.length === 0) {
      chart?.destroy();
      chart = null;
      return;
    }

    if (!chartModule) {
      chartModule = await import('chart.js/auto');
    }

    chart?.destroy();
    const labels = usageData.map((item) => item.model);
    const dataset = usageData.map((item) => item.totalTokens);

    chart = new chartModule.Chart(chartCanvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Total tokens',
            data: dataset,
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
            ticks: { color: 'rgba(255,255,255,0.8)' },
            grid: { color: 'rgba(148, 103, 219, 0.2)' }
          },
          y: {
            ticks: { color: 'rgba(255,255,255,0.8)' },
            grid: { color: 'rgba(148, 103, 219, 0.2)' }
          }
        },
        plugins: {
          legend: { labels: { color: 'rgba(255,255,255,0.8)' } }
        }
      }
    });
  }

  onMount(() => {
    loadCredits();
    loadUsage();
    loadPlan();
    const creditInterval = setInterval(loadCredits, 12000);
    return () => clearInterval(creditInterval);
  });

  onDestroy(() => {
    chart?.destroy();
  });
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

    <Card.Root class="border border-white/10 bg-black/40">
      <Card.Header>
        <div class="flex items-center justify-between">
          <div>
            <Card.Title class="text-white">Monthly usage</Card.Title>
            <Card.Description class="text-[var(--text-muted)]">
              Token totals grouped by model. Updates every few minutes.
            </Card.Description>
          </div>
          <Button variant="ghost" size="sm" on:click={loadUsage}>
            Refresh
          </Button>
        </div>
      </Card.Header>
      <Card.Content class="h-[340px] rounded-xl border border-white/5 bg-black/30 p-4">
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
          <canvas bind:this={chartCanvas} />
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
          <Button disabled={generatingToken} on:click={generateToken}>
            {generatingToken ? 'Generating…' : 'Generate token'}
          </Button>
          <Button
            variant="outline"
            disabled={!tokenValue}
            on:click={async () => {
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
