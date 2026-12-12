import { redact } from './audit.service';

describe('redact', () => {
  it('removes secrets and masks national IDs at any depth', () => {
    expect(
      redact({
        name: 'Ada',
        passwordHash: 'x',
        nested: [{ otp: '123456', nationalId: '35202-1234567-1' }],
        at: new Date(0),
        none: null,
      }),
    ).toEqual({
      name: 'Ada',
      passwordHash: '[redacted]',
      nested: [{ otp: '[redacted]', nationalId: '***67-1' }],
      at: '1970-01-01T00:00:00.000Z',
      none: null,
    });
  });
});
