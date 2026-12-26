import { sequelize } from "../../src/config/database";

type ILogging = false | ((sql: string) => void);

/** The SQL that runs during `work`. Give it a list to look at what has run so far. */
export const recordStatements = async (work: () => PromiseLike<unknown>, statements: string[] = []) => {
  const { options } = sequelize as unknown as { options: { logging: ILogging } };
  options.logging = (sql) => void statements.push(sql);
  try {
    await work();
  } finally {
    options.logging = false;
  }
  return statements;
};
