import { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { useBranding } from '@/features/branding/api';
import { BrandLogo, BrandName } from '@/features/branding/brand';
import { useQueueCounts } from '@/features/cards/api';
import { usePeopleCounts } from '@/features/dashboard/api';
import { NotificationMenu } from '@/features/notifications/notification-menu';
import { QuickSearch } from '@/features/search/quick-search';
import { isWithin, useNavigation } from './navigation';
import { ThemeMenu } from './theme-menu';
import { UserMenu } from './user-menu';

function AppSidebar() {
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const groups = useNavigation().filter(({ isInUserMenu }) => !isInUserMenu);
  const { data: counts } = useQueueCounts();
  const { data: people } = usePeopleCounts();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 justify-center px-5 group-data-[collapsible=icon]:px-3">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <span className="bg-card grid size-8 shrink-0 place-items-center rounded-md border">
            <BrandLogo className="size-6" />
          </span>
          <BrandName className="text-foreground line-clamp-2 text-base leading-5 font-semibold group-data-[collapsible=icon]:hidden" />
        </div>
      </SidebarHeader>
      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.title}>
            <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map(({ title, path, icon: Icon, queue, peopleKey }) => (
                  <SidebarMenuItem key={path}>
                    <SidebarMenuButton
                      tooltip={title}
                      isActive={isWithin(pathname, path)}
                      render={<NavLink to={path} onClick={() => setOpenMobile(false)} />}
                    >
                      <Icon />
                      <span>{title}</span>
                    </SidebarMenuButton>
                    {queue && !!counts?.[queue] && (
                      <SidebarMenuBadge className="bg-saffron-soft text-saffron-ink peer-hover/menu-button:text-saffron-ink peer-data-active/menu-button:text-saffron-ink rounded-full">
                        {counts[queue].toLocaleString()}
                        <span className="sr-only"> waiting</span>
                      </SidebarMenuBadge>
                    )}
                    {peopleKey && people?.[peopleKey] !== undefined && (
                      <SidebarMenuBadge className="bg-border text-foreground peer-hover/menu-button:text-foreground peer-data-active/menu-button:text-foreground rounded-full">
                        {people[peopleKey].toLocaleString()}
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="mx-3 border-t px-0">
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** Names the browser tab, which is also what screen readers announce. */
function usePageTitle() {
  const { pathname } = useLocation();
  const title = useNavigation()
    .flatMap(({ items }) => items)
    .find(({ path }) => isWithin(pathname, path))?.title;
  const { data: branding } = useBranding();
  const name = branding?.name;
  useEffect(() => {
    if (!name) return;
    document.title = title ? `${title} | ${name}` : name;
    return () => {
      document.title = name;
    };
  }, [title, name]);
}

const readSidebarCookie = () => !document.cookie.includes('sidebar_state=false');

export function AppShell() {
  usePageTitle();
  return (
    <SidebarProvider defaultOpen={readSidebarCookie()}>
      <a
        href="#content"
        className="bg-primary text-primary-foreground fixed inset-s-4 top-2 z-50 -translate-y-20 rounded-md px-3 py-2 text-sm font-medium focus:translate-y-0"
      >
        Skip to content
      </a>
      <AppSidebar />
      {/* Clipped, because the white header band is wider than the page */}
      <SidebarInset className="min-w-0 overflow-x-clip">
        <div className="bg-card sticky top-0 z-10 flex h-14 items-center gap-3 border-b px-4 md:px-6">
          <SidebarTrigger className="md:-ms-3" />
          <div className="min-w-0 flex-1">
            <QuickSearch />
          </div>
          <ThemeMenu />
          <NotificationMenu />
        </div>
        <div id="content" tabIndex={-1} className="mx-auto w-full max-w-350 flex-1 p-4 outline-none md:px-6 md:py-5">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
