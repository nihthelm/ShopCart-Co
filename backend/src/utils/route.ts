import type { Request, RequestHandler, Response } from "express";
import { z, type ZodType } from "zod";
import { AppError } from "./apiError.js";

type Output<S> = S extends ZodType ? z.output<S> : undefined;

/**
 * Builds a handler whose input is checked first. The handler only ever sees parsed
 * values, and what it returns is sent as JSON.
 */
export const route = <
  B extends ZodType | undefined = undefined,
  P extends ZodType | undefined = undefined,
  Q extends ZodType | undefined = undefined,
>(
  schemas: { body?: B; params?: P; query?: Q },
  handler: (input: {
    body: Output<B>; params: Output<P>; query: Output<Q>;
    /** The signed-in user. Reading it on a request without one replies 401. */
    readonly user: AuthUser;
    req: Request; res: Response;
  }) => unknown,
): RequestHandler => async (req, res) => {
  const result = await handler({
    body: schemas.body?.parse(req.body ?? {}) as Output<B>,
    params: schemas.params?.parse(req.params) as Output<P>,
    query: schemas.query?.parse(req.query) as Output<Q>,
    get user() {
      if (!req.user) throw new AppError(401, "Please sign in");
      return req.user;
    },
    req, res,
  });
  if (!res.headersSent) res.json(result);
};

export interface AuthUser { username: string; roles: number[] }

export const objectId = z.string().regex(/^[0-9a-f]{24}$/i, "Invalid ID");
export const idParams = z.object({ id: objectId });
export const paging = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Lets user text be used in a regular expression as plain text. */
export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
