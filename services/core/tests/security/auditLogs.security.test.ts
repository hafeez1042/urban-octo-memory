import { describe, expect, it } from "vitest";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { sequelize } from "../../src/config/database";
import { signInAs } from "../helpers/client";

const alice = signInAs("alice");
const admin = signInAs("root", UserRoleEnum.ADMIN);

describe("audit log", () => {
  it("records who changed what, without the values", async () => {
    const { id } = (await alice.post("/example-tasks").send({ title: "Private" })).body.data;
    await alice.patch(`/example-tasks/${id}`).send({ title: "Private 2" });
    await alice.delete(`/example-tasks/${id}`);

    const response = await admin.list("/audit-logs", { filter: { entity_id: { eq: id } } });
    expect(response.body.data).toMatchObject([
      { event: "example_task.deleted", actor_name: "alice" },
      { event: "example_task.updated", changed: ["title"] },
      { event: "example_task.created" },
    ]);
    expect(JSON.stringify(response.body)).not.toContain("Private");
  });

  it("is closed to everyone but administrators", async () => {
    const response = await alice.get("/audit-logs");
    expect(response.status).toBe(403);
    expect(response.body.data).toBeUndefined();
  });

  it("cannot be changed, even by an administrator or in SQL", async () => {
    await alice.get("/me");
    expect((await admin.delete("/audit-logs/1")).status).toBe(404);
    for (const sql of ["UPDATE audit_logs SET event = 'x'", "DELETE FROM audit_logs", "TRUNCATE audit_logs"]) {
      await expect(sequelize.query(sql)).rejects.toThrow("append-only");
    }
  });
});
