import { type Compiler } from '@rspack/core';

declare namespace GopeedPolyfillPlugin {
  export type Alias =
    | 'fs'
    | 'child_process'
    | 'TextEncoder'
    | 'TextDecoder'
    | 'EventTarget'
    | 'atob'
    | 'btoa'
    | 'assert'
    | 'buffer'
    | 'Buffer'
    | 'console'
    | 'constants'
    | 'crypto'
    | 'domain'
    | 'events'
    | 'http'
    | 'https'
    | 'os'
    | 'path'
    | 'process'
    | 'punycode'
    | 'querystring'
    | 'stream'
    | '_stream_duplex'
    | '_stream_passthrough'
    | '_stream_readable'
    | '_stream_transform'
    | '_stream_writable'
    | 'string_decoder'
    | 'sys'
    | 'timers'
    | 'tty'
    | 'url'
    | 'util'
    | 'vm'
    | 'zlib';

  export type Options =
    | { includeAliases?: readonly Alias[]; excludeAliases?: never }
    | { excludeAliases?: readonly Alias[]; includeAliases?: never };
}

declare class GopeedPolyfillPlugin {
  constructor(options?: GopeedPolyfillPlugin.Options);

  apply(compiler: Compiler): void;
}

export = GopeedPolyfillPlugin;
