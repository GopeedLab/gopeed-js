export function startWebviewRpc(): Promise<{
  session(): {
    rpc: { network: 'tcp'; address: string; token: string };
    dispose(): Promise<void>;
  };
  dispose(): Promise<void>;
}>;
