import { Download, FileUp, LoaderCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import { downloadCsvTemplate } from '../utils/importers';

interface ImportControlsProps {
  label: string;
  templateName: string;
  templateContent: string;
  onImport: (file: File) => Promise<void>;
}

export function ImportControls({
  label,
  templateName,
  templateContent,
  onImport,
}: ImportControlsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      await onImport(file);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="import-controls">
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
      <button
        className="button ghost"
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? <LoaderCircle className="spin" size={16} /> : <FileUp size={16} />}
        <span>{busy ? '正在解析…' : label}</span>
      </button>
      <button
        className="button quiet"
        type="button"
        onClick={() => downloadCsvTemplate(templateName, templateContent)}
      >
        <Download size={15} />
        <span>下载模板</span>
      </button>
    </div>
  );
}
