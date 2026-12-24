require("dotenv").config({ quiet: true });

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required for Sequelize CLI commands.");
}

// Same meaning as in `env.ts`: with DATABASE_SSL the server certificate must be valid.
const isSsl = /^(true|1|yes|on|y|enabled)$/i.test(process.env.DATABASE_SSL ?? "");
const dialectOptions = isSsl ? { ssl: { rejectUnauthorized: true } } : {};
const connection = { use_env_variable: "DATABASE_URL", dialect: "postgres", dialectOptions };

module.exports = { development: connection, test: connection, production: connection };
