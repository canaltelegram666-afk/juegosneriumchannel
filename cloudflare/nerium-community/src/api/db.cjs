'use strict';

const { neon } = require('@neondatabase/serverless');
let sqlClient;
function db() {
  if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL para conectar con Neon.');
  if (!sqlClient) sqlClient = neon(process.env.DATABASE_URL);
  return sqlClient;
}

const TABLE_FUNCTIONS = new Set(['tg_search_group_messages', 'tg_list_ready_channel_media_albums']);
const RPC_FUNCTIONS = new Set([
  'tg_search_group_messages',
  'tg_list_ready_channel_media_albums',
  'tg_claim_channel_media_album',
  'tg_create_weblogin',
  'tg_finish_channel_media_album',
  'tg_gamsgo_claim_request',
  'tg_store_channel_media_album_item'
]);
const TABLES = new Set([
  'tg_group_messages', 'gamsgo_auth',
  'nerium_admin_audit', 'nerium_link_whitelist',
  'nerium_admin_pending_actions', 'nerium_admin_settings',
  'nerium_member_verifications'
]);

function ident(value) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(String(value))) throw new Error('Identificador SQL no permitido.');
  return '"' + value + '"';
}

async function dbRpc(fn, params = {}) {
  if (!RPC_FUNCTIONS.has(fn)) throw new Error('RPC no permitida en NERIUM Community: ' + fn);
  const entries = Object.entries(params);
  const values = entries.map(([, value]) => value);
  const placeholders = values.map((_, i) => '$' + (i + 1)).join(',');
  const name = ident(fn);
  if (TABLE_FUNCTIONS.has(fn)) {
    return db().query('SELECT * FROM community.' + name + '(' + placeholders + ')', values);
  }
  const rows = await db().query('SELECT community.' + name + '(' + placeholders + ') AS result', values);
  return rows[0]?.result ?? null;
}

async function dbRest(path, options = {}) {
  const [tableName, queryString = ''] = String(path).split('?');
  if (!TABLES.has(tableName)) throw new Error('Tabla no permitida en Neon: ' + tableName);
  const table = 'community.' + ident(tableName);
  const params = new URLSearchParams(queryString);
  const values = [];
  const bind = value => { values.push(value); return '$' + values.length; };
  const where = [];
  for (const [key, raw] of params.entries()) {
    if (['select', 'order', 'limit', 'on_conflict'].includes(key)) continue;
    const col = ident(key);
    if (raw.startsWith('eq.')) where.push(col + ' = ' + bind(raw.slice(3)));
    else if (raw.startsWith('gt.')) where.push(col + ' > ' + bind(raw.slice(3)));
    else if (raw.startsWith('gte.')) where.push(col + ' >= ' + bind(raw.slice(4)));
    else if (raw.startsWith('lte.')) where.push(col + ' <= ' + bind(raw.slice(4)));
    else throw new Error('Filtro no compatible con Neon: ' + key);
  }
  const whereSql = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const method = String(options.method || 'GET').toUpperCase();
  const prefer = String(options.headers?.Prefer || '');
  const returning = /return=representation/i.test(prefer) ? ' RETURNING *' : '';
  const body = options.body ? (typeof options.body === 'string' ? JSON.parse(options.body) : options.body) : null;

  if (method === 'GET') {
    const selection = params.get('select') || '*';
    const columns = selection === '*' ? '*' : selection.split(',').map(x => ident(x.trim())).join(',');
    const order = params.get('order');
    const orderSql = order ? ' ORDER BY ' + order.split(',').map(part => {
      const [column, direction] = part.split('.');
      return ident(column) + (direction?.toLowerCase() === 'desc' ? ' DESC' : ' ASC');
    }).join(',') : '';
    const limit = params.get('limit');
    const limitSql = limit ? ' LIMIT ' + Math.max(0, Math.min(5000, Number(limit) || 0)) : '';
    return db().query('SELECT ' + columns + ' FROM ' + table + whereSql + orderSql + limitSql, values);
  }

  if (method === 'POST') {
    const records = Array.isArray(body) ? body : [body];
    if (!records.length || !records[0]) return [];
    const columns = [...new Set(records.flatMap(row => Object.keys(row)))];
    const colSql = columns.map(ident).join(',');
    const valueSql = records.map(row => '(' + columns.map(column => bind(row[column] === undefined ? null : row[column])).join(',') + ')').join(',');
    const conflict = params.get('on_conflict');
    let conflictSql = '';
    if (conflict) {
      const keys = conflict.split(',').map(ident);
      const updates = columns.filter(column => !conflict.split(',').includes(column));
      if (/resolution=ignore-duplicates/i.test(prefer)) conflictSql = ' ON CONFLICT (' + keys.join(',') + ') DO NOTHING';
      else conflictSql = updates.length
        ? ' ON CONFLICT (' + keys.join(',') + ') DO UPDATE SET ' + updates.map(column => ident(column) + '=EXCLUDED.' + ident(column)).join(',')
        : ' ON CONFLICT (' + keys.join(',') + ') DO NOTHING';
    }
    return db().query('INSERT INTO ' + table + ' (' + colSql + ') VALUES ' + valueSql + conflictSql + returning, values);
  }

  if (method === 'PATCH') {
    if (!body || Array.isArray(body) || typeof body !== 'object') {
      throw new Error('El cuerpo PATCH debe ser un objeto.');
    }
    const entries = Object.entries(body);
    if (!entries.length) return [];
    const setSql = entries.map(([column, value]) => ident(column) + ' = ' + bind(value)).join(', ');
    return db().query('UPDATE ' + table + ' SET ' + setSql + whereSql + returning, values);
  }

  if (method === 'DELETE') {
    return db().query('DELETE FROM ' + table + whereSql + returning, values);
  }
  throw new Error('Método no compatible con Neon: ' + method);
}

async function dbGet(path) {
  return dbRest(path, { method: 'GET' });
}

module.exports = { dbRpc, dbRest, dbGet };
