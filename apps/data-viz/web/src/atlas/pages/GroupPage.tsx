import { useReducer } from 'react';

import type { AtlasIndex, Scene } from '../types';
import { loadGroup } from '../loader';
import { useAsync } from '../use-async';
import { filterExpressions, initialSceneFilter, sceneFilterReducer } from '../state';
import { A, Breadcrumb, Eyebrow, Section } from '../components/chrome';

const SCENE_LABEL: Record<Scene, string> = {
  academic: '学术写作',
  business: '商务汇报',
  everyday: '日常',
};

const FILTERS: { id: Scene | 'all'; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'academic', label: '学术写作' },
  { id: 'business', label: '商务汇报' },
  { id: 'everyday', label: '日常' },
];

const REGISTER_ZH: Record<string, string> = {
  neutral: '通用',
  formal: '正式',
  informal: '随便用',
};

function registerZh(value: string): string {
  return REGISTER_ZH[value] ?? value;
}

export function GroupPage({ index, id }: { index: AtlasIndex; id: string }) {
  const groupState = useAsync(() => loadGroup(id), id);
  const [scene, dispatchScene] = useReducer(sceneFilterReducer, initialSceneFilter);

  if (groupState.status === 'error') {
    return (
      <div className="page">
        <div className="state">
          <p>{groupState.error}</p>
          <A href="#/expressions" className="text-link">Back to expressions</A>
        </div>
      </div>
    );
  }

  if (groupState.status !== 'success') {
    return (
      <div className="page">
        <div className="state">
          <p>Loading the expressions…</p>
        </div>
      </div>
    );
  }

  const group = groupState.data;

  const view = filterExpressions(scene, group.expressions);
  const chartName = (chartId: string) =>
    index.charts.find((chart) => chart.id === chartId)?.name_en ?? chartId;

  return (
    <div className="page">
      <Breadcrumb items={[{ href: '#/expressions', label: '表达分类' }, { label: group.name_en }]} />
      <header className="group-head">
        <Eyebrow>Expressions</Eyebrow>
        <h1>{group.name_en}</h1>
        <p className="group-head-zh">{group.name_zh}</p>
        <p className="group-head-intro">{group.intro_zh}</p>
      </header>

      <div className="scene-filter" role="group" aria-label="Filter by context" data-scene={scene}>
        {FILTERS.map((filter) => (
          <button
            key={filter.id}
            type="button"
            className={`filter${scene === filter.id ? ' is-on' : ''}`}
            aria-pressed={scene === filter.id}
            onClick={() => dispatchScene({ type: 'select', value: filter.id })}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="expression-list">
        {view.empty ? (
          <div className="state">
            <p>这个分类下暂时没有这个场景的表达。</p>
            <button type="button" className="filter" onClick={() => dispatchScene({ type: 'reset' })}>
              看全部
            </button>
          </div>
        ) : null}
        {view.items.map((expression) => (
          <article className="expression" key={expression.id}>
            <header className="expression-head">
              <h2>{expression.head}</h2>
              <span className="expression-meaning">{expression.meaning_zh}</span>
              <span className="tags">
                <span className="tag">{registerZh(expression.register)}</span>
                {expression.scenes.map((item) => (
                  <span className="tag tag-scene" key={item}>
                    {SCENE_LABEL[item]}
                  </span>
                ))}
              </span>
            </header>
            <p className="pattern">
              <span>句型</span>
              {expression.pattern}
            </p>
            <div className="collocations">
              <span>常一起用的词</span>
              <ul>
                {expression.collocations.map((collocation) => (
                  <li key={collocation}>{collocation}</li>
                ))}
              </ul>
            </div>
            <div className="expression-examples">
              {expression.examples.map((example) => (
                <div className="expression-example" key={example.en}>
                  <p className="example-en">{example.en}</p>
                  <p className="example-zh">{example.zh}</p>
                  {example.chart ? (
                    <A href={`#/charts/${example.chart}`} className="example-chart">
                      在《{chartName(example.chart)}》里看这个说法 →
                    </A>
                  ) : null}
                </div>
              ))}
            </div>
            <p className="contrast">
              <span>对比</span>
              {expression.contrast_zh}
            </p>
            {expression.caution_zh ? (
              <p className="caution">
                <span>注意</span>
                {expression.caution_zh}
              </p>
            ) : null}
          </article>
        ))}
      </div>

      {group.charts.length ? (
        <Section kicker="In use" title="用到这个说法的图" titleEn="See the language on real charts">
          <div className="chip-row">
            {group.charts.map((item) => (
              <A key={item.chart} href={`#/charts/${item.chart}`} className="chip">
                {chartName(item.chart)}
              </A>
            ))}
          </div>
        </Section>
      ) : null}

      <div className="page-end">
        <A href="#/expressions" className="text-link">← 回到表达分类</A>
      </div>
    </div>
  );
}
