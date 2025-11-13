<script lang="ts">
  import { onMount } from 'svelte';
  import { request, parseCreditsResponse } from '$lib/utils/backend';

  const props = $props<{ redirectTo?: string }>();
  const redirectTo = $derived.by(() => props.redirectTo ?? '/dashboard');

  let attemptComplete = $state(false);
  let shouldRedirect = $state(false);
  let errorMessage = $state('');

  onMount(async () => {
    try {
      const result = await request('/user-api/credits');
      if (!result.ok) {
        attemptComplete = true;
        return;
      }

      const payload = result.json ?? result.text;
      const credits = parseCreditsResponse(payload);

      if (!credits.loggedIn) {
        attemptComplete = true;
        return;
      }

      if (credits.amount != null && credits.amount > 0) {
        shouldRedirect = true;
        window.location.href = redirectTo;
      }
    } catch (error) {
      console.warn('Redirect check failed:', error);
      errorMessage = 'Unable to confirm session status.';
    } finally {
      attemptComplete = true;
    }
  });
</script>

{#if !attemptComplete && !shouldRedirect}
  <p class="sr-only">Checking login status…</p>
{:else if errorMessage}
  <p class="sr-only">{errorMessage}</p>
{/if}
