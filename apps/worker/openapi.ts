const uuid = { type: "string", format: "uuid" };
const integer = { type: "integer" };
const summary = {
  id: uuid,
  slug: { type: "string" },
  title: { type: "string" },
  version: integer,
  kind: { enum: ["page", "post"] },
  updated: integer,
};
const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
});
const json = (schema: unknown) => ({ "application/json": { schema } });
const error = {
  description: "Rejected request",
  content: json(object({ error: { type: "string" } })),
};
const parameter = (name: string) => ({
  name,
  in: "path",
  required: true,
  schema: uuid,
});
function operation(
  operationId: string,
  summary: string,
  schema: unknown,
  parameters: unknown[] = [],
) {
  return {
    get: {
      operationId,
      summary,
      parameters: [parameter("id"), ...parameters],
      responses: {
        200: { description: "Successful request", content: json(schema) },
        400: error,
        401: error,
        403: error,
        404: error,
        409: error,
        429: error,
        503: error,
      },
    },
  };
}
export const spec = {
  openapi: "3.1.0",
  info: { title: "Flow integrations", version: "1.1.0" },
  servers: [{ url: "/api/v1/integrations" }],
  security: [{ siteKey: [] }],
  components: {
    securitySchemes: { siteKey: { type: "http", scheme: "bearer" } },
  },
  paths: {
    "/{id}/drafts": {
      post: {
        operationId: "saveDraft",
        summary:
          "Preview, create or replace an active draft using an editor key",
        parameters: [
          parameter("id"),
          {
            in: "header",
            name: "Idempotency-Key",
            description:
              "Required UUID when preview is false. Reuse only for identical retries.",
            schema: uuid,
          },
        ],
        requestBody: {
          required: true,
          content: json({
            type: "object",
            required: ["draft"],
            additionalProperties: false,
            properties: {
              draft: object({
                title: { type: "string", maxLength: 80 },
                kind: { enum: ["page", "post"] },
                slug: { type: "string" },
                document: {
                  type: "object",
                  description: "Flow schema 1 structured document",
                },
              }),
              target: object({
                id: uuid,
                version: { type: "integer", minimum: 1 },
              }),
              preview: { type: "boolean", default: true },
            },
          }),
        },
        responses: {
          200: {
            description: "Preview or committed receipt",
            content: json({
              type: "object",
              required: ["saved", "version"],
              properties: {
                saved: { type: "boolean" },
                version: integer,
                id: uuid,
              },
            }),
          },
          400: error,
          401: error,
          403: error,
          404: error,
          409: error,
          413: error,
          429: error,
          503: error,
        },
      },
    },
    "/{id}/analytics": operation(
      "analytics",
      "Aggregate analytics for enabled sites with analytics-only scope",
      object({
        enabled: { type: "boolean" },
        days: integer,
        version: integer,
        views: integer,
        forms: integer,
        from: { type: "string" },
        through: { type: "string" },
        path: { type: ["string", "null"] },
        previous: { type: ["object", "null"] },
        averageMs: { type: ["number", "null"] },
        ...Object.fromEntries(
          [
            "devices",
            "pages",
            "countries",
            "referrers",
            "sources",
            "trend",
          ].map((k) => [
            k,
            {
              type: "array",
              items: object({
                label: { type: "string" },
                views: integer,
                forms: integer,
              }),
            },
          ]),
        ),
      }),
      [
        {
          in: "query",
          name: "days",
          schema: { type: "integer", minimum: 1, maximum: 30, default: 7 },
        },
        {
          in: "query",
          name: "slug",
          allowEmptyValue: true,
          schema: { type: "string" },
        },
      ],
    ),
    "/{id}/usage": operation(
      "usage",
      "Recorded sizes and backup time with usage scope",
      object({
        pages: integer,
        media: integer,
        releases: integer,
        backups: integer,
        latest: { type: ["integer", "null"] },
      }),
    ),
    "/{id}/pages": operation(
      "pages",
      "Active draft summaries with drafts scope",
      object({
        items: { type: "array", items: object(summary) },
        next: { type: ["integer", "null"] },
      }),
      Object.entries({
        limit: { type: "integer", minimum: 1, maximum: 50, default: 25 },
        offset: { type: "integer", minimum: 0, maximum: 100000, default: 0 },
        kind: summary.kind,
        sort: { enum: ["slug", "recent"], default: "slug" },
      }).map(([name, schema]) => ({ name, in: "query", schema })),
    ),
    "/{id}/pages/{page}": operation(
      "page",
      "Private draft with drafts scope",
      object({
        ...summary,
        archived: integer,
        document: { type: "object", description: "Flow document schema 1" },
      }),
      [parameter("page")],
    ),
  },
};
