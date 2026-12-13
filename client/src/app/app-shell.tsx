import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Separator } from '@/components/ui/separator';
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
import { NotificationMenu } from '@/features/notifications/notification-menu';
import { QuickSearch } from '@/features/search/quick-search';
import { isWithin, useNavigation } from './navigation';
import { ThemeMenu } from './theme-menu';
import { UserMenu } from './user-menu';

function AppSidebar() {
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const groups = useNavigation();
  const { data: counts } = useQueueCounts();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 justify-center">
        <div className="flex items-center gap-2 overflow-hidden">
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-white">
            <BrandLogo className="size-7" />
          </span>
          <BrandName className="line-clamp-2 text-sm leading-tight font-semibold group-data-[collapsible=icon]:hidden" />
        </div>
      </SidebarHeader>
      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.title}>
            <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map(({ title, path, icon: Icon, queue }) => (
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
                      <SidebarMenuBadge>
                        {counts[queue]}
                        <span className="sr-only"> waiting</span>
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function PageTrail() {
  const { pathname } = useLocation();
  const group = useNavigation().find(({ items }) => items.some((item) => isWithin(pathname, item.path)));
  const page = group?.items.find((item) => isWithin(pathname, item.path));
  usePageTitle(page?.title);
  if (!group || !page) return null;
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem className="max-sm:hidden">{group.title}</BreadcrumbItem>
        <BreadcrumbSeparator className="max-sm:hidden" />
        <BreadcrumbItem>
          {pathname === page.path ? (
            <BreadcrumbPage>{page.title}</BreadcrumbPage>
          ) : (
            <BreadcrumbLink render={<Link to={page.path} />}>{page.title}</BreadcrumbLink>
          )}
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/** Names the browser tab, which is also what screen readers announce. */
function usePageTitle(title: string | undefined) {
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
  return (
    <SidebarProvider defaultOpen={readSidebarCookie()}>
      <a
        href="#content"
        className="bg-primary text-primary-foreground fixed start-4 top-2 z-50 -translate-y-20 rounded-md px-3 py-2 text-sm font-medium focus:translate-y-0"
      >
        Skip to content
      </a>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <div className="bg-background sticky top-0 z-10 flex h-14 items-center gap-3 border-b px-4">
          <SidebarTrigger />
          <Separator orientation="vertical" className="my-4" />
          <PageTrail />
          <div className="ms-auto flex gap-1">
            <QuickSearch />
            <NotificationMenu />
            <ThemeMenu />
          </div>
        </div>
        <div id="content" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 p-4 outline-none md:p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
