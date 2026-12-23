import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CloudOff, FilePlus2, KeyRound, RefreshCw, Send, ShieldCheck, UserRoundCheck, Wifi } from 'lucide-react';
import {
  M3TestApiClient,
  M3TestApiError,
  type M3TestConfiguration,
  type M3TestConfigurationKind,
  type M3TestConfigurationSelection,
  type M3TestDocument,
  type M3TestMedia,
  type M3TestSession,
} from '../m3test/client';
import {
  createM3TeamPiContent,
  createSyntheticM3TeamQuote,
  isM3TeamQuoteContent,
  m3TeamQuoteTotal,
  reviseM3TeamQuoteAmount,
  type M3TeamQuoteContent,
} from '../m3test/quoteContract';

interface PendingQuote {
  id: string;
  content: M3TeamQuoteContent;
  configurationSelection: M3TestConfigurationSelection;
  createdAt: string;
}

interface ConflictCopy {
  id: string;
  documentId: string;
  revision: number;
  content: M3TestDocument['content'];
  message: string;
  createdAt: string;
}

interface LocalTeamTestStore {
  documents: M3TestDocument[];
  pendingQuotes: PendingQuote[];
  conflicts: ConflictCopy[];
  updatedAt?: string;
}

const STORE_KEY = 'hyj-m3-test-team-workspace-v1';

const emptyStore = (): LocalTeamTestStore => ({ documents: [], pendingQuotes: [], conflicts: [] });

const loadStore = (): LocalTeamTestStore => {
  try {
    const stored = localStorage.getItem(STORE_KEY);
    if (!stored) return emptyStore();
    const parsed = JSON.parse(stored) as Partial<LocalTeamTestStore>;
    return {
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      pendingQuotes: Array.isArray(parsed.pendingQuotes) ? parsed.pendingQuotes : [],
      conflicts: Array.isArray(parsed.conflicts) ? parsed.conflicts : [],
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return emptyStore();
  }
};

const persistStore = (store: LocalTeamTestStore) => localStorage.setItem(STORE_KEY, JSON.stringify(store));

const roleLabel = (role?: string) => ({ admin: '管理员', manager: '经理', staff: '员工' }[role ?? ''] ?? '未登录');
const stateLabel = (state: M3TestDocument['workflowState']) => ({ draft: '草稿', submitted: '待审批', approved: '已批准', returned: '已退回' }[state]);
const configurationKindLabel = (kind: M3TestConfigurationKind) => ({ company_profile: '公司资料', payment_template: '收款模板', rule_set: '规则' }[kind]);
const valueText = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value) : '';

const fileToBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('TEST 附件读取失败。'));
  reader.onload = () => {
    const result = typeof reader.result === 'string' ? reader.result : '';
    const comma = result.indexOf(',');
    if (comma < 0) return reject(new Error('TEST 附件编码失败。'));
    resolve(result.slice(comma + 1));
  };
  reader.readAsDataURL(file);
});

const documentConfigurationVersions = (documentRecord: M3TestDocument) => {
  const snapshot = documentRecord.configurationSnapshot as {
    companyProfile?: { version?: number };
    paymentTemplate?: { version?: number };
    ruleSet?: { version?: number };
  } | undefined;
  if (!snapshot?.companyProfile || !snapshot.paymentTemplate || !snapshot.ruleSet) return '历史 TEST 记录未包含配置快照';
  const company = snapshot.companyProfile.version ?? '—';
  const payment = snapshot.paymentTemplate.version ?? '—';
  const rules = snapshot.ruleSet.version ?? '—';
  return `公司 v${company} · 收款 v${payment} · 规则 v${rules}`;
};

const documentRuleSummary = (documentRecord: M3TestDocument) => {
  const snapshot = documentRecord.ruleEvaluationSnapshot;
  if (!snapshot || typeof snapshot !== 'object') return '尚未生成服务端规则快照';
  const details = snapshot as { ruleSetVersion?: unknown; results?: unknown };
  if (!Array.isArray(details.results)) return '尚未生成服务端规则快照';
  const results: unknown[] = details.results;
  const effectCount = (effect: string) => results.filter((result) =>
    Boolean(result) && typeof result === 'object' && (result as { effect?: unknown }).effect === effect,
  ).length;
  return `规则 v${valueText(details.ruleSetVersion) || '—'} · 阻断 ${effectCount('block')} · 复核 ${effectCount('require_review')}`;
};

const hasCurrentDocumentContract = (documentRecord: M3TestDocument): documentRecord is M3TestDocument & { content: M3TeamQuoteContent } =>
  isM3TeamQuoteContent(documentRecord.content);

const quoteContent = (quoteNo: string, customer: string, amount: string, currency: string) =>
  createSyntheticM3TeamQuote(quoteNo, customer, Number(amount), currency);

const downloadPreview = (documentRecord: M3TestDocument) => {
  const content = JSON.stringify({
    label: '草稿 / TEST / 非正式',
    exportedAt: new Date().toISOString(),
    document: documentRecord,
  }, null, 2);
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `M3-TEST-DRAFT-${documentRecord.kind}-${documentRecord.documentId}-r${documentRecord.revision}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
};

export function M3TeamTestView({ apiBaseUrl }: { apiBaseUrl: string }) {
  const [session, setSession] = useState<M3TestSession>();
  const [documents, setDocuments] = useState<M3TestDocument[]>(() => loadStore().documents);
  const [pendingQuotes, setPendingQuotes] = useState<PendingQuote[]>(() => loadStore().pendingQuotes);
  const [conflicts, setConflicts] = useState<ConflictCopy[]>(() => loadStore().conflicts);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [notice, setNotice] = useState('请使用管理员分配的 TEST 账号登录。首次登录后需要修改初始密码。');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [deviceLabel, setDeviceLabel] = useState(() => `TEST device ${navigator.platform || 'browser'}`);
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [quoteNo, setQuoteNo] = useState('');
  const [customer, setCustomer] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [revisionAmounts, setRevisionAmounts] = useState<Record<string, string>>({});
  const [revisionNotes, setRevisionNotes] = useState<Record<string, string>>({});
  const [configurations, setConfigurations] = useState<M3TestConfiguration[]>([]);
  const [configurationSelection, setConfigurationSelection] = useState<M3TestConfigurationSelection>({
    companyProfileVersionId: '', paymentTemplateVersionId: '', ruleSetVersionId: '',
  });
  const [attachmentFiles, setAttachmentFiles] = useState<Record<string, File | undefined>>({});
  const [mediaByRevision, setMediaByRevision] = useState<Record<string, M3TestMedia[]>>({});

  const anonymousApi = useMemo(() => new M3TestApiClient(apiBaseUrl), [apiBaseUrl]);
  const api = useMemo(() => session ? anonymousApi.withToken(session.token) : undefined, [anonymousApi, session]);
  const publishedConfigurations = useMemo(() => configurations.filter((configuration) => configuration.status === 'published'), [configurations]);

  const replaceConfigurations = (next: M3TestConfiguration[]) => {
    setConfigurations(next);
    const firstFor = (kind: M3TestConfigurationKind) => next.find((configuration) => configuration.kind === kind && configuration.status === 'published')?.id ?? '';
    setConfigurationSelection((current) => ({
      companyProfileVersionId: next.some((configuration) => configuration.id === current.companyProfileVersionId && configuration.status === 'published') ? current.companyProfileVersionId : firstFor('company_profile'),
      paymentTemplateVersionId: next.some((configuration) => configuration.id === current.paymentTemplateVersionId && configuration.status === 'published') ? current.paymentTemplateVersionId : firstFor('payment_template'),
      ruleSetVersionId: next.some((configuration) => configuration.id === current.ruleSetVersionId && configuration.status === 'published') ? current.ruleSetVersionId : firstFor('rule_set'),
    }));
  };

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  useEffect(() => {
    persistStore({ documents, pendingQuotes, conflicts, updatedAt: new Date().toISOString() });
  }, [conflicts, documents, pendingQuotes]);

  const saveConflict = (documentRecord: M3TestDocument, error: M3TestApiError) => {
    if (error.code !== 'revision_conflict') return;
    setConflicts((current) => [{
      id: crypto.randomUUID(),
      documentId: documentRecord.documentId,
      revision: documentRecord.revision,
      content: documentRecord.content,
      message: error.message,
      createdAt: new Date().toISOString(),
    }, ...current]);
  };

  const run = async (action: () => Promise<void>, relatedDocument?: M3TestDocument) => {
    if (!online) {
      setNotice('当前离线。正式提交、审批、客户确认和 CI/PL 创建不会发送；请恢复联网后手动处理。');
      return;
    }
    setBusy(true);
    try {
      await action();
    } catch (error) {
      const apiError = error instanceof M3TestApiError ? error : new M3TestApiError(0, 'unexpected_error', 'TEST 操作未能完成。');
      if (relatedDocument) saveConflict(relatedDocument, apiError);
      setNotice(apiError.message);
    } finally {
      setBusy(false);
    }
  };

  const refreshDocuments = async () => {
    if (!api) return;
    await run(async () => {
      const [documentResult, configurationResult] = await Promise.all([api.listDocuments(), api.listConfigurations()]);
      setDocuments(documentResult.documents);
      replaceConfigurations(configurationResult.configurations);
      setNotice(`已从 TEST 后台刷新 ${documentResult.documents.length} 条授权记录和已发布配置版本。`);
    });
  };

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!online) {
      setNotice('离线时无法登录 TEST 后台。');
      return;
    }
    setBusy(true);
    try {
      const nextSession = await anonymousApi.login(email.trim(), password, deviceLabel.trim());
      setSession(nextSession);
      setPassword('');
      setNotice(nextSession.user.forcePasswordChange ? '请先修改初始密码，再进行 TEST 业务操作。' : '登录成功。会话只保存在当前运行期间。');
      if (!nextSession.user.forcePasswordChange) {
        const signedInApi = anonymousApi.withToken(nextSession.token);
        const [documentResult, configurationResult] = await Promise.all([signedInApi.listDocuments(), signedInApi.listConfigurations()]);
        setDocuments(documentResult.documents);
        replaceConfigurations(configurationResult.configurations);
      }
    } catch (error) {
      setNotice(error instanceof M3TestApiError ? error.message : 'TEST 登录未能完成。');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!api || !session) return;
    await run(async () => {
      const result = await api.changePassword(currentPassword, nextPassword);
      const nextSession = { ...session, user: result.user };
      setSession(nextSession);
      setCurrentPassword('');
      setNextPassword('');
      const [documentResult, configurationResult] = await Promise.all([api.listDocuments(), api.listConfigurations()]);
      setDocuments(documentResult.documents);
      replaceConfigurations(configurationResult.configurations);
      setNotice('密码已更新，可以开始 TEST 流程。');
    });
  };

  const createQuote = async (content: M3TeamQuoteContent, selection: M3TestConfigurationSelection) => {
    if (!api) return;
    await run(async () => {
      const result = await api.createQuote(content, selection);
      setDocuments((current) => [result.document, ...current]);
      setQuoteNo('');
      setCustomer('');
      setAmount('');
      setNotice(`已创建 TEST 报价草稿 r${result.document.revision}。`);
    });
  };

  const handleCreateQuote = async (event: React.FormEvent) => {
    event.preventDefault();
    const content = quoteContent(quoteNo, customer, amount, currency);
    if (!content.quoteNo || !content.customer.company || !Number.isFinite(content.pricing.lines[0]?.unitPrice)) {
      setNotice('请填写 TEST 报价编号、客户和金额。');
      return;
    }
    if (!configurationSelection.companyProfileVersionId || !configurationSelection.paymentTemplateVersionId || !configurationSelection.ruleSetVersionId) {
      setNotice('请先选择三项已发布的 TEST 配置版本。');
      return;
    }
    if (!online) {
      const pending: PendingQuote = { id: crypto.randomUUID(), content, configurationSelection, createdAt: new Date().toISOString() };
      setPendingQuotes((current) => [pending, ...current]);
      setQuoteNo('');
      setCustomer('');
      setAmount('');
      setNotice('离线 TEST 草稿已保存在本机。恢复联网后请点击“手动创建到后台”。');
      return;
    }
    await createQuote(content, configurationSelection);
  };

  const sendPendingQuote = async (pending: PendingQuote) => {
    await createQuote(pending.content, pending.configurationSelection);
    setPendingQuotes((current) => current.filter((item) => item.id !== pending.id));
  };

  const updateDocument = (documentRecord: M3TestDocument) => {
    setDocuments((current) => current.map((item) => item.documentId === documentRecord.documentId ? documentRecord : item));
  };

  const submit = async (documentRecord: M3TestDocument) => {
    if (!api) return;
    if (!hasCurrentDocumentContract(documentRecord)) {
      setNotice('这份早期简化 TEST 单据仅保留查看；请新建完整的合成 TEST 报价后再提交。');
      return;
    }
    await run(async () => {
      const result = await api.submitDocument(documentRecord);
      updateDocument(result.document);
      setNotice(`${documentRecord.kind === 'quote' ? '报价' : 'PI'} 已提交 TEST 审批。`);
    }, documentRecord);
  };

  const decide = async (documentRecord: M3TestDocument, action: 'approved' | 'returned') => {
    if (!api) return;
    const reason = decisionNotes[documentRecord.documentId]?.trim();
    await run(async () => {
      const result = await api.decideDocument(documentRecord, action, reason || undefined);
      updateDocument(result.document);
      setNotice(action === 'approved' ? '该修订已批准。' : '该修订已退回，负责人可创建下一版草稿。');
    }, documentRecord);
  };

  const revise = async (documentRecord: M3TestDocument) => {
    if (!api) return;
    if (!hasCurrentDocumentContract(documentRecord)) {
      setNotice('这份早期简化 TEST 单据不能生成新修订，以免改写其历史内容。');
      return;
    }
    const nextAmount = revisionAmounts[documentRecord.documentId] ?? String(documentRecord.content.pricing.lines[0]?.unitPrice ?? '');
    const nextNote = revisionNotes[documentRecord.documentId] ?? '';
    const nextUnitPrice = Number(nextAmount);
    if (!Number.isFinite(nextUnitPrice) || nextUnitPrice <= 0 || nextUnitPrice === documentRecord.content.pricing.lines[0]?.unitPrice && !nextNote.trim()) {
      setNotice('请调整金额或填写 TEST 修改说明后再创建新修订。');
      return;
    }
    const content = reviseM3TeamQuoteAmount(documentRecord.content, nextUnitPrice, nextNote);
    await run(async () => {
      const result = await api.createNextDraft(documentRecord, content);
      updateDocument(result.document);
      setNotice(`已创建 r${result.document.revision} TEST 草稿，请重新提交审批。`);
    }, documentRecord);
  };

  const createPi = async (documentRecord: M3TestDocument) => {
    if (!api) return;
    if (!hasCurrentDocumentContract(documentRecord)) {
      setNotice('这份早期简化 TEST 报价不能生成 PI；请使用完整合成报价重新验证。');
      return;
    }
    await run(async () => {
      const result = await api.createPi(documentRecord, createM3TeamPiContent(documentRecord.content, `${documentRecord.content.quoteNo || 'TEST-QUOTE'}-PI`));
      setDocuments((current) => [result.document, ...current]);
      setNotice('已根据批准报价创建 PI TEST 草稿；PI 仍需单独批准。');
    }, documentRecord);
  };

  const confirmCustomer = async (documentRecord: M3TestDocument) => {
    if (!api) return;
    if (!hasCurrentDocumentContract(documentRecord)) {
      setNotice('这份早期简化 TEST PI 仅保留查看，不能登记客户确认。');
      return;
    }
    await run(async () => {
      await api.recordCustomerConfirmation(documentRecord, 'TEST manual confirmation', 'Synthetic TEST confirmation only');
      setNotice('已登记 TEST 客户确认，现在可以创建 CI/PL。');
    }, documentRecord);
  };

  const createShipping = async (documentRecord: M3TestDocument) => {
    if (!api) return;
    if (!hasCurrentDocumentContract(documentRecord)) {
      setNotice('这份早期简化 TEST PI 仅保留查看，不能创建 CI/PL。');
      return;
    }
    await run(async () => {
      const result = await api.createShippingGroup(documentRecord);
      setNotice(`已创建 TEST CI/PL 组 ${result.shippingGroup.id.slice(-8)}。`);
    }, documentRecord);
  };

  const createConfigurationDraft = async (kind: M3TestConfigurationKind) => {
    if (!api) return;
    await run(async () => {
      const label = `TEST ${configurationKindLabel(kind)} ${new Date().toISOString().slice(0, 10)}`;
      const content = kind === 'rule_set'
        ? {
          label,
          source: 'm3_test_ui',
          testOnly: true,
          rules: [{
            id: `test-usd-discount-review-${Date.now()}`,
            code: 'test-usd-discount-review',
            title: 'USD 大额折扣需内部复核',
            body: 'TEST 折扣低于 -500 USD 时，必须在审批时关注。',
            enabled: true,
            order: 30,
            severity: 'warning',
            effect: 'require_review',
            scope: { currencies: ['USD'] },
            conditionMode: 'all',
            conditions: [{ field: 'discount', operator: 'less_than', value: -500 }],
          }],
        }
        : { label, source: 'm3_test_ui', testOnly: true };
      const result = await api.createConfigurationDraft(kind, content);
      setConfigurations((current) => [result.configuration, ...current]);
      setNotice(`已创建 ${configurationKindLabel(kind)} TEST 配置草稿 v${result.configuration.version}，请确认后发布。`);
    });
  };

  const publishConfiguration = async (configuration: M3TestConfiguration) => {
    if (!api) return;
    await run(async () => {
      const result = await api.publishConfiguration(configuration.id);
      const listed = await api.listConfigurations();
      replaceConfigurations(listed.configurations);
      setNotice(`已发布 ${configurationKindLabel(result.configuration.kind)} TEST 配置 v${result.configuration.version}；新建报价可选择该版本。`);
    });
  };

  const mediaKey = (documentRecord: M3TestDocument) => `${documentRecord.documentId}:${documentRecord.revision}`;

  const listMedia = async (documentRecord: M3TestDocument) => {
    if (!api) return;
    await run(async () => {
      const result = await api.listMedia(documentRecord);
      setMediaByRevision((current) => ({ ...current, [mediaKey(documentRecord)]: result.media }));
      setNotice(`已读取该修订的 ${result.media.length} 个 TEST 附件。`);
    }, documentRecord);
  };

  const attachMedia = async (documentRecord: M3TestDocument) => {
    if (!api) return;
    const file = attachmentFiles[documentRecord.documentId];
    if (!file) {
      setNotice('请先选择一个 TEST 附件。');
      return;
    }
    if (!file.type) {
      setNotice('无法识别附件类型；请使用 PDF、PNG、JPEG、WEBP 或纯文本文件。');
      return;
    }
    await run(async () => {
      const result = await api.attachMedia(documentRecord, file.name, file.type, await fileToBase64(file));
      setMediaByRevision((current) => ({ ...current, [mediaKey(documentRecord)]: [...(current[mediaKey(documentRecord)] ?? []), result.media] }));
      setAttachmentFiles((current) => ({ ...current, [documentRecord.documentId]: undefined }));
      setNotice(`已把 TEST 附件“${result.media.fileName}”关联到当前草稿修订。`);
    }, documentRecord);
  };

  if (!apiBaseUrl) {
    return <main className="m3-test-shell"><section className="m3-test-card"><h1>M3 团队 TEST 未配置</h1><p>此构建没有 TEST 后台地址，因此不会连接或修改任何业务数据。</p></section></main>;
  }

  if (!session) {
    return (
      <main className="m3-test-shell">
        <section className="m3-test-card m3-test-login">
          <div className="m3-test-eyebrow"><ShieldCheck size={18} /> 外贸报价系统 · M3 团队 TEST</div>
          <h1>使用独立 TEST 账号登录</h1>
          <p>只连接隔离的合成数据后台。登录会话不会写入完整备份或现有本机报价数据。</p>
          <form onSubmit={handleLogin} className="m3-test-form">
            <label>TEST 邮箱<input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="staff-a@example.test" type="email" required /></label>
            <label>密码<input value={password} onChange={(event) => setPassword(event.target.value)} type="password" required /></label>
            <label>本机名称<input value={deviceLabel} onChange={(event) => setDeviceLabel(event.target.value)} required /></label>
            <button type="submit" disabled={busy || !online}><KeyRound size={16} /> 登录 TEST</button>
          </form>
          <p className="m3-test-notice">{online ? notice : '当前离线，无法登录 TEST 后台。'}</p>
        </section>
      </main>
    );
  }

  if (session.user.forcePasswordChange) {
    return (
      <main className="m3-test-shell">
        <section className="m3-test-card m3-test-login">
          <div className="m3-test-eyebrow"><UserRoundCheck size={18} /> 首次登录</div>
          <h1>先修改初始密码</h1>
          <p>完成前不能创建、提交、审批或导出正式 TEST 单据。</p>
          <form onSubmit={handlePasswordChange} className="m3-test-form">
            <label>当前初始密码<input value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} type="password" required /></label>
            <label>新密码（8–128 位）<input value={nextPassword} onChange={(event) => setNextPassword(event.target.value)} type="password" minLength={8} required /></label>
            <button type="submit" disabled={busy || !online}><KeyRound size={16} /> 保存新密码</button>
          </form>
          <p className="m3-test-notice">{notice}</p>
        </section>
      </main>
    );
  }

  const canDecide = session.user.role === 'admin' || session.user.role === 'manager';
  return (
    <main className="m3-test-shell">
      <header className="m3-test-header">
        <div>
          <div className="m3-test-eyebrow"><ShieldCheck size={18} /> 外贸报价系统 · M3 团队 TEST</div>
          <h1>团队权限与审批验证</h1>
          <p>{session.user.displayName} · {roleLabel(session.user.role)} · 会话仅保留至关闭当前应用</p>
        </div>
        <div className={`m3-test-connectivity ${online ? 'online' : 'offline'}`}>
          {online ? <Wifi size={17} /> : <CloudOff size={17} />}{online ? '已联网' : '离线草稿模式'}
          <button type="button" onClick={() => void refreshDocuments()} disabled={busy || !online}><RefreshCw size={15} /> 刷新</button>
        </div>
      </header>

      <p className="m3-test-notice">{notice}</p>

      <section className="m3-test-grid">
        <article className="m3-test-card">
          <div className="m3-test-section-title"><FilePlus2 size={18} /> 新建 TEST 报价草稿</div>
          <form onSubmit={handleCreateQuote} className="m3-test-form compact">
            <label>报价编号<input value={quoteNo} onChange={(event) => setQuoteNo(event.target.value)} placeholder="TEST-Q-001" required /></label>
            <label>合成客户<input value={customer} onChange={(event) => setCustomer(event.target.value)} placeholder="Synthetic Buyer Ltd." required /></label>
            <div className="m3-test-inline-fields">
              <label>金额<input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" required /></label>
              <label>币种<input value={currency} onChange={(event) => setCurrency(event.target.value)} maxLength={6} required /></label>
            </div>
            <label>公司资料版本<select value={configurationSelection.companyProfileVersionId} onChange={(event) => setConfigurationSelection((current) => ({ ...current, companyProfileVersionId: event.target.value }))} required>
              <option value="">请选择已发布版本</option>
              {publishedConfigurations.filter((configuration) => configuration.kind === 'company_profile').map((configuration) => <option value={configuration.id} key={configuration.id}>v{configuration.version} · {valueText(configuration.content.label) || 'TEST 公司资料'}</option>)}
            </select></label>
            <label>收款模板版本<select value={configurationSelection.paymentTemplateVersionId} onChange={(event) => setConfigurationSelection((current) => ({ ...current, paymentTemplateVersionId: event.target.value }))} required>
              <option value="">请选择已发布版本</option>
              {publishedConfigurations.filter((configuration) => configuration.kind === 'payment_template').map((configuration) => <option value={configuration.id} key={configuration.id}>v{configuration.version} · {valueText(configuration.content.label) || 'TEST 收款模板'}</option>)}
            </select></label>
            <label>规则版本<select value={configurationSelection.ruleSetVersionId} onChange={(event) => setConfigurationSelection((current) => ({ ...current, ruleSetVersionId: event.target.value }))} required>
              <option value="">请选择已发布版本</option>
              {publishedConfigurations.filter((configuration) => configuration.kind === 'rule_set').map((configuration) => <option value={configuration.id} key={configuration.id}>v{configuration.version} · {valueText(configuration.content.label) || 'TEST 规则'}</option>)}
            </select></label>
            <button type="submit" disabled={busy}><FilePlus2 size={16} /> {online ? '创建后台草稿' : '保存本机离线草稿'}</button>
          </form>
        </article>

        <article className="m3-test-card">
          <div className="m3-test-section-title"><CloudOff size={18} /> 本机待处理草稿</div>
          {pendingQuotes.length ? pendingQuotes.map((pending) => (
            <div className="m3-test-pending" key={pending.id}>
              <strong>{valueText(pending.content.quoteNo) || '未编号草稿'}</strong>
              <span>{pending.content.customer.company || pending.content.customer.contact}</span>
              <button type="button" disabled={busy || !online} onClick={() => void sendPendingQuote(pending)}><Send size={15} /> 手动创建到后台</button>
            </div>
          )) : <p className="m3-test-muted">没有待处理草稿。重连后系统不会自动提交。</p>}
        </article>

        {session.user.role === 'admin' ? <article className="m3-test-card">
          <div className="m3-test-section-title"><ShieldCheck size={18} /> TEST 配置版本</div>
          <p className="m3-test-muted">只管理隔离 TEST 配置。发布新版本会停用同类别旧版本，历史单据仍保留自己的快照。</p>
          {(['company_profile', 'payment_template', 'rule_set'] as M3TestConfigurationKind[]).map((kind) => {
            const records = configurations.filter((configuration) => configuration.kind === kind);
            return <div className="m3-test-config-row" key={kind}>
              <strong>{configurationKindLabel(kind)}</strong>
              <span>{records.find((configuration) => configuration.status === 'published') ? `已发布 v${records.find((configuration) => configuration.status === 'published')?.version}` : '没有已发布版本'}</span>
              <button type="button" disabled={busy || !online} onClick={() => void createConfigurationDraft(kind)}>新建 TEST 草稿</button>
              {records.filter((configuration) => configuration.status === 'draft').map((configuration) => <button type="button" key={configuration.id} disabled={busy || !online} onClick={() => void publishConfiguration(configuration)}>发布 v{configuration.version}</button>)}
            </div>;
          })}
        </article> : null}
      </section>

      {conflicts.length ? <section className="m3-test-card m3-test-conflicts"><div className="m3-test-section-title"><CloudOff size={18} /> 本机冲突副本</div>{conflicts.map((conflict) => <p key={conflict.id}>已保留 {conflict.documentId.slice(-8)} 的 r{conflict.revision} 本机内容：{conflict.message}</p>)}</section> : null}

      <section className="m3-test-documents">
        <div className="m3-test-section-title"><ShieldCheck size={18} /> 已授权 TEST 单据（{documents.length}）</div>
        {documents.length ? documents.map((documentRecord) => {
          const isOwner = documentRecord.ownerUserId === session.user.userId;
          const completeContent = hasCurrentDocumentContract(documentRecord);
          const legacyContent = documentRecord.content as Record<string, unknown>;
          const documentNumber = completeContent
            ? documentRecord.content.quoteNo || documentRecord.content.piNo
            : valueText(legacyContent.quoteNo) || valueText(legacyContent.piNo);
          const legacyCustomer = typeof legacyContent.customer === 'string' ? legacyContent.customer : '';
          const customerName = completeContent
            ? documentRecord.content.customer.company || documentRecord.content.customer.contact
            : legacyCustomer || '—';
          const amountLabel = completeContent
            ? `${m3TeamQuoteTotal(documentRecord.content).toFixed(2)} ${documentRecord.content.pricing.currency}`
            : `${valueText(legacyContent.total) || '—'} ${valueText(legacyContent.currency)}`.trim();
          const note = decisionNotes[documentRecord.documentId] ?? '';
          const sourceLabel = documentRecord.kind === 'pi' ? `源报价 ${documentRecord.sourceDocumentId?.slice(-8)} r${documentRecord.sourceRevision}` : undefined;
          return (
            <article className="m3-test-document" key={documentRecord.documentId}>
              <div className="m3-test-document-heading">
                <div><strong>{documentRecord.kind === 'quote' ? '报价' : 'PI'} · {documentNumber || documentRecord.documentId.slice(-8)}</strong><span>{sourceLabel}</span></div>
                <div><span className={`m3-test-state ${documentRecord.workflowState}`}>{stateLabel(documentRecord.workflowState)}</span><span>r{documentRecord.revision}</span></div>
              </div>
              <dl>
                <div><dt>合成客户</dt><dd>{customerName}</dd></div>
                <div><dt>金额</dt><dd>{amountLabel}</dd></div>
                <div><dt>负责人</dt><dd>{documentRecord.ownerUserId.slice(-12)}</dd></div>
                <div><dt>配置快照</dt><dd>{documentConfigurationVersions(documentRecord)}</dd></div>
                <div><dt>规则快照</dt><dd>{documentRuleSummary(documentRecord)}</dd></div>
                <div><dt>审批说明</dt><dd>{documentRecord.decisionReason || '—'}</dd></div>
              </dl>
              {!completeContent ? <p className="m3-test-muted">早期简化 TEST 单据仅保留查看与审计，不会被浏览器自动改写或导入现有本机报价。</p> : null}
              {documentRecord.adminSelfApproval ? <p className="m3-test-self-approval"><CheckCircle2 size={15} /> 管理员 TEST 自批，原因已写入审计。</p> : null}
              <div className="m3-test-actions">
                <button type="button" onClick={() => downloadPreview(documentRecord)}><FilePlus2 size={15} /> 导出草稿 / TEST 预览</button>
                {isOwner && completeContent && documentRecord.workflowState === 'draft' ? <button type="button" disabled={busy || !online} onClick={() => void submit(documentRecord)}><Send size={15} /> 提交审批</button> : null}
                <button type="button" disabled={busy || !online} onClick={() => void listMedia(documentRecord)}>查看附件</button>
                {isOwner && documentRecord.workflowState === 'draft' ? <>
                  <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp,text/plain" aria-label="选择 TEST 附件" onChange={(event) => setAttachmentFiles((current) => ({ ...current, [documentRecord.documentId]: event.target.files?.[0] }))} />
                  <button type="button" disabled={busy || !online} onClick={() => void attachMedia(documentRecord)}>添加 TEST 附件</button>
                </> : null}
                {canDecide && documentRecord.workflowState === 'submitted' ? <>
                  <input value={note} onChange={(event) => setDecisionNotes((current) => ({ ...current, [documentRecord.documentId]: event.target.value }))} placeholder={documentRecord.ownerUserId === session.user.userId ? '管理员自批原因（必填）' : '退回原因必填；批准说明可选'} />
                  <button type="button" disabled={busy || !online} onClick={() => void decide(documentRecord, 'returned')}>退回</button>
                  <button type="button" disabled={busy || !online} onClick={() => void decide(documentRecord, 'approved')}><CheckCircle2 size={15} /> 批准</button>
                </> : null}
                {isOwner && completeContent && (documentRecord.workflowState === 'returned' || documentRecord.workflowState === 'approved') ? <>
                  <input value={revisionAmounts[documentRecord.documentId] ?? String(documentRecord.content.pricing.lines[0]?.unitPrice ?? '')} onChange={(event) => setRevisionAmounts((current) => ({ ...current, [documentRecord.documentId]: event.target.value }))} inputMode="decimal" aria-label="下一修订单价" />
                  <input value={revisionNotes[documentRecord.documentId] ?? ''} onChange={(event) => setRevisionNotes((current) => ({ ...current, [documentRecord.documentId]: event.target.value }))} placeholder="TEST 修改说明" />
                  <button type="button" disabled={busy || !online} onClick={() => void revise(documentRecord)}>创建下一修订</button>
                </> : null}
                {isOwner && completeContent && documentRecord.kind === 'quote' && documentRecord.workflowState === 'approved' ? <button type="button" disabled={busy || !online} onClick={() => void createPi(documentRecord)}>创建 PI 草稿</button> : null}
                {completeContent && documentRecord.kind === 'pi' && documentRecord.workflowState === 'approved' ? <>
                  <button type="button" disabled={busy || !online} onClick={() => void confirmCustomer(documentRecord)}>登记 TEST 客户确认</button>
                  <button type="button" disabled={busy || !online} onClick={() => void createShipping(documentRecord)}>创建 TEST CI/PL</button>
                </> : null}
              </div>
              {mediaByRevision[mediaKey(documentRecord)]?.length ? <p className="m3-test-media-list">附件：{mediaByRevision[mediaKey(documentRecord)].map((media) => media.fileName).join('、')}</p> : null}
            </article>
          );
        }) : <div className="m3-test-card"><p className="m3-test-muted">当前角色没有已授权的 TEST 单据。创建一份合成报价，或请其他成员在同一默认团队中提交测试。</p></div>}
      </section>
    </main>
  );
}
