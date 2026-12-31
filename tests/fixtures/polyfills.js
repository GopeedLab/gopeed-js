import { Buffer as ImportedBuffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { parse, URL, URLSearchParams } from 'node:url';
import vm from 'node:vm';
import { gunzipSync, gzipSync } from 'node:zlib';
import getAsyncGeneratorFunction from 'async-generator-function';
import { URL as PlainURL } from 'url';

gopeed.events.onResolve(async (ctx) => {
  const word = '文件';
  await new Promise((done) => process.nextTick(done));
  const stream = new PassThrough();
  stream.end('chunk');
  const target = new EventTarget();
  let events = 0;
  target.addEventListener('probe', () => events++);
  target.dispatchEvent(new Event('probe'));
  const checks = [
    getAsyncGeneratorFunction() === false,
    stream.read().toString() === 'chunk',
    events === 1,
    path.join('a', 'b') === 'a/b',
    createHash('sha256').update('abc').digest('hex') ===
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    gunzipSync(gzipSync(Buffer.from(word))).toString() === word,
    URL === globalThis.URL && PlainURL === URL,
    URLSearchParams === globalThis.URLSearchParams &&
      new URL('https://fixture.invalid/?a=b').searchParams.get('a') === 'b',
    parse('https://fixture.invalid/x').hostname === 'fixture.invalid',
    Buffer.from(word).toString('hex') === 'e69687e4bbb6' && ImportedBuffer.from(word).toString() === word,
    typeof process.nextTick === 'function',
    new TextDecoder().decode(new TextEncoder().encode(word)) === word,
    atob(btoa('abc')) === 'abc',
    vm.runInNewContext('x+1', { x: 41 }) === 42,
  ];
  if (!checks.every(Boolean)) throw Error('failed assertions: ' + JSON.stringify(checks));
  const transport = ctx.req.labels.secure ? https : http;
  const body = await new Promise((ok, fail) => {
    const req = transport.request(
      {
        hostname: '127.0.0.1',
        port: ctx.req.labels.port,
        path: '/probe',
        method: 'POST',
        headers: { 'X-Probe': 'polyfill' },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        res.on('end', () =>
          res.statusCode === 201
            ? ok(Buffer.concat(chunks).toString())
            : fail(Error('status ' + res.statusCode)),
        );
        res.on('error', fail);
      },
    );
    req.on('error', fail);
    req.end('request-é');
  });
  if (body !== 'http-响应') throw Error('wrong http response');
  const bytes = Buffer.from('verified:' + word);
  const url = await gopeed.runtime.blob.createObjectURL(new Blob([new Uint8Array(bytes)]));
  ctx.res = {
    name: ctx.req.labels.control ? 'negative-control' : 'polyfill-proof',
    files: [{ name: 'result.txt', size: bytes.length, req: { url } }],
  };
});
