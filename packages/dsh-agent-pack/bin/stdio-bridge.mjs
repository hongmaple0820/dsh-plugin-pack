#!/usr/bin/env node
/**
 * Transparent stdio MCP bridge CLI for @hongmaple0820/dsh-agent-pack.
 *
 * Flags:
 *   --plugins=aihot,remote     Limit exposed MCP tools/resources to specific plugin IDs
 *   --profile=core|full|workbench-only
 *   --home=<dir>               Override daemon home directory
 */

import { runStdioBridge } from '../lib/stdio-bridge.js'

function parseFlags(argv) {
  const flags = {}
  for (const token of argv) {
    if (!token.startsWith('--')) continue
    const idx = token.indexOf('=')
    if (idx > 0) flags[token.slice(2, idx)] = token.slice(idx + 1)
    else flags[token.slice(2)] = true
  }
  return flags
}

const flags = parseFlags(process.argv.slice(2))
runStdioBridge({
  homeDir: typeof flags.home === 'string' ? flags.home : undefined,
  plugins: typeof flags.plugins === 'string' ? flags.plugins : undefined,
  profile: typeof flags.profile === 'string' ? flags.profile : undefined,
  bootstrap: Boolean(flags.bootstrap),
}).catch((err) => {
  console.error('[dsh-agent-pack-mcp] fatal:', err?.message || err)
  process.exitCode = 1
})
