'use strict';

/* Route Perch 体检
 *
 *   npm run doctor
 *
 * 六项检查，任何一项 FAIL 退出码 1（可以直接挂到 CI / 计划任务里）：
 *   1. Magpie 网关连通 + magpie 版本
 *   2. HKCU Run「Route Perch」登记的路径，目标文件是否存在
 *   3. 计划任务「RoutePerch Sync 550D」状态与上次结果
 *   4. 本地 HEAD / origin(main) / gitea(main) 三端一致
 *   5. 运行中的 Route Perch 进程数与内存合计（没在跑只算提醒）
 *   6. main.log 最近 24h 的 ERROR 行数（>5 判 FAIL，日志轮转文件也算）
 *
 * 只读：不启动/不杀进程、不写设置、不碰 git 工作区。
 */

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const APP_DATA = path.join(process.env.APPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Roaming'), 'Route Perch');
const SETTINGS = path.join(APP_DATA, 'settings.json');
const LOG_DIR = path.join(APP_DATA, 'logs');
const TASK = 'RoutePerch Sync 550D';
const RUN_KEY = 'Route Perch';
const DEFAULT_GATEWAY = 'http://127.0.0.1:3425';
const ERROR_LIMIT = 5;

const rows = [];
function ok(name, detail) { rows.push({ name, state: 'OK', detail }); }
function warn(name, detail) { rows.push({ name, state: 'WARN', detail }); }
function fail(name, detail) { rows.push({ name, state: 'FAIL', detail }); }

/* PowerShell 输出统一成 UTF-8（默认是 OEM 代码页，中文路径会变乱码） */
function ps(script) {
  const prelude = '[Console]::OutputEncoding=[Text.Encoding]::UTF8;';
  return execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', prelude + script], {
    encoding: 'utf8', timeout: 20000, windowsHide: true,
  }).trim();
}

function readSettings() {
  try { return JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); } catch { return {}; }
}

function magpieVersion() {
  const candidates = [];
  if (process.env.LOCALAPPDATA) candidates.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'magpie', 'magpie.com'));
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) if (dir) candidates.push(path.join(dir, 'magpie.com'));
  for (const exe of candidates) {
    try {
      if (!fs.statSync(exe).isFile()) continue;
      const out = execFileSync(exe, ['--version'], { encoding: 'utf8', timeout: 10000, windowsHide: true }).trim();
      const m = out.match(/\d+(?:\.\d+)+/);
      return m ? m[0] : out;
    } catch { /* try the next candidate */ }
  }
  return '';
}

async function checkGateway() {
  const url = (readSettings().gateway || DEFAULT_GATEWAY).replace(/\/+$/, '');
  let calls = null;
  try {
    const res = await fetch(url + '/v1/magpie/usage?period=today', { signal: AbortSignal.timeout(5000), headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const body = await res.json();
    calls = Number(body.calls) || 0;
  } catch (err) {
    return fail('Magpie 网关', url + ' 不通：' + ((err && err.message) || err));
  }
  const version = magpieVersion();
  ok('Magpie 网关', url + ' 通（今日 ' + calls + ' 次调用）' + (version ? '，magpie ' + version : '，版本未知（找不到 magpie CLI）'));
}

function checkAutostart() {
  let raw = '';
  try {
    raw = ps("$v=(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -ErrorAction SilentlyContinue).'" + RUN_KEY + "'; if ($v) { $v }");
  } catch (err) {
    return fail('开机自启', '读 HKCU Run 失败：' + ((err && err.message) || err));
  }
  if (!raw) return fail('开机自启', 'HKCU Run 里没有「' + RUN_KEY + '」这一项（设置里的开机自启没生效？）');
  const target = raw.replace(/^"|"$/g, '').split('" ')[0].replace(/^"|"$/g, '').trim();
  if (!target) return fail('开机自启', 'HKCU Run 的值为空：' + raw);
  if (!fs.existsSync(target)) return fail('开机自启', target + ' 不存在（指向已删除/已换版本的 exe）');
  ok('开机自启', 'HKCU Run → ' + target);
}

function checkSyncTask() {
  let json = '';
  try {
    json = ps("$t=Get-ScheduledTask -TaskName '" + TASK + "' -ErrorAction SilentlyContinue; if (-not $t) { 'null' } else { Get-ScheduledTaskInfo -TaskName '" + TASK + "' -ErrorAction SilentlyContinue | Select-Object TaskName,LastTaskResult,NumberOfMissedRuns,@{n='LastRun';e={ if ($_.LastRunTime -and $_.LastRunTime.Year -gt 2000) { $_.LastRunTime.ToString('yyyy-MM-dd HH:mm:ss') } else { '' } }} | ConvertTo-Json -Compress }");
  } catch (err) {
    return fail('550D 同步任务', '查计划任务失败：' + ((err && err.message) || err));
  }
  if (!json || json === 'null') return fail('550D 同步任务', '计划任务「' + TASK + '」不存在（12-23 之后被删了，npm run sync 重建）');
  let info = {};
  try { info = JSON.parse(json); } catch { return fail('550D 同步任务', '计划任务信息解析失败：' + json.slice(0, 120)); }
  const code = Number(info.LastTaskResult);
  const when = info.LastRun ? String(info.LastRun) : '（还没跑过）';
  if (code !== 0) return fail('550D 同步任务', '上次结果 ' + code + '，时间 ' + when);
  if (Number(info.NumberOfMissedRuns) > 0) return warn('550D 同步任务', '上次结果 0，但有 ' + info.NumberOfMissedRuns + ' 次错过的运行（' + when + '）');
  ok('550D 同步任务', '上次结果 0，时间 ' + when);
}

function git(args, timeout) {
  return execFileSync('git', ['-C', ROOT].concat(args), { encoding: 'utf8', timeout: timeout || 20000, windowsHide: true }).trim();
}

function short(sha) { return String(sha || '').slice(0, 8) || '?'; }

function checkHead() {
  let local = '';
  try { local = git(['rev-parse', 'HEAD']); } catch (err) { return fail('三端 HEAD', '本地 git 读不到：' + ((err && err.message) || err)); }
  const remotes = [['origin', 'GitHub'], ['gitea', '550D']];
  const parts = ['本地 ' + short(local)];
  const bad = [];
  for (const [remote, label] of remotes) {
    try {
      const out = git(['ls-remote', remote, 'main']);
      const sha = (out.split(/\s+/)[0] || '').slice(0, 40);
      parts.push(label + ' ' + short(sha));
      if (!sha) bad.push(label + ' 没有 main');
      else if (sha !== local) bad.push(label + ' 与本地不一致');
    } catch (err) {
      bad.push(label + ' 查询失败（' + ((err && err.message) || err).split('\n')[0].slice(0, 80) + '）');
    }
  }
  const detail = parts.join(' · ');
  if (bad.length) return fail('三端 HEAD', detail + '：' + bad.join('；'));
  ok('三端 HEAD', detail + '（一致）');
}

function checkProcesses() {
  let json = '';
  try {
    json = ps("$p=Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'RoutePerch*' -or $_.ProcessName -like 'Route Perch*' }; if (-not $p) { '[]' } else { $p | Select-Object Id,ProcessName,WorkingSet64 | ConvertTo-Json -Compress }");
  } catch (err) {
    return fail('在跑进程', '枚举进程失败：' + ((err && err.message) || err));
  }
  let list = [];
  try { list = JSON.parse(json); } catch { list = []; }
  if (!Array.isArray(list)) list = [list];
  if (!list.length) return warn('在跑进程', '没有 Route Perch 在跑（体检可以随时跑，不算故障；要看实例状态先启动它）');
  const mem = list.reduce((sum, p) => sum + (Number(p.WorkingSet64) || 0), 0);
  const mb = (mem / 1048576).toFixed(0);
  if (list.length > 6) return fail('在跑进程', list.length + ' 个进程、合计 ' + mb + ' MB（疑似多个实例叠着跑）');
  ok('在跑进程', list.length + ' 个进程、合计 ' + mb + ' MB');
}

function readLogs() {
  const files = ['main.log', 'main.log.1'].map((f) => path.join(LOG_DIR, f));
  const since = Date.now() - 24 * 3600 * 1000;
  const hits = [];
  for (const file of files) {
    let text = '';
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\[([^\]]+)\]\s*(.*)$/);
      if (!m) continue;
      const at = Date.parse(m[1]);
      if (!Number.isFinite(at) || at < since) continue;
      if (/error|fail|异常|失败|崩溃/i.test(m[2])) hits.push(line.trim());
    }
  }
  hits.sort();
  if (hits.length > ERROR_LIMIT) {
    return fail('日志错误', '最近 24h ' + hits.length + ' 条错误（上限 ' + ERROR_LIMIT + '），最后一条：' + hits[hits.length - 1].slice(0, 160));
  }
  if (hits.length) return ok('日志错误', '最近 24h ' + hits.length + ' 条（≤' + ERROR_LIMIT + '，可接受），最后一条：' + hits[hits.length - 1].slice(0, 120));
  ok('日志错误', '最近 24h 干净（' + LOG_DIR + '）');
}

async function main() {
  const started = Date.now();
  const checks = [
    ['Magpie 网关', checkGateway],
    ['开机自启', checkAutostart],
    ['550D 同步任务', checkSyncTask],
    ['三端 HEAD', checkHead],
    ['在跑进程', checkProcesses],
    ['日志错误', readLogs],
  ];
  for (const [name, fn] of checks) {
    try { await fn(); } catch (err) { fail(name, '体检脚本自身异常：' + ((err && err.message) || err)); }
  }
  const width = Math.max(...rows.map((r) => r.name.length));
  for (const r of rows) console.log(r.state.padEnd(4) + ' ' + r.name + ' '.repeat(width - r.name.length + 2) + r.detail);
  const bad = rows.filter((r) => r.state === 'FAIL').length;
  const warns = rows.filter((r) => r.state === 'WARN').length;
  const summary = (rows.length - bad - warns) + ' OK、' + warns + ' WARN、' + bad + ' FAIL';
  console.log('\n' + rows.length + ' 项：' + summary + ' · ' + ((Date.now() - started) / 1000).toFixed(1) + 's');
  process.exit(bad ? 1 : 0);
}

main();