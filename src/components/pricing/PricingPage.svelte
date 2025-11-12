<script lang="ts">
  import AppShell from '../AppShell.svelte';
  import PricingPlans from './PricingPlans.svelte';
</script>

<AppShell
  currentPath="/app/pricing"
  heading="Pricing"
  description="Manage your plan, switch tiers, and review model pricing."
>
  <PricingPlans />
</AppShell>
