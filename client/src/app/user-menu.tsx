import { ChevronsUpDown, LogOut } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar';
import { useSignOut } from '@/features/auth/api';
import { cn } from '@/lib/utils';
import { tintOf } from '@/lib/tint';
import { useCurrentUser } from '@/features/auth/current-user';
import { useNavigation } from './navigation';

export function UserMenu() {
  const user = useCurrentUser();
  const signOut = useSignOut();
  const { setOpenMobile } = useSidebar();
  const items = useNavigation()
    .filter(({ isInUserMenu }) => isInUserMenu)
    .flatMap((group) => group.items);
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarMenuButton size="lg" />}>
            <Avatar className="size-8">
              <AvatarFallback className={cn('text-xs font-semibold', tintOf(`${user.firstName} ${user.lastName}`))}>
                {user.firstName.charAt(0)}
                {user.lastName.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <span className="grid min-w-0 flex-1 leading-tight">
              <span className="text-foreground truncate font-medium">
                {user.firstName} {user.lastName}
              </span>
              <span className="truncate text-xs font-normal">{user.email}</span>
            </span>
            <ChevronsUpDown />
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" className="min-w-52">
            {items.map(({ title, path, icon: Icon }) => (
              <DropdownMenuItem key={path} render={<Link to={path} />} onClick={() => setOpenMobile(false)}>
                <Icon /> {title}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={signOut.isPending} onClick={() => signOut.mutate()}>
              <LogOut /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
