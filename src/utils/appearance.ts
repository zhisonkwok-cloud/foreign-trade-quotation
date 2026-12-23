export const palettes = [
  {id:'navy',name:'藏蓝雾灰',note:'沉稳商务 · 推荐',main:'#243650',soft:'#E9EEF5',bg:'#F4F6F9',side:'#EDF1F6',row:'#F7F9FC'},
  {id:'blue',name:'清爽科技蓝',note:'明快清晰',main:'#2457C5',soft:'#EAF0FC',bg:'#F5F7FC',side:'#EEF2FA',row:'#F7F9FE'},
  {id:'graphite',name:'石墨银灰',note:'中性克制',main:'#343D48',soft:'#ECEEF1',bg:'#F6F7F8',side:'#EFF1F3',row:'#F8F9FA'},
  {id:'copper',name:'暖灰铜棕',note:'温暖工程感',main:'#80573C',soft:'#F2EDE7',bg:'#F8F6F3',side:'#F1EEEA',row:'#FAF8F5'},
  {id:'slate',name:'雾霾蓝',note:'柔和耐看',main:'#49647D',soft:'#EAF0F4',bg:'#F5F7F9',side:'#EDF1F4',row:'#F8FAFC'},
  {id:'plum',name:'雅致紫',note:'低饱和质感',main:'#665173',soft:'#F0EBF4',bg:'#F8F6FA',side:'#F0EDF4',row:'#FBF9FC'},
  {id:'wine',name:'酒红米灰',note:'精致稳重',main:'#803E4D',soft:'#F5EAED',bg:'#FAF7F7',side:'#F4EEF0',row:'#FCF9FA'},
  {id:'ocean',name:'海湾蓝',note:'清透专业',main:'#25677C',soft:'#E7F1F5',bg:'#F3F8FA',side:'#EAF2F5',row:'#F7FBFC'},
  {id:'classic',name:'经典墨绿',note:'原版配色',main:'#255C46',soft:'#E7EFE8',bg:'#F4F6F3',side:'#EDF1EB',row:'#F7F9F6'},
] as const;
export type PaletteId = typeof palettes[number]['id'];
export type HeaderStyle = 'solid'|'soft'|'line';
export interface Appearance {system:PaletteId;document:PaletteId|'follow';header:HeaderStyle}
export interface DocumentAppearance {palette:PaletteId;header:HeaderStyle}
export const defaultAppearance:Appearance={system:'navy',document:'follow',header:'solid'};
const isPalette=(id:unknown):id is PaletteId=>palettes.some(p=>p.id===id);
export function normalizeAppearance(value?:Partial<Appearance>|null):Appearance {
  return {system:isPalette(value?.system)?value.system:'navy',document:value?.document==='follow'||isPalette(value?.document)?value.document:'follow',header:['solid','soft','line'].includes(value?.header??'')?value!.header!:'solid'};
}
export const paletteFor=(id:unknown)=>palettes.find(p=>p.id===id)??palettes[0];
export function documentAppearance(value?:Appearance):DocumentAppearance {
  const a=normalizeAppearance(value);return {palette:a.document==='follow'?a.system:a.document,header:a.header};
}
export function documentColors(value?:DocumentAppearance) {
  // Standalone legacy callers retain their previous colors; app callers pass a snapshot.
  const p=value?paletteFor(value.palette):paletteFor('classic');
  const accent=!value?'#164D40':p.main;
  const header=value?.header??'solid';
  return {accent,pale:p.soft,line:'#DCE1E7',ink:'#26313E',muted:'#5D6877',headFill:header==='solid'?accent:header==='soft'?p.soft:'#FFFFFF',headText:header==='solid'?'#FFFFFF':accent};
}
