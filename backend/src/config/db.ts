import mysql from "mysql2/promise";

export const databaseName = process.env.DB_NAME ?? "drying_oven_iot";
const dbHost = process.env.DB_HOST ?? "localhost";
const dbPort = Number(process.env.DB_PORT ?? 3306);
const useSsl =
  process.env.DB_SSL === "true" ||
  dbPort === 4000 ||
  dbHost.includes("tidbcloud.com");

export const db = mysql.createPool({
  host: dbHost,
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: databaseName,
  port: dbPort,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
  ...(useSsl
    ? {
        ssl: {
          minVersion: "TLSv1.2",
          rejectUnauthorized: true,
        },
      }
    : {}),
});