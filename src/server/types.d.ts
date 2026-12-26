// Explicit Node 24, Express 5, and legacy .mjs module declarations for Orbit server & MCP TypeScript roots.
// Uses module-scoped declarations (no global `process`) so browser client files never inherit Node globals.
declare module "node:process" {
  export interface NodeProcess {
    env: Record<string, string | undefined>;
    uptime(): number;
    exit(code?: number): never;
    on(event: "SIGINT" | "SIGTERM", listener: () => void): void;
    versions: { node: string };
    argv: string[];
    exitCode?: number;
  }
  const process: NodeProcess;
  export default process;
}

declare module "node:fs" {
  export function mkdirSync(
    path: string,
    options?: { recursive?: boolean },
  ): string | undefined;
}

declare module "node:crypto" {
  export function createHash(algorithm: "sha256"): {
    update(data: string): void;
    digest(encoding: "hex"): string;
  };
}

declare module "node:sqlite" {
  export interface StatementSync {
    get(...params: unknown[]): Record<string, unknown> | undefined;
    iterate(...params: unknown[]): Iterable<Record<string, unknown>>;
    all(...params: unknown[]): Array<Record<string, unknown>>;
    run(...params: unknown[]): {
      changes: number | bigint;
      lastInsertRowid: number | bigint;
    };
  }

  export class DatabaseSync {
    constructor(path: string, options?: { readOnly: boolean });
    readonly isTransaction: boolean;
    prepare(sql: string): StatementSync;
    exec(sql: string): void;
    close(): void;
  }
}

declare module "express" {
  export interface Request {
    query: Record<string, unknown>;
    method: string;
    path: string;
    headers: Record<string, string | undefined>;
    params: Record<string, string | undefined>;
    body: unknown;
    get(name: string): string | undefined;
    is(type: string): string | false | null;
  }

  export interface Response {
    readonly headersSent: boolean;
    set(field: string, value: string): Response;
    set(fields: Record<string, string>): Response;
    status(code: number): Response;
    sendStatus(code: number): Response;
    send(body?: unknown): Response;
    json(body: unknown): Response;
  }

  export type NextFunction = (err?: unknown) => void;
  export type RequestHandler = (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => unknown;
  export type ErrorRequestHandler = (
    err: unknown,
    req: Request,
    res: Response,
    next: NextFunction,
  ) => unknown;

  export interface Router {
    use(
      ...handlers: Array<RequestHandler | ErrorRequestHandler | Router>
    ): Router;
    use(
      path: string,
      ...handlers: Array<RequestHandler | ErrorRequestHandler | Router>
    ): Router;
    get(path: string, handler: RequestHandler): Router;
    post(path: string, handler: RequestHandler): Router;
    patch(path: string, handler: RequestHandler): Router;
    delete(path: string, handler: RequestHandler): Router;
  }

  export interface HttpServer {
    close(callback?: (err?: Error) => void): void;
    closeIdleConnections?: () => void;
  }

  export interface Express extends Router {
    listen(port: number, hostname: string, callback?: () => void): HttpServer;
  }

  interface ExpressFactory {
    (): Express;
    Router(): Router;
    json(): RequestHandler;
    static(root: string): RequestHandler;
  }

  const express: ExpressFactory;
  export default express;
}

declare module "*activity.mjs" {
  import type { Router } from "express";
  import type { DatabaseSync } from "node:sqlite";
  import type { OrbitRecord } from "../shared/contracts.ts";
  export function activity(
    api: Router,
    db: DatabaseSync,
    get: (id: string) => OrbitRecord | null,
  ): void;
}

declare module "*auth.mjs" {
  import type { Express, Router } from "express";
  export type PersistTokenFn = (
    prefix: string,
    token: string,
    calendarAllowed?: boolean,
  ) => void;
  export function calendarDisabled(
    env: Record<string, string | undefined>,
  ): boolean;
  export function calendarEnabled(
    env: Record<string, string | undefined>,
  ): boolean;
  export function setupAuth(
    app: Express,
    api: Router,
    port: number,
    dir: string,
    refresh: () => Promise<Record<string, string>>,
    env?: Record<string, string | undefined>,
  ): PersistTokenFn;
}

declare module "*db/migrations.mjs" {
  import type { DatabaseSync } from "node:sqlite";
  export const SCHEMA_VERSION: number;
  export function migrate(db: DatabaseSync): void;
}

declare module "*providers.mjs" {
  import type { DatabaseSync } from "node:sqlite";
  import type { OrbitRecord } from "../shared/contracts.ts";
  import type { PersistTokenFn } from "./auth.mjs";
  export function clearTokenCache(): void;
  export function sync(
    add: (item: OrbitRecord) => void,
    env?: Record<string, string | undefined>,
    persist?: PersistTokenFn,
    options?: {
      db?: DatabaseSync;
      progress?: (message: string) => void;
    },
  ): Promise<Record<string, string>>;
}

declare module "*push.mjs" {
  import type { Router } from "express";
  import type { DatabaseSync } from "node:sqlite";
  export interface PushController {
    tick(): Promise<void>;
    stop(): Promise<void> | null;
  }
  export function setupPush(
    api: Router,
    db: DatabaseSync,
    sender?: unknown,
    isQuiet?: () => boolean,
    dir?: string,
  ): PushController;
}

declare module "*routines.mjs" {
  import type { Router } from "express";
  import type { DatabaseSync } from "node:sqlite";
  import type { OrbitRecord, QuietHours } from "../shared/contracts.ts";
  export interface RoutinesController {
    tick(now?: Date): Promise<void>;
    hours(): QuietHours;
    isQuiet(now?: Date): boolean;
    record(status: Record<string, string>): Record<string, string>;
  }
  export function quiet(hours: QuietHours, date: Date, zone?: string): boolean;
  export function routines(
    api: Router,
    db: DatabaseSync,
    dir: string,
    save: (item: OrbitRecord) => OrbitRecord,
  ): RoutinesController;
}

declare module "*semantic.mjs" {
  import type { Router } from "express";
  import type { DatabaseSync } from "node:sqlite";
  export function semantic(api: Router, db: DatabaseSync, home?: string): void;
}

declare module "*watch.mjs" {
  import type { Router } from "express";
  export function watch(
    api: Router,
    env: Record<string, string | undefined>,
  ): void;
}
