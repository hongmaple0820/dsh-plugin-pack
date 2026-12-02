import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { PACK_DIR, PACK_VERSION } from './paths.js'

const PACK_SKILLS = [
  {
    id: 'aihot',
    packageSlug: 'dsh-aihot',
    titleZh: 'AI 热点资讯雷达',
    titleEn: 'AIHot News & Reset Calendar',
    summary: 'Query AIHot latest/hot AI news, daily/weekly/monthly digests, free token offers and model reset calendars.',
    mcpArgs: ['--plugins=aihot'],
    coreHint: 'aihot_latest, aihot_search, aihot_hot, aihot_story, aihot_resets',
  },
  {
    id: 'remote',
    packageSlug: 'dsh-remote',
    titleZh: '远程运维与 SSH/SFTP/noVNC',
    titleEn: 'Remote SSH, SFTP, Tunnels & Desktop',
    summary: 'Manage remote SSH hosts, run single/cluster commands, browse/edit SFTP files, open tunnels, and launch visual PTY/noVNC panels.',
    mcpArgs: ['--plugins=remote'],
    coreHint: 'remote_hosts, remote_exec, remote_ls, remote_download, remote_upload',
  },
  {
    id: 'wxmp',
    packageSlug: 'dsh-wxmp',
    titleZh: '微信公众号追踪与热点雷达',
    titleEn: 'WeChat MP Tracker & Hot Radar',
    summary: 'Discover trending WeChat MP articles, subscribe via login-free albums, read full Markdown articles, and generate daily briefings.',
    mcpArgs: ['--plugins=wxmp'],
    coreHint: 'wxmp_discover_hot, wxmp_read_article, wxmp_list_subscriptions, wxmp_local_articles, wxmp_daily_briefing',
  },
  {
    id: 'cicd',
    packageSlug: 'dsh-cicd',
    titleZh: '本地优先轻量 CI/CD 流水线',
    titleEn: 'Local-First CI/CD Pipelines',
    summary: 'Plan, run, inspect logs, approve and rollback local/remote CI/CD pipelines with pipe.yml and zero-downtime release strategies.',
    mcpArgs: ['--plugins=cicd'],
    coreHint: 'cicd_projects, cicd_plan, cicd_run, cicd_status, cicd_logs, cicd_releases',
  },
]

function writeFileEnsure(file, content) {
  mkdirSync(resolve(file, '..'), { recursive: true })
  writeFileSync(file, content, 'utf8')
}

function buildSkillMarkdown(item, bridgeCmd) {
  return `---
name: ${item.packageSlug}
description: ${item.summary}
---

# ${item.titleEn} (${item.titleZh})

This skill connects to the shared \`@hongmaple0820/dsh-agent-pack\` local daemon via MCP.

## Core Tools
\`${item.coreHint}\`

## Full Visual Workbench
When the user needs rich visual inspection (multi-tab terminal, noVNC desktop, SFTP chunk upload, WeChat QR login, or real-time CI/CD logs), call \`agent_pack_open_panel\` with \`{ "pluginId": "${item.id}" }\` to get a one-time link to the local Web Workbench.

## Switching Tool Budget
To minimize context usage, this plugin defaults to \`core\` mode. If advanced tools are needed, call \`agent_pack_toggle_plugin\` with \`{ "pluginId": "${item.id}", "toolProfile": "full" }\`.

## MCP Bridge Command
\`\`\`bash
${bridgeCmd}
\`\`\`
`
}

function makeMcpEntry({ bridgeScript, extraArgs = [], homeDir }) {
  const args = [bridgeScript, ...extraArgs]
  const env = {}
  if (homeDir) env.DSH_AGENT_PACK_HOME = homeDir
  return {
    command: 'node',
    args,
    ...(Object.keys(env).length > 0 ? { env } : {}),
  }
}

/**
 * Generates ready-to-use snippets for Antigravity, Claude Code, Codex, and ZCode.
 * Never embeds the raw daemon Bearer token (stdio-bridge reads daemon.lock securely).
 */
export function buildHostSnippets({ origin, homeDir } = {}) {
  const bridgeScript = join(PACK_DIR, 'bin', 'stdio-bridge.mjs')
  const mcpUrl = `${origin || 'http://127.0.0.1:47320'}/mcp`

  const stdioAll = makeMcpEntry({ bridgeScript, extraArgs: ['--profile=core'], homeDir })
  const stdioSingles = Object.fromEntries(
    PACK_SKILLS.map((s) => [s.packageSlug, makeMcpEntry({ bridgeScript, extraArgs: [...s.mcpArgs, '--profile=core'], homeDir })]),
  )

  const codexLines = [
    '[mcp_servers.dsh-agent-pack]',
    'command = "node"',
    `args = [${JSON.stringify(bridgeScript)}, "--profile=core"]`,
  ]
  if (homeDir) {
    codexLines.push(`env = { DSH_AGENT_PACK_HOME = ${JSON.stringify(homeDir)} }`)
  }

  return {
    bridgeScript,
    mcpUrl,
    antigravity: {
      name: 'Antigravity (agy)',
      notes: 'Recommended: stdio-bridge (auto-starts shared daemon and reads daemon.lock token securely). Supports MCP Apps (aux_pane).',
      mcpConfig: {
        mcpServers: {
          'dsh-agent-pack': stdioAll,
        },
      },
      httpConfig: {
        mcpServers: {
          'dsh-agent-pack-http': {
            serverUrl: mcpUrl,
            headers: {
              Authorization: 'Bearer <read-token-from-~/.dsh-agent-pack/daemon.lock>',
            },
          },
        },
      },
      singlePluginConfigs: stdioSingles,
    },
    claudeCode: {
      name: 'Claude Code',
      notes: 'Add via .mcp.json or install individual/all bundles from the generated .claude-plugin/marketplace.json.',
      mcpConfig: {
        mcpServers: {
          'dsh-agent-pack': stdioAll,
        },
      },
      cliCommand: `claude mcp add dsh-agent-pack -- node "${bridgeScript}" --profile=core`,
      singlePluginConfigs: stdioSingles,
    },
    codex: {
      name: 'Codex',
      notes: 'Add to ~/.codex/config.toml (stdio bridge auto-shares the single local daemon).',
      configToml: codexLines.join('\n'),
      mcpConfig: {
        mcpServers: {
          'dsh-agent-pack': stdioAll,
        },
      },
    },
    zcode: {
      name: 'ZCode',
      notes: 'Supports MCP Server + MCP Apps (ui://) side panels directly via the shared local daemon.',
      mcpConfig: {
        mcpServers: {
          'dsh-agent-pack': stdioAll,
        },
      },
      singlePluginConfigs: stdioSingles,
    },
  }
}

/**
 * Exports installable plugin bundles ("4 single plugins + 1 all-in-one pack")
 * for Antigravity, Claude Code, Codex, and ZCode into `outDir`.
 */
export function exportHostBundles({ outDir, origin, homeDir }) {
  const targetRoot = resolve(outDir)
  const bridgeScript = join(PACK_DIR, 'bin', 'stdio-bridge.mjs')
  const exported = []

  const bundles = [
    ...PACK_SKILLS.map((s) => ({
      name: s.packageSlug,
      description: `${s.titleEn} — ${s.summary}`,
      skills: [s],
      mcpArgs: [...s.mcpArgs, '--profile=core'],
    })),
    {
      name: 'dsh-pack-all',
      description: 'All-in-one DSH Agent Pack bundle (AIHot, Remote SSH/noVNC, WeChat MP, CI/CD) sharing a single local daemon and Web Workbench.',
      skills: PACK_SKILLS,
      mcpArgs: ['--profile=core'],
    },
  ]

  // 1. Antigravity (agy)
  const agyRoot = join(targetRoot, 'antigravity')
  for (const b of bundles) {
    const dir = join(agyRoot, b.name)
    writeFileEnsure(
      join(dir, 'plugin.json'),
      JSON.stringify(
        {
          name: b.name,
          version: PACK_VERSION,
          description: b.description,
          author: 'hongmaple',
          mcpConfig: './mcp_config.json',
          skills: b.skills.map((s) => `./skills/${s.packageSlug}/SKILL.md`),
          rules: ['./rules/dsh-agent-pack.md'],
        },
        null,
        2,
      ) + '\n',
    )
    writeFileEnsure(
      join(dir, 'mcp_config.json'),
      JSON.stringify(
        {
          mcpServers: {
            [b.name]: makeMcpEntry({ bridgeScript, extraArgs: b.mcpArgs, homeDir }),
          },
        },
        null,
        2,
      ) + '\n',
    )
    writeFileEnsure(
      join(dir, 'rules', 'dsh-agent-pack.md'),
      '# DSH Agent Pack Rule\n\n- Prefer `core` tools to minimize context tokens; call `agent_pack_toggle_plugin` only when full tools are required.\n- For interactive terminals, noVNC, QR login, or live CI/CD logs, call `agent_pack_open_panel`.\n',
    )
    for (const s of b.skills) {
      writeFileEnsure(
        join(dir, 'skills', s.packageSlug, 'SKILL.md'),
        buildSkillMarkdown(s, `node "${bridgeScript}" ${s.mcpArgs.join(' ')} --profile=core`),
      )
    }
    exported.push({ host: 'antigravity', bundle: b.name, dir })
  }

  // 2. Claude Code (Marketplace with 4 single plugins + 1 all-in-one)
  const claudeRoot = join(targetRoot, 'claude-code')
  writeFileEnsure(
    join(claudeRoot, '.claude-plugin', 'marketplace.json'),
    JSON.stringify(
      {
        name: 'dsh-agent-pack-marketplace',
        owner: { name: 'hongmaple', email: '2496155694@qq.com' },
        description: 'DSH Plugin Pack for Claude Code: 4 single-purpose plugins + 1 all-in-one pack sharing a single local daemon.',
        plugins: bundles.map((b) => ({
          name: b.name,
          source: `./plugins/${b.name}`,
          description: b.description,
          version: PACK_VERSION,
        })),
      },
      null,
      2,
    ) + '\n',
  )
  for (const b of bundles) {
    const dir = join(claudeRoot, 'plugins', b.name)
    writeFileEnsure(
      join(dir, '.claude-plugin', 'plugin.json'),
      JSON.stringify(
        {
          name: b.name,
          version: PACK_VERSION,
          description: b.description,
          author: { name: 'hongmaple' },
          mcpServers: './.mcp.json',
        },
        null,
        2,
      ) + '\n',
    )
    writeFileEnsure(
      join(dir, '.mcp.json'),
      JSON.stringify(
        {
          mcpServers: {
            [b.name]: makeMcpEntry({ bridgeScript, extraArgs: b.mcpArgs, homeDir }),
          },
        },
        null,
        2,
      ) + '\n',
    )
    for (const s of b.skills) {
      writeFileEnsure(
        join(dir, 'skills', s.packageSlug, 'SKILL.md'),
        buildSkillMarkdown(s, `node "${bridgeScript}" ${s.mcpArgs.join(' ')} --profile=core`),
      )
    }
    exported.push({ host: 'claude-code', bundle: b.name, dir })
  }

  // 3. Codex
  const codexRoot = join(targetRoot, 'codex')
  writeFileEnsure(
    join(codexRoot, 'marketplace.json'),
    JSON.stringify(
      {
        name: 'dsh-agent-pack',
        version: '0.1.0',
        plugins: bundles.map((b) => ({
          name: b.name,
          path: `./plugins/${b.name}`,
          description: b.description,
        })),
      },
      null,
      2,
    ) + '\n',
  )
  for (const b of bundles) {
    const dir = join(codexRoot, 'plugins', b.name)
    writeFileEnsure(
      join(dir, 'plugin.json'),
      JSON.stringify(
        {
          name: b.name,
          version: PACK_VERSION,
          description: b.description,
          mcp: './mcp.json',
          skills: b.skills.map((s) => `./skills/${s.packageSlug}/SKILL.md`),
        },
        null,
        2,
      ) + '\n',
    )
    writeFileEnsure(
      join(dir, 'mcp.json'),
      JSON.stringify(
        {
          mcpServers: {
            [b.name]: makeMcpEntry({ bridgeScript, extraArgs: b.mcpArgs, homeDir }),
          },
        },
        null,
        2,
      ) + '\n',
    )
    for (const s of b.skills) {
      writeFileEnsure(
        join(dir, 'skills', s.packageSlug, 'SKILL.md'),
        buildSkillMarkdown(s, `node "${bridgeScript}" ${s.mcpArgs.join(' ')} --profile=core`),
      )
    }
    exported.push({ host: 'codex', bundle: b.name, dir })
  }

  // 4. ZCode
  const zcodeRoot = join(targetRoot, 'zcode')
  writeFileEnsure(
    join(zcodeRoot, 'marketplace.json'),
    JSON.stringify(
      {
        name: 'dsh-agent-pack',
        version: '0.1.0',
        plugins: bundles.map((b) => ({
          name: b.name,
          path: `./plugins/${b.name}`,
          description: b.description,
          uiApps: true,
        })),
      },
      null,
      2,
    ) + '\n',
  )
  for (const b of bundles) {
    const dir = join(zcodeRoot, 'plugins', b.name)
    writeFileEnsure(
      join(dir, 'plugin.json'),
      JSON.stringify(
        {
          name: b.name,
          version: PACK_VERSION,
          description: b.description,
          mcpServers: './mcp.json',
          uiApps: b.skills.map((s) => ({
            id: s.id,
            resourceUri: `ui://dsh-agent-pack/${s.id}`,
            title: s.titleZh,
          })),
        },
        null,
        2,
      ) + '\n',
    )
    writeFileEnsure(
      join(dir, 'mcp.json'),
      JSON.stringify(
        {
          mcpServers: {
            [b.name]: makeMcpEntry({ bridgeScript, extraArgs: b.mcpArgs, homeDir }),
          },
        },
        null,
        2,
      ) + '\n',
    )
    for (const s of b.skills) {
      writeFileEnsure(
        join(dir, 'skills', s.packageSlug, 'SKILL.md'),
        buildSkillMarkdown(s, `node "${bridgeScript}" ${s.mcpArgs.join(' ')} --profile=core`),
      )
    }
    exported.push({ host: 'zcode', bundle: b.name, dir })
  }

  const snippets = buildHostSnippets({ origin, homeDir })
  writeFileEnsure(
    join(targetRoot, 'README.md'),
    [
      '# Exported Multi-Agent Plugin Bundles (`@hongmaple0820/dsh-agent-pack`)',
      '',
      'All 5 bundles (`dsh-aihot`, `dsh-remote`, `dsh-wxmp`, `dsh-cicd`, `dsh-pack-all`) share the same single local daemon via `stdio-bridge.mjs`.',
      '',
      '## Quick Commands',
      '- Start & open authenticated Workbench: `npm run agent-pack:start` (or `node packages/dsh-agent-pack/bin/daemon.mjs open`)',
      `- Streamable HTTP MCP: \`${snippets.mcpUrl}\` (Bearer token stored in \`~/.dsh-agent-pack/daemon.lock\`)`,
      `- Claude Code CLI: \`${snippets.claudeCode.cliCommand}\``,
      '',
      '## Directories',
      '- `antigravity/` — Antigravity (`agy`) plugin manifests + skills + rules',
      '- `claude-code/` — Claude Code `.claude-plugin/marketplace.json` + 5 plugin packages',
      '- `codex/` — Codex plugin marketplace + 5 plugin packages',
      '- `zcode/` — ZCode UI Plugin marketplace + 5 plugin packages',
      '',
    ].join('\n'),
  )

  return { outDir: targetRoot, count: exported.length, exported }
}
