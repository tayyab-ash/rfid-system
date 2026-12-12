import * as argon2 from 'argon2';

/** Argon2id with the OWASP-recommended minimum cost. */
export const hashPassword = (password: string): Promise<string> =>
  argon2.hash(password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
