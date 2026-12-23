import type {
  BusinessRule,
  Product,
  ProductCategory,
  Quote,
  QuoteCategorySnapshot,
  QuoteLine,
  QuoteProfile,
  QuoteProfileVersion,
  RuleCondition,
  RuleEvaluationResult,
  RuleEvaluationSnapshot,
  RuleSet,
  RuleWorkflowStage,
} from '../types';

export const RULE_ENGINE_VERSION = 'm2-local-1';

const createId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const normalized = (value?: string) => value?.trim().toLowerCase() ?? '';
const upper = (value?: string) => value?.trim().toUpperCase() ?? '';

const profileSnapshot = (profile: QuoteProfile) => {
  const { isDefault: _isDefault, ...snapshot } = profile;
  return snapshot;
};

const categorySnapshotForLine = (
  line: QuoteLine,
  products: Product[],
  categories: ProductCategory[],
): QuoteCategorySnapshot => {
  if (line.categorySnapshot?.state === 'known' && line.categorySnapshot.id) return line.categorySnapshot;
  const product = line.productId ? products.find((item) => item.id === line.productId) : undefined;
  const category = product
    ? categories.filter((item) => normalized(item.name) === normalized(product.category))
    : [];
  if (category.length === 1) {
    return { id: category[0].id, name: category[0].name, state: 'known' };
  }
  return {
    name: product?.category || line.categorySnapshot?.name || '未分类',
    state: 'unknown',
  };
};

export const normalizeQuoteLineCategories = (
  quote: Quote,
  products: Product[],
  categories: ProductCategory[],
): Quote => {
  let changed = false;
  const lines = quote.lines.map((line) => {
    const categorySnapshot = categorySnapshotForLine(line, products, categories);
    const categoryId = categorySnapshot.state === 'known' ? categorySnapshot.id : undefined;
    if (
      line.categoryId === categoryId
      && line.categorySnapshot?.id === categorySnapshot.id
      && line.categorySnapshot?.name === categorySnapshot.name
      && line.categorySnapshot?.state === categorySnapshot.state
    ) return line;
    changed = true;
    return { ...line, categoryId, categorySnapshot };
  });
  return changed ? { ...quote, lines } : quote;
};

export const normalizeQuoteProfileReference = (
  quote: Quote,
  _profiles: QuoteProfile[],
): Quote => {
  if (quote.profileVersion === undefined) return { ...quote, profileVersion: 'legacy' };
  if (quote.profileVersion === 'legacy') return quote;
  const profileSnapshot = quote.profileSnapshot?.version === quote.profileVersion
    ? quote.profileSnapshot
    : { ...quote.profileSnapshot, version: quote.profileVersion };
  return profileSnapshot === quote.profileSnapshot ? quote : { ...quote, profileSnapshot };
};

export const lineCategoryFromProduct = (product: Product, categories: ProductCategory[]): QuoteCategorySnapshot => {
  const matches = categories.filter((item) => normalized(item.name) === normalized(product.category));
  return matches.length === 1
    ? { id: matches[0].id, name: matches[0].name, state: 'known' }
    : { name: product.category || '未分类', state: 'unknown' };
};

const initialRule = (input: Partial<BusinessRule> & Pick<BusinessRule, 'code' | 'title' | 'body'>): BusinessRule => ({
  id: input.id ?? `rule-${input.code}`,
  code: input.code,
  title: input.title,
  body: input.body,
  internalNote: input.internalNote ?? '',
  enabled: input.enabled ?? true,
  order: input.order ?? 100,
  severity: input.severity ?? 'info',
  effect: input.effect ?? 'notice',
  scope: input.scope ?? {},
  conditionMode: input.conditionMode ?? 'all',
  conditions: input.conditions ?? [],
  origin: input.origin ?? 'legacy_builtin',
});

export const createInitialRuleSet = (
  categories: ProductCategory[],
  actor = '本机规则维护',
  now = new Date().toISOString(),
): RuleSet => {
  const categoryId = (name: string) => categories.find((item) => normalized(item.name) === normalized(name))?.id;
  const carbonId = categoryId('Carbon crystal board');
  const acousticId = categoryId('Wooden slat acoustic panel');
  return {
    id: 'ruleset-legacy-migration-v1',
    name: '旧版提示迁移草稿',
    version: 1,
    status: 'draft',
    changeReason: '从旧版内置提示迁移，发布后替代旧提示。',
    createdAt: now,
    createdBy: actor,
    updatedAt: now,
    updatedBy: actor,
    rules: [
      initialRule({
        code: 'carbon-packing-check',
        title: '碳晶板包装核对',
        body: '请核对碳晶板的包装方案、装柜数量和报价说明。',
        order: 10,
        scope: carbonId ? { categoryIds: [carbonId] } : {},
      }),
      initialRule({
        code: 'acoustic-packing-check',
        title: '吸音板包装核对',
        body: '请核对吸音板的包装规格和每箱数量。',
        order: 20,
        scope: acousticId ? { categoryIds: [acousticId] } : {},
      }),
      initialRule({
        code: 'usd-discount-review',
        title: 'USD 大额折扣需内部复核',
        body: 'USD 折扣超过 500 时，请完成内部复核后再发送。',
        severity: 'warning',
        effect: 'require_review',
        order: 30,
        scope: { currencies: ['USD'] },
        conditions: [{ field: 'discount', operator: 'less_than', value: -500 }],
      }),
      initialRule({
        code: 'non-usd-discount-threshold',
        title: '该币种折扣阈值未配置',
        body: '当前币种存在折扣，但尚未配置对应阈值；系统不会自动换算。',
        severity: 'warning',
        effect: 'notice',
        order: 40,
        conditions: [
          { field: 'discount', operator: 'less_than', value: 0 },
          { field: 'currency', operator: 'not_equals', value: 'USD' },
        ],
      }),
      initialRule({
        code: 'unknown-category-check',
        title: '未知分类需要核对',
        body: '该报价行尚未完成类别规则校验，不能把未命中当作检查通过。',
        severity: 'warning',
        effect: 'require_review',
        order: 50,
        conditions: [{ field: 'lineCategoryState', operator: 'equals', value: 'unknown' }],
      }),
    ],
  };
};

export const normalizeRuleSets = (ruleSets: RuleSet[] | undefined, categories: ProductCategory[], actor?: string) =>
  ruleSets?.length ? ruleSets : [createInitialRuleSet(categories, actor)];

const isRuleSetEffective = (ruleSet: RuleSet, now: Date) => {
  const current = now.getTime();
  const from = ruleSet.effectiveFrom ? new Date(ruleSet.effectiveFrom).getTime() : undefined;
  const until = ruleSet.effectiveUntil ? new Date(ruleSet.effectiveUntil).getTime() : undefined;
  return (from === undefined || Number.isFinite(from))
    && (until === undefined || Number.isFinite(until))
    && (from === undefined || current >= from)
    && (until === undefined || current <= until);
};

const currentRuleSet = (ruleSets: RuleSet[], now: Date) => {
  const published = ruleSets
    .filter((item) => item.status === 'published')
    .sort((left, right) => right.version - left.version);
  if (!published.length) return { source: 'legacy_builtin' as const, ruleSet: undefined };
  return { source: 'published' as const, ruleSet: published.find((item) => isRuleSetEffective(item, now)) };
};

const matchesScope = (rule: BusinessRule, quote: Quote, stage: RuleWorkflowStage) => {
  const scope = rule.scope;
  if (scope.documentTypes?.length && !scope.documentTypes.includes(quote.type)) return false;
  if (scope.workflowStages?.length && !scope.workflowStages.includes(stage)) return false;
  if (scope.profileIds?.length && !scope.profileIds.includes(quote.profileId)) return false;
  if (scope.tradeTerms?.length && !scope.tradeTerms.includes(quote.tradeTerm)) return false;
  if (scope.currencies?.length && !scope.currencies.map(upper).includes(upper(quote.profileSnapshot.currency))) return false;
  return true;
};

const matchesQuoteCondition = (condition: RuleCondition, quote: Quote) => {
  const value = condition.field === 'discount'
    ? quote.discount
    : condition.field === 'freight'
      ? quote.freight
      : condition.field === 'currency'
        ? upper(quote.profileSnapshot.currency)
        : condition.field === 'tradeTerm'
          ? quote.tradeTerm
          : undefined;
  if (value === undefined) return undefined;
  if (typeof value === 'number') {
    const numericTarget = Number(condition.value);
    if (!Number.isFinite(numericTarget)) return false;
    if (condition.operator === 'equals') return value === numericTarget;
    if (condition.operator === 'not_equals') return value !== numericTarget;
    if (condition.operator === 'greater_than') return value > numericTarget;
    if (condition.operator === 'less_than') return value < numericTarget;
    return false;
  }
  const textTarget = String(condition.value).trim().toUpperCase();
  if (condition.operator === 'equals') return value === textTarget;
  if (condition.operator === 'not_equals') return value !== textTarget;
  return false;
};

const matchingLines = (rule: BusinessRule, quote: Quote) => {
  const productIds = rule.scope.productIds;
  const categoryIds = rule.scope.categoryIds;
  return quote.lines.filter((line) => {
    if (productIds?.length && (!line.productId || !productIds.includes(line.productId))) return false;
    if (categoryIds?.length && (!line.categoryId || !categoryIds.includes(line.categoryId))) return false;
    return true;
  });
};

const matchesRule = (rule: BusinessRule, quote: Quote, stage: RuleWorkflowStage) => {
  if (!rule.enabled || !matchesScope(rule, quote, stage)) return undefined;
  let lines = matchingLines(rule, quote);
  const lineConditions = rule.conditions.filter((item) => item.field === 'lineCategoryState');
  const quoteConditions = rule.conditions.filter((item) => item.field !== 'lineCategoryState');
  const quoteChecks = quoteConditions.map((condition) => matchesQuoteCondition(condition, quote) === true);
  const lineChecks = lineConditions.map((condition) => {
    lines = lines.filter((line) => {
      const state = line.categorySnapshot?.state ?? 'unknown';
      const target = String(condition.value);
      return condition.operator === 'equals' ? state === target : condition.operator === 'not_equals' ? state !== target : false;
    });
    return lines.length > 0;
  });
  const checks = [...quoteChecks, ...lineChecks];
  const hasLineConstraint = Boolean(rule.scope.productIds?.length || rule.scope.categoryIds?.length || lineConditions.length);
  if (hasLineConstraint && !lines.length) return undefined;
  const matched = !checks.length || (rule.conditionMode === 'all' ? checks.every(Boolean) : checks.some(Boolean));
  return matched ? lines.map((line) => line.id) : undefined;
};

export const systemValidationResults = (quote: Quote): RuleEvaluationResult[] => {
  const results: RuleEvaluationResult[] = [];
  if (!quote.customerId.trim()) results.push({ id: 'system-customer', source: 'system', code: 'system-customer', title: '请选择客户', body: '报价必须关联客户后才能提交。', severity: 'critical', effect: 'block', order: 0, lineIds: [] });
  if (!quote.quoteNo.trim()) results.push({ id: 'system-quote-no', source: 'system', code: 'system-quote-no', title: '请填写报价编号', body: '报价编号不能为空。', severity: 'critical', effect: 'block', order: 0, lineIds: [] });
  if (!quote.lines.length) results.push({ id: 'system-lines', source: 'system', code: 'system-lines', title: '至少添加一个报价产品', body: '报价必须包含至少一行有效产品。', severity: 'critical', effect: 'block', order: 0, lineIds: [] });
  quote.lines.forEach((line, index) => {
    if (!line.description.trim()) results.push({ id: `system-line-description-${line.id}`, source: 'system', code: 'system-line-description', title: `第 ${index + 1} 行缺少产品描述`, body: '产品描述不能为空。', severity: 'critical', effect: 'block', order: 0, lineIds: [line.id] });
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) results.push({ id: `system-line-quantity-${line.id}`, source: 'system', code: 'system-line-quantity', title: `第 ${index + 1} 行数量必须大于 0`, body: '数量必须是大于 0 的有效数字。', severity: 'critical', effect: 'block', order: 0, lineIds: [line.id] });
    if (!Number.isFinite(line.unitPrice) || line.unitPrice <= 0) results.push({ id: `system-line-unit-price-${line.id}`, source: 'system', code: 'system-line-unit-price', title: `第 ${index + 1} 行单价必须大于 0`, body: '单价必须是大于 0 的有效数字。', severity: 'critical', effect: 'block', order: 0, lineIds: [line.id] });
  });
  if (quote.tradeTerm === 'DDP' && (!Number.isFinite(quote.freight) || quote.freight <= 0)) {
    results.push({ id: 'system-ddp-freight', source: 'system', code: 'system-ddp-freight', title: 'DDP 报价必须填写运费', body: 'DDP 条款必须填写大于 0 的运费。', severity: 'critical', effect: 'block', order: 0, lineIds: [] });
  }
  return results;
};

export const evaluateQuoteRules = (
  quote: Quote,
  ruleSets: RuleSet[],
  categories: ProductCategory[],
  stage: RuleWorkflowStage,
  now = new Date(),
): RuleEvaluationSnapshot => {
  const selection = currentRuleSet(ruleSets, now);
  const ruleSet = selection.ruleSet ?? (selection.source === 'legacy_builtin' ? createInitialRuleSet(categories) : undefined);
  const results: RuleEvaluationResult[] = [...systemValidationResults(quote)];
  ruleSet?.rules.forEach((rule) => {
    const lineIds = matchesRule(rule, quote, stage);
    if (!lineIds) return;
    results.push({
      id: `rule-${rule.id}`,
      source: 'rule',
      code: rule.code,
      title: rule.title,
      body: rule.body,
      severity: rule.severity,
      effect: rule.effect,
      order: rule.order,
      lineIds,
    });
  });
  const order = { critical: 0, warning: 1, info: 2 };
  results.sort((left, right) =>
    order[left.severity] - order[right.severity]
    || left.order - right.order
    || left.code.localeCompare(right.code));
  return {
    ruleSetId: selection.ruleSet?.id,
    ruleSetVersion: selection.ruleSet?.version,
    evaluatedAt: now.toISOString(),
    engineVersion: RULE_ENGINE_VERSION,
    source: selection.source,
    inputSummary: {
      currency: upper(quote.profileSnapshot.currency),
      tradeTerm: quote.tradeTerm,
      discount: quote.discount,
      freight: quote.freight,
      lineCount: quote.lines.length,
    },
    results,
  };
};

export const hasBlockingRule = (snapshot: RuleEvaluationSnapshot) =>
  snapshot.results.some((result) => result.effect === 'block');

export const requiresInternalReview = (snapshot: RuleEvaluationSnapshot) =>
  snapshot.results.some((result) => result.effect === 'require_review');

export const publishRuleSet = (ruleSets: RuleSet[], id: string, actor: string, reason: string, now = new Date().toISOString()) => {
  const target = ruleSets.find((item) => item.id === id);
  if (!target) return ruleSets;
  return ruleSets.map((item) => {
    if (item.id === target.id) return { ...item, status: 'published' as const, changeReason: reason.trim(), publishedAt: now, publishedBy: actor, updatedAt: now, updatedBy: actor };
    if (item.status === 'published') return { ...item, status: 'retired' as const, updatedAt: now, updatedBy: actor };
    return item;
  });
};

export const duplicateRuleSet = (ruleSet: RuleSet, actor: string, now = new Date().toISOString()): RuleSet => ({
  ...ruleSet,
  id: createId('ruleset'),
  name: `${ruleSet.name} 副本`,
  version: ruleSet.version + 1,
  status: 'draft',
  changeReason: '',
  createdAt: now,
  createdBy: actor,
  updatedAt: now,
  updatedBy: actor,
  publishedAt: undefined,
  publishedBy: undefined,
  supersedesVersion: ruleSet.version,
  rules: ruleSet.rules.map((rule) => ({ ...rule, id: createId('rule') })),
});

export const normalizeProfileVersions = (
  profiles: QuoteProfile[],
  existing: QuoteProfileVersion[] | undefined,
  actor = '本机规则维护',
  now = new Date().toISOString(),
) => {
  const versions = [...(existing ?? [])];
  const nextProfiles = profiles.map((profile) => {
    const version = profile.version && profile.version > 0 ? profile.version : 1;
    const normalizedProfile = { ...profile, version, versionUpdatedAt: profile.versionUpdatedAt ?? now };
    if (!versions.some((item) => item.profileId === profile.id && item.version === version)) {
      versions.push({
        id: `profile-version-${profile.id}-${version}`,
        profileId: profile.id,
        version,
        snapshot: profileSnapshot(normalizedProfile),
        createdAt: normalizedProfile.versionUpdatedAt ?? now,
        createdBy: actor,
      });
    }
    return normalizedProfile;
  });
  return { profiles: nextProfiles, profileVersions: versions };
};

export const nextProfileVersion = (profile: QuoteProfile, actor: string, now = new Date().toISOString()): QuoteProfileVersion => ({
  id: createId('profile-version'),
  profileId: profile.id,
  version: profile.version ?? 1,
  snapshot: profileSnapshot(profile),
  createdAt: now,
  createdBy: actor,
});
