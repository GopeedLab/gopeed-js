import config from '../../rslib.config';

export default {
  ...config,
  output: { externals: [/^\.\.\/webview\/server\.cjs$/] },
};
