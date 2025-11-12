<script lang="ts">
  import { onMount } from 'svelte';
  import { resolveUrl } from '$lib/utils/api';

  const props = $props<{ redirectTo?: string }>();
  const redirectTo = $derived(props.redirectTo ?? '/playground');

  onMount(async () => {
    try {
      const response = await fetch(resolveUrl('/user-api/credits'), {
        method: 'GET',
        credentials: 'include'
      });
      if (response.ok) {
        window.location.href = redirectTo;
      }
    } catch (error) {
      console.debug('Redirect check failed', error);
    }
  });
</script>
