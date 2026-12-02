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

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface WorkerEnv {
  ASSETS?: AssetsFetcher;
  DB?: D1Database;
  NHANTRI_KV?: KVNamespace;
  MEDIA_BUCKET?: R2Bucket;
  GEMINI_API_KEY?: string;
  SESSION_SECRET?: string;
  ADMIN_PASSCODE?: string;
  ALLOW_DEMO_LOGIN?: string;
  BANK_WEBHOOK_SECRET?: string;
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
