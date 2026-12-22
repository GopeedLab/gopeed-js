import type { CreateResolve, PreviewInput, PreviewOutput, ResolveResult, Result } from '@gopeed/types';
import { Body, Controller, Delete, Path, Post, Route, Security, Tags } from 'tsoa';

@Route('/api/v1/resolve')
@Tags('Tasks')
export class UsersController extends Controller {
  @Security('X-Api-Token')
  @Delete('{id}')
  public async releaseResolve(@Path() id: string): Promise<Result<void>> {
    return null as unknown as Result<void>;
  }
  @Security('X-Api-Token')
  @Post('options')
  public async updateResolveOptions(@Body() input: PreviewInput): Promise<Result<PreviewOutput>> {
    return null as unknown as Result<PreviewOutput>;
  }

  @Security('X-Api-Token')
  @Delete('preview/{previewId}')
  public async releasePreview(@Path() previewId: string): Promise<Result<void>> {
    return null as unknown as Result<void>;
  }

  /**
   * Use req.extension.identity to select an extension. If no extension matches or returns files, fallback permits ordinary protocol resolution (e.g. HTTP) by default. It never selects another extension. Browser actions set fallback to false and supply the owner identity for req.browser.anchor.
   * @summary Resolve a request
   */
  @Security('X-Api-Token')
  @Post()
  public async resolve(@Body() req: CreateResolve): Promise<Result<ResolveResult>> {
    return null as unknown as Result<ResolveResult>;
  }
}
