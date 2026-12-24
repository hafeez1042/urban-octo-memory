import { Op, type WhereOptions } from "sequelize";
import { z } from "zod";
import { BadRequestError } from "../../errors/BadRequestError";

const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);

export const encodeCursor = (row: { created_at: Date; id: string }) =>
  Buffer.from(JSON.stringify([row.created_at.toISOString(), row.id])).toString("base64url");

/** Newest-first keyset condition for the row after the cursor. */
export const cursorWhere = (cursor: string): WhereOptions => {
  let decoded: z.infer<typeof cursorSchema>;
  try {
    decoded = cursorSchema.parse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
  } catch {
    throw new BadRequestError("Invalid cursor");
  }
  const [createdAt, id] = decoded;
  return {
    created_at: { [Op.lte]: new Date(createdAt) },
    [Op.or]: [
      { created_at: { [Op.lt]: new Date(createdAt) } },
      { created_at: new Date(createdAt), id: { [Op.lt]: id } },
    ],
  };
};
