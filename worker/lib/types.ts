// Clean-architecture Cloudflare Workers runtime binding interfaces & domain DTOs

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  exec(query: string): Promise<unknown>;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<T[]>;
}

export interface R2ObjectBody {
  body: ReadableStream | null;
  httpMetadata?: { contentType?: string; cacheControl?: string; contentDisposition?: string };
  customMetadata?: Record<string, string>;
  httpEtag?: string;
  size?: number;
  uploaded?: Date;
  text(): Promise<string>;
}

export interface R2ListedObject {
  key: string;
  size: number;
  uploaded: Date;
  httpEtag?: string;
  httpMetadata?: { contentType?: string };
  customMetadata?: Record<string, string>;
}

export interface R2ListResult {
  objects: R2ListedObject[];
  truncated?: boolean;
  cursor?: string;
}

export interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  head?(key: string): Promise<R2ListedObject | null>;
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | string | ReadableStream,
    options?: {
      httpMetadata?: { contentType?: string; cacheControl?: string; contentDisposition?: string };
      customMetadata?: Record<string, string>;
    },
  ): Promise<unknown>;
  list(options?: {
    prefix?: string;
    limit?: number;
    include?: ('httpMetadata' | 'customMetadata')[];
  }): Promise<R2ListResult>;
  delete(keys: string | string[]): Promise<void>;
}

export interface KVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete?(key: string): Promise<void>;
}

export interface AssetsFetcher {
  fetch(input: Request | string): Promise<Response>;
}

export interface CloudflareAiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export interface DurableObjectStubLike {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface DurableObjectNamespaceLike {
  idFromName(name: string): unknown;
  get(id: unknown): DurableObjectStubLike;
}

export interface CloudflareQueueLike {
  send(body: unknown, options?: { contentType?: string; delaySeconds?: number }): Promise<void>;
}

export interface CloudflareEmailBinding {
  send(message: unknown): Promise<void>;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface ServiceFetcherLike {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS?: AssetsFetcher;
  TKS_WORKER?: ServiceFetcherLike;
  DB?: D1Database;
  NHANTRI_KV?: KVNamespace;
  KV_CACHE?: KVNamespace;
  MEDIA_BUCKET?: R2Bucket;
  R2_MEDIA?: R2Bucket;
  AI?: CloudflareAiBinding;
  REALTIME_HUB?: DurableObjectNamespaceLike;
  TASK_QUEUE?: CloudflareQueueLike;
  EMAIL_SENDER?: CloudflareEmailBinding;
  BROWSER?: unknown;
  GEMINI_API_KEY?: string;
  SESSION_SECRET?: string;
  ADMIN_PASSCODE?: string;
  ALLOW_DEMO_LOGIN?: string;
  BANK_WEBHOOK_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  R2_SIGNING_SECRET?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  FB_PAGE_ID?: string;
  FB_PAGE_ACCESS_TOKEN?: string;
  ZALO_OA_ACCESS_TOKEN?: string;
}

export class WorkerStateConflictError extends Error {
  currentVersion: number;
  constructor(currentVersion: number, message?: string) {
    super(
      message ||
        `Dữ liệu hệ thống đã được cập nhật ở phiên bản v${currentVersion}. Vui lòng tải lại dữ liệu mới nhất trước khi lưu để tránh ghi đè.`,
    );
    this.name = 'WorkerStateConflictError';
    this.currentVersion = currentVersion;
  }
}

export interface D1RelationalSyncCounts {
  teachers: number;
  students: number;
  timetableSlots: number;
  scoreRecords: number;
  attendanceRecords: number;
  tuitionRecords: number;
  feedbackTickets: number;
  classExamAssignments?: number;
  schoolSchedules?: number;
  timetableChangeAcks?: number;
  mediaAssets?: number;
  syncedAt: string;
}

export interface MediaVaultItem {
  key: string;
  url: string;
  fileName: string;
  year: string;
  month: string;
  sizeBytes: number;
  mimeType: string;
  uploadedAt: string;
  storage: 'R2' | 'LOCAL';
  originalName?: string;
  uploadedBy?: string;
}

export interface PaginatedD1Result<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  source: 'D1_SQL' | 'STATE_FALLBACK';
  queryMs: number;
  summary?: Record<string, number>;
}

export type EdgeJobType =
  | 'TUITION_REMINDER_BATCH'
  | 'EMAIL_REPORT_DISPATCH'
  | 'R2_SNAPSHOT_BACKUP'
  | 'D1_RELATIONAL_SYNC';

export type EdgeJobStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export interface EdgeJobRecord {
  id: string;
  type: EdgeJobType;
  status: EdgeJobStatus;
  payload: Record<string, unknown>;
  attempts: number;
  maxAttempts: number;
  resultSummary?: string;
  lastError?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface RealtimeBroadcastEvent {
  id: string;
  channel: 'attendance' | 'tuition' | 'community' | 'notifications' | 'timetable' | 'scores' | 'exams' | 'system';
  type: string;
  title: string;
  detail?: string;
  actor?: string;
  targetClass?: string;
  targetStudentId?: string;
  stateVersion?: number;
  timestamp: string;
}

export interface EdgeAiSearchHit {
  id: string;
  category: 'STUDENT' | 'TEACHER' | 'COURSE' | 'TIMETABLE' | 'ARTICLE' | 'NOTIFICATION' | 'POLICY' | 'EXAM';
  title: string;
  snippet: string;
  meta: string;
  score: number;
  targetTab?: string;
}
