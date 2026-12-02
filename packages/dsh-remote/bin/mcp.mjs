#!/usr/bin/env node
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const dir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const mod = await import('@hongmaple0820/dsh-agent-pack/standalone').catch(() =>
  import(pathToFileURL(resolve(dir, '..', 'dsh-agent-pack', 'lib', 'standalone.js')).href),
)
await mod.runStandalonePluginCli({ id: 'remote', dir })
