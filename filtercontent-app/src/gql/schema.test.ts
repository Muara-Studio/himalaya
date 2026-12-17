// The SDL must build (a stray quote in a description breaks every screen). Run: npm test.
import { test } from "node:test"
import assert from "node:assert/strict"
import { schema } from "./schema.ts"

test("schema builds with the 17 Dec additions", () => {
  const m = schema.getMutationType()!.getFields()
  for (const f of ["checkVideos", "attachVideoFile", "addCreator", "addCreators"]) assert.ok(m[f], f)
  assert.ok(schema.getQueryType()!.getFields().affiliatesByHandles)
  assert.deepEqual(schema.getType("Tier")!.toString() && (schema.getType("Tier") as any).getValues().map((v: any) => v.name), ["NANO", "MICRO", "MID", "MACRO", "MEGA"])
})
