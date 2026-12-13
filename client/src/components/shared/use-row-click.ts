import { useNavigate } from 'react-router-dom';

/** Things in a row that do something of their own when clicked. */
const OWN_ACTION = 'a, button, input, select, textarea, label, [role="checkbox"]';

type RowAction = string | (() => void) | undefined;

/**
 * Makes a whole table row open its details: an address, or something to call.
 * Only a larger target for the mouse. The row still needs a link or button in
 * it, for the keyboard and screen readers.
 */
export function useRowClick() {
  const navigate = useNavigate();
  return (action: RowAction) => {
    if (!action) return {};
    return {
      className: 'cursor-pointer',
      onClick: (event: React.MouseEvent<HTMLTableRowElement>) => {
        const target = event.target as Element;
        // Clicks in a menu or dialog of the row arrive here too, although it is drawn elsewhere
        if (!event.currentTarget.contains(target) || target.closest(OWN_ACTION)) return;
        // Someone is marking text to copy it
        if (window.getSelection()?.toString()) return;
        if (typeof action === 'function') action();
        else if (event.metaKey || event.ctrlKey) window.open(action, '_blank', 'noopener');
        else void navigate(action);
      },
    };
  };
}
