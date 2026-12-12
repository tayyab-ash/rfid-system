import type { IncomingMessage } from 'node:http';
import type { Params } from 'nestjs-pino';
import { getRequestContext } from '../common/request-context';
import { ENV, NodeEnv } from './env.config';

export const loggerOptions: Params = {
  pinoHttp: {
    level: ENV.LOG_LEVEL,
    transport:
      ENV.NODE_ENV === NodeEnv.DEVELOPMENT
        ? { target: 'pino-pretty', options: { singleLine: true } }
        : undefined,
    // Headers and bodies are never logged: they carry cookies and personal data
    serializers: {
      req: (req: { method: string; url: string }) => ({
        method: req.method,
        path: req.url.split('?')[0],
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
    mixin: () => {
      const context = getRequestContext();
      return context
        ? { requestId: context.requestId, userId: context.userId }
        : {};
    },
    autoLogging: {
      ignore: (req: IncomingMessage) => !!req.url?.endsWith('/health'),
    },
  },
};
