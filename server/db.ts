import pg from 'pg';
import type {Pool, PoolClient} from 'pg';

export function connect(connectionString: string) {
  const pool = new pg.Pool({connectionString, max: 5, connectionTimeoutMillis: 5_000, statement_timeout: 10_000});
  pool.on('error', () => console.error('Conexão ociosa com o PostgreSQL interrompida.'));
  return pool;
}

export async function transaction<T>(pool: Pool, work: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  let releaseError: Error | undefined;
  try {
    await db.query('begin');
    const result = await work(db);
    await db.query('commit');
    return result;
  } catch (error) {
    try { await db.query('rollback'); }
    catch { releaseError = new Error('Falha ao reverter a transação'); }
    throw error;
  } finally {
    db.release(releaseError);
  }
}
