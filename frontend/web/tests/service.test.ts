import { expect, it } from "vitest";
import { AbstractService } from "@/lib/AbstractService";
import { reply, stubApi } from "./helpers";

class NoteService extends AbstractService<{ id: string; title: string }, { title: string }> {
  constructor() {
    super("/notes");
  }
}
const notes = new NoteService();
const api = stubApi();

it("asks for one page, and gives its rows and what the API says about them", async () => {
  api.answer = () => reply(200, { data: [{ id: "1", title: "Tea" }], meta: { total: 21 } });
  expect(await notes.getPage({ limit: 1, skip: 20 })).toEqual({
    items: [{ id: "1", title: "Tea" }],
    meta: { total: 21 },
  });
  expect(api.requests).toMatchObject([{ method: "GET", path: "/notes", query: { limit: 1, skip: 20 } }]);
});

it("creates, changes and deletes", async () => {
  api.answer = ({ body }) => reply(200, { data: body as object });
  expect(await notes.create({ title: "Tea" })).toEqual({ title: "Tea" });
  expect(await notes.update("1", { title: "Coffee" })).toEqual({ title: "Coffee" });
  await notes.delete("1");
  expect(api.requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
    "POST /notes",
    "PATCH /notes/1",
    "DELETE /notes/1",
  ]);
});

it("cannot be led to another address by an id", async () => {
  const id = "../users/1?all=true#";
  await notes.getById(id);
  await notes.update(id, { title: "Tea" });
  await notes.delete(id);
  expect(new Set(api.requests.map(({ path }) => path))).toEqual(
    new Set([`/notes/${encodeURIComponent(id)}`]),
  );
});
