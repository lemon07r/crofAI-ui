<script lang="ts">
  import { resolveUrl } from '$lib/utils/api';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';

  const props = $props<{ redirectPath?: string }>();
  const redirectPath = $derived.by(() => props.redirectPath ?? '/dashboard');

  let username = $state('');
  let password = $state('');
  let loading = $state(false);
  let error = $state<string | null>(null);

  const detectAuthError = (payload: string) => {
    const sample = payload.slice(0, 2000).toLowerCase();
    return sample.includes('wrong password') || sample.includes('invalid') || sample.includes('sign in to crofai');
  };

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (loading) return;

    error = null;
    loading = true;

    const formData = new URLSearchParams();
    formData.set('username', username.trim());
    formData.set('password', password);

    try {
      const response = await fetch(resolveUrl('/signin'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        credentials: 'include',
        body: formData.toString(),
        redirect: 'follow'
      });

      const body = await response.text();
      const redirectedAway = response.redirected && !response.url.includes('/signin');
      const authFailed = detectAuthError(body);

      if (!authFailed && (redirectedAway || response.ok)) {
        window.location.href = redirectPath;
        return;
      }

      error = 'Sign in failed. Double-check your credentials and try again.';
    } catch (exception) {
      console.warn('Sign-in request failed', exception);
      error = 'Unable to reach the server. Please try again in a moment.';
    } finally {
      loading = false;
    }
  }
</script>

<div class="relative w-full max-w-md">
  <div class="absolute inset-x-6 -top-32 h-52 rounded-full bg-[radial-gradient(circle_at_top,_rgba(148,103,219,0.35),_transparent_70%)] blur-3xl" aria-hidden="true"></div>
  <div class="relative rounded-3xl border border-white/10 bg-black/55 p-8 shadow-[0_25px_60px_rgba(16,8,44,0.45)] backdrop-blur">
    <div class="space-y-2 text-center">
      <h1 class="text-2xl font-semibold text-white">Welcome back</h1>
      <p class="text-sm text-[var(--text-muted)]">Access your dashboard and playground with your CrofAI credentials.</p>
    </div>

    {#if error}
      <div class="mt-6 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
        {error}
      </div>
    {/if}

    <form class="mt-6 space-y-5" onsubmit={handleSubmit}>
      <div class="space-y-2">
        <Label class="text-sm text-[var(--text-muted)]" for="username">Username</Label>
        <Input
          id="username"
          name="username"
          type="text"
          autocomplete="username"
          bind:value={username}
          required
          class="h-12 rounded-xl border-white/15 bg-white/10 text-white placeholder:text-white/40 focus-visible:border-white/40 focus-visible:ring-white/30"
          placeholder="your-username"
        />
      </div>

      <div class="space-y-2">
        <Label class="text-sm text-[var(--text-muted)]" for="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autocomplete="current-password"
          bind:value={password}
          required
          class="h-12 rounded-xl border-white/15 bg-white/10 text-white placeholder:text-white/40 focus-visible:border-white/40 focus-visible:ring-white/30"
          placeholder="••••••••"
        />
      </div>

      <Button
        type="submit"
        class="mt-2 flex h-12 w-full items-center justify-center rounded-full bg-white text-sm font-semibold text-black transition hover:bg-white/90"
        disabled={loading}
      >
        {loading ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>

    <p class="mt-6 text-center text-sm text-[var(--text-muted)]">
      New to CrofAI?
      <button
        type="button"
        class="font-medium text-white hover:underline"
        onclick={() => (window.location.href = '/signup')}
      >
        Create an account
      </button>
    </p>
  </div>
</div>
