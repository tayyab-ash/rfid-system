export class AuthEntity {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  createdAt: Date;
  updatedAt: Date;
}

export type AuthTokenType = 'access' | 'refresh' | 'otp';

export interface IAuthJwtPayload {
  userId: string;
  type: AuthTokenType;
  sid?: string;
  requestId?: string;
}
