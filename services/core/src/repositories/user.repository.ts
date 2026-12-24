import { Op, type WhereOptions } from "sequelize";
import { BaseRepository } from "@repo/backend/lib/repositories/BaseRepository.sequelize";
import type { IUser } from "@repo/types/lib/schema/user";
import { User } from "../models/user.model";

export class UserRepository extends BaseRepository<IUser> {
  constructor() {
    super(User);
  }

  protected getSearchQuery(text: string): WhereOptions {
    return { [Op.or]: [{ name: { [Op.iLike]: `%${text}%` } }, { email: { [Op.iLike]: `%${text}%` } }] };
  }

  /** Read during sign-in, before an actor exists. No route exposes users. */
  protected getScope(): undefined {
    return undefined;
  }

  /** Includes soft-deleted users, so a removed account cannot be provisioned again. */
  findByExternalId = (externalId: string) =>
    this.findOne({ filter: { external_id: { eq: externalId } }, deleted: true });
}

export const userRepository = new UserRepository();
