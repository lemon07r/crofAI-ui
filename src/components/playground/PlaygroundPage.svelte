<script lang="ts">
  import AppShell from '../AppShell.svelte';
  import PlaygroundApp from './PlaygroundApp.svelte';
</script>

<AppShell
  currentPath="/playground"
  heading="Playground"
  description="Experiment with models, temperature, and streaming output in real time."
>
  <PlaygroundApp />
</AppShell>
