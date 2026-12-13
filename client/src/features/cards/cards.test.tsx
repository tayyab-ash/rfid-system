import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { bobsCard, card, idCard, voucher } from '@/test/cards';
import { person, students } from '@/test/people';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';
import { receive } from '@/test/socket';
import type { Card } from './api';

const page = (...items: Card[]) => HttpResponse.json({ items, total: items.length });
const refuse = (status: number, message: string, fields?: Record<string, string[]>) =>
  HttpResponse.json({ error: { code: 'X', message, fields } }, { status });

function signIn(...permissions: string[]) {
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions })),
    http.get(`${API}/person-types`, () => HttpResponse.json([students])),
    http.get(`${API}/card-types`, () => HttpResponse.json([idCard])),
    http.get(`${API}/departments`, () => HttpResponse.json({ items: [], total: 0 })),
  );
}

describe('print queue', () => {
  it('downloads the chosen cards and marks them as printed', async () => {
    signIn('card.read', 'card.print');
    const sent: Record<string, unknown> = {};
    let queue = [card(), bobsCard()];
    server.use(
      http.get(`${API}/cards`, ({ request }) => {
        expect(new URL(request.url).searchParams.get('queue')).toBe('printable');
        return page(...queue);
      }),
      http.post(`${API}/cards/print-file`, () => refuse(409, 'These cards have different designs.')),
      http.post(`${API}/cards/printed`, async ({ request }) => {
        sent.printed = await request.json();
        queue = [];
        return HttpResponse.json({ changed: 1 });
      }),
    );
    const { user } = renderApp('/print-queue');
    expect(await screen.findAllByText('No photo')).toHaveLength(2);
    await user.click(screen.getByRole('checkbox', { name: 'Select all on this page' }));

    // The reason is inside a Blob here, and must still be shown
    await user.click(screen.getByRole('button', { name: 'Download PDF' }));
    expect(await screen.findByText('These cards have different designs.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mark as printed' }));
    expect(await screen.findByText('1 card marked as printed')).toBeInTheDocument();
    expect(screen.getByText('1 had already changed and were left as they are')).toBeInTheDocument();
    expect(sent.printed).toEqual({ ids: ['card-1', 'card-2'] });
    expect(await screen.findByText('Nothing to print')).toBeInTheDocument();
  });
});

describe('RFID desk', () => {
  it('follows a reader: scan, next, scan, without touching the mouse', async () => {
    signIn('card.read', 'card.assign');
    const scans: string[] = [];
    server.use(
      // The list never changes here, like a slow reload would look
      http.get(`${API}/cards`, () => page(card({ status: 'PRINTED' }), bobsCard({ status: 'PRINTED' }))),
      http.post(`${API}/cards/:id/rfid`, async ({ request, params }) => {
        const { rfidNumber } = (await request.json()) as { rfidNumber: string };
        scans.push(`${String(params.id)} ${rfidNumber}`);
        if (rfidNumber === 'USED') {
          return refuse(400, 'Invalid', { rfidNumber: ['Already used for Joan (CS-99)'] });
        }
        return HttpResponse.json(card({ status: 'ASSIGNED', rfidNumber }));
      }),
    );
    const { user } = renderApp('/assign-rfid');
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByLabelText('RFID number')).toHaveFocus();

    await user.keyboard('AAAA{Enter}');
    expect(await screen.findByRole('heading', { name: 'Bob Marley' })).toBeInTheDocument();
    expect(screen.getByLabelText('RFID number')).toHaveFocus();
    expect(screen.getByLabelText('RFID number')).toHaveValue('');

    await user.keyboard('USED{Enter}');
    expect(await screen.findByText('Already used for Joan (CS-99)')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bob Marley' })).toBeInTheDocument();

    await user.keyboard('BBBB{Enter}');
    expect(await screen.findByText('All printed cards have a number')).toBeInTheDocument();
    expect(scans).toEqual(['card-1 AAAA', 'card-2 USED', 'card-2 BBBB']);
  });
});

it('keeps the card in hand when a more urgent one arrives', async () => {
  signIn('card.read', 'card.assign');
  const queue = [card({ status: 'PRINTED' })];
  server.use(http.get(`${API}/cards`, () => page(...queue)));
  renderApp('/assign-rfid');
  expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
  queue.unshift(bobsCard({ status: 'PRINTED', priority: 'URGENT' }));
  act(() => receive('changed', ['card']));
  expect(await screen.findByText('2 waiting')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
});

describe('delivery desk', () => {
  it('asks for proof in the words of the person type', async () => {
    signIn('card.read', 'card.deliver');
    let sent: unknown;
    const searches: (string | null)[] = [];
    server.use(
      http.get(`${API}/cards`, ({ request }) => {
        searches.push(new URL(request.url).searchParams.get('q'));
        return page(card({ status: 'ASSIGNED', rfidNumber: 'AAAA' }));
      }),
      http.post(`${API}/cards/card-1/deliver`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(card({ status: 'DELIVERED' }));
      }),
    );
    const { user } = renderApp('/delivery');
    const search = await screen.findByRole('searchbox');
    expect(search).toHaveFocus();
    // Two cards held to the reader, one after the other
    await user.keyboard('BBBB{Enter}');
    await user.keyboard('AAAA{Enter}');
    expect(search).toHaveValue('AAAA');
    await waitFor(() => expect(searches).toContain('AAAA'));

    await user.type(await screen.findByLabelText('CMS No'), 'CS-01');
    await user.click(screen.getByRole('button', { name: 'Confirm delivery' }));
    expect(await screen.findByText('Card handed to Ada Lovelace')).toBeInTheDocument();
    expect(sent).toEqual({ proof: 'identifier', value: 'CS-01', notes: '' });
    expect(await screen.findByText('No cards to hand over')).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });
});

describe('requesting a card', () => {
  function openProfile(cards: Card[]) {
    signIn('person.read', 'card.read', 'card.request');
    const requests: unknown[] = [];
    server.use(
      http.get(`${API}/people/person-1`, () => HttpResponse.json(person())),
      http.get(`${API}/people/person-1/history`, () => HttpResponse.json([])),
      http.get(`${API}/cards`, () => page(...cards)),
      http.post(`${API}/cards`, async ({ request }) => {
        requests.push(await request.json());
        return HttpResponse.json(card({ voucher: cards.length > 0 ? voucher() : null }), { status: 201 });
      }),
    );
    return { requests, ...renderApp('/people/students/person-1') };
  }

  it('asks for a first card without talking about fees', async () => {
    const { user, requests } = openProfile([]);
    await user.click(await screen.findByRole('button', { name: 'Request card' }));
    const form = within(await screen.findByRole('dialog'));
    await user.selectOptions(form.getByLabelText('Card type'), 'Student ID card');
    expect(form.queryByLabelText('Why is a reprint needed?')).not.toBeInTheDocument();
    // Without a session nothing is suggested, and a date is needed
    await user.click(form.getByRole('button', { name: 'Request card' }));
    expect(await form.findByText('Choose until when the card is valid')).toBeInTheDocument();
    fireEvent.change(form.getByLabelText('Valid till'), { target: { value: '2030-12-31' } });
    await user.click(form.getByRole('button', { name: 'Request card' }));
    expect(await screen.findByText(/It is now in the print queue/)).toBeInTheDocument();
    expect(requests).toEqual([
      {
        personId: 'person-1',
        cardTypeId: 'type-id',
        priority: 'NORMAL',
        validTill: '2030-12-31',
        reprintCause: null,
        notes: '',
      },
    ]);
  });

  it('recognizes a reprint, explains the fee and waives it for our own mistake', async () => {
    const { user, requests } = openProfile([card({ status: 'DELIVERED' })]);
    const button = await screen.findByRole('button', { name: 'Request card' });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    const form = within(await screen.findByRole('dialog'));
    await user.selectOptions(form.getByLabelText('Card type'), 'Student ID card');
    expect(form.getByText(/A voucher for 500 is made/)).toBeInTheDocument();
    fireEvent.change(form.getByLabelText('Valid till'), { target: { value: '2030-12-31' } });
    await user.click(form.getByRole('button', { name: 'Request reprint' }));
    expect(await form.findByRole('alert')).toHaveTextContent('Choose a reason');

    await user.selectOptions(form.getByLabelText('Why is a reprint needed?'), 'Our own mistake (no fee)');
    expect(form.getByText(/There is no fee/)).toBeInTheDocument();
    await user.selectOptions(form.getByLabelText('Why is a reprint needed?'), 'The card was lost');
    await user.click(form.getByRole('button', { name: 'Request reprint' }));
    expect(await screen.findByText(/once Rs. 500 is paid \(INV-000001\)/)).toBeInTheDocument();
    expect(requests[0]).toMatchObject({ reprintCause: 'LOST' });
  });

  it('does not offer a type that is already on its way', async () => {
    const { user } = openProfile([card({ status: 'PRINTED' })]);
    const button = await screen.findByRole('button', { name: 'Request card' });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    expect(await screen.findByRole('option', { name: 'Student ID card (already on its way)' })).toBeDisabled();
  });
});

describe('card page', () => {
  it('offers only what fits the status and the permissions', async () => {
    signIn('card.read', 'card.request');
    server.use(
      http.get(`${API}/cards/card-1`, () =>
        HttpResponse.json(card({ reprintCause: 'LOST', voucher: voucher(), notes: 'On the bus' })),
      ),
      http.get(`${API}/cards/card-1/history`, () =>
        HttpResponse.json([
          {
            id: '1',
            action: 'card.requested',
            actorName: 'Grace',
            note: 'On the bus',
            createdAt: '2026-01-01T00:00:00Z',
          },
        ]),
      ),
    );
    renderApp('/cards/card-1');
    expect(await screen.findByText('Waiting for payment')).toBeInTheDocument();
    expect(screen.getByText('Rs. 500, not paid (INV-000001)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Voucher' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel request' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Report lost' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Correct status' })).not.toBeInTheDocument();
  });
});

describe('card validity', () => {
  it('stays within the session of a student', async () => {
    signIn('person.read', 'card.read', 'card.request');
    server.use(
      http.get(`${API}/people/person-1`, () => HttpResponse.json(person({ sessionName: '2025-2029' }))),
      http.get(`${API}/people/person-1/history`, () => HttpResponse.json([])),
      http.get(`${API}/cards`, () => page()),
    );
    const { user } = renderApp('/people/students/person-1');
    await user.click(await screen.findByRole('button', { name: 'Request card' }));
    const form = within(await screen.findByRole('dialog'));
    const validTill = form.getByLabelText('Valid till');
    // The end of the session is suggested
    expect(validTill).toHaveValue('2029-12-31');
    await user.selectOptions(form.getByLabelText('Card type'), 'Student ID card');
    // Typing into a date field letter by letter does not work in tests
    fireEvent.change(validTill, { target: { value: '2030-06-30' } });
    await user.click(form.getByRole('button', { name: 'Request card' }));
    expect(await form.findByText(/no later than .*2029/)).toBeInTheDocument();
  });

  it('shows the card status of each person, not of the person record', async () => {
    signIn('person.read', 'card.read');
    server.use(
      http.get(`${API}/people`, () =>
        HttpResponse.json({
          items: [
            person(),
            person({ id: 'person-2', fullName: 'Alan Turing', cardStatus: 'PENDING', state: 'expired' }),
            person({ id: 'person-3', fullName: 'Grace Hopper', cardStatus: 'EXPIRED' }),
          ],
          total: 3,
        }),
      ),
    );
    renderApp('/people/students');
    const row = (name: string) => within(screen.getByRole('row', { name: new RegExp(name) }));
    expect(await screen.findByRole('columnheader', { name: 'Card status' })).toBeInTheDocument();
    // The rows come after the header
    await screen.findByRole('row', { name: /Ada Lovelace/ });
    expect(row('Ada Lovelace').getByText('Not requested yet')).toBeInTheDocument();
    expect(row('Alan Turing').getByText('To be printed')).toBeInTheDocument();
    expect(row('Grace Hopper').getByText('Expired')).toBeInTheDocument();
  });
});

it('prints or marks one card from its row, without selecting it', async () => {
  signIn('card.read', 'card.print');
  let printed: unknown;
  server.use(
    http.get(`${API}/cards`, () => page(card(), bobsCard())),
    http.post(`${API}/cards/printed`, async ({ request }) => {
      printed = await request.json();
      return HttpResponse.json({ changed: 1 });
    }),
  );
  const { user } = renderApp('/print-queue');
  await user.click(await screen.findByRole('button', { name: 'Mark the card of Bob Marley as printed' }));
  await waitFor(() => expect(printed).toEqual({ ids: ['card-2'] }));
  expect(screen.getByRole('button', { name: 'Download PDF of Ada Lovelace' })).toBeInTheDocument();
});
