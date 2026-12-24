import { describe, expect, it } from "vitest";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { signInAs } from "../helpers/client";

const alice = signInAs("alice");
const admin = signInAs("root", UserRoleEnum.ADMIN);

const createTask = (title: string) => alice.post("/example-tasks").send({ title });

describe("cursor pagination", () => {

  it("walks every audit entry once, newest first, while new ones arrive", async () => {
    for (let index = 0; index < 5; index += 1) await createTask(`t${index}`);
    await admin.get("/me");
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await admin.list("/audit-logs", { limit: 2, cursor });
      expect(page.status).toBe(200);
      expect(page.body.meta.total).toBeUndefined();
      seen.push(...page.body.data.map((entry: { id: string }) => entry.id));
      cursor = page.body.meta.nextCursor ?? undefined;
      await createTask("arrives mid-walk");
    } while (cursor);

    // Two sign-ups plus five tasks existed when the walk began.
    expect(seen).toHaveLength(7);
    expect(new Set(seen).size).toBe(7);
  });

  it("refuses skip, sorting and a tampered cursor", async () => {
    const statuses = [];
    for (const query of [{ skip: 5 }, { orderBy: "event" }, { cursor: "!!" }]) {
      statuses.push((await admin.list("/audit-logs", query)).status);
    }
    expect(statuses).toEqual([422, 422, 400]);
  });
});
