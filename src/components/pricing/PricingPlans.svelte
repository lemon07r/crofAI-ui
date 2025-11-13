<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Card from '$lib/components/ui/card/index.js';
  import { toast } from 'svelte-sonner';
  import { resolveUrl } from '$lib/utils/api';
  import Copy from '@lucide/svelte/icons/copy';
  import {
    request,
    detectSignedOut,
    parseModels,
    toPlanId,
    type ParsedModel,
    type PlanId
  } from '$lib/utils/backend';

  interface PlanCard {
    id: PlanId;
    name: string;
    price: string;
    description: string;
    bullets: string[];
  }

  type ModelRow = {
    id: string;
    quantization?: string;
    context?: number | string;
    maxCompletion?: number | string;
    promptPrice?: string;
    completionPrice?: string;
    speed?: number;
  };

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

  let loggedIn = $state(false);
  let currentPlan = $state<PlanId>('free');
  let loadingPlan = $state(true);
  let planError = $state<string | null>(null);
  let modalPlan = $state<PlanId | null>(null);
  let modalMessage = $state('');
  let models = $state<ModelRow[]>([]);
  let loadingModels = $state(true);
  let modelsError = $state<string | null>(null);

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

  const formatPrice = (value: unknown) => {
    if (value == null) return undefined;
    const numeric = Number(value);
    if (Number.isFinite(numeric)) {
      if (numeric === 0) return 'Free';
      if (numeric < 0.0001) return `$${numeric.toExponential(2)}`;
      return `$${numeric.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}`;
    }
    const text = String(value).trim();
    if (!text) return undefined;
    if (text.toLowerCase() === 'free') return 'Free';
    return text.startsWith('$') ? text : `$${text}`;
  };
  async function loadModels() {
    loadingModels = true;
    modelsError = null;
    try {
      const result = await request('/v2/models');
      if (!result.ok) {
        throw new Error(result.text || 'Unable to load models');
      }

      const payload = result.json ?? result.text;

      if (detectSignedOut(payload, { status: result.status })) {
        loggedIn = false;
        models = [];
        modelsError = 'Sign in to view available models for your plan.';
        return;
      }

      loggedIn = true;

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

      const normalizeContext = (value: unknown): number | string | undefined => {
        if (value == null) return undefined;
        if (typeof value === 'number' && Number.isFinite(value)) return value;
        if (typeof value === 'string' && value.trim()) {
          const numeric = Number(value);
          return Number.isFinite(numeric) ? numeric : value.trim();
        }
        return undefined;
      };

      const coerceQuantization = (value: unknown) =>
        typeof value === 'string' && value.trim() ? value.trim() : undefined;

      const numberOrNull = (value: unknown) => {
        if (typeof value === 'number' && Number.isFinite(value)) return value;
        if (typeof value === 'string') {
          const numeric = Number(value);
          if (Number.isFinite(numeric)) return numeric;
        }
        return undefined;
      };

      const toDisplayModel = (model: ParsedModel): ModelRow => {
        const raw = rawRecords[model.id] ?? {};
        const pricing = (raw.pricing as Record<string, unknown> | undefined) ?? {};
        const ctxValue = normalizeContext(
          model.context_length ?? raw.context_length ?? raw.context ?? raw.ctx
        );
        const maxValue = normalizeContext(
          raw.max_completion_tokens ??
            raw.maxCompletion ??
            raw.max_tokens ??
            raw.maxTokens ??
            raw.maxOutputTokens ??
            raw.max_completion ??
            model.context_length
        );

        return {
          id: model.id,
          quantization:
            model.quantization ??
            coerceQuantization(raw.quantization ?? raw.q ?? raw.dtype ?? raw.format),
          context: ctxValue,
          maxCompletion: maxValue,
          promptPrice: formatPrice(pricing.prompt ?? pricing.input ?? raw.prompt_price),
          completionPrice: formatPrice(pricing.completion ?? pricing.output ?? raw.completion_price),
          speed: typeof raw.speed === 'number' ? raw.speed : numberOrNull(raw.tokens_per_second)
        } satisfies ModelRow;
      };

      const display = parsed.map(toDisplayModel).sort((a, b) => a.id.localeCompare(b.id));

      models = display;

      if (!display.length) {
        modelsError = 'No models available for your plan yet.';
      }
    } catch (error) {
      console.warn('Failed to load pricing models', error);
      models = [];
      modelsError = 'Unable to load model catalog right now. Please try again later.';
    } finally {
      loadingModels = false;
    }
  }

  const ensureSession = async () => {
    const result = await request('/user-api/credits');
    if (!result.ok) {
      loggedIn = false;
      return false;
    }
    const payload = result.json ?? result.text;
    const signedOut = detectSignedOut(payload, { status: result.status });
    loggedIn = !signedOut;
    return !signedOut;
  };

  async function loadPlan() {
    loadingPlan = true;
    planError = null;

    try {
      const result = await request('/user-api/plan');
      if (!result.ok) {
        const sessionOk = await ensureSession();
        currentPlan = 'free';
        if (sessionOk) {
          planError = 'Unable to load your current plan. Please try again shortly.';
        }
        return;
      }

      const payload = result.json ?? result.text;
      if (detectSignedOut(payload, { status: result.status })) {
        loggedIn = false;
        currentPlan = 'free';
        return;
      }

      loggedIn = true;

      if (typeof payload === 'string') {
        currentPlan = toPlanId(payload);
        return;
      }

      if (payload && typeof payload === 'object') {
        const record = payload as Record<string, unknown>;
        const planValue =
          record.plan ??
          record.current_plan ??
          record.tier ??
          record.name ??
          record.status ??
          'free';
        currentPlan = toPlanId(planValue);
        return;
      }

      currentPlan = 'free';
      planError = 'Unexpected plan response. Defaulting to Free tier.';
    } finally {
      loadingPlan = false;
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
    {#if loggedIn && !loadingPlan}
      <p class="mt-2 text-sm text-emerald-200">
        You are currently on the {planNameMap[currentPlan]} plan.
      </p>
    {/if}
  </div>

  <div class="mt-12 grid gap-6 md:grid-cols-3">
    {#each planCards as card (card.id)}
      <Card.Root class="flex h-full flex-col justify-between border border-white/10 bg-black/40 p-6">
        <div class="space-y-4">
          <Card.Title class="text-2xl text-white">{card.name}</Card.Title>
          <p class="text-sm text-[var(--text-muted)]">{card.description}</p>
          <p class="text-3xl font-semibold text-white">{card.price}</p>
          <ul class="space-y-2 text-sm text-[var(--text-muted)]">
            {#each card.bullets as bullet (bullet)}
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
            <Button class="w-full" onclick={() => (window.location.href = resolveUrl('/signin'))}>
              Sign in to upgrade
            </Button>
          {:else if currentPlan === card.id}
            <div class="rounded-full border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2 text-center text-sm text-[var(--bright-text)]">
              You have this plan
            </div>
          {:else}
            <Button class="w-full" onclick={() => showPlanModal(card.id)}>{planButtonLabel(card.id)}</Button>
          {/if}
        </div>
      </Card.Root>
    {/each}
  </div>

  {#if planError}
    <p class="mt-4 text-center text-sm text-rose-200">{planError}</p>
  {/if}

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
              <td colspan="6" class="px-4 py-6 text-center text-sm text-[var(--text-muted)]">
                {modelsError ?? 'Model pricing unavailable right now.'}
              </td>
            </tr>
          {:else}
            {#each models as model, index (model.id)}
              <tr class={index % 2 === 0 ? 'bg-black/30' : 'bg-black/20'}>
                <td class="px-4 py-4 font-medium text-white">
                  <div class="flex items-center gap-2">
                    {model.id}
                    <button
                      class="rounded-full border border-white/10 p-1 text-[var(--text-muted)] transition hover:border-white/30 hover:text-white"
                      type="button"
                      onclick={() => copyModelId(model.id)}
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
      <Button variant="outline" onclick={() => {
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
          <Button variant="ghost" onclick={closeModal}>Cancel</Button>
          <Button onclick={confirmPlanChange}>
            Yes, continue
          </Button>
        </div>
      </div>
    </div>
  {/if}
</section>
