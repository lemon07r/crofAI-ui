<script lang="ts">
  import { onMount } from 'svelte';

  const props = $props<{ redirectTo?: string }>();
  const redirectTo = $derived(props.redirectTo ?? '/playground');

  onMount(async () => {
    try {
      const response = await fetch('/user-api/credits', { method: 'GET' });
      if (response.ok) {
        window.location.href = redirectTo;
      }
    } catch (error) {
      console.debug('Redirect check failed', error);
    }
  });
</script>
