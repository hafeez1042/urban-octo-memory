import { describe, expect, it } from "vitest";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { sequelize } from "../../src/config/database";
import { signInAs } from "../helpers/client";

const admin = signInAs("root", UserRoleEnum.ADMIN);

describe("audit log", () => {
  it.each([UserRoleEnum.MEMBER, UserRoleEnum.VIEWER, "unknown"])("is closed to a %s", async (role) => {
    const response = await signInAs(`someone-${role}`, role).get("/audit-logs");
    expect(response.status).toBe(403);
    expect(response.body.data).toBeUndefined();
  });

  it("cannot be changed, even by an administrator or in SQL", async () => {
    await admin.get("/me");
    expect((await admin.delete("/audit-logs/1")).status).toBe(404);
    expect((await admin.post("/audit-logs").send({ event: "forged" })).status).toBe(404);
    for (const sql of [
      "UPDATE audit_logs SET event = 'x'",
      "DELETE FROM audit_logs",
      "TRUNCATE audit_logs",
    ]) {
      await expect(sequelize.query(sql)).rejects.toThrow("append-only");
    }
    expect((await admin.get("/audit-logs")).body.data).toHaveLength(1);
  });
});
