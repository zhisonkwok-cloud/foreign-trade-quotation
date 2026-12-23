import type { TradeDocument } from './documentModel';

export const documentPalette = {
  accent: '#164D40', ink: '#22332D', muted: '#56665E', line: '#D7E1DA', pale: '#F0F5F1',
};

/** Group the existing export fields without changing any stored business data. */
export function documentFieldGroups(document: TradeDocument) {
  const seller = document.fields.slice(0, 6).filter(([label, value]) =>
    !(label === 'Seller' && value === document.profile.companyName));
  const buyer = document.fields.slice(6, 13);
  const details = document.fields.slice(13).filter(([label, value]) => {
    if (label !== 'Prepared by') return true;
    seller.push([label, value]);
    return false;
  });
  return { seller, buyer, details };
}

export const documentMeta = (document: TradeDocument): [string, string][] => [
  ['DOCUMENT NO.', document.number], ['ISSUE DATE', document.date], ['CURRENCY', document.currency],
];

// Short terms and bank details can share a row; long contractual text keeps full width.
export function hasCompactClosingSections(document: TradeDocument) {
  return document.sections.length === 2 && document.sections.every(section =>
    section.fields.some(([,value])=>Boolean(value)) &&
    section.fields.reduce((size,[label,value])=>size+label.length+value.length,0)<650 &&
    section.fields.every(([,value])=>value.length<260&&value.split('\n').length<=4));
}

export interface PrintRowGroup { start: number; end: number }

/** Excel has no keep-with-next setting: explicit breaks preserve logical row groups at 100% print size. */
export function spreadsheetPageBreaks(heights: number[], headerRow: number, groups: PrintRowGroup[], pageHeight = 530) {
  const ranges: PrintRowGroup[] = [];
  for (const group of [...groups].sort((a,b)=>a.start-b.start)) {
    const previous = ranges[ranges.length-1];
    if (previous && group.start <= previous.end) previous.end = Math.max(previous.end,group.end);
    else ranges.push({...group});
  }
  const byStart = new Map(ranges.map(group=>[group.start,group.end]));
  const breaks: number[] = [];
  let used = 0;
  for (let row = 1; row <= heights.length;) {
    const end = byStart.get(row) ?? row;
    const height = heights.slice(row-1,end).reduce((sum,value)=>sum+value,0);
    if (used && used+height > pageHeight) {
      breaks.push(row-1);
      used = heights[headerRow-1] ?? 0;
    }
    used += height;
    row = end+1;
  }
  return breaks;
}
