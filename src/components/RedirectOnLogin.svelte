<script lang="ts">
  import { onMount } from 'svelte';
  import { resolveUrl } from '$lib/utils/api';

  const props = $props<{ redirectTo?: string }>();
  const redirectTo = $derived.by(() => props.redirectTo ?? '/dashboard');

  let attemptComplete = $state(false);
  let shouldRedirect = $state(false);
  let errorMessage = $state('');

  const safeParseJson = async (response: Response) => {
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      try {
        return await response.json();
      } catch (error) {
        console.warn('Failed to parse JSON response', error);
      }
    }

    try {
      const text = await response.text();
      return text ? JSON.parse(text) : null;
    } catch (error) {
      console.warn('Response was not valid JSON', error);
      return null;
    }
  };

  onMount(async () => {
    try {
      const response = await fetch(resolveUrl('/user-api/credits'), {
        credentials: 'include',
        headers: { Accept: 'application/json' }
      });

      if (!response.ok) {
        attemptComplete = true;
        return;
      }

      const payload = await safeParseJson(response);
      if (!payload || typeof payload !== 'object') {
        attemptComplete = true;
        return;
      }

      const creditKeys = ['credits', 'availableCredits', 'balance', 'credit_balance'];
      const hasCredits = creditKeys.some((key) => {
        const value = payload[key];
        return typeof value === 'number' && Number.isFinite(value) && value > 0;
      });

      if (hasCredits) {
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
