import { ArchiveRestore, Trash2 } from 'lucide-react';
import type { DocumentTrashItem } from '../types';
import { trashDocumentCount } from '../utils/trash';

export function TrashView({
  items,
  onRestore,
  onDeleteForever,
  onEmpty,
}: {
  items: DocumentTrashItem[];
  onRestore: (item: DocumentTrashItem) => void;
  onDeleteForever: (item: DocumentTrashItem) => void;
  onEmpty: () => void;
}) {
  return (
    <section className="library-panel trash-view">
      <div className="library-header">
        <div><h1>回收站</h1><p>报价、PI、CI 和装箱单删除后会保留在这里，直到主动永久清理。</p></div>
        <div className="library-header-actions"><strong>{items.length} 组</strong><button className="button danger-button" type="button" disabled={!items.length} onClick={onEmpty}><Trash2 size={16} />清空回收站</button></div>
      </div>
      {items.length ? (
        <div className="trash-list">
          {[...items].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)).map((item) => (
            <article className="trash-card" key={item.id}>
              <div className="trash-card-icon"><Trash2 size={20} /></div>
              <div className="trash-card-main"><strong>{item.title}</strong><span>{trashDocumentCount(item)} 份业务文件 · 删除人 {item.deletedBy}</span><small>{new Date(item.deletedAt).toLocaleString('zh-CN')}</small></div>
              <div className="trash-card-actions"><button className="button ghost" type="button" onClick={() => onRestore(item)}><ArchiveRestore size={16} />恢复</button><button className="button quiet danger" type="button" onClick={() => onDeleteForever(item)}>永久删除</button></div>
            </article>
          ))}
        </div>
      ) : <div className="table-empty"><Trash2 size={28} /><strong>回收站为空</strong><span>删除的业务单据会保留在这里。</span></div>}
    </section>
  );
}
