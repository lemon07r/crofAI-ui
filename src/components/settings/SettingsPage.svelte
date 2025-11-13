<script lang="ts">
  import { onMount } from 'svelte';
  import AppShell from '../AppShell.svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Switch } from '$lib/components/ui/switch/index.js';
  import * as Card from '$lib/components/ui/card/index.js';
  import { Separator } from '$lib/components/ui/separator/index.js';
  import { toast } from 'svelte-sonner';

  interface AccountResponse {
    email?: string;
    username?: string;
    top_up?: boolean;
    autoTopUp?: boolean;
  }

  import { resolveUrl } from '$lib/utils/api';

  const fetchJSON = async (url: string, options?: RequestInit) => {
    try {
      const response = await fetch(resolveUrl(url), {
        credentials: options?.credentials ?? 'include',
        ...options
      });
      const text = await response.text();
      if (!response.ok) throw new Error(text || response.statusText);
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    } catch (error) {
      console.warn(`Failed to fetch ${url}`, error);
      return null;
    }
  };

  let email = $state('');
  let username = $state('');
  let credits = $state('—');
  let autoTopUp = $state(false);
  let currentPassword = $state('');
  let newPassword = $state('');
  let confirmPassword = $state('');

  onMount(async () => {
    const [accountData, creditData] = await Promise.all([
      fetchJSON('/user-api/account'),
      fetchJSON('/user-api/credits')
    ]);

    if (accountData && typeof accountData === 'object') {
      const payload = accountData as AccountResponse;
      email = payload.email ?? '';
      username = payload.username ?? '';
      autoTopUp = Boolean(payload.top_up ?? payload.autoTopUp);
    }

    if (typeof creditData === 'number') {
      credits = `$${creditData.toFixed(2)}`;
    } else if (typeof creditData === 'string') {
      credits = creditData.startsWith('$') ? creditData : `$${creditData}`;
    } else if (creditData && typeof creditData === 'object') {
      const value = creditData.credits ?? creditData.available ?? null;
      if (value != null) {
        credits = `$${Number(value).toFixed(2)}`;
      }
    }
  });

  const updateEmail = async () => {
    if (!email.trim()) {
      toast('Enter an email before updating.');
      return;
    }
    window.location.href = resolveUrl(`/settings-api/update-email/${encodeURIComponent(email.trim())}`);
  };

  const updatePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast('Fill out all password fields.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    try {
      const response = await fetch(resolveUrl('/settings-api/update-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.error) {
        toast.error(result.message ?? 'Password update failed');
      } else {
        toast.success('Password updated successfully');
        currentPassword = '';
        newPassword = '';
        confirmPassword = '';
      }
    } catch (error) {
      toast.error('Unable to update password');
      console.error(error);
    }
  };

  const toggleAutoTopUp = async (value: boolean) => {
    autoTopUp = value;
    try {
      await fetch(resolveUrl('/settings-api/auto-top-up'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ toggle: value ? 'on' : 'off' })
      });
      toast.success(`Auto top up turned ${value ? 'on' : 'off'}`);
    } catch (error) {
      toast.error('Failed to toggle auto top up');
      autoTopUp = !value;
      console.error(error);
    }
  };

  const addCredits = () => {
    if (!email) {
      toast('Add an email before purchasing credits.');
      return;
    }
    window.location.href = resolveUrl('/settings-api/add-credits');
  };

  const manageBilling = () => {
    if (!email) {
      toast('Add an email and purchase credits before managing billing.');
      return;
    }
    window.location.href = 'https://billing.stripe.com/p/login/aEU3ePgBj3aEePe288';
  };

  const deleteAccount = () => {
    const confirmation = window.prompt('Type "Delete my account" to continue');
    if (confirmation === 'Delete my account') {
      window.location.href = resolveUrl('/settings-api/delete-user');
    } else {
      toast('Deletion cancelled');
    }
  };
</script>

<AppShell
  currentPath="/settings"
  heading="Account settings"
  description="Manage email, password, billing preferences, and account lifecycle."
>
  <div class="mx-auto flex w-full max-w-4xl flex-col gap-6">
    <Card.Root class="border border-white/10 bg-black/40">
      <Card.Header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Card.Title class="text-white">Account settings</Card.Title>
            <Card.Description class="text-[var(--text-muted)]">
              {username ? `Signed in as ${username}` : 'Update profile details.'}
            </Card.Description>
          </div>
          <Button variant="outline" onclick={updateEmail}>Save email</Button>
        </div>
      </Card.Header>
      <Card.Content class="space-y-6">
        <div class="space-y-2">
          <label class="text-sm text-[var(--text-muted)]" for="billing-email">Billing email</label>
          <Input id="billing-email" bind:value={email} placeholder="Enter your billing email" type="email" />
          <p class="text-xs text-[var(--text-muted)]">We use this email for invoices and credit alerts.</p>
        </div>

        <Separator class="bg-white/10" />

        <div class="space-y-4">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-white">Change password</h3>
          <div class="grid gap-4 md:grid-cols-2">
            <div class="space-y-2">
              <label class="text-sm text-[var(--text-muted)]" for="current-password">Current password</label>
              <Input
                id="current-password"
                type="password"
                bind:value={currentPassword}
                placeholder="Current password"
              />
            </div>
            <div class="space-y-2">
              <label class="text-sm text-[var(--text-muted)]" for="new-password">New password</label>
              <Input id="new-password" type="password" bind:value={newPassword} placeholder="New password" />
            </div>
            <div class="space-y-2 md:col-span-2">
              <label class="text-sm text-[var(--text-muted)]" for="confirm-password">Confirm new password</label>
              <Input
                id="confirm-password"
                type="password"
                bind:value={confirmPassword}
                placeholder="Confirm new password"
              />
            </div>
          </div>
          <Button onclick={updatePassword} class="md:self-start">Update password</Button>
        </div>
      </Card.Content>
    </Card.Root>

    <Card.Root class="border border-white/10 bg-black/40">
      <Card.Header>
        <Card.Title class="text-white">Credits & billing</Card.Title>
        <Card.Description class="text-[var(--text-muted)]">
          Monitor your balance and manage payment preferences.
        </Card.Description>
      </Card.Header>
      <Card.Content class="space-y-6">
        <div class="rounded-xl border border-white/10 bg-black/60 p-6 text-center">
          <p class="text-sm uppercase tracking-wide text-[var(--text-muted)]">Available credits</p>
          <p class="mt-2 text-3xl font-semibold text-white">{credits}</p>
          <Button class="mt-4" onclick={addCredits}>Add credits</Button>
        </div>

        <div class="rounded-xl border border-white/10 bg-black/30 p-4">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p class="text-sm font-medium text-white">Auto top up</p>
              <p class="text-xs text-[var(--text-muted)]">
                Automatically add $10 when your balance is low. Requires a default payment method.
              </p>
            </div>
            <Switch
              bind:checked={autoTopUp}
              oncheckedChange={(event) => toggleAutoTopUp(event.detail as boolean)}
            />
          </div>
        </div>

        <div class="flex flex-wrap gap-3">
          <Button variant="outline" onclick={manageBilling}>Manage billing</Button>
        </div>

        <Separator class="bg-white/10" />

        <div class="space-y-3">
          <p class="text-sm font-semibold text-red-400">Danger zone</p>
          <p class="text-xs text-[var(--text-muted)]">
            This action is irreversible. Deleting your account permanently removes your API keys and usage history.
          </p>
          <Button variant="destructive" onclick={deleteAccount} class="w-full md:w-auto">
            Delete account
          </Button>
        </div>
      </Card.Content>
    </Card.Root>
  </div>
</AppShell>
