/* A股监控 · Service Worker（PWA 壳缓存）
 * 策略（2026-10-10）：
 *   ★ 行情/存档数据绝不缓存——只缓存「静态壳」：
 *     · console.html / index.html / manifest / 图标 → stale-while-revalidate
 *       （先回缓存保证秒开，同时后台拉新，下次生效）
 *     · 其余请求（GitHub API、jsDelivr、东财、腾讯行情……）→ 直接透传，不碰
 *   ★ 版本号随发布走：内容更新后 bump CACHE_VERSION，旧缓存整体清除。
 *   ★ service worker 文件本身必须放站点根目录（scope 才能覆盖全站）。
 *   ★ 2026-10-25 bump v2：导航改造后忘记升版本，导致手机 PWA 一直吐旧壳（无汉堡）。
 *     升 v2 清旧缓存；配合 console.html 的 controllerchange→reload，手机下次打开自动刷新出新壳。
 *   ★ 2026-10-31 bump v13：新增「基金雷达 · 抱团监控」二级页面（/fund-radar/，页内 iframe）。
 *     注意：它的入口 index.html 命中本文件的 index\.html$ 规则，所以也会被 SWR 缓存，
 *     改了页面要跟着升版本号，否则手机上会一直吐旧壳。
 *   ★ 2026-11-02 bump v18：基金雷达改口径——「质量分」（长期收益/基金经理/行业能力/风险，
 *     不含瞬时板块状态）与「时机」（慢尺年线/主线未断 + 价位）彻底拆开；「该走」从「跌18%」
 *     改为「长期趋势破位」，且与推荐互斥。fund-radar/index.html 变了 ⇒ 必须升版本。
 *   ★ 2026-10-25 bump v3：新增「板块资金流向」二级页面。
 *   ★ 2026-10-29 bump v4：板块页改涨跌幅口径 + 新增「国家队动向」二级页面。
 *     注：nt-data.json / nt-daily.json 不在 SHELL 白名单内，走网络透传（数据必须实时，绝不缓存）。
 */
/* ★ 2026-11-17 bump v24：console.html / fund-radar 注入分享码自动补参——同域数据文件
   必须带 ?sharecode= 才放行，否则 403。老用户 SW 继续吐旧壳则修复无效，故升版本。
   ★ v23：console.html 修 boot() 配置门槛——原来 owner/repo/token
   任一项为空就直接跳设置页 return，导致新浏览器/清缓存用户全站无数据（国家队/资金流/股债
   全空）。console.html 变了就必须升版本，否则老用户 SW 会继续吐旧壳，修复对他们不生效。 */
/* ★ 2026-11-25 bump v35：新增「杠杆周期复盘」二级页面（leverage-cycle.html，顶部入口）。
   console.html 导航结构变了，必须升版本，否则手机 PWA 继续吐旧壳、看不到新入口。 */
/* ★ 2026-11-26 bump v45：热钱监测页主线识别改为「信号段锁定」——
   money-in.html 收敛为一条主线结论 + 信号日志表（读 signal-log.json），
   新增 daily-refresh.js 日更链（日频→动量快照→信号日志）。
   页面逻辑变了必须升版本，否则老用户 SW 吐旧壳。 */
/* ★ 2026-11-26 bump v46：主线改为「双维度分型」——趋势型(猪,趋势第1) /
   启动型(半导体,趋势前5∩启动前5共振)，半导体在2024交集第3自然出现，撤掉2019日期硬编码。
   signal-log.json 基准日改客观规则(段前后各10自然日维保峰值)。页面变了必须升版本。 */
/* ★ 2026-11-26 bump v48：热钱页上证日线改「服务端同源快照 index-kline.json + 腾讯 script 实时报价」，
   两融/指数失败状态拆开显示。页面逻辑变了必须升版本。 */
/* ★ 2026-11-28 bump v50：左侧导航新增「ETF 份额监控 · 汇金口径」外链入口（独立站点），
   console.html 变了必须升版本，否则手机 PWA 继续吐旧壳、看不到新入口。 */
/* ★ 2026-11-28 bump v52：首页恐贪指数下方新增「国家队份额趋势 × 上证指数」卡片
   （console.html 内联 SVG，数据读 nt-trend.json）。页面壳变了必须升版本，
   否则手机 PWA 继续吐旧壳、首页看不到这块图。
   nt-trend.json 与 nt-data.json 同性质 —— 不进 SHELL 白名单，走网络透传，数据必须实时。 */
var CACHE_VERSION = 'sa-pwa-v83';   /* 2026-12-11 v83：板块冷热温度计详情页头部去掉「新窗口打开」入口（用户反馈没用，iframe 内已能看，新窗口在预览面板还被拦）。console.html 壳变了必须升版本。 */   /* 2026-12-11 v82：板块温度见顶标记从「每板块只画最近1个峰」改为「画全量峰」——旧代码只写/画 peaks[-1]，35 板块整齐划一各 1 个「峰」字，实际每板块有 4~34 次见顶信号（合计 872）。现 data 全量写 peaks[]，图上历史小点+最近大字。页面壳变了必须升版本。 */   /* 2026-12-10 v81：板块温度主图新增见顶标记（红点+虚线，画在「当日原始」线上，因为峰检测就是原始温度），预警文案同时给出原始温度峰与5日平滑峰两个日期——原来只报原始峰，用户在平滑曲线上找不到对应位置。页面壳变了必须升版本。 */   /* 2026-12-10 v80：板块温度页三源在国内全拿不到当天数据（同域=发布快照、raw 被墙、jsDelivr @main 12h 缓存），补 gh-proxy/ghproxy 镜像 + 落后 1 个交易日即提示 + 新增「5日变化」列 + 数据窗口收到 2.5 年（体积 2.9MB→1.1MB，镜像从 18s 降到 5~7s）。页面壳变了必须升版本。 */   /* 2026-12-09 v79：国家队/股债取数改分层多源（快源+国内 GitHub 镜像），拿到更新的自动重绘。 */   /* v78：sha 通道。 */   /* 2026-12-09 v78：国家队/股债取数接入 jsDelivr @sha 通道（绕开 @main 12h 缓存），console 壳变了必须升版本。 */   /* v77：去掉 ETF 份额监控入口。 */   /* 2026-12-09 v77：去掉「ETF 份额监控 · 汇金口径」外链入口（用户要求，站点已下线），console 壳变了必须升版本。 */   /* v76：板块温度改云端日更，三源取最新 sector-fng-data.json 覆盖内嵌快照。 */   /* 2026-12-09 v76：板块温度改为云端日更——页面启动后从 raw/jsDelivr/同域三源取最新 sector-fng-data.json 覆盖内嵌快照，壳变了必须清旧缓存。 */   /* 2026-12-09 v75：板块温度手机版支持点击板块联动、图表拖动与键盘逐日查看，需清旧壳缓存。 */   /* ★2026-12-08 v72：工具导航去掉「ESP-V1 模拟盘每日记录」入口
   （用户 12-08 要求）。console.html 壳变了必须升版本，否则手机 PWA 继续吐旧壳、入口还在。
   ★2026-12-02 v71：espv1-daily 的 signal.json 改为三源取最新
   （同域快照 / GitHub raw / jsDelivr）——站点是发布时的静态快照，云端每天提交到仓库
   不会自动改线上文件，只读同域会「发布第二天就重新停更」。页面壳变了必须升版本。
   ★2026-12-02 v70：espv1-daily（ESP-V1 每日记录）改为「实盘优先 + 云端兜底」双数据源——
   页面新增 signal.json（云端每日复算）读取与来源提示条，index.html 变了必须升版本，
   否则老用户 PWA 可能吐旧壳、看不到「云端复算」卡与数据来源说明。
   ★2026-12-02 v69：①云端构建不再靠「叫醒另一个任务」，nt-trend / nt-trbond / leverage-history / fng 四个 workflow 各自内联跑 nt-trend-sync.js（去掉远程 dispatch 这条有 4 个静默失败点的链）；②stamp 新增 checkedAt / checkOk / lastOkAt，页面能区分「没新数据」「有新数据没构建」「压根没人跑」三种状态，链路停摆 48 小时即报警（周末豁免）；③stamp 有效性判定放宽到 checkedAt，首次建库不再误判检查失败。核心层注入两页，壳变了必须升版本。 */
var SHELL = [
  './',
  './console.html',
  './sector-fng/index.html',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE_VERSION).then(function (c) {
      /* 个别壳文件失败不阻塞安装（比如某图标暂时 404），逐个容错 */
      return Promise.all(SHELL.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return (k === CACHE_VERSION) ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var sameOrigin = (url.origin === self.location.origin);
  var isShell = sameOrigin && (
    url.pathname === '/' || url.pathname.endsWith('/') ||
    /console\.html$/.test(url.pathname) || /index\.html$/.test(url.pathname) ||
    /manifest\.webmanifest$/.test(url.pathname) ||
    /icon-(192|512)\.png$/.test(url.pathname) || /apple-touch-icon\.png$/.test(url.pathname)
  );
  if (!isShell) return;               /* 行情、API、其它静态资源一律透传 */
  if (req.headers.get('accept') && req.headers.get('accept').indexOf('text/html') > -1 &&
      !/\.html$/.test(url.pathname) && url.pathname !== '/' && !url.pathname.endsWith('/')) return;

  /* ★ 2026-11-23 改 network-first：页面壳（console.html 等）必须先取网络最新版，
     旧版 stale-while-revalidate 导致「刷新一次仍是旧页面、要刷两次才更新」，
     用户据此误判「功能没上线」。失败才回缓存（离线兜底）。 */
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone()
        caches.open(CACHE_VERSION).then(function (c) { c.put(req, copy) })
      }
      return res
    }).catch(function () {
      return caches.open(CACHE_VERSION).then(function (c) {
        return c.match(req, { ignoreSearch: false }).then(function (hit) {
          if (hit) return hit
          throw new Error('offline and no cache')
        })
      })
    })
  );
});
