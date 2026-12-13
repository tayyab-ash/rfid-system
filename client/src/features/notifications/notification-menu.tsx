import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useMarkRead, useNotifications } from './api';
import { describe } from './describe';

export function NotificationMenu() {
  const { data } = useNotifications();
  const markRead = useMarkRead();
  const unread = data?.unread ?? 0;
  const items = data?.items ?? [];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
          />
        }
      >
        <Bell />
        {unread > 0 && (
          <span
            aria-hidden
            className="bg-destructive absolute inset-e-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] leading-none font-semibold text-white tabular-nums dark:text-black"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
        {items.length === 0 && (
          <p className="text-muted-foreground px-3 py-6 text-center text-xs">
            Nothing new. You will see here when something needs you.
          </p>
        )}
        {unread > 0 && (
          <>
            <DropdownMenuItem closeOnClick={false} onClick={() => markRead.mutate(undefined)}>
              Mark all as read
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {items.map((notification) => {
          const { title, text, path } = describe(notification);
          return (
            <DropdownMenuItem
              key={notification.id}
              render={<Link to={path} />}
              className="items-start"
              onClick={() => !notification.isRead && markRead.mutate([notification.id])}
            >
              <span
                className={cn('mt-1.5 size-2 shrink-0 rounded-full', notification.isRead ? 'invisible' : 'bg-primary')}
              />
              <span className="min-w-0">
                <span className={cn('block', !notification.isRead && 'font-semibold')}>
                  {title}
                  {!notification.isRead && <span className="sr-only"> (unread)</span>}
                </span>
                <span className="block break-words">{text}</span>
                <time dateTime={notification.createdAt} className="text-muted-foreground block">
                  {formatDateTime(notification.createdAt)}
                </time>
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
