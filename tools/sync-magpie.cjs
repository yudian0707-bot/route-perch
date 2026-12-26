'use strict';
/* 同步检查本机 Magpie 的 Agent 表与 route-perch 的图标：
   - 从网关 usage 里取当前 Agent（id / 名称 / 今日调用数）
   - 和 assets/icons/ 的实际图标（以及 ui/icon-core.json 的核心集）对比，
     列出缺图标的 Agent（运行时会退回首字母徽章）
   用法：npm run sync-magpie [-- --gateway http://127.0.0.1:3425]
   说明：Magpie 安装目录只有单文件 magpie.exe，图标无法从安装包直接抽取，
   所以这里只做「Agent 清单对齐 + 缺图报告」，不修改任何仓库文件。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const icons = require('../lib/icons.cjs');

const root = path.join(__dirname, '..');
const iconDir = path.join(root, 'assets', 'icons');
const argv = process.argv.slice(2);
const gi = argv.indexOf('--gateway');
const gateway = (gi >= 0 && argv[gi + 1]) || process.env.MAGPIE_GATEWAY || 'http://127.0.0.1:3425';

async function main() {
  const keys = new Set(icons.listIcons(iconDir));
  let core = new Set();
  try { core = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(root, 'ui', 'icon-core.json'), 'utf8')))); } catch { /* 还没跑 npm run icons */ }
  /* agents.js: id -> { name, icon }；有映射时按 icon 名查图标表（claude → claudecode-color） */
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'ui', 'agents.js'), 'utf8'), sandbox);
  const AGENTS = sandbox.window.MAGPIE_AGENTS || {};
  let usage;
  try {
    const res = await fetch(gateway.replace(/\/+$/, '') + '/v1/magpie/usage?period=today', {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    usage = await res.json();
  } catch (err) {
    console.error('网关不可达：' + gateway + '（' + ((err && err.message) || err) + '）');
    process.exit(1);
  }
  const agents = Array.isArray(usage.agents) ? usage.agents : [];
  const missing = [];
  console.log('Agent  ' + '调用'.padEnd(8) + '图标');
  for (const a of agents) {
    const id = String(a.id || '');
    if (!id) continue;
    const iconName = (AGENTS[id] && AGENTS[id].icon) || id;
    const has = keys.has(iconName) || keys.has(id);
    if (!has) missing.push(id + '→' + iconName);
    const where = has ? (core.has(iconName) || core.has(id) ? '有（核心集）' : '有（按需）') : '缺（首字母徽章）';
    console.log((id + '                ').slice(0, 8) + String(a.calls || 0).padEnd(8) + where);
  }
  console.log('\n图标 ' + keys.size + ' 个（核心 ' + core.size + '）；本次 Agent ' + agents.length + ' 个；缺图标 ' + missing.length + ' 个' + (missing.length ? '：' + missing.join(', ') : ''));
}

main();