import { useEffect, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNavigation } from '@/app/navigation';
import { Button } from '@/components/ui/button';
import { CARD_STATUSES } from '@/features/cards/card-labels';
import { PERSON_STATES } from '@/features/people/person-states';
import { usePersonTypes } from '@/features/person-types/api';
import { toApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { useQuickSearch } from './api';

const TYPING_PAUSE_MS = 250;
const isMac = /mac|iphone|ipad/i.test(navigator.userAgent);

/** Opens any page, person or card from the keyboard, with Ctrl or Cmd and K. */
export function QuickSearch() {
  const [isOpen, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setOpen((wasOpen) => !wasOpen);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <Dialog.Root open={isOpen} onOpenChange={setOpen}>
      <Dialog.Trigger
        render={
          <Button
            variant="outline"
            className="text-subtle w-full max-w-125 justify-start font-normal max-sm:w-9 max-sm:justify-center max-sm:px-0"
            aria-label="Search"
          />
        }
      >
        <Search />
        <span className="max-sm:hidden">Search people, cards and pages…</span>
        <kbd className="ms-auto rounded-sm border px-1.5 font-sans text-[11px] leading-5 max-sm:hidden">
          {isMac ? '⌘ K' : 'Ctrl K'}
        </kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30" />
        <Dialog.Popup className="bg-popover text-popover-foreground shadow-floating fixed inset-x-4 top-[12vh] z-50 mx-auto flex max-h-[70vh] max-w-xl flex-col overflow-hidden rounded-lg border outline-none">
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          {/* Inside the popup, so each opening starts empty */}
          <SearchPanel onClose={() => setOpen(false)} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type Option = { id: string; path: string; title: string; detail?: string };
type OptionGroup = { title: string; options: Option[] };

function SearchPanel({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const { groups, isSearching, error } = useOptions(text.trim().toLowerCase(), q);
  const options = groups.flatMap((group) => group.options);
  // Results arrive while someone types, so the chosen place may not exist any more
  const index = Math.min(active, options.length - 1);
  const open = (option: Option) => {
    onClose();
    void navigate(option.path);
  };

  return (
    <>
      <div className="flex items-center gap-2.5 border-b px-4">
        <Search className="text-muted-foreground size-4 shrink-0" />
        <input
          type="text"
          role="combobox"
          aria-label="Search pages, people and cards"
          aria-expanded
          aria-controls="quick-search-results"
          aria-activedescendant={options[index]?.id}
          autoFocus
          autoComplete="off"
          maxLength={100}
          placeholder="Search pages, people and cards"
          className="quiet-focus h-12 w-full bg-transparent text-sm outline-none"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              const step = event.key === 'ArrowDown' ? 1 : -1;
              const next = (index + step + options.length) % Math.max(1, options.length);
              setActive(next);
              document.getElementById(options[next]?.id)?.scrollIntoView?.({ block: 'nearest' });
            } else if (event.key === 'Enter' && options[index]) {
              event.preventDefault();
              open(options[index]);
            }
          }}
        />
      </div>
      <div id="quick-search-results" role="listbox" aria-label="Results" className="overflow-y-auto p-2">
        {groups.map(({ title, options: entries }) => (
          <div key={title} role="group" aria-label={title} className="pb-1">
            <p aria-hidden className="overline-label px-2 py-2">
              {title}
            </p>
            {entries.map((option) => (
              <div
                key={option.id}
                id={option.id}
                role="option"
                aria-selected={option.id === options[index]?.id}
                className={cn(
                  'flex cursor-pointer items-baseline justify-between gap-4 rounded-md px-2 py-2 text-sm',
                  option.id === options[index]?.id && 'bg-accent text-accent-foreground',
                )}
                onPointerMove={() => setActive(options.indexOf(option))}
                onClick={() => open(option)}
              >
                <span className="truncate">{option.title}</span>
                {option.detail && (
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{option.detail}</span>
                )}
              </div>
            ))}
          </div>
        ))}
        {options.length === 0 && (
          <p role="status" className="text-muted-foreground px-2 py-6 text-center text-xs">
            {error ? toApiError(error).message : isSearching || text.trim() !== q ? 'Searching…' : 'Nothing found.'}
          </p>
        )}
      </div>
    </>
  );
}

/** Pages are matched at once, people and cards by the API after a pause. */
function useOptions(typed: string, q: string) {
  const pages = useNavigation().flatMap(({ title: group, items }) =>
    items.map(({ title, path }): Option => ({ id: `page-${path}`, path, title, detail: group })),
  );
  const { data: types } = usePersonTypes();
  const { people, cards, ...state } = useQuickSearch(q);

  const groups: OptionGroup[] = [
    {
      title: 'People',
      options: people.flatMap((person) => {
        const type = types?.find(({ id }) => id === person.typeId);
        if (!type) return [];
        const status = person.state === 'active' ? [] : [PERSON_STATES[person.state].label];
        return {
          id: `person-${person.id}`,
          path: `/people/${type.key}/${person.id}`,
          title: person.fullName,
          detail: [person.identifier, type.name, ...status].join(', '),
        };
      }),
    },
    {
      title: 'Cards',
      options: cards.map((card) => ({
        id: `card-${card.id}`,
        path: `/cards/${card.id}`,
        title: `${card.cardType.name} of ${card.person.fullName}`,
        detail: `${card.cardNumber}, ${CARD_STATUSES[card.status].label.toLowerCase()}`,
      })),
    },
    { title: 'Pages', options: pages.filter(({ title }) => title.toLowerCase().includes(typed)) },
  ];
  return { groups: groups.filter(({ options }) => options.length > 0), ...state };
}
