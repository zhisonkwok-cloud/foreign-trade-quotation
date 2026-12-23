import type { M3TeamQuoteContent } from './quoteContract';

export type M3TestRole = 'admin' | 'manager' | 'staff';
export type M3TestWorkflowState = 'draft' | 'submitted' | 'approved' | 'returned';
export type M3TestDocumentKind = 'quote' | 'pi';
export type M3TestConfigurationKind = 'company_profile' | 'payment_template' | 'rule_set';

export interface M3TestConfigurationSelection {
  companyProfileVersionId: string;
  paymentTemplateVersionId: string;
  ruleSetVersionId: string;
}

export interface M3TestConfiguration {
  id: string;
  kind: M3TestConfigurationKind;
  version: number;
  status: 'draft' | 'published' | 'retired';
  content: Record<string, unknown>;
  createdAt: string;
  publishedAt?: string;
}

export interface M3TestConfigurationSnapshot {
  id: string;
  kind: M3TestConfigurationKind;
  version: number;
  content: Record<string, unknown>;
  publishedAt: string;
}

export interface M3TestMedia {
  id: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  attachedAt: string;
}

export interface M3TestRuleEvaluation {
  ruleSetId: string;
  ruleSetVersion: number;
  evaluatedAt: string;
  engineVersion: string;
  source: 'published';
  stage: 'terms' | 'submit' | 'pi_confirm';
  inputSummary: { currency: string; tradeTerm: string; discount: number; freight: number; lineCount: number };
  results: Array<{
    id: string;
    source: 'system' | 'rule';
    code: string;
    title: string;
    body: string;
    severity: 'info' | 'warning' | 'critical';
    effect: 'notice' | 'require_review' | 'block';
    order: number;
    lineIds: string[];
  }>;
}

/**
 * M3 TEST records created before the full quote contract remain readable in
 * the isolated history. They are intentionally not upgraded or re-uploaded
 * from the browser; new records always use M3TeamQuoteContent.
 */
export type M3TestDocumentContent = M3TeamQuoteContent | Record<string, unknown>;

export interface M3TestUser {
  userId: string;
  organizationId: string;
  teamId: string;
  role: M3TestRole;
  displayName: string;
  email: string;
  forcePasswordChange: boolean;
}

export interface M3TestDocument {
  documentId: string;
  organizationId: string;
  teamId: string;
  ownerUserId: string;
  kind: M3TestDocumentKind;
  revision: number;
  workflowState: M3TestWorkflowState;
  contentHash: string;
  parentRevision?: number;
  content: M3TestDocumentContent;
  submittedAt?: string;
  submittedBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  returnedAt?: string;
  returnedBy?: string;
  decisionReason?: string;
  adminSelfApproval?: boolean;
  sourceDocumentId?: string;
  sourceRevision?: number;
  configurationSnapshot: {
    companyProfile: M3TestConfigurationSnapshot;
    paymentTemplate: M3TestConfigurationSnapshot;
    ruleSet: M3TestConfigurationSnapshot;
  } | Record<string, never>;
  ruleEvaluationSnapshot: M3TestRuleEvaluation | Record<string, never>;
}

export interface M3TestSession {
  token: string;
  expiresAt: string;
  user: M3TestUser;
}

interface M3TestApiErrorBody {
  error?: { code?: string; message?: string; requestId?: string };
}

export class M3TestApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const requestIdempotencyKey = (prefix: string) =>
  `m3-ui-${prefix}-${crypto.randomUUID().replace(/-/g, '')}`;

export class M3TestApiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly token?: string,
  ) {}

  withToken(token: string) {
    return new M3TestApiClient(this.baseUrl, token);
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    if (!this.baseUrl) {
      throw new M3TestApiError(0, 'api_not_configured', 'M3 TEST 后台地址尚未配置。');
    }
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        ...options,
        headers: {
          ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
          ...(options.body ? { 'content-type': 'application/json' } : {}),
          ...options.headers,
        },
      });
    } catch {
      throw new M3TestApiError(0, 'network_unavailable', '当前无法连接 M3 TEST 后台。草稿已保留在本机，正式动作需恢复联网后手动提交。');
    }
    const payload = await response.json() as T & M3TestApiErrorBody;
    if (!response.ok) {
      throw new M3TestApiError(response.status, payload.error?.code ?? 'request_failed', payload.error?.message ?? 'M3 TEST 后台未能完成本次操作。');
    }
    return payload;
  }

  async login(email: string, password: string, deviceLabel: string) {
    return this.request<M3TestSession>('/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, deviceLabel }),
    });
  }

  async changePassword(currentPassword: string, nextPassword: string) {
    return this.request<{ user: M3TestUser }>('/v1/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, nextPassword }),
    });
  }

  async listDocuments() {
    return this.request<{ documents: M3TestDocument[] }>('/v1/documents');
  }

  async listConfigurations() {
    return this.request<{ configurations: M3TestConfiguration[] }>('/v1/configurations');
  }

  async createConfigurationDraft(kind: M3TestConfigurationKind, content: Record<string, unknown>) {
    return this.request<{ configuration: M3TestConfiguration }>('/v1/configurations/drafts', {
      method: 'POST',
      body: JSON.stringify({ kind, content }),
    });
  }

  async publishConfiguration(configurationId: string) {
    return this.request<{ configuration: M3TestConfiguration }>(`/v1/configurations/${configurationId}/publish`, {
      method: 'POST',
    });
  }

  async createQuote(content: M3TeamQuoteContent, configurationSelection: M3TestConfigurationSelection) {
    return this.request<{ document: M3TestDocument }>('/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ kind: 'quote', content, configurationSelection, idempotencyKey: requestIdempotencyKey('create-quote') }),
    });
  }

  async submitDocument(document: M3TestDocument) {
    return this.request<{ document: M3TestDocument }>(`/v1/documents/${document.documentId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ baseRevision: document.revision, idempotencyKey: requestIdempotencyKey('submit') }),
    });
  }

  async decideDocument(document: M3TestDocument, action: 'approved' | 'returned', reason?: string) {
    return this.request<{ document: M3TestDocument }>(`/v1/documents/${document.documentId}/decision`, {
      method: 'POST',
      body: JSON.stringify({ baseRevision: document.revision, action, reason, idempotencyKey: requestIdempotencyKey(`decision-${action}`) }),
    });
  }

  async createNextDraft(document: M3TestDocument, content: M3TeamQuoteContent, configurationSelection?: M3TestConfigurationSelection) {
    return this.request<{ document: M3TestDocument }>(`/v1/documents/${document.documentId}/next-draft`, {
      method: 'POST',
      body: JSON.stringify({ baseRevision: document.revision, content, configurationSelection, idempotencyKey: requestIdempotencyKey('next-draft') }),
    });
  }

  async createPi(document: M3TestDocument, content: M3TeamQuoteContent) {
    return this.request<{ document: M3TestDocument }>(`/v1/quotes/${document.documentId}/pis`, {
      method: 'POST',
      body: JSON.stringify({ sourceQuoteRevision: document.revision, content, idempotencyKey: requestIdempotencyKey('create-pi') }),
    });
  }

  async listMedia(document: M3TestDocument) {
    return this.request<{ media: M3TestMedia[] }>(`/v1/documents/${document.documentId}/revisions/${document.revision}/media`);
  }

  async attachMedia(document: M3TestDocument, fileName: string, mimeType: string, dataBase64: string) {
    return this.request<{ media: M3TestMedia }>(`/v1/documents/${document.documentId}/revisions/${document.revision}/media`, {
      method: 'POST',
      body: JSON.stringify({ fileName, mimeType, dataBase64, idempotencyKey: requestIdempotencyKey('attach-media') }),
    });
  }

  async recordCustomerConfirmation(document: M3TestDocument, method: string, note?: string) {
    return this.request<{ confirmation: { id: string } }>(`/v1/pis/${document.documentId}/customer-confirmations`, {
      method: 'POST',
      body: JSON.stringify({
        baseRevision: document.revision,
        method,
        confirmedAt: new Date().toISOString(),
        note,
        idempotencyKey: requestIdempotencyKey('customer-confirmation'),
      }),
    });
  }

  async createShippingGroup(document: M3TestDocument) {
    return this.request<{ shippingGroup: { id: string } }>(`/v1/pis/${document.documentId}/shipping-groups`, {
      method: 'POST',
      body: JSON.stringify({
        baseRevision: document.revision,
        content: { sourcePiDocumentId: document.documentId, sourcePiRevision: document.revision, testOnly: true },
        idempotencyKey: requestIdempotencyKey('create-shipping-group'),
      }),
    });
  }
}
