import { Check, Copy, FileCheck2, Plus, Save, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { BusinessRule, ProductCategory, Quote, RuleCondition, RuleSet } from '../types';
import { createInitialRuleSet, duplicateRuleSet, evaluateQuoteRules } from '../utils/rules';

const createId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const emptyRule = (): BusinessRule => ({
  id: createId('rule'),
  code: 'local-rule',
  title: '新规则',
  body: '请填写这条规则需要提示的内部事项。',
  internalNote: '',
  enabled: true,
  order: 100,
  severity: 'info',
  effect: 'notice',
  scope: {},
  conditionMode: 'all',
  conditions: [],
  origin: 'local',
});

const emptyRuleSet = (categories: ProductCategory[], actor: string) => {
  const baseline = createInitialRuleSet(categories, actor);
  return {
    ...baseline,
    id: createId('ruleset'),
    name: '新规则草稿',
    version: 1,
    changeReason: '',
    rules: [emptyRule()],
  };
};

const conditionDescription = (conditions: RuleCondition[]) => conditions.length
  ? conditions.map((condition) => `${condition.field} ${condition.operator} ${condition.value}`).join('；')
  : '无额外条件';

const syntheticQuote = (): Quote => ({
  id: 'TEST-rule-preview',
  quoteNo: 'TEST-RULE-001',
  piNo: '',
  customerId: 'TEST-customer',
  owner: 'TEST Operator',
  type: 'Budget Quote',
  tradeTerm: 'FOB',
  paymentTerm: '100% T/T advance',
  status: 'Draft',
  validUntil: '2026-12-31',
  lines: [{
    id: 'TEST-line', productId: 'TEST-product', categoryId: 'TEST-category',
    categorySnapshot: { id: 'TEST-category', name: 'TEST Category', state: 'known' },
    description: 'TEST panel', descriptionZh: '测试板', specification: 'TEST', quantity: 100, unit: 'pcs', unitPrice: 10,
  }],
  freight: 20,
  discount: -500.01,
  remark: '',
  profileId: 'TEST-profile',
  profileSnapshot: {
    id: 'TEST-profile', name: 'TEST Profile', version: 1, versionUpdatedAt: '2026-09-25T00:00:00.000Z',
    companyName: 'TEST Seller', companyNameZh: '', logoDataUrl: '', website: '', address: '', contactName: 'TEST Operator', email: 'operator@example.test', phone: '', beneficiary: 'TEST Seller', bankName: '', bankAddress: '', swiftCode: '', accountNo: '', currency: 'USD', paymentNote: '',
  },
  createdAt: '2026-09-25T00:00:00.000Z',
  updatedAt: '2026-09-25T00:00:00.000Z',
});

export function RuleManagerView({
  ruleSets,
  categories,
  actor,
  onSaveDraft,
  onCreateDraft,
  onPublish,
}: {
  ruleSets: RuleSet[];
  categories: ProductCategory[];
  actor: string;
  onSaveDraft: (ruleSet: RuleSet) => void;
  onCreateDraft: (ruleSet: RuleSet) => RuleSet;
  onPublish: (id: string, reason: string) => void;
}) {
  const [selectedId, setSelectedId] = useState(() => {
    const newest = [...ruleSets].sort((left, right) => right.version - left.version);
    return newest.find((item) => item.status === 'draft')?.id
      ?? newest.find((item) => item.status === 'published')?.id
      ?? newest[0]?.id
      ?? '';
  });
  const selected = ruleSets.find((item) => item.id === selectedId) ?? ruleSets[0];
  const [editing, setEditing] = useState<RuleSet>();
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!selected) return;
    setEditing({ ...selected, rules: selected.rules.map((rule) => ({ ...rule, scope: { ...rule.scope }, conditions: rule.conditions.map((condition) => ({ ...condition })) })) });
  }, [selected]);

  const preview = useMemo(() => {
    if (!editing) return undefined;
    return evaluateQuoteRules(syntheticQuote(), [{ ...editing, status: 'published' }], categories, 'submit');
  }, [categories, editing]);

  if (!editing || !selected) return null;
  const readOnly = editing.status !== 'draft';
  const patch = (next: Partial<RuleSet>) => setEditing((current) => current ? { ...current, ...next } : current);
  const updateRule = (id: string, patchRule: Partial<BusinessRule>) => setEditing((current) => current ? {
    ...current,
    rules: current.rules.map((rule) => rule.id === id ? { ...rule, ...patchRule } : rule),
  } : current);
  const removeRule = (id: string) => setEditing((current) => current && current.rules.length > 1 ? {
    ...current,
    rules: current.rules.filter((rule) => rule.id !== id),
  } : current);
  const save = () => {
    if (!editing.name.trim() || !editing.rules.every((rule) => rule.code.trim() && rule.title.trim() && rule.body.trim())) {
      setNotice('请填写规则集名称以及每条规则的代码、标题和说明。');
      return;
    }
    onSaveDraft({ ...editing, name: editing.name.trim(), updatedAt: new Date().toISOString(), updatedBy: actor });
    setNotice('本机规则草稿已保存。');
  };
  const publish = () => {
    if (!editing.changeReason.trim()) {
      setNotice('发布前请填写变更原因。');
      return;
    }
    onSaveDraft({ ...editing, updatedAt: new Date().toISOString(), updatedBy: actor });
    onPublish(editing.id, editing.changeReason);
    setNotice('已发布本机规则版本；旧发布版本已转为停用历史。');
  };
  const duplicate = () => {
    const next = duplicateRuleSet(selected, actor);
    const created = onCreateDraft(next);
    setSelectedId(created.id);
    setNotice('已创建可编辑副本。');
  };
  const createDraft = () => {
    const next = emptyRuleSet(categories, actor);
    const created = onCreateDraft(next);
    setSelectedId(created.id);
    setNotice('已创建新规则草稿。');
  };

  return (
    <section className="library-panel rule-manager">
      <div className="library-header">
        <div><h1>通用规则</h1><p>本机规则管理：用于提示、内部复核标记和提交阻断，不是多人后台、权限系统或经理审批。</p></div>
        <div className="library-header-actions"><button className="button ghost" type="button" onClick={createDraft}><Plus size={16} />新建草稿</button><button className="button quiet" type="button" onClick={duplicate}><Copy size={16} />复制为草稿</button></div>
      </div>
      {notice ? <div className="settings-notice" role="status"><Check size={16} />{notice}</div> : null}
      <div className="rule-manager-layout">
        <aside className="rule-set-list" aria-label="规则版本">
          {[...ruleSets].sort((left, right) => right.version - left.version).map((ruleSet) => <button key={ruleSet.id} className={ruleSet.id === selectedId ? 'active' : ''} type="button" onClick={() => setSelectedId(ruleSet.id)}><strong>v{ruleSet.version} · {ruleSet.name}</strong><span>{ruleSet.status === 'published' ? '已发布' : ruleSet.status === 'retired' ? '已停用' : '草稿'}</span></button>)}
        </aside>
        <div className="rule-editor">
          <div className="rule-editor-heading"><div><strong>{readOnly ? `${editing.status === 'published' ? '已发布' : '已停用'}版本 v${editing.version}` : '编辑草稿'}</strong><span>{readOnly ? '历史版本不可就地修改；请复制为新草稿。' : '规则将在发布后替代旧版内置提示。'}</span></div>{!readOnly ? <button className="button primary" type="button" onClick={save}><Save size={16} />保存草稿</button> : null}</div>
          <fieldset disabled={readOnly} className="rule-editor-fields">
            <div className="guided-form-grid">
              <label className="field-wide">规则集名称<input value={editing.name} onChange={(event) => patch({ name: event.target.value })} /></label>
              <label className="field-wide">变更原因 *<input value={editing.changeReason} onChange={(event) => patch({ changeReason: event.target.value })} placeholder="例如：确认 USD 折扣阈值" /></label>
            </div>
            <div className="rule-list">
              {editing.rules.map((rule, index) => <RuleEditor key={rule.id} rule={rule} index={index} categories={categories} onChange={(next) => updateRule(rule.id, next)} onRemove={() => removeRule(rule.id)} removable={editing.rules.length > 1} />)}
            </div>
            <button className="button ghost" type="button" onClick={() => patch({ rules: [...editing.rules, { ...emptyRule(), order: (editing.rules.length + 1) * 10 }] })}><Plus size={16} />新增规则</button>
          </fieldset>
          <div className="rule-preview"><div><FileCheck2 size={18} /><strong>匿名样例预览</strong><span>TEST USD 折扣 -500.01，产品为已知 TEST 分类。</span></div><ul>{preview?.results.filter((result) => result.source === 'rule').map((result) => <li key={result.id}><b>{result.title}</b><span>{result.effect === 'require_review' ? '需内部复核' : result.effect === 'block' ? '阻断提交' : '提示'}</span></li>) ?? <li>当前草稿没有命中 TEST 样例的规则。</li>}</ul></div>
          {!readOnly ? <footer className="drawer-footer"><span>发布会替代当前已发布的本机规则版本，历史报价快照不变。</span><button className="button primary" type="button" onClick={publish}><ShieldCheck size={16} />发布此版本</button></footer> : null}
        </div>
      </div>
    </section>
  );
}

function RuleEditor({ rule, index, categories, onChange, onRemove, removable }: { rule: BusinessRule; index: number; categories: ProductCategory[]; onChange: (patch: Partial<BusinessRule>) => void; onRemove: () => void; removable: boolean }) {
  const scopeCategoryId = rule.scope.categoryIds?.[0] ?? '';
  const currency = rule.scope.currencies?.[0] ?? '';
  const discountCondition = rule.conditions.find((condition) => condition.field === 'discount' && condition.operator === 'less_than');
  const unknownCategory = rule.conditions.some((condition) => condition.field === 'lineCategoryState' && condition.value === 'unknown');
  const updateScope = (patch: Partial<BusinessRule['scope']>) => onChange({ scope: { ...rule.scope, ...patch } });
  const setDiscountCondition = (value: string) => {
    const parsed = Number(value);
    const rest = rule.conditions.filter((condition) => !(condition.field === 'discount' && condition.operator === 'less_than'));
    onChange({ conditions: Number.isFinite(parsed) ? [...rest, { field: 'discount', operator: 'less_than', value: parsed }] : rest });
  };
  const setUnknownCategory = (enabled: boolean) => {
    const rest = rule.conditions.filter((condition) => condition.field !== 'lineCategoryState');
    onChange({ conditions: enabled ? [...rest, { field: 'lineCategoryState', operator: 'equals', value: 'unknown' }] : rest });
  };
  return <article className="rule-card">
    <header><strong>规则 {index + 1}</strong><label className="rule-enabled"><input type="checkbox" checked={rule.enabled} onChange={(event) => onChange({ enabled: event.target.checked })} />启用</label>{removable ? <button className="button quiet" type="button" onClick={onRemove}>移除</button> : null}</header>
    <div className="guided-form-grid">
      <label>代码<input value={rule.code} onChange={(event) => onChange({ code: event.target.value.replace(/\s+/g, '-').toLowerCase() })} /></label>
      <label>标题<input value={rule.title} onChange={(event) => onChange({ title: event.target.value })} /></label>
      <label>严重度<select value={rule.severity} onChange={(event) => onChange({ severity: event.target.value as BusinessRule['severity'] })}><option value="info">提示</option><option value="warning">警告</option><option value="critical">严重</option></select></label>
      <label>效果<select value={rule.effect} onChange={(event) => onChange({ effect: event.target.value as BusinessRule['effect'] })}><option value="notice">仅提示</option><option value="require_review">需内部复核</option><option value="block">阻断提交</option></select></label>
      <label>排序<input type="number" value={rule.order} onChange={(event) => onChange({ order: Number(event.target.value) || 0 })} /></label>
      <label>适用分类<select value={scopeCategoryId} onChange={(event) => updateScope({ categoryIds: event.target.value ? [event.target.value] : undefined })}><option value="">全部分类</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label>适用币种<input value={currency} placeholder="留空为全部币种" onChange={(event) => updateScope({ currencies: event.target.value.trim() ? [event.target.value.trim().toUpperCase()] : undefined })} /></label>
      <label>折扣小于<input type="number" step="0.01" value={discountCondition?.value ?? ''} placeholder="例如 -500" onChange={(event) => setDiscountCondition(event.target.value)} /></label>
      <label className="field-wide">规则说明<textarea rows={2} value={rule.body} onChange={(event) => onChange({ body: event.target.value })} /></label>
      <label className="field-wide">内部备注<textarea rows={2} value={rule.internalNote} onChange={(event) => onChange({ internalNote: event.target.value })} /></label>
      <label className="field-wide"><input type="checkbox" checked={unknownCategory} onChange={(event) => setUnknownCategory(event.target.checked)} /> 仅在报价行分类未知时命中</label>
    </div>
    <small>条件：{conditionDescription(rule.conditions)}</small>
  </article>;
}
