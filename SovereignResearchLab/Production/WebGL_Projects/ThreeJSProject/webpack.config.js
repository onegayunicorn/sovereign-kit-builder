import path from 'node:path';
import CopyPlugin from 'copy-webpack-plugin';
export default {
  entry: './src/main.js',
  output: { path: path.resolve('dist'), filename: 'bundle.js', clean: true },
  plugins: [new CopyPlugin({ patterns: [{ from: 'index.html', to: 'index.html' }] })],
  devServer: { static: 'dist', port: 8080 },
};
