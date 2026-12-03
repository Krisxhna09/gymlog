import mysql from 'mysql2/promise';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { AppConfig } from '../config.ts';

export type SqlParam = string | number | boolean | Date | null;

export interface DatabaseConnection {
  execute<T extends RowDataPacket[] | ResultSetHeader>(
    sql: string,
    params?: SqlParam[]
  ): Promise<[T, unknown]>;
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  release(): void;
}

export interface DatabaseExecutor {
  execute<T extends RowDataPacket[] | ResultSetHeader>(
    sql: string,
    params?: SqlParam[]
  ): Promise<[T, unknown]>;
  getConnection(): Promise<DatabaseConnection>;
  end(): Promise<void>;
}

/**
 * Creates a MySQL2 connection pool configured for UTC timestamps, string dates,
 * and strictly parameterized prepared statements via `.execute()`.
 */
export function createMysqlPool(mysqlCfg: AppConfig['mysql']): DatabaseExecutor {
  const pool = mysql.createPool({
    host: mysqlCfg.host,
    port: mysqlCfg.port,
    user: mysqlCfg.user,
    password: mysqlCfg.password,
    database: mysqlCfg.database,
    connectionLimit: mysqlCfg.connectionLimit,
    waitForConnections: true,
    queueLimit: 0,
    timezone: 'Z',
    dateStrings: ['DATE'],
    multipleStatements: false,
    ...(mysqlCfg.ssl ? { ssl: { rejectUnauthorized: true } } : {}),
  });

  return {
    execute<T extends RowDataPacket[] | ResultSetHeader>(
      sql: string,
      params: SqlParam[] = []
    ): Promise<[T, unknown]> {
      return pool.execute<T>(sql, params);
    },
    async getConnection(): Promise<DatabaseConnection> {
      const conn = await pool.getConnection();
      return {
        execute<T extends RowDataPacket[] | ResultSetHeader>(
          sql: string,
          params: SqlParam[] = []
        ): Promise<[T, unknown]> {
          return conn.execute<T>(sql, params);
        },
        beginTransaction: () => conn.beginTransaction(),
        commit: () => conn.commit(),
        rollback: () => conn.rollback(),
        release: () => conn.release(),
      };
    },
    end: () => pool.end(),
  };
}
