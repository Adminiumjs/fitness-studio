/**
 * Calls the public client has no method for yet, sent as the client sends its own: the studio's browser key, the member's
 * session, one error shape. A child is named in a header, and Adminium checks the guardian's link on every call.
 */
import type { PublicClient } from "@adminiumjs/public-client";

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export interface Raw {
  /** Where Adminium is, for the address of a picture. */
  baseUrl: string;
  send<T>(method: Method, path: string, options?: { body?: unknown; forId?: string | null }): Promise<T>;
}

/** What a call was refused with. */
export class DoorError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;
  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function rawCalls(options: { baseUrl: string; publishableKey: string; client: Pick<PublicClient, "session">; csrfToken?: string; fetch?: typeof fetch }): Raw {
  const go = options.fetch ?? globalThis.fetch.bind(globalThis);
  const base = options.baseUrl.replace(/\/+$/, "");
  return {
    baseUrl: options.baseUrl,
    async send<T>(method: Method, path: string, { body, forId }: { body?: unknown; forId?: string | null } = {}): Promise<T> {
      const session = options.client.session();
      const res = await go(`${base}/api/v1${path}`, {
        method,
        headers: {
          authorization: `Bearer ${options.publishableKey}`,
          ...(session === null ? {} : { "x-adminium-public-session": session.token }),
          ...(forId == null ? {} : { "x-adminium-public-for": forId }),
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(options.csrfToken === undefined ? {} : { "x-adminium-csrf": options.csrfToken }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await res.text();
      let parsed: unknown = null;
      try {
        parsed = text === "" ? null : JSON.parse(text);
      } catch {
        // a page in place of an answer (a proxy's): the status says what there is to say
      }
      if (!res.ok) {
        const error = (parsed as { error?: { code?: string; message?: string; params?: Record<string, unknown> } } | null)?.error;
        throw new DoorError(res.status, error?.code ?? "PUBLIC_ERROR", error?.message ?? res.statusText, error?.params ?? {});
      }
      return parsed as T;
    },
  };
}
