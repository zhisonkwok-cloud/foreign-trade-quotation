import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { FileSearch, PencilLine } from 'lucide-react';

type View = 'edit' | 'preview';

export function DocumentWorkspace({ editor, preview, summary }: {
  editor: (active: boolean) => ReactNode;
  preview: (active: boolean) => ReactNode;
  summary: ReactNode;
}) {
  const [view, setView] = useState<View>('edit');
  const [openedPreview, setOpenedPreview] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const positions = useRef<Partial<Record<View, number>>>({});
  const pendingScroll = useRef<number | undefined>(undefined);

  const switchView = (next: View) => {
    if (next === view) return;
    positions.current[view] = window.scrollY;
    pendingScroll.current = positions.current[next]
      ?? Math.max(0, (root.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 12);
    if (next === 'preview') setOpenedPreview(true);
    setView(next);
  };

  useLayoutEffect(() => {
    if (pendingScroll.current === undefined) return;
    window.scrollTo(0, pendingScroll.current);
    pendingScroll.current = undefined;
  }, [view]);

  return <div className="document-workspace" ref={root}>
    <div className="workspace-modebar">
      <div className="workspace-mode-switch" role="group" aria-label="编辑与预览">
        <button type="button" aria-pressed={view === 'edit'} className={view === 'edit' ? 'active' : ''} onClick={() => switchView('edit')}><PencilLine size={17}/>填写信息</button>
        <button type="button" aria-pressed={view === 'preview'} className={view === 'preview' ? 'active' : ''} onClick={() => switchView('preview')}><FileSearch size={17}/>预览与导出</button>
      </div>
      <div className="workspace-mode-summary">{summary}</div>
    </div>
    {/* Keep editor state and page numbers when switching; only the active view is visible. */}
    <div className="document-view editor-view" hidden={view !== 'edit'} role="region" aria-label="单据信息编辑">{editor(view === 'edit')}</div>
    {openedPreview ? <div className="document-view preview-view" hidden={view !== 'preview'} role="region" aria-label="单据预览与导出">{preview(view === 'preview')}</div> : null}
  </div>;
}
