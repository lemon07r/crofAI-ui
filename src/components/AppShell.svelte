<svelte:options runes={false} />

<script lang="ts">
  import SidebarProvider from '$lib/components/ui/sidebar/sidebar-provider.svelte';
  import ThemeToggle from './ThemeToggle.svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import SidebarTrigger from '$lib/components/ui/sidebar/sidebar-trigger.svelte';
  import SidebarInset from '$lib/components/ui/sidebar/sidebar-inset.svelte';
  import SidebarMenu from '$lib/components/ui/sidebar/sidebar-menu.svelte';
  import SidebarMenuItem from '$lib/components/ui/sidebar/sidebar-menu-item.svelte';
  import SidebarMenuButton from '$lib/components/ui/sidebar/sidebar-menu-button.svelte';
  import SidebarGroup from '$lib/components/ui/sidebar/sidebar-group.svelte';
  import SidebarGroupLabel from '$lib/components/ui/sidebar/sidebar-group-label.svelte';
  import SidebarContent from '$lib/components/ui/sidebar/sidebar-content.svelte';
  import SidebarHeader from '$lib/components/ui/sidebar/sidebar-header.svelte';
  import SidebarFooter from '$lib/components/ui/sidebar/sidebar-footer.svelte';
  import SidebarRoot from '$lib/components/ui/sidebar/sidebar.svelte';
  import SidebarRail from '$lib/components/ui/sidebar/sidebar-rail.svelte';
  import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
  import Bot from '@lucide/svelte/icons/bot';
  import CreditCard from '@lucide/svelte/icons/credit-card';
  import BookText from '@lucide/svelte/icons/book-text';
  import SettingsIcon from '@lucide/svelte/icons/settings';
  import LogOut from '@lucide/svelte/icons/log-out';
  import { Toaster } from 'svelte-sonner';

  export let currentPath: string = '/';
  export let heading: string = '';
  export let description: string = '';
  export let showDocsLink = true;

  const navItems = [
    { path: '/playground', label: 'Playground', icon: Bot },
    { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/app/pricing', label: 'Pricing', icon: CreditCard },
    { path: '/settings', label: 'Settings', icon: SettingsIcon }
  ];

  const secondaryItems = [
    { path: '/docs', label: 'Documentation', icon: BookText, hidden: !showDocsLink },
    { path: '/logout', label: 'Logout', icon: LogOut }
  ];

  const isActive = (href: string) => currentPath === href;

  const navigate = (href: string) => {
    if (typeof window !== 'undefined') {
      window.location.href = href;
    }
  };

  if (typeof document !== 'undefined') {
    const theme = document.documentElement.dataset.theme;
    if (theme) {
      document.documentElement.classList.remove('light', 'dark');
      document.documentElement.classList.add(theme);
    }
  }
</script>

<SidebarProvider>
  <SidebarRoot class="border-r border-white/5" side="left" collapsible="icon">
    <SidebarHeader class="border-b border-white/5">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton>
            <button type="button" class="flex items-center gap-3" onclick={() => navigate('/')}>
              <img src="https://files.nahcrof.com/file/crofai-black.png" alt="CrofAI" class="h-8 w-auto" />
              <span class="font-semibold">CrofAI</span>
            </button>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarHeader>
    <SidebarContent>
      <SidebarGroup>
        <SidebarGroupLabel>Overview</SidebarGroupLabel>
        <SidebarMenu>
          {#each navItems as item (item.path)}
            <SidebarMenuItem>
              <SidebarMenuButton isActive={isActive(item.path)}>
                {#snippet child({ props })}
                  <button type="button" onclick={() => navigate(item.path)} {...props}>
                    <item.icon class="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                {/snippet}
              </SidebarMenuButton>
            </SidebarMenuItem>
          {/each}
        </SidebarMenu>
      </SidebarGroup>
      <SidebarGroup>
        <SidebarGroupLabel>Account</SidebarGroupLabel>
        <SidebarMenu>
          {#each secondaryItems.filter((item) => !item.hidden) as item (item.path)}
            <SidebarMenuItem>
              <SidebarMenuButton isActive={isActive(item.path)}>
                {#snippet child({ props })}
                  <button type="button" onclick={() => navigate(item.path)} {...props}>
                    <item.icon class="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                {/snippet}
              </SidebarMenuButton>
            </SidebarMenuItem>
          {/each}
        </SidebarMenu>
      </SidebarGroup>
    </SidebarContent>
    <SidebarFooter class="border-t border-white/5 p-4">
      <div class="rounded-lg border border-white/10 bg-white/5 p-3 text-xs text-[var(--text-muted)]">
        <p class="font-medium text-sm text-[var(--text)]">Need help?</p>
        <p>Check the docs or join the Discord server.</p>
      </div>
    </SidebarFooter>
    <SidebarRail />
  </SidebarRoot>

  <SidebarInset>
    <header class="flex items-center justify-between border-b border-white/5 bg-[var(--bg)]/80 px-6 py-4 backdrop-blur">
      <div class="flex items-center gap-3">
        <SidebarTrigger class="lg:hidden" />
        <div>
          {#if heading}
            <h1 class="text-xl font-semibold text-white">{heading}</h1>
          {/if}
          {#if description}
            <p class="text-sm text-[var(--text-muted)]">{description}</p>
          {/if}
        </div>
      </div>
      <div class="flex items-center gap-3">
        <ThemeToggle />
        <Button variant="secondary" size="sm" onclick={() => navigate('/app/pricing')}>
          Upgrade
        </Button>
      </div>
    </header>
    <div class="min-h-[calc(100vh-4rem)] bg-[var(--surface)] p-6">
      <Toaster position="bottom-left" richColors />
      <slot />
    </div>
  </SidebarInset>
</SidebarProvider>
