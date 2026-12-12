import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Breadcrumb,
  BreadcrumbItem,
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
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { useCan } from '@/features/auth/current-user';
import { BrandLogo, BrandName } from '@/features/branding/brand';
import { NAVIGATION } from './navigation';
import { ThemeMenu } from './theme-menu';
import { UserMenu } from './user-menu';

function AppSidebar() {
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const can = useCan();
  const groups = NAVIGATION.map((group) => ({
    ...group,
    items: group.items.filter(({ permission }) => !permission || can(permission)),
  })).filter((group) => group.items.length > 0);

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
                {group.items.map(({ title, path, icon: Icon }) => (
                  <SidebarMenuItem key={path}>
                    <SidebarMenuButton
                      tooltip={title}
                      isActive={pathname.startsWith(path)}
                      render={<NavLink to={path} onClick={() => setOpenMobile(false)} />}
                    >
                      <Icon />
                      <span>{title}</span>
                    </SidebarMenuButton>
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
  const group = NAVIGATION.find(({ items }) => items.some((item) => pathname.startsWith(item.path)));
  const page = group?.items.find((item) => pathname.startsWith(item.path));
  if (!group || !page) return null;
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem className="max-sm:hidden">{group.title}</BreadcrumbItem>
        <BreadcrumbSeparator className="max-sm:hidden" />
        <BreadcrumbItem>
          <BreadcrumbPage>{page.title}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

const readSidebarCookie = () => !document.cookie.includes('sidebar_state=false');

export function AppShell() {
  return (
    <SidebarProvider defaultOpen={readSidebarCookie()}>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <div className="bg-background sticky top-0 z-10 flex h-14 items-center gap-3 border-b px-4">
          <SidebarTrigger />
          <Separator orientation="vertical" className="my-4" />
          <PageTrail />
          <div className="ms-auto">
            <ThemeMenu />
          </div>
        </div>
        <div className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
