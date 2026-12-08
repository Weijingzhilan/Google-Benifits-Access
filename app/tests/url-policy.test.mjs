import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const policy = require('../shared/url-policy.js');

test('允许 HTTPS 的 google.com 与子域名', () => {
  const allowed = [
    'https://google.com/',
    'https://www.google.com/search?q=gemini',
    'https://gemini.google.com/app',
    'https://one.google.com/about/plans?x=1#top',
    'https://support.google.com/gemini/answer/13275786',
    'https://GEMINI.GOOGLE.COM/app',
    'https://gemini.google.com:443/app'
  ];
  for (const url of allowed) {
    assert.equal(policy.validate(url).ok, true, url);
  }
});

test('拒绝非 HTTPS、非 Google 域名与仿冒域名', () => {
  const rejected = [
    'http://gemini.google.com/',
    'ftp://google.com/',
    'https://evil.example/',
    'https://google.com.evil.com/',
    'https://evilgoogle.com/',
    'https://google.com.cn/',
    'https://google.evil.com/',
    'https://accounts.google.com.evil.io/',
    'https://user:pass@google.com/',
    'https://google.com:8443/',
    'javascript:alert(1)',
    'data:text/html,hi',
    'about:blank',
    '',
    null,
    undefined
  ];
  for (const url of rejected) {
    assert.equal(policy.validate(url).ok, false, String(url));
  }
});

test('拒绝用户名伪装成 Google 域名的链接', () => {
  const result = policy.validate('https://google.com@evil.com/');
  assert.equal(result.ok, false);
});

test('返回规范化后的 URL 和主机名', () => {
  const result = policy.validate('  https://Gemini.Google.com/app  ');
  assert.equal(result.ok, true);
  assert.equal(result.host, 'gemini.google.com');
  assert.equal(result.url, 'https://gemini.google.com/app');
});
