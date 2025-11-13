<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { Switch } from '$lib/components/ui/switch/index.js';

  type ToggleDetail = boolean | { checked?: boolean };

  let mounted = false;
  let mediaQuery: MediaQueryList | undefined;
  let hasExplicitPreference = false;
  let isDark = $state(false);

  const applyAndPersist = (mode: 'light' | 'dark') => {
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      root.classList.remove('light', 'dark');
      root.classList.add(mode);
      root.dataset.theme = mode;
    }

    try {
      localStorage.setItem('theme', mode);
    } catch (error) {
      console.warn('Theme persistence failed', error);
    }
  };

  const detectInitialTheme = () => {
    if (typeof window === 'undefined') return 'light' as const;
    try {
      const stored = localStorage.getItem('theme');
      if (stored === 'light' || stored === 'dark') {
        hasExplicitPreference = true;
        return stored;
      }
    } catch (error) {
      console.warn('Theme storage lookup failed', error);
    }
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    return mediaQuery.matches ? 'dark' : 'light';
  };

  const handleMediaChange = (event: MediaQueryListEvent) => {
    if (!mounted || hasExplicitPreference) return;
    isDark = event.matches;
    applyAndPersist(isDark ? 'dark' : 'light');
  };

  const resolveDetail = (detail: ToggleDetail) =>
    typeof detail === 'boolean' ? detail : Boolean(detail?.checked);

  const handleToggle = (event: CustomEvent<ToggleDetail>) => {
    if (!mounted) return;
    hasExplicitPreference = true;
    isDark = resolveDetail(event.detail);
    applyAndPersist(isDark ? 'dark' : 'light');
  };

  onMount(() => {
    mounted = true;
    try {
      const initialTheme = detectInitialTheme();
      isDark = initialTheme === 'dark';
      applyAndPersist(initialTheme);
      mediaQuery ??= window.matchMedia('(prefers-color-scheme: dark)');
      mediaQuery.addEventListener('change', handleMediaChange);
    } catch (error) {
      console.error('Theme toggle init error', error);
    }
  });

  onDestroy(() => {
    mediaQuery?.removeEventListener('change', handleMediaChange);
    mounted = false;
  });

  const themeLabel = $derived(isDark ? 'dark' : 'light');
</script>

<div class="flex items-center gap-2">
  <Switch
    aria-label="Toggle dark mode"
    bind:checked={isDark}
    oncheckedChange={handleToggle}
  />
  <span class="hidden sm:inline text-sm text-[var(--text-muted)]">
    {themeLabel === 'dark' ? 'Dark' : 'Light'}
  </span>
</div>
