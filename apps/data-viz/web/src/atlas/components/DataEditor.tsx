import { useEffect, useReducer, useRef, type KeyboardEvent } from 'react';
import type { ChartEvent } from 'ztd-charts';
import type { ChartSpec } from 'ztd-charts';
import type { ChartRow } from '../data-tools';
import { getPreferredMetric } from '../data-tools';
import { initialPointDraft, pointDraftReducer, type PointEdit } from '../state';

/** Map a clicked chart mark to the table cell it came from. */
export function editTargetFor(
  event: ChartEvent<Record<string, unknown>>,
  rows: ChartRow[],
  spec: ChartSpec,
): { rowIndex: number; field: string } | null {
  const datum = event.datum as ChartRow | null;
  const rowIndex = datum ? rows.indexOf(datum) : event.index;
  if (rowIndex < 0 || rowIndex >= rows.length) return null;
  const row = rows[rowIndex];
  const numeric = Object.keys(row).filter((field) =>
    typeof row[field] === 'number' && Number.isFinite(row[field] as number),
  );
  if (!numeric.length) return null;
  const visible = event.value != null ? numeric.find((field) => row[field] === event.value) : undefined;
  if (visible) return { rowIndex, field: visible };
  const preferred = getPreferredMetric(spec, rows);
  return { rowIndex, field: numeric.includes(preferred) ? preferred : numeric[0] };
}

export function PointEditor({
  edit,
  onChange,
  onClose,
  onCancel,
}: {
  edit: PointEdit;
  onChange: (value: number) => void;
  onClose: () => void;
  onCancel: () => void;
}) {
  const [draftState, dispatch] = useReducer(pointDraftReducer, edit.value, initialPointDraft);
  const inputRef = useRef<HTMLInputElement>(null);
  const draft = draftState.text;
  const bad = draftState.invalid;

  useEffect(() => {
    dispatch({ type: 'sync', value: edit.value });
  }, [edit.value]);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const commit = (next: string) => {
    if (!next.trim()) {
      dispatch({ type: 'input', text: next, valid: false });
      return;
    }
    const parsed = Number(next);
    if (!Number.isFinite(parsed)) {
      dispatch({ type: 'input', text: next, valid: false });
      return;
    }
    dispatch({ type: 'input', text: next, valid: true });
    onChange(parsed);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className={`point-editor${bad ? ' is-bad' : ''}`}
      style={{ left: edit.x, top: edit.y }}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <span className="point-editor-label">{edit.label}</span>
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        value={draft}
        aria-label={`${edit.label} 的新数字`}
        aria-invalid={bad || undefined}
        onFocus={() => dispatch({ type: 'focus' })}
        onChange={(event) => commit(event.target.value)}
        onBlur={() => {
          dispatch({ type: 'blur' });
          onClose();
        }}
        onKeyDown={handleKeyDown}
      />
      <span className="point-editor-hint">
        {bad
          ? '这里要填数字'
          : `原值 ${edit.value}；输入时图表立即更新，取消可恢复。`}
      </span>
      <div
        className="point-editor-actions"
        onMouseDown={(event) => event.preventDefault()}
      >
        <button type="button" onClick={onCancel}>取消</button>
        <button type="button" className="is-primary" onClick={onClose}>完成</button>
      </div>
    </div>
  );
}
