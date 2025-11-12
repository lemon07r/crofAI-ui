<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Card from '$lib/components/ui/card/index.js';
  import { toast } from 'svelte-sonner';
  import { resolveUrl } from '$lib/utils/api';
  import Copy from '@lucide/svelte/icons/copy';

  type PlanId = 'free' | 'hobby' | 'pro';

  interface PlanCard {
    id: PlanId;
    name: string;
    price: string;
    description: string;
    bullets: string[];
  }

  interface ModelRow {
    id: string;
    quantization?: string;
    context?: number | string;
    maxCompletion?: number | string;
    promptPrice?: string;
    completionPrice?: string;
    speed?: number;
  }

  const planCards: PlanCard[] = [
    {
      id: 'free',
      name: 'Free / Pay-as-you-go',
      price: '$0/month',
      description: 'Pay only for what you use with no recurring fees.',
      bullets: ['Pay only for usage', 'No recurring monthly charge']
    },
    {
      id: 'hobby',
      name: 'Hobby',
      price: '$5/month',
      description: 'Launch side projects with daily request limits.',
      bullets: ['250 daily requests', 'Access to all models']
    },
    {
      id: 'pro',
      name: 'Pro',
      price: '$10/month',
      description: 'Upgrade for more requests and priority support.',
      bullets: ['All Hobby benefits', '1,000 daily requests', 'Priority support']
    }
  ];

  let loggedIn = false;
  let currentPlan: PlanId = 'free';
  let loadingPlan = true;
  let modalPlan: PlanId | null = null;
  let modalMessage = '';
  let models: ModelRow[] = [];
  let loadingModels = true;

  const planNameMap: Record<PlanId, string> = {
    free: 'Free/Pay-as-you-go',
    hobby: 'Hobby',
    pro: 'Pro'
  };

  const planPriceMap: Record<PlanId, string> = {
    free: '$0',
    hobby: '$5',
    pro: '$10'
  };

  onMount(async () => {
    await Promise.all([loadPlan(), loadModels()]);
  });

  async function loadPlan() {
    loadingPlan = true;
    try {
      const response = await fetch(resolveUrl('/user-api/plan'), { credentials: 'include' });
      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        loggedIn = true;
        const candidate = (data?.plan ?? data?.current_plan ?? data?.tier ?? 'free').toLowerCase();
        if (candidate === 'hobby' || candidate === 'pro' || candidate === 'free') {
          currentPlan = candidate;
        } else {
          currentPlan = 'free';
        }
      } else {
        loggedIn = false;
        currentPlan = 'free';
      }
    } catch {
      loggedIn = false;
      currentPlan = 'free';
    } finally {
      loadingPlan = false;
    }
  }

  async function loadModels() {
    loadingModels = true;
    try {
      const response = await fetch(resolveUrl('/v2/models'), { credentials: 'include' });
      if (!response.ok) throw new Error('Unable to load models');
      const payload = await response.json();
      const list: any[] = payload?.data ?? payload?.models ?? [];

      models = list.map((model) => {
        const pricing = model.pricing ?? {};
        const promptPrice = pricing.prompt ?? pricing.input ?? null;
        const completionPrice = pricing.completion ?? pricing.output ?? null;
        return {
          id: model.id ?? model.name ?? 'unknown-model',
          quantization: model.quantization ?? model.q,
          context: model.context_length ?? model.contextLength ?? model.context ?? null,
          maxCompletion: model.max_completion_tokens ?? model.maxTokens ?? null,
          promptPrice: promptPrice != null ? `$${promptPrice}` : null,
          completionPrice: completionPrice != null ? `$${completionPrice}` : null,
          speed: model.speed ?? model.tokens_per_second ?? null
        } satisfies ModelRow;
      });
    } catch (error) {
      console.warn('Failed to load pricing models', error);
      models = [];
    } finally {
      loadingModels = false;
    }
  }

  function showPlanModal(plan: PlanId) {
    modalPlan = plan;
    if (plan === 'free') {
      modalMessage = 'This will immediately remove all privileges of your current plan. Are you sure you want to do this?';
    } else {
      const name = planNameMap[plan];
      const price = planPriceMap[plan];
      modalMessage = `The ${name} plan subscription fee of ${price}/month will be deducted from your account credits. Are you sure you want to proceed with this plan change?`;
    }
  }

  function closeModal() {
    modalPlan = null;
    modalMessage = '';
  }

  function confirmPlanChange() {
    if (!modalPlan) return;
    window.location.href = resolveUrl(`/plan-api/${modalPlan}`);
  }

  async function copyModelId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      toast.success('Model id copied');
    } catch {
      toast('Copy failed. Select text manually.');
    }
  }

  function planButtonLabel(plan: PlanId) {
    if (plan === 'free') return 'Switch back to Free';
    if (plan === 'hobby') return 'Purchase Hobby Plan';
    return 'Purchase Pro Plan';
  }

  const speedClass = (speed?: number) => {
    if (typeof speed !== 'number') return 'text-[var(--text-muted)]';
    if (speed > 99) return 'text-emerald-400';
    if (speed > 30) return 'text-amber-300';
    return 'text-rose-400';
  };
</script>

<section class="mx-auto w-full max-w-6xl px-6 py-16">
  <div class="text-center">
    <h1 class="text-4xl font-semibold text-white sm:text-5xl">Pricing built for every stage</h1>
    <p class="mt-3 text-lg text-[var(--text-muted)]">
      Keep latency low and predictability high. Toggle plans without rotating keys.
    </p>
  </div>

  <div class="mt-12 grid gap-6 md:grid-cols-3">
    {#each planCards as card}
      <Card.Root class="flex h-full flex-col justify-between border border-white/10 bg-black/40 p-6">
        <div class="space-y-4">
          <Card.Title class="text-2xl text-white">{card.name}</Card.Title>
          <p class="text-sm text-[var(--text-muted)]">{card.description}</p>
          <p class="text-3xl font-semibold text-white">{card.price}</p>
          <ul class="space-y-2 text-sm text-[var(--text-muted)]">
            {#each card.bullets as bullet}
              <li>• {bullet}</li>
            {/each}
          </ul>
        </div>
        <div class="mt-6">
          {#if loadingPlan}
            <div class="rounded-full border border-white/10 bg-black/30 px-4 py-2 text-center text-sm text-[var(--text-muted)]">
              Checking your plan…
            </div>
          {:else if !loggedIn}
            <Button asChild class="w-full">
              <a href="/signin">Sign in to upgrade</a>
            </Button>
          {:else if currentPlan === card.id}
            <div class="rounded-full border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2 text-center text-sm text-[var(--bright-text)]">
              You have this plan
            </div>
          {:else}
            <Button class="w-full" on:click={() => showPlanModal(card.id)}>{planButtonLabel(card.id)}</Button>
          {/if}
        </div>
      </Card.Root>
    {/each}
  </div>

  <Card.Root class="mt-16 border border-white/10 bg-black/30 p-6">
    <Card.Title class="text-white">Large Language Model pricing</Card.Title>
    <Card.Description class="text-[var(--text-muted)]">
      Transparent per-model pricing exactly as billed in production.
    </Card.Description>

    <div class="mt-6 overflow-hidden rounded-xl border border-white/10">
      <table class="w-full table-fixed border-collapse text-sm">
        <thead class="bg-white/5 text-left uppercase tracking-wide text-[var(--text-muted)]">
          <tr>
            <th class="px-4 py-3">Model</th>
            <th class="px-4 py-3">Quantization</th>
            <th class="px-4 py-3">Context / Max out</th>
            <th class="px-4 py-3">$ / M in</th>
            <th class="px-4 py-3">$ / M out</th>
            <th class="px-4 py-3">Speed</th>
          </tr>
        </thead>
        <tbody>
          {#if loadingModels}
            <tr class="bg-black/30">
              <td colspan="6" class="px-4 py-6 text-center text-sm text-[var(--text-muted)]">Loading models…</td>
            </tr>
          {:else if models.length === 0}
            <tr class="bg-black/30">
              <td colspan="6" class="px-4 py-6 text-center text-sm text-[var(--text-muted)]">Model pricing unavailable right now.</td>
            </tr>
          {:else}
            {#each models as model, index}
              <tr class={index % 2 === 0 ? 'bg-black/30' : 'bg-black/20'}>
                <td class="px-4 py-4 font-medium text-white">
                  <div class="flex items-center gap-2">
                    {model.id}
                    <button
                      class="rounded-full border border-white/10 p-1 text-[var(--text-muted)] transition hover:border-white/30 hover:text-white"
                      type="button"
                      on:click={() => copyModelId(model.id)}
                      aria-label={`Copy ${model.id}`}
                    >
                      <Copy class="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
                <td class="px-4 py-4 text-[var(--text-muted)]">{model.quantization ?? '—'}</td>
                <td class="px-4 py-4 text-[var(--text-muted)]">
                  {model.context ?? '—'} / {model.maxCompletion ?? '—'}
                </td>
                <td class="px-4 py-4 text-[var(--text-muted)]">{model.promptPrice ?? '—'}</td>
                <td class="px-4 py-4 text-[var(--text-muted)]">{model.completionPrice ?? '—'}</td>
                <td class={`px-4 py-4 font-medium ${speedClass(model.speed)}`}>
                  {model.speed ? `~${model.speed} t/s` : '—'}
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>

    <div class="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/40 p-4">
      <div>
        <p class="font-medium text-white">Need enterprise volume?</p>
        <p class="text-sm text-[var(--text-muted)]">Regional routing, custom SLAs, and on-prem deployments available.</p>
      </div>
      <Button variant="outline" on:click={() => {
        window.location.href = 'mailto:nahcrof@gmail.com?subject=CrofAI%20Enterprise%20Inquiry';
        toast('Opening email client…');
      }}>Contact sales</Button>
    </div>
  </Card.Root>

  {#if modalPlan}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6 py-12" role="dialog" aria-modal="true">
      <div class="w-full max-w-lg space-y-6 rounded-2xl border border-white/10 bg-black/85 p-8 text-white">
        <div class="space-y-2">
          <h2 class="text-2xl font-semibold">Confirm plan change</h2>
          <p class="text-sm text-[var(--text-muted)]">{modalMessage}</p>
        </div>
        <div class="flex flex-wrap justify-end gap-3">
          <Button variant="ghost" on:click={closeModal}>Cancel</Button>
          <Button on:click={confirmPlanChange}>
            Yes, continue
          </Button>
        </div>
      </div>
    </div>
  {/if}
</section>
