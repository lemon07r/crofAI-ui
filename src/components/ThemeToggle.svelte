<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Switch } from '$lib/components/ui/switch/index.js';

  let currentTheme = $state<'light' | 'dark'>('dark');
  let mounted = false;
  let mediaQuery: MediaQueryList | undefined;

  const applyTheme = (mode: 'light' | 'dark') => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(mode);
    root.dataset.theme = mode;
    localStorage.setItem('theme', mode);
    currentTheme = mode;
  };

  const detectInitialTheme = (): 'light' | 'dark' => {
    const stored = localStorage.getItem('theme');
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    return mediaQuery.matches ? 'dark' : 'light';
  };

  const handleMediaChange = (event: MediaQueryListEvent) => {
    if (!mounted) return;
    const stored = localStorage.getItem('theme');
    if (!stored) {
      applyTheme(event.matches ? 'dark' : 'light');
    }
  };

  const handleToggle = (checked: boolean) => {
    if (!mounted) return;
    applyTheme(checked ? 'dark' : 'light');
  };

  onMount(() => {
    mounted = true;
    try {
      const mode = detectInitialTheme();
      applyTheme(mode);
      if (!mediaQuery) {
        mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      }
      mediaQuery?.addEventListener('change', handleMediaChange);
    } catch (error) {
      console.error('Theme toggle init error', error);
    }

    return () => {
      mediaQuery?.removeEventListener('change', handleMediaChange);
    };
  });

  onDestroy(() => {
    mediaQuery?.removeEventListener('change', handleMediaChange);
    mounted = false;
  });
</script>

<div class="flex items-center gap-2">
  <Switch
    aria-label="Toggle dark mode"
    checked={currentTheme === 'dark'}
    on:checkedChange={(event) => handleToggle(event.detail as boolean)}
  />
  <span class="hidden sm:inline text-sm text-[var(--text-muted)]">
    {currentTheme === 'dark' ? 'Dark' : 'Light'}
  </span>
</div>
