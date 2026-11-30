(function () {
  if (window.__npeslScrollProgress) return;
  window.__npeslScrollProgress = true;

  function injectStyle() {
    if (document.getElementById('npesl-scroll-style')) return;
    var style = document.createElement('style');
    style.id = 'npesl-scroll-style';
    style.textContent = [
      '.sp-context{position:sticky;top:env(safe-area-inset-top,0px);z-index:30;padding-top:7px;',
      'background:var(--bg)}',
      '.sp-context-row{display:flex;align-items:center;gap:12px;min-height:36px;padding:4px 0}',
      '.sp-context-row .npesl-back{position:static;top:auto;margin:0;padding:5px 11px;',
      'display:inline-flex;align-items:center;min-height:40px;',
      'font-size:13px;line-height:1.2;flex:none}',
      '.sp-context-chips{display:none;min-width:0;flex:1;margin:0}',
      '.sp-context-second{display:flex;align-items:center;gap:8px;padding:0 0 4px}',
      '.sp-context-second .sp-action-right{margin-left:auto;flex:none}',
      'html.sp-chips-open .sp-context-chips{display:block}',
      '.sp-context-chips .chips{margin:0;padding:5px 0;gap:6px;',
      'max-height:min(40vh,240px);overflow-y:auto;overscroll-behavior:contain;',
      'align-content:flex-start}',
      '.sp-context-chips .chips button{min-height:40px;padding:8px 12px;font-size:14px}',
      '.sp-context-chips .chips button.sp-chip-back{color:var(--muted)}',
      '.sp-context-chips .chips button[aria-current="true"]{border-color:var(--accent);',
      'color:var(--accent)}',
      '.sp-context-path{display:flex;align-items:center;gap:7px;flex:1;min-width:0;',
      'font-size:14px;line-height:1.3}',
      '.sp-context-root,.sp-context-leaf{appearance:none;display:inline-flex;align-items:center;',
      'min-height:40px;padding:6px 10px;border:1px solid var(--rule);',
      'border-radius:var(--radius-pill, 999px);',
      'background:transparent;font:inherit;font-size:13px;line-height:1.45;',
      'cursor:pointer;text-align:left;flex:0 1 auto;min-width:0;max-width:100%;',
      'white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.sp-context-root{color:var(--muted)}',
      '.sp-context-leaf{color:var(--fg);font-weight:600}',
      '.sp-context-root:hover,.sp-context-leaf:hover{background:var(--surface);',
      'color:var(--accent);border-color:var(--accent)}',
      '.sp-context-sep{color:var(--muted);font-size:12px;flex:none}',
      '.sp-context-path[hidden]{display:none!important}',
      '.sp-context-root:focus-visible,.sp-context-leaf:focus-visible{outline:2px solid var(--ring, var(--accent));',
      'outline-offset:2px}',
      '.sp-context-mode{flex:none}',
      '.sp-context-mode .level1{margin:0;gap:3px}',
      '.sp-context-mode .level1 button{padding:6px 10px;min-height:40px;font-size:13px}',
      '.sp-inline{display:inline-flex;align-items:center;gap:6px;margin-left:auto;max-width:100%;',
      'padding:3px 4px;border:0;background:transparent;color:var(--muted);font:inherit;',
      'font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.sp-inline span{overflow:hidden;text-overflow:ellipsis}',
      '.sp-right{display:flex;align-items:center;gap:6px;margin-left:auto}',
      '.sp-right .sp-inline{margin-left:0;padding:3px 4px}',
      '.sp-icon-btn{display:none;align-items:center;justify-content:center;',
      'min-width:40px;min-height:40px;padding:0 9px;border:1px solid var(--rule);',
      'border-radius:var(--radius-control, 10px);background:var(--surface);',
      'color:var(--fg);font-size:13px;line-height:1;white-space:nowrap}',
      '.sp-icon-btn:hover{background:var(--hover)}',
      '.sp-icon-btn:active{background:var(--press)}',
      '.sp-context-chips{position:relative}',
      '@media(max-width:560px){.sp-context-row{flex-wrap:nowrap;gap:6px}',
      '.sp-context-row .npesl-back{padding:5px 8px;font-size:13px}',
      '.sp-voice-right .seg button{padding:6px 7px;font-size:13px}',
      '.sp-context-path{flex:1 1 auto;font-size:13px}',
      '.sp-context-chips .chips{flex:1;min-width:0;flex-wrap:nowrap;max-height:none;',
      'overflow-x:auto;overflow-y:hidden;padding-bottom:2px;',
      'scrollbar-width:none}',
      '.sp-context-chips .chips::-webkit-scrollbar{display:none}',
      '.sp-context-chips .chips button{flex:none}',
      '.sp-context-chips.sp-chips-hint::after{content:"›";position:absolute;',
      'right:0;top:6px;display:grid;place-items:center;width:26px;height:40px;',
      'background:var(--bg);border-left:1px solid var(--rule);',
      'color:var(--muted);font-size:20px;pointer-events:none}',
      '.sp-scrolled .sp-icon-btn{display:inline-flex}',
      '.sp-context-root{max-width:140px;padding:5px 7px;font-size:13px}',
      '.sp-context-sep,.sp-context-leaf{display:none}',
      '.sp-context-row.sp-has-back .sp-context-path{flex:1 1 130px}}',
      // 章节页没有横幅，返回胶囊不 sticky，免得压住粘性工具栏。
      '.sp-detail-back .npesl-back{position:static;top:auto;z-index:auto}',
      '@media(prefers-reduced-motion:reduce){.sp-context-fill{transition:none}}'
    ].join('');
    document.head.appendChild(style);
  }

  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else {
      fn();
    }
  }

  ready(function () {
    injectStyle();

    var isIndex = !!document.getElementById('view');
    var scope = isIndex ? document.getElementById('view') : document.querySelector('.entries');
    var page = document.querySelector('.page');
    if (!scope || !page) return;

    var context = null;
    var contextRoot = null;
    var contextSep = null;
    var contextLeaf = null;
    var chipHost = null;
    var inline = null;
    var inlinePos = null;
    var modeHost = null;

    if (isIndex) {
      context = document.createElement('header');
      context.className = 'sp-context';
      context.innerHTML = '<div class="sp-context-row"><div class="sp-context-path">' +
        '<button type="button" class="sp-context-root"></button>' +
        '<span class="sp-context-sep" aria-hidden="true">›</span>' +
        '<button type="button" class="sp-context-leaf"></button></div><div class="sp-context-mode"></div>' +
        '</div><div class="sp-context-second"></div>' +
        '<div class="sp-context-chips" id="sp-context-chips"></div>';
      var heading = page.querySelector('.searchbar') || page.querySelector('h1');
      if (heading) heading.insertAdjacentElement('afterend', context);
      // 部署时注入的返回胶囊也是 sticky，会压在横幅上：收进横幅首行，
      // 滚动时两者不再重叠，返回入口还一直在。
      var contextRow = context.querySelector('.sp-context-row');
      var back = page.querySelector('.npesl-back');
      if (back) {
        contextRow.classList.add('sp-has-back');
        contextRow.insertBefore(back, contextRow.firstChild);
      }
      modeHost = context.querySelector('.sp-context-mode');
      var modeGroup = document.querySelector('.level1');
      if (modeGroup && modeHost) {
        modeHost.appendChild(modeGroup);
        var modeButtons = modeGroup.querySelectorAll('[data-mode]');
        for (var m = 0; m < modeButtons.length; m++) {
          modeButtons[m].setAttribute('aria-controls', 'sp-context-chips');
        }
      }
      chipHost = context.querySelector('.sp-context-chips');
      var secondRow = context.querySelector('.sp-context-second');
      if (secondRow) {
        if (modeHost) secondRow.appendChild(modeHost);
        if (chipHost) secondRow.appendChild(chipHost);
      }
      var sceneChips = document.querySelector('[data-chips="scene"]');
      var particleChips = document.querySelector('[data-chips="particle"]');
      var themeChips = document.querySelector('[data-chips="theme"]');
      if (chipHost && sceneChips) chipHost.appendChild(sceneChips);
      if (chipHost && particleChips) chipHost.appendChild(particleChips);
      if (chipHost && themeChips) chipHost.appendChild(themeChips);
      if (chipHost) {
        var chipRows = chipHost.querySelectorAll('.chips');
        for (var c = 0; c < chipRows.length; c++) {
          chipRows[c].addEventListener('scroll', updateChipHint, { passive: true });
        }
      }
      var topbar = document.querySelector('.topbar');
      var voiceRight = document.createElement('div');
      voiceRight.className = 'sp-right sp-voice-right';
      var voice = topbar && topbar.querySelector('.seg');
      if (voice) voiceRight.appendChild(voice);
      contextRow.appendChild(voiceRight);

      // 手机端把主题切换和回到顶部放进吸顶条第二行，右下角不再压正文。
      // 沿用全站 theme.js 的 data-theme 与 localStorage 约定，不另造一套主题值。
      var actionRight = document.createElement('div');
      actionRight.className = 'sp-right sp-action-right';
      var themeBtn = document.createElement('button');
      themeBtn.type = 'button';
      themeBtn.className = 'sp-icon-btn sp-theme-btn';
      themeBtn.textContent = '主题';
      function paintThemeBtn() {
        var dark = document.documentElement.getAttribute('data-theme') === 'dark';
        themeBtn.setAttribute('aria-label', dark ? '切换到浅色主题' : '切换到深色主题');
        themeBtn.title = dark ? '切换到浅色主题' : '切换到深色主题';
      }
      themeBtn.addEventListener('click', function () {
        var root = document.documentElement;
        var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        root.setAttribute('data-theme', next);
        try { localStorage.setItem('npesl-theme', next); } catch (e) {}
        paintThemeBtn();
      });
      paintThemeBtn();

      var topBtn = document.createElement('button');
      topBtn.type = 'button';
      topBtn.className = 'sp-icon-btn sp-top-btn';
      topBtn.textContent = '↑ 顶部';
      topBtn.setAttribute('aria-label', '回到页面顶部');
      topBtn.addEventListener('click', function () {
        var reduce = window.matchMedia
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      });

      actionRight.appendChild(themeBtn);
      actionRight.appendChild(topBtn);
      if (secondRow) secondRow.appendChild(actionRight);
      else contextRow.appendChild(actionRight);
      if (topbar) topbar.remove();
      contextRoot = context.querySelector('.sp-context-root');
      contextSep = context.querySelector('.sp-context-sep');
      contextLeaf = context.querySelector('.sp-context-leaf');
      // 面包屑两段都是按钮：点分类回到上级，点主题跳到本节开头。
      // 页面自己的状态在 index.html 的 IIFE 里，这里只发事件，由它去跳。
      function navContext(kind) {
        var current = currentIndex();
        if (!current) return;
        var particleMode = mode() === 'particle';
        var detail = { kind: kind, particle: particleMode };
        if (particleMode) {
          detail.group = current.group.getAttribute('data-particle');
        } else {
          detail.cat = current.group.getAttribute('data-cat');
          detail.theme = current.theme ? current.theme.getAttribute('data-theme') : null;
          if (kind === 'leaf' && !detail.theme) return;
        }
        try {
          document.dispatchEvent(new CustomEvent('npesl:context', { detail: detail }));
        } catch (e) {}
      }
      contextRoot.addEventListener('click', function () {
        if (contextRoot.textContent) navContext('root');
      });
      contextLeaf.addEventListener('click', function () {
        if (contextLeaf.textContent) navContext('leaf');
      });
    } else {
      if (page.querySelector('.npesl-back')) {
        document.documentElement.classList.add('sp-detail-back');
      }
      inline = document.createElement('span');
      inline.className = 'sp-inline';
      inline.innerHTML = '<span></span>';
      var inlineHost = document.querySelector('.toolbar-audio')
        || document.querySelector('.toolbar');
      if (inlineHost) inlineHost.appendChild(inline);
      else page.insertBefore(inline, page.firstChild);
      inlinePos = inline.querySelector('span');
    }

    var groups = [];
    var rows = [];

    function clamp(n, min, max) {
      return Math.max(min, Math.min(max, n));
    }

    function visible(el) {
      return !!el && el.offsetParent !== null && el.style.display !== 'none';
    }

    function updateChipHint() {
      if (!chipHost) return;
      var rows = chipHost.querySelectorAll('.chips');
      var hint = false;
      for (var i = 0; i < rows.length; i++) {
        if (!rows[i].hidden && rows[i].scrollWidth > rows[i].clientWidth + 2) hint = true;
      }
      chipHost.classList.toggle('sp-chips-hint', hint);
    }

    function themeName(el) {
      var first = el.firstChild;
      var text = first && first.nodeType === 3 ? first.textContent : el.textContent;
      return (text || '').replace(/\s+/g, ' ').trim();
    }

    function lastAtOrAbove(list, y) {
      var lo = 0, hi = list.length - 1, ans = 0;
      while (lo <= hi) {
        var mid = (lo + hi) >> 1;
        if (list[mid].getBoundingClientRect().top <= y) {
          ans = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      return ans;
    }

    function mode() {
      var button = document.querySelector('[data-mode][aria-pressed="true"]');
      return button ? button.getAttribute('data-mode') : 'scene';
    }

    function categoryName(group, particleMode) {
      var data = window.COLLOCATION_INDEX || {};
      if (particleMode) {
        var particle = group.getAttribute('data-particle');
        var parts = data.particle || [];
        for (var i = 0; i < parts.length; i++) {
          if (parts[i].p === particle) return parts[i].label || parts[i].p;
        }
        return particle || '介词';
      }
      var cat = group.getAttribute('data-cat');
      var scenes = data.scene || [];
      for (var j = 0; j < scenes.length; j++) {
        if (scenes[j].id === cat) return scenes[j].zh;
      }
      return cat || '场景话题';
    }

    function cacheRows() {
      if (isIndex) {
        groups = Array.prototype.slice.call(scope.querySelectorAll('.group')).filter(visible);
        rows = [];
      } else {
        rows = Array.prototype.slice.call(scope.querySelectorAll('.entry')).filter(visible);
        groups = [];
      }
    }

    function currentIndex() {
      var particleMode = mode() === 'particle';
      if (!groups.length) return null;
      // 跳转落点停在横幅下 12px，判定阈值放宽到 14px，点完 chip 立刻算作当前主题。
      var anchorY = context ? context.getBoundingClientRect().bottom + 14 : 100;
      var group = groups[lastAtOrAbove(groups, anchorY)];
      if (particleMode) {
        var groupIndex = groups.indexOf(group);
        var nextGroup = groups[groupIndex + 1];
        return {
          group: group,
          theme: null,
          root: '介词',
          leaf: categoryName(group, true),
          start: group.getBoundingClientRect().top + window.scrollY,
          end: nextGroup
            ? nextGroup.getBoundingClientRect().top + window.scrollY
            : group.getBoundingClientRect().bottom + window.scrollY
        };
      }
      var groupThemes = Array.prototype.slice.call(group.querySelectorAll('.theme')).filter(visible);
      var theme = groupThemes.length ? groupThemes[lastAtOrAbove(groupThemes, anchorY)] : null;
      if (!theme) {
        return {
          group: group, theme: null, root: categoryName(group, false), leaf: '',
          start: group.getBoundingClientRect().top + window.scrollY,
          end: group.getBoundingClientRect().bottom + window.scrollY
        };
      }
      var themeIndex = groupThemes.indexOf(theme);
      var nextTheme = groupThemes[themeIndex + 1];
      return {
        group: group,
        theme: theme,
        root: categoryName(group, false),
        leaf: themeName(theme),
        start: theme.getBoundingClientRect().top + window.scrollY,
        end: nextTheme
          ? nextTheme.getBoundingClientRect().top + window.scrollY
          : group.getBoundingClientRect().bottom + window.scrollY
      };
    }

    function currentDetail() {
      if (!rows.length) return { index: 0, name: '' };
      var toolbar = document.querySelector('.toolbar');
      var anchorY = toolbar ? toolbar.getBoundingClientRect().bottom + 8 : 100;
      var index = lastAtOrAbove(rows, anchorY);
      var head = rows[index].querySelector('.entry-head .w');
      return { index: index, name: head ? head.textContent.trim() : '' };
    }

    function setContext(root, leaf, pct) {
      var rootText = root || '';
      if (rootText && rootText !== '场景话题' && rootText !== '介词') {
        rootText = '返回 ' + rootText;
      }
      contextRoot.textContent = rootText;
      contextLeaf.textContent = leaf || '';
      contextSep.hidden = !leaf;
      contextLeaf.hidden = !leaf;
    }

    // 第三级 chip（分类下的主题）跟着滚动高亮当前主题。
    function markThemeChip(theme) {
      if (!chipHost) return;
      var id = theme ? theme.getAttribute('data-theme') : '';
      var buttons = chipHost.querySelectorAll('[data-theme]');
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].setAttribute('aria-current',
          buttons[i].getAttribute('data-theme') === id ? 'true' : 'false');
      }
    }

    function update() {
      if (context) {
        context.classList.toggle('sp-scrolled', window.scrollY > 72);
        document.documentElement.style.setProperty('--sp-sticky-h',
          Math.round(context.getBoundingClientRect().height) + 'px');
        var searching = document.documentElement.getAttribute('data-collocation-view') === 'search';
        var path = context.querySelector('.sp-context-path');
        if (path) path.hidden = searching;
        if (searching) {
          markThemeChip(null);
          return;
        }
      }
      if (isIndex) {
        var current = currentIndex();
        if (!current) {
          setContext('场景话题', '全部', 0);
          markThemeChip(null);
          return;
        }
        var refY = window.scrollY + context.getBoundingClientRect().height + 8;
        var span = Math.max(1, current.end - current.start);
        if (mode() === 'particle') {
          setContext(current.leaf || current.root, '', (refY - current.start) / span);
          markThemeChip(null);
          return;
        }
        setContext(current.root, current.leaf, (refY - current.start) / span);
        markThemeChip(current.theme);
        return;
      }
      var info = currentDetail();
      inlinePos.textContent = info.name;
      inline.hidden = !info.name;
      inline.title = info.name;
    }

    function layout() {
      cacheRows();
      updateChipHint();
      update();
    }

    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        update();
      });
    }, { passive: true });
    document.addEventListener('npesl:view-change', update);

    window.addEventListener('resize', layout);

    if (window.ResizeObserver) {
      try { new ResizeObserver(layout).observe(document.body); } catch (e) {}
    }

    if (window.MutationObserver) {
      var timer = 0;
      var observer = new MutationObserver(function () {
        clearTimeout(timer);
        timer = setTimeout(layout, 80);
      });
      observer.observe(scope, { childList: true, subtree: true, attributes: true });
    }

    if (document.fonts && document.fonts.ready) {
      try { document.fonts.ready.then(layout).catch(function () {}); } catch (e) {}
    }
    layout();

    // 页面在布局完成后恢复保存的滚动位置；两脚本只通过事件通信。
    try {
      document.dispatchEvent(new CustomEvent('npesl:scroll-layout'));
    } catch (e) {}
  });
})();
