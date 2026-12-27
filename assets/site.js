// 第一版 SPA。站内页面和中文备注都在 index.html，双击即可浏览。
// 地址格式为 #/页面名/可选段落名，例如 #/lab_report/video。
(() => {
  const home = document.querySelector('[data-page="home"]');
  const pages = new Map([[home.dataset.page, home]]);
  const description = document.querySelector('meta[name="description"]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const positions = new Map();
  const initialized = new WeakSet();
  let current = home;
  let entry;
  let nextId = Date.now();
  let dark = matchMedia('(prefers-color-scheme: dark)').matches;
  try {
    const mode = localStorage.getItem('reading-mode');
    if (mode) dark = mode === 'dark';
  } catch {}

  // 第一次访问才创建对应页面，避免在首页提前加载视频。再次访问时保留游戏分类筛选状态。
  for (const template of document.querySelectorAll('template[data-page]')) {
    pages.set(template.dataset.page, template);
    template.remove();
  }
  function pageFor(name) {
    const source = pages.get(name) || home;
    if (!(source instanceof HTMLTemplateElement)) return source;
    const page = document.createElement('div');
    Object.assign(page.dataset, source.dataset);
    page.append(source.content);
    pages.set(name, page);
    return page;
  }

  // 同一个开关随页面移动，保留用户选择的模式。首次访问跟随系统配色。
  const theme = document.getElementById('theme');
  let themeTimer;
  function updateTheme(animate = false) {
    if (animate && !reduced.matches) {
      document.body.classList.add('theme-changing');
      clearTimeout(themeTimer);
      themeTimer = setTimeout(() => document.body.classList.remove('theme-changing'), 450);
    }
    document.body.classList.toggle('dark', dark);
    theme.title = dark ? '切换到浅色模式' : '切换到深色模式';
    theme.setAttribute('aria-label', theme.title);
  }
  theme.addEventListener('click', () => {
    dark = !dark;
    updateTheme(true);
    try { localStorage.setItem('reading-mode', dark ? 'dark' : 'light'); } catch {}
  });

  // 个人简历和首页进入的游戏经历页共用同一份清单，分类筛选不影响简历。
  function fillResumeGames(list) {
    for (const group of pageFor('sts2').querySelectorAll('.games section')) {
      const title = document.createElement('dt');
      const games = document.createElement('dd');
      title.textContent = group.querySelector('h2').textContent;
      games.textContent = group.querySelector('p').textContent;
      list.append(title, games);
    }
  }

  function makeFilters(panel) {
    const filters = panel.querySelector('#filters');
    const groups = [...panel.querySelectorAll('.games section')];
    ['全部', ...groups.map(g => g.querySelector('h2').textContent)].forEach((label, index) => {
      const button = document.createElement('button');
      button.textContent = label;
      button.setAttribute('aria-pressed', index === 0);
      button.onclick = () => {
        groups.forEach((group, i) => group.hidden = index > 0 && index !== i + 1);
        for (const item of filters.children) item.setAttribute('aria-pressed', item === button);
      };
      filters.append(button);
    });
  }

  // 两个项目共用 B 站播放器。点击封面才加载，离开时停止播放并恢复封面。
  function initProjectVideo(panel) {
    const figure = panel.querySelector('.project-video');
    if (!figure) return;
    const poster = figure.querySelector('.poster');
    const cover = poster.querySelector('img');
    const screen = figure.querySelector('.screen');
    const link = figure.querySelector('.movie-head a');
    const showCover = () => { if (cover.naturalWidth) cover.classList.add('ready'); };
    cover.addEventListener('load', showCover);
    showCover();
    poster.addEventListener('click', () => {
      const id = link.href.match(/BV[0-9A-Za-z]+/)?.[0];
      if (!id) return link.click();
      const player = document.createElement('iframe');
      player.title = poster.getAttribute('aria-label');
      player.src = 'https://player.bilibili.com/player.html?bvid=' + id + '&page=1&autoplay=1&high_quality=1&danmaku=0';
      player.allow = 'autoplay; fullscreen; picture-in-picture';
      player.allowFullscreen = true;
      poster.hidden = true;
      screen.append(player);
    });
    panel.addEventListener('leave-page', () => {
      screen.querySelector('iframe')?.remove();
      poster.hidden = false;
    });
  }

  // 每个页面的事件只绑定一次。
  function initialize(panel) {
    if (initialized.has(panel)) return;
    panel.querySelectorAll('[data-year]').forEach(el => el.textContent = new Date().getFullYear());
    panel.querySelector('main').tabIndex = -1;
    if (location.protocol === 'file:') {
      panel.querySelectorAll('a[download]').forEach(link => {
        if (!/\.(pdf|svg)$/i.test(link.pathname)) return;
        link.removeAttribute('download');
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = link.textContent.replace('↓　','').replace('下载','').replace(' ↓','') + ' · 打开 / 另存 ↗';
      });
    }
    panel.querySelector('#print')?.addEventListener('click', () => window.print());
    initProjectVideo(panel);
    if (panel.dataset.page === 'resume') fillResumeGames(panel.querySelector('.game-list dl'));
    if (panel.dataset.page === 'sts2') makeFilters(panel);
    initialized.add(panel);
  }

  // 保留首页原有的 #projects 等旧锚点，兼容直接打开、刷新、前进和后退。
  history.scrollRestoration = 'manual';
  function readRoute() {
    const hash = location.hash;
    const [, name, section] = hash.startsWith('#/') ? hash.split('/') : ['', 'home', hash.slice(1)];
    const panel = pageFor(name);
    const target = section && [...panel.querySelectorAll('[id]')].find(el => el.id === section);
    let id = history.state?.pageEntry;
    if (id == null) {
      id = ++nextId;
      history.replaceState({pageEntry:id}, '');
    }
    return {panel, target, id};
  }

  function showPage({panel, target, id}) {
    const changed = panel !== current;
    if (entry !== undefined && id !== entry) positions.set(entry, scrollY);
    const restore = id !== entry && positions.has(id);
    const behavior = changed || restore || entry === undefined || reduced.matches ? 'instant' : 'smooth';
    if (changed) {
      current.dispatchEvent(new Event('leave-page'));
      panel.querySelector('.top').append(theme);
      current.replaceWith(panel);
      current = panel;
    }
    document.body.className = current.dataset.style;
    document.title = current.dataset.title;
    description.content = current.dataset.description;
    initialize(current);
    updateTheme();
    if (target?.id === 'main' || (changed && entry !== undefined)) {
      current.querySelector('main').focus({preventScroll:true});
    }
    if (target && !restore) target.scrollIntoView({behavior, block:'start'});
    else window.scrollTo({top:restore ? positions.get(id) : 0, behavior});
    entry = id;
  }

  // 遮罩独立于页面，升到顶后才更换内容。升降速度见 site.css 末尾。
  const wipe = document.querySelector('.wipe');
  const holdDuration = 180; // 完全遮住页面后停留的毫秒数。
  let navigation = 0;
  async function moveCurtain(up) {
    wipe.classList.toggle('raised', up);
    const motion = wipe.getAnimations().find(a => a.transitionProperty === 'transform');
    if (motion) await motion.finished.catch(() => {});
  }

  async function render() {
    const route = readRoute();
    const request = ++navigation;
    // 初次加载、同页锚点和系统要求减少动态效果时直接定位。
    if (entry === undefined || route.panel === current || reduced.matches || document.hidden || !wipe.getAnimations) {
      wipe.classList.remove('active', 'raised');
      showPage(route);
      return;
    }

    // 连续点击、前进或后退时，新请求接管遮罩，旧请求不再更换页面。
    wipe.classList.add('active');
    try {
      await moveCurtain(true);
      if (request !== navigation) return;
      showPage(route);
      await new Promise(resolve => setTimeout(resolve, holdDuration));
      if (request !== navigation) return;
      await moveCurtain(false);
    } finally {
      if (request === navigation) wipe.classList.remove('active', 'raised');
    }
  }

  // 原生哈希链接允许复制地址、在新标签页打开，并且不会重新加载主文档。
  document.addEventListener('click', event => {
    const a = event.target.closest('a[href^="#/"]');
    if (!a || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.altKey || event.button !== 0 || a.target || a.hasAttribute('download')) return;
    if (a.hash === location.hash) {
      event.preventDefault();
      render();
    }
  });
  window.addEventListener('hashchange', render);
  render();
})();
