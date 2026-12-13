import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { getRequestContext } from '../../common/request-context';
import { RealtimeService } from './realtime.service';

/**
 * Announces what a request changed, see noteChange(). Runs only after the
 * handler has succeeded, so after its transaction was saved.
 */
@Injectable()
export class AnnounceInterceptor implements NestInterceptor {
  constructor(private readonly realtime: RealtimeService) {}

  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const context = getRequestContext();
    return next.handle().pipe(
      tap({
        complete: () => {
          if (!context) return;
          this.realtime.announce([...context.changed], context.socketId);
        },
      }),
    );
  }
}
