import type {
  MirrorCandidates,
  MirrorRequest,
  Protocol,
  Result,
  ServerInfo,
  TestWebhookRequest,
} from '@gopeed/types';
import { Body, Controller, Get, Path, Post, Route, Security, Tags } from 'tsoa';

@Route('/api/v1')
@Tags('Info')
export class IndexController extends Controller {
  /**
   * Get gopeed info
   * @summary Get gopeed info
   */
  @Security('X-Api-Token')
  @Get('/info')
  public async info(): Promise<Result<ServerInfo>> {
    return null as unknown as Result<ServerInfo>;
  }
  @Security('X-Api-Token')
  @Post('protocols/{protocol}/jobs/{name}/trigger')
  public async triggerProtocolJob(@Path() protocol: Protocol, @Path() name: string): Promise<Result<void>> {
    return null as unknown as Result<void>;
  }
  @Security('X-Api-Token')
  @Post('mirrors/{provider}/candidates')
  public async getMirrorCandidates(
    @Path() provider: string,
    @Body() request: MirrorRequest,
  ): Promise<Result<MirrorCandidates>> {
    return null as unknown as Result<MirrorCandidates>;
  }
  @Security('X-Api-Token')
  @Post('webhook/test')
  public async testWebhook(@Body() request: TestWebhookRequest): Promise<Result<void>> {
    return null as unknown as Result<void>;
  }
}
