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
 * Builds strict TLS options when MYSQL_SSL=true or MYSQL_CA_CERT is provided.
 */
export function buildMysqlSslOptions(
  mysqlCfg: AppConfig['mysql']
): mysql.SslOptions | undefined {
  if (!mysqlCfg.ssl && !mysqlCfg.caCert) {
    return undefined;
  }
  return {
    rejectUnauthorized: true,
    ...(mysqlCfg.caCert ? { ca: mysqlCfg.caCert } : {}),
  };
}

/**
 * Creates a MySQL2 connection pool configured for UTC timestamps, string dates,
 * and strictly parameterized prepared statements via `.execute()`.
 */
export function createMysqlPool(mysqlCfg: AppConfig['mysql']): DatabaseExecutor {
  const ssl = buildMysqlSslOptions(mysqlCfg);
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
    ...(ssl ? { ssl } : {}),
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
