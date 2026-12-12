import { Harness } from './harness';

describe('database', () => {
  let harness: Harness;

  beforeAll(async () => {
    harness = await Harness.start();
    await harness.reset();
  });
  afterAll(() => harness.app.close());

  it('stores and reads the correct instant when the database is not in UTC', async () => {
    // The role default is what a server in another time zone would apply
    await harness.prisma
      .$executeRaw`ALTER ROLE CURRENT_USER IN DATABASE rfid_test SET timezone = 'Asia/Karachi'`;
    const other = await Harness.start();
    try {
      const user = await other.createUser();
      const [row] = await other.prisma.$queryRaw<{ skew: number }[]>`
        SELECT abs(extract(epoch FROM now() - created_at))::float AS skew FROM users`;
      expect(row.skew).toBeLessThan(60);
      expect(Math.abs(Date.now() - user.createdAt.getTime())).toBeLessThan(
        60_000,
      );
    } finally {
      await harness.prisma
        .$executeRaw`ALTER ROLE CURRENT_USER IN DATABASE rfid_test RESET timezone`;
      await other.app.close();
    }
  });

  it('keeps emails in lower case', () =>
    expect(
      harness.createUser({ email: 'Mixed@Example.com' }),
    ).rejects.toThrow());
});
