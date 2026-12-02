import { setTimeout } from 'node:timers/promises';

const schemas = ['course_schema39', 'course_schema40', 'course_schema41'];

export async function runTransition(client, schema, requestId, expectedEpoch, targetPhase) {
  if (!schemas.includes(schema)) throw new Error('Unknown lesson schema.');
  return runTransaction(client, 'SELECT * FROM ' + schema + '.advance($1, $2, $3)',
    [requestId, expectedEpoch, targetPhase]);
}

export async function runCopyBatch(client, schema) {
  if (!schemas.slice(1).includes(schema)) throw new Error('Unknown copy schema.');
  return runTransaction(client, 'SELECT * FROM ' + schema + '.copy_next_batch()', []);
}

async function runTransaction(client, sql, parameters) {
  for (let attempt = 1; ; attempt++) {
    await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    try {
      await client.query("SET LOCAL statement_timeout = '10s'");
      await client.query("SET LOCAL lock_timeout = '1s'");
      const result = await client.query(sql, parameters);
      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      if (!['40001', '40P01'].includes(error.code) || attempt === 3) throw error;
      await setTimeout(attempt * 100 + Math.floor(Math.random() * 51));
    }
  }
}
