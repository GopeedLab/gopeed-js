const Plugin = require('@gopeed/rspack-plugin');
module.exports = {
  target: 'web',
  entry: './src/index.ts',
  output: { filename: 'index.js', iife: true },
  devtool: false,
  module: {
    rules: [
      {
        test: /\.ts$/,
        type: 'javascript/auto',
        loader: 'builtin:swc-loader',
        options: {
          jsc: { parser: { syntax: 'typescript' }, target: 'es2018' },
        },
      },
    ],
  },
  resolve: { extensions: ['.ts', '.js'] },
  optimization: { splitChunks: false, runtimeChunk: false },
  plugins: [new Plugin()],
};
