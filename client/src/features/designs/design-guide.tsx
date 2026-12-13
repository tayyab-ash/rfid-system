import { usePlaceholders } from './api';

/** Explains how to write a design, with every placeholder there is. */
export function DesignGuide() {
  const { data: groups } = usePlaceholders();
  return (
    <section aria-labelledby="guide-heading" className="mt-8 max-w-4xl text-xs">
      <h2 id="guide-heading" className="text-lg font-semibold">
        How to make your own design
      </h2>
      <ul className="text-muted-foreground mt-2 list-disc space-y-1 ps-4">
        <li>The easiest way: choose “Import design”, then “Write HTML”, and start from the example there.</li>
        <li>Put images and fonts in a ZIP together with the HTML file. Links to other websites do not work.</li>
        <li>
          Add <Code>data-page</Code> to the element of each side to print a front and a back.
        </li>
        <li>
          <Code>data-if="session"</Code> prints an element only when there is a value. <Code>data-unless="photo"</Code>{' '}
          does the opposite.
        </li>
        <li>
          <Code>var(--brand)</Code> is your main color in styles. Scripts are removed.
        </li>
      </ul>
      <h3 className="mt-5 font-semibold">Placeholders</h3>
      <p className="text-muted-foreground">They are replaced by the real details when a card is printed.</p>
      <div className="mt-3 grid gap-6 sm:grid-cols-2">
        {groups?.map((group) => (
          <div key={group.title}>
            <h4 className="font-medium">
              {group.title}
              {!group.kinds.includes('CARD') && ' (vouchers only)'}
            </h4>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {group.items.map(({ name, label }) => (
                <div key={name} className="contents">
                  <dt>
                    <Code>{`{{${name}}}`}</Code>
                  </dt>
                  <dd className="text-muted-foreground">{label}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <p className="text-muted-foreground mt-4">
        Your own fields from Person types work too, as <Code>{'{{custom.name_of_field}}'}</Code>.
      </p>
    </section>
  );
}

const Code = ({ children }: { children: string }) => (
  <code className="bg-muted text-foreground rounded px-1 py-0.5 whitespace-nowrap">{children}</code>
);
