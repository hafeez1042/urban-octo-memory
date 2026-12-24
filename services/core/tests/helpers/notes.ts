import { Router } from "express";
import { DataTypes, Model, Op, type WhereOptions } from "sequelize";
import { afterAll, beforeAll } from "vitest";
import { z } from "zod";
import { requestContext } from "@repo/backend/lib/context/requestContext";
import { BaseController } from "@repo/backend/lib/controller/BaseController";
import { authorizationMiddleware } from "@repo/backend/lib/middleware/authorization.middleware";
import { parseQueryMiddleware } from "@repo/backend/lib/middleware/parseQuery.middleware";
import { validate } from "@repo/backend/lib/middleware/validate.middleware";
import { BaseRepository } from "@repo/backend/lib/repositories/BaseRepository.sequelize";
import { BaseServices } from "@repo/backend/lib/services/BaseServices";
import { idParamSchema } from "@repo/types/lib/contracts/common";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import type { IBaseAttributes, ISoftDeleteAttributes } from "@repo/types/lib/types.sql";
import { sequelize } from "../../src/config/database";
import { baseAttributes } from "../../src/models/baseAttributes";
import { routes } from "../../src/routes";

/**
 * An entity that only the tests know, with one column of each kind. What every entity shares is tested
 * with it, so those tests stay when a project deletes `ExampleTask` or changes its own entities.
 */
export interface INote extends IBaseAttributes, ISoftDeleteAttributes {
  title: string;
  pages: number | null;
  price: string | null;
  is_public: boolean;
  due_on: string | null;
  tags: string[];
  parent_id: string | null;
  parent?: INote | null;
}

export class Note extends Model<INote, Partial<INote>> {}

Note.init(
  {
    ...baseAttributes(),
    title: { type: DataTypes.STRING(200), allowNull: false },
    pages: { type: DataTypes.INTEGER },
    price: { type: DataTypes.DECIMAL(10, 2) },
    is_public: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    due_on: { type: DataTypes.DATEONLY },
    tags: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    parent_id: { type: DataTypes.UUID },
    shout: {
      type: DataTypes.VIRTUAL,
      get: function (this: Note) {
        return `${String(this.getDataValue("title"))}!`;
      },
    },
  } as Parameters<typeof Note.init>[0],
  { sequelize, modelName: "TestNote", tableName: "test_notes" },
);
Note.belongsTo(Note, { as: "parent", foreignKey: "parent_id" });

class NoteRepository extends BaseRepository<INote> {
  constructor() {
    super(Note);
  }

  protected getSearchQuery(text: string): WhereOptions {
    return { title: { [Op.iLike]: `%${text}%` } };
  }

  protected getScope(): WhereOptions | undefined {
    if (requestContext.actor()?.role === UserRoleEnum.ADMIN) return undefined;
    return { created_by: requestContext.actorId() };
  }

  protected override getRelated() {
    return { parent: this };
  }
}

class NoteFeedRepository extends NoteRepository {
  protected override readonly pagination = "cursor";
}

class NoteService extends BaseServices<INote> {
  constructor(repository: BaseRepository<INote>) {
    super(repository, { eventPrefix: "test_note" });
  }
}
export const noteRepository = new NoteRepository();
export const noteService = new NoteService(noteRepository);

class NoteController extends BaseController<INote> {
  constructor(service: NoteService) {
    super(service);
  }
}

const fields = {
  title: z.string().trim().min(1, "Enter a title").max(200),
  pages: z.number().int().nullable(),
  price: z.number().nullable(),
  is_public: z.boolean(),
  due_on: z.iso.date().nullable(),
  tags: z.array(z.string()),
  parent_id: z.uuid().nullable(),
};
const createSchema = z
  .object({ ...fields })
  .partial()
  .required({ title: true })
  .strict();
const updateSchema = z.object(fields).partial().strict();

const buildRoutes = (service: NoteService) => {
  const controller = new NoteController(service);
  const isSignedIn = authorizationMiddleware(() => true);
  const withId = validate({ params: idParamSchema });
  return Router()
    .get("/", isSignedIn, parseQueryMiddleware, controller.getAll)
    .get("/:id", isSignedIn, withId, controller.getById)
    .post("/", isSignedIn, validate({ body: createSchema }), controller.create)
    .patch("/:id", isSignedIn, validate({ params: idParamSchema, body: updateSchema }), controller.update)
    .delete("/:id", isSignedIn, withId, controller.delete);
};
const dropTable = () => sequelize.query("DROP TABLE IF EXISTS test_notes");
const userColumn = "uuid REFERENCES users ON DELETE SET NULL";

/** Adds `/test-notes` (offset pages) and `/test-note-feed` (cursor pages) to the API of this test file. */
export const useNotes = () => {
  routes.use("/test-notes", buildRoutes(noteService));
  routes.use("/test-note-feed", buildRoutes(new NoteService(new NoteFeedRepository())));

  beforeAll(async () => {
    await dropTable();
    await sequelize.query(`CREATE TABLE test_notes (
      id uuid PRIMARY KEY,
      created_at timestamptz(3) NOT NULL, updated_at timestamptz(3) NOT NULL, deleted_at timestamptz(3),
      created_by ${userColumn}, updated_by ${userColumn}, deleted_by ${userColumn},
      title varchar(200) NOT NULL, pages integer, price numeric(10, 2), is_public boolean NOT NULL,
      due_on date, tags jsonb NOT NULL, parent_id uuid REFERENCES test_notes)`);
  });
  afterAll(async () => void (await dropTable()));
};
