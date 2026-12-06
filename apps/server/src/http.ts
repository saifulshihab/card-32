import {
  CreateSessionRequestSchema,
  type CreateSessionResponse,
  ERROR_MESSAGES,
  HTTP_ROUTES,
  type HttpErrorBody,
} from "@card-32/protocol";
import rateLimit from "@fastify/rate-limit";
import type { FastifyInstance } from "fastify";
import type { SessionStore } from "./sessions";

export async function registerHttpRoutes(
  app: FastifyInstance,
  { sessions, sessionsPerMinute }: { sessions: SessionStore; sessionsPerMinute: number },
): Promise<void> {
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (_request, context) => ({
      statusCode: context.statusCode,
      error: { code: "RATE_LIMITED", message: ERROR_MESSAGES.RATE_LIMITED },
    }),
  });

  app.get(HTTP_ROUTES.health, async () => ({ ok: true }));

  app.post(
    HTTP_ROUTES.createSession,
    { config: { rateLimit: { max: sessionsPerMinute, timeWindow: 60_000 } } },
    async (request, reply) => {
      const parsed = CreateSessionRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        const body: HttpErrorBody = {
          error: {
            code: "BAD_REQUEST",
            message: parsed.error.issues[0]?.message ?? ERROR_MESSAGES.BAD_REQUEST,
          },
        };
        return reply.code(400).send(body);
      }

      const { session, token } = sessions.create(parsed.data.nickname);
      const body: CreateSessionResponse = {
        token,
        playerId: session.playerId,
        nickname: session.nickname,
      };
      return reply.code(201).send(body);
    },
  );
}
