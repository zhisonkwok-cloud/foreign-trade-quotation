const assert = require('node:assert/strict');

const enginePath = process.argv[2];
if (!enginePath) {
  throw new Error('Usage: node scripts/test-m2-rules.cjs /absolute/path/to/rules.js');
}

const {
  createInitialRuleSet,
  duplicateRuleSet,
  evaluateQuoteRules,
  hasBlockingRule,
  normalizeProfileVersions,
  normalizeQuoteLineCategories,
  normalizeQuoteProfileReference,
  publishRuleSet,
  requiresInternalReview,
} = require(enginePath);

const categories = [
  { id: 'cat-carbon', name: 'Carbon crystal board', createdAt: '2026-09-25T00:00:00.000Z' },
  { id: 'cat-acoustic', name: 'Wooden slat acoustic panel', createdAt: '2026-09-25T00:00:00.000Z' },
];

const profile = {
  id: 'profile-test', name: 'TEST Profile', isDefault: true,
  companyName: 'TEST Seller', companyNameZh: '', logoDataUrl: '', website: '', address: '',
  contactName: 'TEST Operator', email: 'operator@example.test', phone: '', beneficiary: 'TEST Seller',
  bankName: '', bankAddress: '', swiftCode: '', accountNo: '', currency: 'USD', paymentNote: '',
};

const validQuote = (patch = {}) => ({
  id: 'quote-test', quoteNo: 'TEST-M2-001', piNo: '', customerId: 'customer-test', owner: 'TEST Operator',
  type: 'Budget Quote', tradeTerm: 'FOB', paymentTerm: '100% T/T advance', status: 'Draft',
  validUntil: '2026-12-31', freight: 0, discount: 0, remark: '', profileId: profile.id, profileVersion: 1,
  profileSnapshot: { ...profile, version: 1 },
  lines: [{
    id: 'line-carbon', productId: 'product-carbon', categoryId: 'cat-carbon',
    categorySnapshot: { id: 'cat-carbon', name: 'Carbon crystal board', state: 'known' },
    description: 'TEST carbon panel', descriptionZh: '测试碳晶板', specification: 'TEST', quantity: 100, unit: 'pcs', unitPrice: 10,
  }],
  ...patch,
});

const publishedRules = () => ({ ...createInitialRuleSet(categories, 'TEST Operator', '2026-09-25T00:00:00.000Z'), status: 'published' });
const codes = (snapshot) => snapshot.results.map((result) => result.code);

const at500 = evaluateQuoteRules(validQuote({ discount: -500 }), [publishedRules()], categories, 'submit');
assert.equal(requiresInternalReview(at500), false, 'USD -500 must not require review');

const above500 = evaluateQuoteRules(validQuote({ discount: -500.01 }), [publishedRules()], categories, 'submit');
assert.equal(requiresInternalReview(above500), true, 'USD -500.01 must require review');
assert.ok(codes(above500).includes('usd-discount-review'));

const surcharge = evaluateQuoteRules(validQuote({ discount: 600 }), [publishedRules()], categories, 'submit');
assert.equal(requiresInternalReview(surcharge), false, 'positive surcharge must not require review');

const eur = validQuote({ discount: -600, profileSnapshot: { ...profile, version: 1, currency: 'EUR' } });
const eurResult = evaluateQuoteRules(eur, [publishedRules()], categories, 'submit');
assert.equal(requiresInternalReview(eurResult), false, 'non-USD must not be converted automatically');
assert.ok(codes(eurResult).includes('non-usd-discount-threshold'));

const disabledRuleSet = {
  ...publishedRules(),
  rules: publishedRules().rules.map((rule) => ({ ...rule, enabled: false })),
};
const ddp = evaluateQuoteRules(validQuote({ tradeTerm: 'DDP', freight: 0 }), [disabledRuleSet], categories, 'submit');
assert.equal(hasBlockingRule(ddp), true, 'DDP freight system validation must not be disabled');
assert.ok(codes(ddp).includes('system-ddp-freight'));
const invalidLine = evaluateQuoteRules(validQuote({ lines: [{ ...validQuote().lines[0], quantity: 0, unitPrice: 0 }] }), [disabledRuleSet], categories, 'submit');
assert.equal(hasBlockingRule(invalidLine), true, 'line quantity and price system validation must block');

const orderedRuleSet = {
  ...publishedRules(),
  version: 9,
  rules: [
    { id: 'rule-info', code: 'info', title: 'Info', body: 'Info', internalNote: '', enabled: true, order: 1, severity: 'info', effect: 'notice', scope: {}, conditionMode: 'all', conditions: [] },
    { id: 'rule-critical', code: 'critical', title: 'Critical', body: 'Critical', internalNote: '', enabled: true, order: 99, severity: 'critical', effect: 'block', scope: {}, conditionMode: 'all', conditions: [] },
    { id: 'rule-warning-b', code: 'warning-b', title: 'Warning B', body: 'Warning B', internalNote: '', enabled: true, order: 20, severity: 'warning', effect: 'notice', scope: {}, conditionMode: 'all', conditions: [] },
    { id: 'rule-warning-a', code: 'warning-a', title: 'Warning A', body: 'Warning A', internalNote: '', enabled: true, order: 10, severity: 'warning', effect: 'notice', scope: {}, conditionMode: 'all', conditions: [] },
  ],
};
const ordered = evaluateQuoteRules(validQuote(), [orderedRuleSet], categories, 'submit');
assert.deepEqual(codes(ordered), ['critical', 'warning-a', 'warning-b', 'info'], 'results must use severity then order then code');

const conditionRuleSet = {
  ...publishedRules(),
  version: 10,
  rules: [
    { id: 'rule-any', code: 'any-condition', title: 'Any condition', body: 'Any condition', internalNote: '', enabled: true, order: 10, severity: 'warning', effect: 'notice', scope: {}, conditionMode: 'any', conditions: [{ field: 'currency', operator: 'equals', value: 'EUR' }, { field: 'discount', operator: 'less_than', value: -100 }] },
    { id: 'rule-scope', code: 'acoustic-only', title: 'Acoustic only', body: 'Acoustic only', internalNote: '', enabled: true, order: 20, severity: 'warning', effect: 'notice', scope: { categoryIds: ['cat-acoustic'] }, conditionMode: 'all', conditions: [] },
  ],
};
const anyResult = evaluateQuoteRules(validQuote({ discount: -101 }), [conditionRuleSet], categories, 'submit');
assert.ok(codes(anyResult).includes('any-condition'), 'any condition must match when one whitelisted condition matches');
assert.ok(!codes(anyResult).includes('acoustic-only'), 'category scope must not match an unrelated line');

const expired = { ...publishedRules(), effectiveUntil: '2020-01-01T00:00:00.000Z' };
const expiredResult = evaluateQuoteRules(validQuote(), [expired], categories, 'submit', new Date('2026-09-25T00:00:00.000Z'));
assert.equal(expiredResult.source, 'published');
assert.equal(expiredResult.results.length, 0, 'expired published rules must not fall back to legacy rules');

const originalPublished = publishedRules();
const draft = { ...duplicateRuleSet(originalPublished, 'TEST Operator', '2026-09-25T00:00:00.000Z'), version: 2 };
const publishedNext = publishRuleSet([originalPublished, draft], draft.id, 'TEST Operator', 'USD threshold review', '2026-09-25T00:00:01.000Z');
assert.equal(originalPublished.status, 'published', 'publish must not mutate historical rule set objects');
assert.equal(publishedNext.find((item) => item.id === originalPublished.id).status, 'retired');
assert.equal(publishedNext.find((item) => item.id === draft.id).status, 'published');
assert.equal(draft.status, 'draft', 'draft input must remain an immutable historical object');

const products = [{ id: 'product-carbon', category: 'Carbon crystal board' }];
const legacyKnown = normalizeQuoteLineCategories(validQuote({
  lines: [{ ...validQuote().lines[0], categoryId: undefined, categorySnapshot: undefined }],
}), products, categories);
assert.equal(legacyKnown.lines[0].categorySnapshot.state, 'known');
assert.equal(legacyKnown.lines[0].categoryId, 'cat-carbon');
const legacyUnknown = normalizeQuoteLineCategories(validQuote({
  lines: [{ ...validQuote().lines[0], id: 'line-custom', productId: undefined, categoryId: undefined, categorySnapshot: undefined }],
}), products, categories);
assert.equal(legacyUnknown.lines[0].categorySnapshot.state, 'unknown');
const unknownCategoryResult = evaluateQuoteRules(legacyUnknown, [publishedRules()], categories, 'submit');
assert.ok(codes(unknownCategoryResult).includes('unknown-category-check'));
assert.equal(requiresInternalReview(unknownCategoryResult), true, 'unknown categories must not be treated as checked');

const normalizedProfiles = normalizeProfileVersions([profile], [], 'TEST Operator', '2026-09-25T00:00:00.000Z');
assert.equal(normalizedProfiles.profiles[0].version, 1);
assert.equal(normalizedProfiles.profileVersions.length, 1);
const legacyProfileQuote = normalizeQuoteProfileReference(validQuote({ profileVersion: undefined }), normalizedProfiles.profiles);
assert.equal(legacyProfileQuote.profileVersion, 'legacy', 'old quotes must remain marked as legacy');
const versionedProfileQuote = normalizeQuoteProfileReference(validQuote({ profileVersion: 1, profileSnapshot: { ...profile } }), normalizedProfiles.profiles);
assert.equal(versionedProfileQuote.profileSnapshot.version, 1, 'new quotes must keep the referenced profile version in their snapshot');

const storedSnapshot = above500;
const changedRuleSet = { ...publishedRules(), version: 3, rules: publishedRules().rules.filter((rule) => rule.code !== 'usd-discount-review') };
const reevaluated = evaluateQuoteRules(validQuote({ discount: -500.01 }), [changedRuleSet], categories, 'submit');
assert.ok(codes(storedSnapshot).includes('usd-discount-review'), 'stored result remains historical evidence');
assert.ok(!codes(reevaluated).includes('usd-discount-review'), 're-evaluation uses the newly published version');

console.log(JSON.stringify({
  status: 'passed',
  checks: 27,
  cases: ['discount-boundary', 'currency-no-conversion', 'system-block', 'ordering', 'scope-and-condition-modes', 'effective-window', 'publish-immutability', 'category-migration', 'profile-version', 'historical-snapshot'],
}, null, 2));
