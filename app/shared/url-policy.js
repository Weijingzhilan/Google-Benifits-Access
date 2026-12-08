/* 外链安全策略：只允许 HTTPS 的 google.com 及其子域名。
 * 渲染进程与主进程共用；主进程在真正调用 shell.openExternal 前必须再校验一次。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BenefitsUrlPolicy = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function validate(raw) {
    if (typeof raw !== 'string' || raw.trim() === '') {
      return { ok: false, reason: '链接为空' };
    }
    let url;
    try {
      url = new URL(raw.trim());
    } catch (err) {
      return { ok: false, reason: '链接格式无效' };
    }
    if (url.protocol !== 'https:') {
      return { ok: false, reason: '仅允许 HTTPS 链接' };
    }
    if (url.username || url.password) {
      return { ok: false, reason: '链接不得包含账号信息' };
    }
    if (url.port && url.port !== '443') {
      return { ok: false, reason: '仅允许标准 443 端口' };
    }
    const host = url.hostname.toLowerCase();
    if (host !== 'google.com' && !host.endsWith('.google.com')) {
      return { ok: false, reason: '仅允许 Google 官方域名（google.com 及其子域名）' };
    }
    return { ok: true, url: url.href, host: host };
  }

  return { validate: validate };
});
