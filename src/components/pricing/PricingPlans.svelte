<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Card from '$lib/components/ui/card/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { toast } from 'svelte-sonner';

  interface Plan {
    name: string;
    price: string;
    description: string;
    features: string[];
    cta: string;
    href: string;
  }

  const plans: Plan[] = [
    {
      name: 'Free tier',
      price: '$0',
      description: 'Experiment with the playground and measure latency before committing.',
      features: ['1,000 free requests', 'Access to mini models', 'Community support'],
      cta: 'Start for free',
      href: '/signup'
    },
    {
      name: 'Hobby',
      price: '$29 / month',
      description: 'Ship weekend projects without surprise bills.',
      features: ['50,000 requests', 'Priority inference queue', 'GPT-4o mini and turbo access'],
      cta: 'Choose Hobby',
      href: '/signup?hobby=true'
    },
    {
      name: 'Pro',
      price: '$99 / month',
      description: 'Scale apps with guaranteed capacity and support.',
      features: ['250,000 requests', 'Dedicated dashboard exports', 'Priority support & SLAs'],
      cta: 'Upgrade to Pro',
      href: '/signup?pro=true'
    }
  ];

  const modelMatrix = [
    { model: 'gpt-4o mini', price: '$0.15 / 1K tokens', latency: '700ms avg', bestFor: 'Chatbots, summarization' },
    { model: 'gpt-4o', price: '$0.60 / 1K tokens', latency: '1.1s avg', bestFor: 'Creative writing, agents' },
    { model: 'crofai-turbo', price: '$0.25 / 1K tokens', latency: '800ms avg', bestFor: 'Structured outputs, automations' }
  ];

  let dialogPlan: Plan | null = null;

  const openPlanDialog = (plan: Plan) => {
    dialogPlan = plan;
  };

  const handleContact = () => {
    window.location.href = 'mailto:nahcrof@gmail.com?subject=CrofAI%20Enterprise%20Inquiry';
    toast('Opening email client…');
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
    {#each plans as plan}
      <Card.Root class="flex h-full flex-col justify-between border border-white/10 bg-white/5/40 p-6">
        <div class="space-y-4">
          <Card.Title class="text-2xl text-white">{plan.name}</Card.Title>
          <p class="text-sm text-[var(--text-muted)]">{plan.description}</p>
          <p class="text-3xl font-semibold text-white">{plan.price}</p>
          <ul class="space-y-2 text-sm text-[var(--text-muted)]">
            {#each plan.features as feature}
              <li>• {feature}</li>
            {/each}
          </ul>
        </div>
        <Button class="mt-6" on:click={() => openPlanDialog(plan)}>
          {plan.cta}
        </Button>
      </Card.Root>
    {/each}
  </div>

  <Card.Root class="mt-16 border border-white/10 bg-white/5/40 p-6">
    <Card.Title class="text-white">Model pricing matrix</Card.Title>
    <Card.Description class="text-[var(--text-muted)]">
      Transparent per-model pricing with average latency observed across production workloads.
    </Card.Description>
    <div class="mt-6 overflow-hidden rounded-xl border border-white/10">
      <table class="w-full table-fixed border-collapse text-sm">
        <thead class="bg-white/5 text-left uppercase tracking-wide text-[var(--text-muted)]">
          <tr>
            <th class="px-4 py-3">Model</th>
            <th class="px-4 py-3">Price</th>
            <th class="px-4 py-3">Latency</th>
            <th class="px-4 py-3">Best for</th>
          </tr>
        </thead>
        <tbody>
          {#each modelMatrix as row, index}
            <tr class={index % 2 === 0 ? 'bg-black/30' : 'bg-black/20'}>
              <td class="px-4 py-4 font-medium text-white">{row.model}</td>
              <td class="px-4 py-4 text-[var(--text-muted)]">{row.price}</td>
              <td class="px-4 py-4 text-[var(--text-muted)]">{row.latency}</td>
              <td class="px-4 py-4 text-[var(--text-muted)]">{row.bestFor}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <div class="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/40 p-4">
      <div>
        <p class="font-medium text-white">Need enterprise volume?</p>
        <p class="text-sm text-[var(--text-muted)]">Regional routing, custom SLAs, and on-prem deployments available.</p>
      </div>
      <Button variant="outline" on:click={handleContact}>Contact sales</Button>
    </div>
  </Card.Root>

  <Dialog.Root open={!!dialogPlan} onOpenChange={(open) => (dialogPlan = open ? dialogPlan : null)}>
    <Dialog.Content class="max-w-lg border border-white/10 bg-black/80 text-white">
      <Dialog.Header>
        <Dialog.Title>{dialogPlan?.name}</Dialog.Title>
        <Dialog.Description class="text-[var(--text-muted)]">
          Unlock this plan to expand your inference capacity.
        </Dialog.Description>
      </Dialog.Header>
      <div class="space-y-3">
        <p class="text-2xl font-semibold">{dialogPlan?.price}</p>
        <ul class="space-y-2 text-sm text-[var(--text-muted)]">
          {#each dialogPlan?.features ?? [] as feature}
            <li>• {feature}</li>
          {/each}
        </ul>
      </div>
      <Dialog.Footer class="mt-6 flex flex-wrap justify-between gap-3">
        <Button variant="ghost" on:click={() => (dialogPlan = null)}>Close</Button>
        <Button asChild>
          <a href={dialogPlan?.href ?? '/signup'}>{dialogPlan?.cta ?? 'Continue'}</a>
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>
</section>
