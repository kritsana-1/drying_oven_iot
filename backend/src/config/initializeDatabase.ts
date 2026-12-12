import mysql from "mysql2/promise";
import { databaseName, db } from "./db";

const tableDefinitions = [
  `CREATE TABLE IF NOT EXISTS users (
    user_id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NULL,
    full_name VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'user',
    last_login DATETIME NULL
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS nodes (
    node_id VARCHAR(20) NOT NULL PRIMARY KEY,
    node_name VARCHAR(100) NOT NULL,
    position VARCHAR(100) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'offline',
    last_seen DATETIME NULL
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS drying_batches (
    batch_id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    material_name VARCHAR(100) NOT NULL,
    initial_weight DECIMAL(6,2) NOT NULL,
    target_humidity_min DECIMAL(5,2) NOT NULL,
    target_humidity_max DECIMAL(5,2) NOT NULL,
    target_weight DECIMAL(6,2) NOT NULL,
    start_time DATETIME NOT NULL,
    end_time DATETIME NULL,
    batch_status VARCHAR(20) NOT NULL,
    CONSTRAINT fk_drying_batches_user FOREIGN KEY (user_id)
      REFERENCES users(user_id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS sensor_logs (
    log_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    batch_id INT NOT NULL,
    node_id VARCHAR(20) NOT NULL,
    temp_in DECIMAL(5,2) NULL,
    temp_out DECIMAL(5,2) NULL,
    humidity DECIMAL(5,2) NULL,
    weight DECIMAL(6,2) NULL,
    fan_rpm INT NULL,
    energy_kwh DECIMAL(8,3) NULL,
    recorded_at DATETIME NOT NULL,
    is_synced TINYINT(1) NOT NULL DEFAULT 0,
    CONSTRAINT fk_sensor_logs_batch FOREIGN KEY (batch_id)
      REFERENCES drying_batches(batch_id),
    CONSTRAINT fk_sensor_logs_node FOREIGN KEY (node_id)
      REFERENCES nodes(node_id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS device_commands (
    command_id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    node_id VARCHAR(20) NOT NULL,
    user_id INT NOT NULL,
    system_power TINYINT(1) NOT NULL DEFAULT 0,
    dehumidifier_power TINYINT(1) NOT NULL DEFAULT 0,
    operating_mode VARCHAR(20) NOT NULL DEFAULT 'auto',
    tare_trigger TINYINT(1) NOT NULL DEFAULT 0,
    is_executed TINYINT(1) NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL,
    CONSTRAINT fk_device_commands_node FOREIGN KEY (node_id)
      REFERENCES nodes(node_id),
    CONSTRAINT fk_device_commands_user FOREIGN KEY (user_id)
      REFERENCES users(user_id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS system_alerts (
    alert_id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    node_id VARCHAR(20) NOT NULL,
    alert_type VARCHAR(50) NOT NULL,
    description TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_system_alerts_node FOREIGN KEY (node_id)
      REFERENCES nodes(node_id)
  ) ENGINE=InnoDB`,
];

export async function initializeDatabase(): Promise<void> {
  if (!/^[A-Za-z0-9_]+$/.test(databaseName)) {
    throw new Error("DB_NAME must contain only letters, numbers, and underscores");
  }

  const dbHost = process.env.DB_HOST ?? "localhost";
  const dbPort = Number(process.env.DB_PORT ?? 3306);
  const useSsl =
    process.env.DB_SSL === "true" ||
    dbPort === 4000 ||
    dbHost.includes("tidbcloud.com");

  const server = await mysql.createConnection({
    host: dbHost,
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    port: dbPort,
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
  try {
    await server.query(
      `CREATE DATABASE IF NOT EXISTS \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await server.end();
  }

  for (const definition of tableDefinitions) {
    await db.query(definition);
  }

  await ensureDeviceCommandColumns();

  const [passwordHashColumns] = await db.query<mysql.RowDataPacket[]>(
    "SHOW COLUMNS FROM users LIKE 'password_hash'",
  );
  if (passwordHashColumns.length === 0) {
    await db.query(
      "ALTER TABLE users ADD COLUMN password_hash VARCHAR(255) NULL AFTER email",
    );
  }

  async function ensureDeviceCommandColumns(): Promise<void> {
    const [columns] = await db.query<mysql.RowDataPacket[]>(
      "SHOW COLUMNS FROM device_commands",
    );
    const existingColumns = new Set(columns.map((column) => String(column.Field)));
    if (existingColumns.size === 0) {
      throw new Error("device_commands table was not created");
    }

    const [counts] = await db.query<mysql.RowDataPacket[]>(
      "SELECT COUNT(*) AS row_count FROM device_commands",
    );
    const hasExistingRows = Number(counts[0]?.row_count) > 0;
    const requiredColumns: Record<string, string> = {
      command_id: "INT NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST",
      node_id: `VARCHAR(20) ${hasExistingRows ? "NULL" : "NOT NULL"}`,
      user_id: `INT ${hasExistingRows ? "NULL" : "NOT NULL"}`,
      system_power: "TINYINT(1) NOT NULL DEFAULT 0",
      dehumidifier_power: "TINYINT(1) NOT NULL DEFAULT 0",
      operating_mode: "VARCHAR(20) NOT NULL DEFAULT 'auto'",
      tare_trigger: "TINYINT(1) NOT NULL DEFAULT 0",
      is_executed: "TINYINT(1) NOT NULL DEFAULT 0",
      updated_at: "DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP",
    };

    for (const [column, definition] of Object.entries(requiredColumns)) {
      if (existingColumns.has(column)) continue;
      await db.query(`ALTER TABLE device_commands ADD COLUMN ${column} ${definition}`);
    }
  }

  await db.query(
    `INSERT IGNORE INTO nodes (node_id, node_name, position, status)
     VALUES
       ('NODE-01', 'OVEN-01', 'ชั้นบนด้านซ้าย', 'offline'),
       ('NODE-02', 'OVEN-02', 'ชั้นล่างด้านขวา', 'offline')`,
  );
}