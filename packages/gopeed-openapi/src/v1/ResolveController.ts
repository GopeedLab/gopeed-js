import type { CreateResolve, ResolveResult, Result } from '@gopeed/types';
import { Body, Controller, Delete, Path, Post, Route, Security, Tags } from 'tsoa';

@Route('/api/v1/resolve')
@Tags('Tasks')
export class UsersController extends Controller {
  @Security('X-Api-Token')
  @Delete('{id}')
  public async releaseResolve(@Path() id: string): Promise<Result<void>> {
    return null as unknown as Result<void>;
  }
  /**
   * Resolve resource info from request, contains file name, size, etc.
   * @summary Resolve a request
   */
  @Security('X-Api-Token')
  @Post()
  public async resolve(@Body() req: CreateResolve): Promise<Result<ResolveResult>> {
    return null as unknown as Result<ResolveResult>;
  }
}
