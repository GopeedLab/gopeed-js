module.exports = class GopeedPolyfillPlugin {
  constructor(options = {}) {
    this.options = {
      excludeAliases: [],
      includeAliases: [],
      ...options,
    };

    if (this.options.includeAliases.length > 0 && this.options.excludeAliases.length > 0) {
      throw new Error('excludeAliases and includeAliases are mutually exclusive');
    }
  }

  apply(compiler) {
    const { includeAliases, excludeAliases } = this.options;
    const allowed = (name) =>
      includeAliases.length ? includeAliases.includes(name) : !excludeAliases.includes(name);
    const filter = (entries) => Object.fromEntries(Object.entries(entries).filter(([name]) => allowed(name)));
    const urlPolyfill = require.resolve('./modules/url/index.js');

    if (allowed('url')) {
      // A fallback alone is bypassed when the url package is already installed.
      const aliases = compiler.options.resolve.alias || {};
      compiler.options.resolve.alias = Array.isArray(aliases)
        ? [...aliases, { name: 'url', alias: urlPolyfill, onlyModule: true }]
        : { ...aliases, url$: aliases.url$ ?? aliases.url ?? urlPolyfill };
    }

    new compiler.rspack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
      resource.request = resource.request.replace(/^node:/, '');
    }).apply(compiler);
    // get-intrinsic imports this feature probe eagerly. Its default entry uses
    // async generator syntax that Gopeed cannot parse, even in an unused branch.
    new compiler.rspack.NormalModuleReplacementPlugin(
      /^async-generator-function$/,
      require.resolve('./modules/async-generator-function/index.js'),
    ).apply(compiler);
    new compiler.rspack.ProvidePlugin(
      filter({
        Buffer: [require.resolve('buffer/'), 'Buffer'],
        process: require.resolve('process/browser'),
        TextEncoder: [require.resolve('text-encoding-utf-8'), 'TextEncoder'],
        TextDecoder: [require.resolve('text-encoding-utf-8'), 'TextDecoder'],
        EventTarget: [require.resolve('event-target-shim'), 'EventTarget'],
        atob: [require.resolve('base-64'), 'decode'],
        btoa: [require.resolve('base-64'), 'encode'],
      }),
    ).apply(compiler);

    compiler.options.resolve.fallback = {
      ...filter({
        assert: require.resolve('assert/'),
        buffer: require.resolve('buffer/'),
        constants: require.resolve('constants-browserify'),
        console: require.resolve('console-browserify'),
        crypto: require.resolve('crypto-browserify'),
        child_process: false,
        domain: require.resolve('domain-browser'),
        events: require.resolve('events/'),
        fs: false,
        http: require.resolve('./modules/http/index.js'),
        https: require.resolve('https-browserify'),
        os: require.resolve('os-browserify/browser'),
        path: require.resolve('path-browserify'),
        punycode: require.resolve('punycode/'),
        process: require.resolve('process/browser'),
        querystring: require.resolve('querystring-es3'),
        stream: require.resolve('stream-browserify'),
        _stream_duplex: require.resolve('readable-stream/lib/_stream_duplex'),
        _stream_passthrough: require.resolve('readable-stream/lib/_stream_passthrough'),
        _stream_readable: require.resolve('readable-stream/lib/_stream_readable'),
        _stream_transform: require.resolve('readable-stream/lib/_stream_transform'),
        _stream_writable: require.resolve('readable-stream/lib/_stream_writable'),
        string_decoder: require.resolve('string_decoder/'),
        sys: require.resolve('util/'),
        timers: require.resolve('timers-browserify'),
        tty: require.resolve('tty-browserify'),
        url: urlPolyfill,
        util: require.resolve('util/'),
        vm: require.resolve('./modules/vm/index.js'),
        zlib: require.resolve('browserify-zlib'),
      }),
      ...compiler.options.resolve.fallback,
    };
  }
};
