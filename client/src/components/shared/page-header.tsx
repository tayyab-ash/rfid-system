import { cn } from '@/lib/utils';

type PageHeaderProps = {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Next to the title, such as a status. */
  badge?: React.ReactNode;
  /** Before the title, such as a back button or a photo. */
  media?: React.ReactNode;
  actions?: React.ReactNode;
  /** Tabs. They turn the header into a white band across the page. */
  tabs?: React.ReactNode;
  isBand?: boolean;
};

export function PageHeader({ title, description, badge, media, actions, tabs, isBand = !!tabs }: PageHeaderProps) {
  return (
    <header className={cn('mb-4', isBand && 'band -mt-4 pt-4 md:-mt-5', isBand && !tabs && 'pb-4')}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-4">
          {media}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl font-semibold tracking-[-0.01em]">{title}</h1>
              {badge}
            </div>
            {description && <div className="text-muted-foreground mt-0.5 text-sm">{description}</div>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </div>
      {tabs && <div className="mt-2">{tabs}</div>}
    </header>
  );
}
