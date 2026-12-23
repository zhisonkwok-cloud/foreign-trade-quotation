import type { PackingLine } from '../types';

/** Always English then Chinese, irrespective of the invoice's selected language. */
export function packingProductName(line: Pick<PackingLine, 'description' | 'descriptionZh'>): string {
  const en = line.description?.trim() || 'Product name pending';
  const zh = line.descriptionZh?.trim() || '中文品名待补充';
  return en === zh ? en : `${en}\n${zh}`;
}

export function packingMaterial(line: Pick<PackingLine, 'material' | 'materialZh'>): string {
  return `Material: ${line.material?.trim() || 'Pending confirmation'}\n材质：${line.materialZh?.trim() || '待确认'}`;
}
