import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

/**
 * Node 22+ built-in `node:sqlite` implementation of the DSH `storage` DomainFacility.
 * Matches `packages/dsh-wxmp/lib/store.js` expectations:
 *   facility.open(spec) -> Promise<Domain>
 *   domain.table(name)  -> { entries(): [key, value][], put(k, v): Promise<void>, delete(k): Promise<void> }
 *   domain.close()      -> Promise<void>
 */
export function createSqliteStorageHub(storageDir) {
  const root = resolve(storageDir)
  mkdirSync(root, { recursive: true })
  const openDomains = new Set()

  function sanitizeName(name) {
    const clean = String(name || 'default').replace(/[^a-zA-Z0-9._-]/g, '_')
    return clean || 'default'
  }

  const domainFacility = {
    async open(spec = {}) {
      const domainName = sanitizeName(spec.name || 'default')
      const dbPath = join(root, `${domainName}.sqlite3`)
      const db = new DatabaseSync(dbPath)
      let stmtEntries
      let stmtGet
      let stmtPut
      let stmtDelete
      let stmtClear
      try {
        // Set busy_timeout BEFORE journal_mode to avoid SQLITE_BUSY on concurrent open.
        db.exec('PRAGMA busy_timeout = 5000;')
        db.exec('PRAGMA journal_mode = WAL;')
        db.exec(`
          CREATE TABLE IF NOT EXISTS kv (
            tbl TEXT NOT NULL,
            k TEXT NOT NULL,
            v TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (tbl, k)
          );
        `)

        stmtEntries = db.prepare('SELECT k, v FROM kv WHERE tbl = ? ORDER BY k ASC')
        stmtGet = db.prepare('SELECT v FROM kv WHERE tbl = ? AND k = ?')
        stmtPut = db.prepare(`
          INSERT INTO kv (tbl, k, v, updated_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(tbl, k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at
        `)
        stmtDelete = db.prepare('DELETE FROM kv WHERE tbl = ? AND k = ?')
        stmtClear = db.prepare('DELETE FROM kv WHERE tbl = ?')
      } catch (err) {
        try { db.close() } catch { /* ignore */ }
        throw err
      }

      let closed = false
      const tables = new Map()

      function getTable(tableName) {
        const tbl = String(tableName || 'default')
        if (tables.has(tbl)) return tables.get(tbl)
        const tableApi = {
          entries() {
            if (closed) return []
            const rows = stmtEntries.all(tbl)
            const out = []
            for (const row of rows) {
              try {
                out.push([row.k, JSON.parse(row.v)])
              } catch {
                /* skip corrupted row */
              }
            }
            return out
          },
          get(key) {
            if (closed) return undefined
            const row = stmtGet.get(tbl, String(key))
            if (!row) return undefined
            try {
              return JSON.parse(row.v)
            } catch {
              return undefined
            }
          },
          async put(key, value) {
            if (closed) return
            const serialized = JSON.stringify(value === undefined ? null : value)
            stmtPut.run(tbl, String(key), serialized ?? 'null', Date.now())
          },
          async delete(key) {
            if (closed) return
            stmtDelete.run(tbl, String(key))
          },
          async clear() {
            if (closed) return
            stmtClear.run(tbl)
          },
        }
        tables.set(tbl, tableApi)
        return tableApi
      }

      const domainObj = {
        name: domainName,
        table: getTable,
        async close() {
          if (closed) return
          closed = true
          openDomains.delete(domainObj)
          try {
            db.close()
          } catch {
            /* ignore */
          }
        },
      }
      openDomains.add(domainObj)
      return domainObj
    },
  }

  return {
    domain: domainFacility,
    open: (spec) => domainFacility.open(spec),
    form(kind) {
      if (kind === 'domain') return domainFacility
      throw new Error(`Unsupported storage form: ${kind}`)
    },
    async closeAll() {
      for (const domain of [...openDomains]) {
        await domain.close()
      }
    },
  }
}
