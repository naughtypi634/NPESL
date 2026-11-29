import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';

import { loadIndex } from './loader';
import { useAsync } from './use-async';
import { parseHash, type Route } from './state';
import { Home } from './pages/Home';
import { Charts } from './pages/Charts';
import { Expressions } from './pages/Expressions';
import { GroupPage } from './pages/GroupPage';
import { Contexts } from './pages/Contexts';

// 图表详情和场景详情才需要 ztd-charts；目录页只加载静态预览图。
const ChartPage = lazy(() => import('./pages/ChartPage').then((module) => ({ default: module.ChartPage })));
const ContextPage = lazy(() => import('./pages/ContextPage').then((module) => ({ default: module.ContextPage })));
import { A } from './components/chrome';

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

function sectionOf(route: Route): string {
  if (route.view === 'charts' || route.view === 'chart') return 'charts';
  if (route.view === 'expressions' || route.view === 'group') return 'expressions';
  if (route.view === 'contexts' || route.view === 'context') return 'contexts';
  return '';
}

export default function App() {
  const indexState = useAsync(loadIndex, 'index');
  const index = indexState.status === 'success' ? indexState.data : null;
  const route = useRoute();
  const active = sectionOf(route);
  const mainRef = useRef<HTMLElement>(null);
  const missingView = (
    <div className="state">
      <p>这个地址没有对应的页面。</p>
      <a
        href="#/charts"
        style={{ display: 'inline-block', marginTop: 18, fontSize: 24, fontWeight: 600 }}
      >
        去看图表目录
      </a>
    </div>
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [route]);

  const nav = useMemo(
    () => [
      { id: 'charts', href: '#/charts', label: '看图表' },
      { id: 'expressions', href: '#/expressions', label: '学表达' },
      { id: 'contexts', href: '#/contexts', label: '看场景' },
    ],
    [],
  );

  let main;
  if (indexState.status === 'error') {
    main = (
      <div className="state">
        <p>{indexState.error}</p>
      </div>
    );
  } else if (!index) {
    main = (
      <div className="state">
        <p>正在打开图鉴…</p>
      </div>
    );
  } else if (route.view === 'home') {
    main = <Home index={index} />;
  } else if (route.view === 'charts') {
    main = <Charts index={index} />;
  } else if (route.view === 'chart') {
    // 地址栏里的 id 是这一页状态的主人：换图、换分组时整页重建，不留下上一页的输入框和筛选。
    main = <ChartPage key={route.id} index={index} id={route.id} />;
  } else if (route.view === 'expressions') {
    main = <Expressions index={index} />;
  } else if (route.view === 'group') {
    main = <GroupPage key={route.id} index={index} id={route.id} />;
  } else if (route.view === 'missing') {
    main = missingView;
  } else if (route.view === 'contexts') {
    main = <Contexts index={index} />;
  } else if (route.view === 'context') {
    main = <ContextPage key={route.id} index={index} id={route.id} />;
  } else {
    const unreachable: never = route;
    void unreachable;
    main = missingView;
  }

  return (
    <div className="atlas">
      <button
        type="button"
        className="skip"
        style={{ border: 0, color: 'var(--fg)', cursor: 'pointer' }}
        onClick={() => {
          const el = mainRef.current;
          if (!el) return;
          el.focus();
          el.scrollIntoView();
        }}
      >
        跳到正文
      </button>
      <header className="topbar">
        <A href="#/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="brand-name">数据英语图鉴</span>
        </A>
        <nav className="nav" aria-label="栏目">
          {nav.map((item) => (
            <a
              key={item.id}
              href={item.href}
              className={`nav-link${active === item.id ? ' is-active' : ''}`}
              aria-current={active === item.id ? 'page' : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1}>
        <Suspense fallback={<div className="state"><p>正在打开图表…</p></div>}>{main}</Suspense>
      </main>
      <footer className="foot">
        <span>{index?.site.title_en ?? 'Data Visualization × English Expression Atlas'}</span>
        <span className="foot-note">{index?.site.footer_note ?? 'Demo data · 模拟数据'}</span>
      </footer>
    </div>
  );
}
