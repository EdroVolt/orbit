// Minimal Node 24 and Express 5 ambient declarations for Orbit server & MCP TypeScript roots.
declare const process: {
  env: Record<string, string | undefined>;
  uptime(): number;
  exit(code?: number): never;
  on(event: "SIGINT" | "SIGTERM", listener: () => void): void;
  versions: { node: string };
  argv: string[];
  exitCode?: number;
};

declare module "node:fs" {
  export function mkdirSync(
    path: string,
    options?: { recursive?: boolean },
  ): string | undefined;
}

declare module "node:sqlite" {
  export interface StatementSync {
    get(...params: unknown[]): Record<string, unknown> | undefined;
    all(...params: unknown[]): Array<Record<string, unknown>>;
    run(...params: unknown[]): {
      changes: number | bigint;
      lastInsertRowid: number | bigint;
    };
  }

  export class DatabaseSync {
    constructor(path: string);
    readonly isTransaction: boolean;
    prepare(sql: string): StatementSync;
    exec(sql: string): void;
    close(): void;
  }
}

declare module "express" {
  export interface Request {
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
    err: { status?: number },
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
