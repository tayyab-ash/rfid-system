import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { device, gateCheck, scan } from '@/test/gate';
import { renderApp } from '@/test/render-app';
import { API, apiError, me, server } from '@/test/server';
import { receive } from '@/test/socket';
import type { Device, GateRules } from './api';

const signIn = (...permissions: string[]) =>
  server.use(http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions })));

describe('gate screen', () => {
  it('follows a reader from card to card', async () => {
    signIn('gate.validate');
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/scans`, async ({ request }) => {
        const body = (await request.json()) as { rfidNumber: string };
        sent.push(body.rfidNumber);
        if (body.rfidNumber === 'AAAA') return HttpResponse.json(gateCheck());
        return HttpResponse.json(
          gateCheck({ result: 'UNKNOWN', rfidNumber: 'BBBB', person: null, scannedAt: '2026-01-01T08:01:00Z' }),
        );
      }),
    );
    // Someone who can only use the gate starts there
    const { user, location } = renderApp('/');
    expect(await screen.findByText('Scan your card')).toBeInTheDocument();
    expect(location()).toBe('/gate');

    // The reader sends the card twice, which counts once
    await user.keyboard('AAAA{Enter}AAAA{Enter}');
    const result = within(screen.getByRole('status'));
    expect(await result.findByText('Allowed')).toBeInTheDocument();
    expect(result.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(result.getByText('No photo')).toBeInTheDocument();

    // Also when a button has the focus
    await user.click(screen.getByRole('button', { name: 'Sound' }));
    await user.keyboard('BBBB{Enter}');
    expect(await result.findByText('Not allowed')).toBeInTheDocument();
    expect(result.getByText('Unknown card')).toBeInTheDocument();
    expect(sent).toEqual(['AAAA', 'BBBB']);
    expect(within(screen.getByRole('region', { name: 'Recent checks' })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('never looks like a pass when the card could not be checked', async () => {
    signIn('gate.validate');
    server.use(http.post(`${API}/scans`, () => apiError(500, 'INTERNAL_ERROR', 'Something went wrong.')));
    const { user } = renderApp('/gate');
    await screen.findByText('Scan your card');
    await user.keyboard('AAAA{Enter}');
    expect(await screen.findByText('Not checked')).toBeInTheDocument();
    expect(screen.queryByText('Allowed')).not.toBeInTheDocument();
  });
});

describe('entry and exit', () => {
  it('sends what the gate screen is for, and remembers it', async () => {
    signIn('gate.validate');
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/scans`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(gateCheck({ direction: 'EXIT' }));
      }),
    );
    const { user } = renderApp('/gate');
    await user.click(await screen.findByRole('button', { name: 'Exit' }));
    await user.keyboard('AAAA{Enter}');
    expect(await within(screen.getByRole('status')).findByText('Left')).toBeInTheDocument();
    expect(sent).toEqual([{ rfidNumber: 'AAAA', mode: 'EXIT' }]);

    cleanup();
    renderApp('/gate');
    expect(await screen.findByRole('button', { name: 'Exit' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('warns on the evacuation list when people may be missing', async () => {
    signIn('scan.read');
    server.use(
      http.get(`${API}/presence/roll-call`, () =>
        HttpResponse.json({
          people: [
            {
              id: 'person-1',
              person: scan().person,
              typeName: 'Student',
              phone: '0300',
              enteredAt: '2026-01-01T08:00:00Z',
              deviceName: null,
            },
          ],
          isComplete: false,
          createdAt: '2026-01-01T09:00:00Z',
        }),
      ),
    );
    renderApp('/inside/print');
    expect(await screen.findByRole('row', { name: /Ada Lovelace/ })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('Not everyone may be on this list');
  });
});

describe('scan log', () => {
  it('shows new scans by itself', async () => {
    signIn('scan.read');
    const scans = [scan()];
    server.use(
      http.get(`${API}/scans/devices`, () => HttpResponse.json([{ id: 'device-1', name: 'Main gate' }])),
      http.get(`${API}/scans`, () => HttpResponse.json({ items: scans, total: scans.length })),
    );
    renderApp('/scans');
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    scans.unshift(scan({ id: '2', result: 'UNKNOWN', person: null, cardId: null, rfidNumber: 'FFFF' }));
    act(() => receive('changed', ['scan']));
    expect(await screen.findByText('FFFF')).toBeInTheDocument();
  });
});

describe('gate setup', () => {
  it('saves a rule, adds a device and shows its key once', async () => {
    signIn('gate.manage');
    let rules: GateRules = { allowExpired: false, allowUndelivered: false };
    const devices: Device[] = [];
    server.use(
      http.get(`${API}/settings/gate`, () => HttpResponse.json(rules)),
      http.put(`${API}/settings/gate`, async ({ request }) => {
        rules = (await request.json()) as GateRules;
        return HttpResponse.json(rules);
      }),
      http.get(`${API}/devices`, () => HttpResponse.json(devices)),
      http.post(`${API}/devices`, () => {
        devices.push(device());
        return HttpResponse.json({ device: devices[0], key: 'rfid_secret_wxyz' }, { status: 201 });
      }),
    );
    const { user } = renderApp('/gate-setup');
    await user.click(await screen.findByRole('checkbox', { name: /after their validity has expired/ }));
    await waitFor(() => expect(rules).toEqual({ allowExpired: true, allowUndelivered: false }));

    await user.click(await screen.findByRole('button', { name: 'Add device' }));
    const form = within(await screen.findByRole('dialog'));
    await user.type(form.getByLabelText('Name'), 'Main gate');
    await user.click(form.getByRole('button', { name: 'Add device' }));

    const dialog = within(await screen.findByRole('alertdialog', { name: 'Key for Main gate' }));
    expect(dialog.getByLabelText('Device key')).toHaveValue('rfid_secret_wxyz');
    await user.click(dialog.getByRole('button', { name: 'I have saved the key' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(await screen.findByText('wxyz')).toBeInTheDocument();
  });
});
