import type {
  CreateResolve,
  LoadFilesInput,
  LoadSelectionInput,
  PreviewInput,
  PreviewOutput,
  PreviewPage,
  ResolveResult,
  Result,
  SelectedPage,
} from '@gopeed/types';
import { Body, Controller, Delete, Path, Post, Query, Route, Security, Tags } from 'tsoa';

@Route('/api/v1/resolve')
@Tags('Tasks')
export class UsersController extends Controller {
  @Security('X-Api-Token')
  @Delete('{id}')
  public async releaseResolve(@Path() id: string): Promise<Result<void>> {
    return null as unknown as Result<void>;
  }
  /** Read one page of a directory in the current preview. Omit folderId for the root. */
  @Security('X-Api-Token')
  @Post('files')
  public async loadFiles(@Body() input: LoadFilesInput): Promise<Result<PreviewPage>> {
    return null as unknown as Result<PreviewPage>;
  }

  /** Send selection once on download, then its cursor until nextCursor is omitted. */
  @Security('X-Api-Token')
  @Post('selection')
  public async loadSelection(@Body() input: LoadSelectionInput): Promise<Result<SelectedPage>> {
    return null as unknown as Result<SelectedPage>;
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
   * @param supportsLazyFiles Allow a lazy root page with a previewId in addition to full lists.
   * @summary Resolve a request
   */
  @Security('X-Api-Token')
  @Post()
  public async resolve(
    @Body() req: CreateResolve,
    @Query() supportsLazyFiles = false,
  ): Promise<Result<ResolveResult>> {
    return null as unknown as Result<ResolveResult>;
  }
}
