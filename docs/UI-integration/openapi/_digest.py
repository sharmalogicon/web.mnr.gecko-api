"""Builds readable digests of the OpenAPI exports for the M&R UI integration (copied from web.freight.gecko-api, 2026-11-28).

    python _digest.py   ->  repair-api.digest.md, platform-api.digest.md (same folder)

Each digest lists every route (grouped by tag) with query params, body and response type,
followed by the referenced schemas as TypeScript-style interfaces. Re-run after every OpenAPI export
(Gecko.Repair.Tests OpenApiExportTests, REPAIR_OPENAPI_OUT / PLATFORM_OPENAPI_OUT).
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
PAGED = {"Page", "PageSize", "Search", "IncludeTotal"}
# Platform routes the M&R UI never calls: TOS, Trucking, Fleet, Freight, portal and the TOS window / cash screens.
# Kept: /auth, users / roles / branches, master data used by M&R, Revenue container-repair tariff + invoices, credit notes, charges.
PLATFORM_SKIP = re.compile(
    r"^/api/(tos/|driver-logins|portal-logins|api-tokens|subscription/"
    r"|revenue/(trucking|fleet|window|reefer|repair-tariffs|subcon|free-time|cash-bills|payment-providers|reports|imports|price)"
    r"|master/(gate-hours|yard-blocks|yard-rows|movements|seal-ranges|order-types|haulier-charge-terms|vessels|hs-codes|commodities|freight|imports))")


def ref_name(ref):
    return ref.split("/")[-1]


def ts_type(s, refs):
    if not s:
        return "unknown"
    if "$ref" in s:
        n = ref_name(s["$ref"]); refs.add(n); return n
    if s.get("type") == "null":   # {"type": "null"} inside oneOf (a nullable $ref): null, not unknown (G-02-36)
        return "null"
    for k in ("oneOf", "anyOf", "allOf"):
        if k in s:
            parts = list(dict.fromkeys(ts_type(x, refs) for x in s[k]))
            parts = [p for p in parts if p != "null"] + (["null"] if "null" in parts else [])
            return " | ".join(parts)
    t = s.get("type")
    if isinstance(t, list):
        t = [x for x in t if x != "null"]
        nullable = "null" in s.get("type")
        t = "number" if "integer" in t or "number" in t else (t[0] if t else "unknown")
    else:
        nullable = s.get("nullable", False)
    if "enum" in s:
        base = " | ".join(json.dumps(e) for e in s["enum"] if e is not None)
    elif t == "array":
        inner = ts_type(s.get("items"), refs)
        base = f"({inner})[]" if "|" in inner else f"{inner}[]"
    elif t in ("integer", "number"):
        base = "number"
    elif t == "string":
        f = s.get("format")
        base = "string" + (f" /*{f}*/" if f in ("date", "date-time", "uuid", "binary") else "")
    elif t == "boolean":
        base = "boolean"
    elif t == "object" or "properties" in s:
        if "properties" in s:
            base = "{ " + "; ".join(f"{k}: {ts_type(v, refs)}" for k, v in s["properties"].items()) + " }"
        elif "additionalProperties" in s:
            base = f"Record<string, {ts_type(s['additionalProperties'], refs) if isinstance(s['additionalProperties'], dict) else 'unknown'}>"
        else:
            base = "object"
    else:
        base = "unknown"
    return base + (" | null" if nullable and "null" not in base else "")


def body_type(op, refs):
    rb = op.get("requestBody")
    if not rb:
        return None
    for ct, c in rb.get("content", {}).items():
        t = ts_type(c.get("schema"), refs)
        return t if ct == "application/json" else f"{t} ({ct})"


def resp_types(op, refs):
    out = []
    for code, r in op.get("responses", {}).items():
        content = r.get("content") or {}
        if code.startswith("2"):
            if content:
                ct, c = next(iter(content.items()))
                t = ts_type(c.get("schema"), refs)
                out.append(f"{code} {t}" + ("" if ct.endswith("json") else f" ({ct})"))
            else:
                out.append(code)
        elif code not in ("400",):
            out.append(code)
    return ", ".join(out)


def build(src, dst, skip=None):
    d = json.load(open(os.path.join(HERE, src), encoding="utf-8"))
    schemas = d.get("components", {}).get("schemas", {})
    groups, refs = {}, set()
    for path, item in d["paths"].items():
        if skip and skip.match(path):
            continue
        for m, op in item.items():
            if m not in ("get", "post", "put", "patch", "delete"):
                continue
            tag = (op.get("tags") or ["(untagged)"])[0]
            params = [p for p in op.get("parameters", []) if p.get("in") in ("query", "header")]
            names = {p["name"] for p in params}
            paged = PAGED <= names or {"Page", "PageSize"} <= names
            q = [f"{p['name']}{'' if p.get('required') else '?'}" + (" (header)" if p["in"] == "header" else "")
                 for p in params if not (paged and p["name"] in PAGED)]
            line = f"- `{m.upper()} {path}`"
            if op.get("summary"):
                line += f" — {op['summary']}"
            bits = []
            if paged:
                bits.append("paged (page, pageSize, search, includeTotal)")
            if q:
                bits.append("query: " + ", ".join(q))
            b = body_type(op, refs)
            if b:
                bits.append("body: `" + b + "`")
            r = resp_types(op, refs)
            if r:
                bits.append("→ `" + r + "`")
            if bits:
                line += "\n  " + " · ".join(bits)
            groups.setdefault(tag, []).append(line)
    # transitive schema closure
    seen, todo = set(), list(refs)
    while todo:
        n = todo.pop()
        if n in seen or n not in schemas:
            continue
        seen.add(n)
        more = set(); ts_type(schemas[n], more)
        for p in schemas[n].get("properties", {}).values():
            ts_type(p, more)
        todo.extend(more - seen)
    lines = [f"# Digest of `{src}`", "",
             "Generated by `_digest.py` from the OpenAPI export — do not edit by hand. "
             "`?` = optional. Every list route marked *paged* returns `PagedResult<T>` "
             "(items, page, pageSize, totalCount, hasMore).", ""]
    for tag in sorted(groups):
        lines += [f"## {tag}", *groups[tag], ""]
    lines += ["## Schemas", "", "```ts"]
    for n in sorted(seen):
        s = schemas[n]
        if "enum" in s:
            lines.append(f"type {n} = {ts_type(s, set())};")
            continue
        props = s.get("properties", {})
        req = set(s.get("required", []))
        lines.append(f"interface {n} {{")
        for k, v in props.items():
            lines.append(f"  {k}{'' if k in req or not v.get('nullable', False) and 'null' not in json.dumps(v.get('type')) else '?'}: {ts_type(v, set())};")
        lines.append("}")
    lines.append("```")
    open(os.path.join(HERE, dst), "w", encoding="utf-8", newline="\n").write("\n".join(lines) + "\n")
    print(dst, sum(len(v) for v in groups.values()), "operations,", len(seen), "schemas")


if __name__ == "__main__":
    build("repair-api.json", "repair-api.digest.md")
    build("platform-api.json", "platform-api.digest.md", PLATFORM_SKIP)
