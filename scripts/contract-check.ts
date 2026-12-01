/**
 * Contract check (ported from Freight): JSON values and hand-written API types against the OpenAPI export.
 * Used by src/lib/api/contract.test.ts.
 *
 * Every exported interface in src/lib/api/*.ts carries `@contract <repair|platform> <SchemaName>` (a response type)
 * or `@contract none — <why>`, so a new hand-written type cannot slip past.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

type Json = Record<string, unknown>;
export type Api = "repair" | "platform";
interface Spec {
  paths: Record<string, Record<string, Json>>;
  components: { schemas: Record<string, Json> };
}

const load = (file: string) => JSON.parse(readFileSync(join("docs/UI-integration/openapi", file), "utf8")) as Spec;
export const specs: Record<Api, Spec> = { repair: load("repair-api.json"), platform: load("platform-api.json") };

function deref(spec: Spec, schema: Json | undefined): Json {
  let s = schema ?? {};
  while (typeof s.$ref === "string") {
    const name = s.$ref.split("/").pop() ?? "";
    const target = spec.components.schemas[name];
    if (!target) throw new Error(`schema ${name} is not in the OpenAPI export`);
    s = target;
  }
  return s;
}

const typesOf = (s: Json): string[] => (Array.isArray(s.type) ? (s.type as string[]) : typeof s.type === "string" ? [s.type] : []);
const alternatives = (s: Json) => (s.oneOf ?? s.anyOf) as Json[] | undefined;
const isNull = (s: Json) => typesOf(s).join() === "null";

function nullable(spec: Spec, raw: Json): boolean {
  const s = deref(spec, raw);
  return typesOf(s).includes("null") || s.nullable === true || (alternatives(s) ?? []).some(isNull);
}

function jsonType(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
  return typeof v;
}

const FORMATS: Record<string, RegExp> = {
  uuid: /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,
  "date-time": /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
};

/** Problems of a value against a schema (empty = conforms). */
export function check(spec: Spec, raw: Json, value: unknown, path: string): string[] {
  const s = deref(spec, raw);
  const options = alternatives(s);
  if (options) {
    const results = options.map((o) => check(spec, o, value, path));
    return results.some((r) => r.length === 0) ? [] : results.sort((a, b) => a.length - b.length)[0];
  }
  if (Array.isArray(s.allOf)) {
    const parts = (s.allOf as Json[]).map((p) => deref(spec, p));
    const merged = {
      type: "object",
      required: parts.flatMap((p) => (p.required as string[]) ?? []),
      properties: Object.assign({}, ...parts.map((p) => p.properties ?? {})),
    };
    return check(spec, merged, value, path);
  }
  const types = typesOf(s);
  const actual = jsonType(value);
  if (types.length && !types.includes(actual) && !(actual === "integer" && types.includes("number")))
    return [`${path}: ${actual}, the contract says ${types.join(" | ")}`];
  // `number | string` in the export is always a JSON number on the wire.
  if (actual === "string" && (types.includes("integer") || types.includes("number"))) return [`${path}: a string where the server sends a number`];
  if (actual === "string" && typeof s.format === "string" && FORMATS[s.format] && !FORMATS[s.format].test(value as string))
    return [`${path}: not a ${s.format}`];
  if (actual === "array") return (value as unknown[]).flatMap((v, i) => check(spec, (s.items as Json) ?? {}, v, `${path}[${i}]`));
  if (actual === "object" && s.properties) {
    const props = s.properties as Record<string, Json>;
    const v = value as Json;
    const missing = ((s.required as string[]) ?? []).filter((k) => v[k] === undefined).map((k) => `${path}.${k}: missing (required)`);
    return Object.entries(v).reduce(
      (out, [k, item]) => out.concat(k in props ? (item === undefined ? [] : check(spec, props[k], item, `${path}.${k}`)) : [`${path}.${k}: not in the contract`]),
      missing,
    );
  }
  return [];
}

export function conforms(api: Api, schemaName: string, value: unknown): string[] {
  return check(specs[api], { $ref: `#/components/schemas/${schemaName}` }, value, schemaName);
}

/** A mock answer against the response its route documents. Undocumented statuses are the caller's to check. */
export function conformsToRoute(method: string, path: string, status: number, body: unknown): string[] | "undocumented" {
  const spec = path.startsWith("/api/repair/") ? specs.repair : specs.platform;
  const op = spec.paths[path]?.[method.toLowerCase()];
  if (!op) return [`${method} ${path} is not in the OpenAPI export`];
  const response = (op.responses as Record<string, Json>)[String(status)];
  if (!response) return "undocumented";
  const content = Object.values((response.content as Record<string, Json>) ?? {})[0];
  if (!content) return body === undefined ? [] : "undocumented";
  return check(spec, content.schema as Json, body, `${method} ${path}`);
}

/** Repair GET paths (without /api/repair) whose 200 is a PagedResult. */
export function pagedRepairRoutes(): string[] {
  return Object.entries(specs.repair.paths)
    .filter(([, ops]) => {
      const ok = (ops.get?.responses as Record<string, Json> | undefined)?.["200"];
      return JSON.stringify(ok ?? {}).includes('"#/components/schemas/PagedResultOf');
    })
    .map(([path]) => path.replace(/^\/api\/repair/, ""));
}

/** Hand-written API types against their schema, field by field. */
export function checkHandWrittenTypes(): { checked: string[]; mismatches: string[] } {
  const dir = join("src", "lib", "api");
  const checked: string[] = [];
  const mismatches: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))) {
    const source = ts.createSourceFile(file, readFileSync(join(dir, file), "utf8"), ts.ScriptTarget.Latest, true);
    source.forEachChild((node) => {
      if (!ts.isInterfaceDeclaration(node) || !node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) return;
      const name = node.name.text;
      const tag = ts.getJSDocTags(node).find((t) => t.tagName.text === "contract");
      const text = tag ? (ts.getTextOfJSDocComment(tag.comment) ?? "").trim() : "";
      if (!text) return void mismatches.push(`${file}: ${name} has no @contract tag`);
      if (text.startsWith("none")) return;
      const [api, schemaName] = text.split(/\s+/);
      const spec = specs[api as Api];
      const schema = spec?.components.schemas[schemaName];
      if (!schema) return void mismatches.push(`${name}: ${api} ${schemaName} is not in the OpenAPI export`);
      const props = (schema.properties ?? {}) as Record<string, Json>;
      const required = new Set((schema.required as string[]) ?? []);
      const ours = new Set<string>();
      for (const member of node.members) {
        if (!ts.isPropertySignature(member)) continue;
        const key = member.name.getText(source);
        ours.add(key);
        if (!props[key]) {
          mismatches.push(`${name}.${key} is not in ${schemaName}`);
          continue;
        }
        if (required.has(key) === !!member.questionToken) mismatches.push(`${name}.${key}: required differs`);
        if (nullable(spec, props[key]) !== /\bnull\b/.test(member.type?.getText(source) ?? "")) mismatches.push(`${name}.${key}: nullable differs`);
      }
      for (const key of Object.keys(props)) if (!ours.has(key)) mismatches.push(`${name} lacks ${key}`);
      checked.push(name);
    });
  }
  return { checked, mismatches };
}
