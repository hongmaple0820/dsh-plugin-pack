import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { PACK_DIR, PACK_VERSION, WORKSPACE_PACKAGES_DIR } from './paths.js'
import { buildPluginDocFiles } from './plugin-docs.js'
import { buildCatalogFiles } from './catalog-marketplace.js'
import {
  writeMagpiePlatformBundle,
  writeOpenCodePlatformBundle,
  writeOrcaPlatformBundle,
} from './platform-bridges.js'

const REPO_URL = 'https://github.com/hongmaple0820/dsh-plugin-pack'
const HOMEPAGE_URL = 'https://hongmaple0820.github.io/dsh-plugin-pack/'
const AUTHOR = Object.freeze({
  name: 'hongmaple',
  email: '2496155694@qq.com',
  url: 'https://scale-os.hongmaple.top/',
})

const PACK_SKILLS = [
  {
    id: 'aihot',
    packageSlug: 'dsh-aihot',
    npmPackage: '@hongmaple0820/dsh-aihot',
    fallbackVersion: '2.4.2',
    displayName: 'AIHot News Radar',
    titleZh: 'AI 热点资讯雷达',
    titleEn: 'AIHot News & Reset Calendar',
    shortDescription: 'AI news, digests & model resets',
    summary: 'Query AIHot latest/hot AI news, daily/weekly/monthly digests, free token offers and model reset calendars.',
    category: 'productivity',
    codexCategory: 'Productivity',
    agyCategory: 'Productivity',
    keywords: ['ai-news', 'aihot', 'digest', 'reset-calendar', 'mcp'],
    defaultPrompt: 'Show today\'s top AI news and model reset schedule.',
    mcpArgs: ['--plugins=aihot'],
    coreHint: 'aihot_latest, aihot_search, aihot_hot, aihot_story, aihot_resets',
  },
  {
    id: 'remote',
    packageSlug: 'dsh-remote',
    npmPackage: '@hongmaple0820/dsh-remote',
    fallbackVersion: '2.11.2',
    displayName: 'Remote SSH, SFTP & noVNC',
    titleZh: '远程运维与 SSH/SFTP/noVNC',
    titleEn: 'Remote SSH, SFTP, Tunnels & Desktop',
    shortDescription: 'SSH, SFTP, PTY & noVNC ops',
    summary: 'Manage remote SSH hosts, run single/cluster commands, browse/edit SFTP files, open tunnels, and launch visual PTY/noVNC panels.',
    category: 'developer-tools',
    codexCategory: 'Developer Tools',
    agyCategory: 'Developer Tools',
    keywords: ['ssh', 'sftp', 'novnc', 'remote-ops', 'terminal', 'mcp'],
    defaultPrompt: 'List my configured SSH hosts and check server health.',
    mcpArgs: ['--plugins=remote'],
    coreHint: 'remote_hosts, remote_host_save, remote_host_test, remote_import_ssh_config, remote_exec, remote_ls, remote_download, remote_upload',
  },
  {
    id: 'wxmp',
    packageSlug: 'dsh-wxmp',
    npmPackage: '@hongmaple0820/dsh-wxmp',
    fallbackVersion: '1.2.2',
    displayName: 'WeChat MP Radar',
    titleZh: '微信公众号追踪与热点雷达',
    titleEn: 'WeChat MP Tracker & Hot Radar',
    shortDescription: 'WeChat MP radar & briefings',
    summary: 'Discover trending WeChat MP articles, subscribe via login-free albums, read full Markdown articles, and generate daily briefings.',
    category: 'productivity',
    codexCategory: 'Productivity',
    agyCategory: 'Productivity',
    keywords: ['wechat', 'wxmp', 'rss', 'news-radar', 'briefing', 'mcp'],
    defaultPrompt: 'Fetch trending WeChat MP articles and summarize my daily briefing.',
    mcpArgs: ['--plugins=wxmp'],
    coreHint: 'wxmp_discover_hot, wxmp_read_article, wxmp_list_subscriptions, wxmp_local_articles, wxmp_daily_briefing',
  },
  {
    id: 'cicd',
    packageSlug: 'dsh-cicd',
    npmPackage: '@hongmaple0820/dsh-cicd',
    fallbackVersion: '3.2.2',
    displayName: 'Local-First CI/CD',
    titleZh: '本地优先轻量 CI/CD 流水线',
    titleEn: 'Local-First CI/CD Pipelines',
    shortDescription: 'Local-first CI/CD pipelines',
    summary: 'Plan, run, inspect logs, approve and rollback local/remote CI/CD pipelines with pipe.yml and zero-downtime release strategies.',
    category: 'developer-tools',
    codexCategory: 'Developer Tools',
    agyCategory: 'Software Delivery',
    keywords: ['cicd', 'pipeline', 'deploy', 'devops', 'rollback', 'mcp'],
    defaultPrompt: 'List my CI/CD projects and inspect the latest pipeline runs.',
    mcpArgs: ['--plugins=cicd'],
    coreHint: 'cicd_projects, cicd_plan, cicd_run, cicd_status, cicd_logs, cicd_releases',
  },
]

function writeFileEnsure(file, content) {
  mkdirSync(resolve(file, '..'), { recursive: true })
  writeFileSync(file, content, 'utf8')
}

function readPackageVersion(slug, fallbackVersion) {
  try {
    const pkgPath = join(WORKSPACE_PACKAGES_DIR, slug, 'package.json')
    if (existsSync(pkgPath)) {
      const parsed = JSON.parse(readFileSync(pkgPath, 'utf8'))
      if (typeof parsed?.version === 'string' && parsed.version.trim()) {
        return parsed.version.trim()
      }
    }
  } catch {
    /* fall through */
  }
  return fallbackVersion || PACK_VERSION
}

export function resolveBundles() {
  return [
    ...PACK_SKILLS.map((s) => ({
      name: s.packageSlug,
      displayName: s.displayName,
      shortDescription: s.shortDescription,
      version: readPackageVersion(s.packageSlug, s.fallbackVersion),
      description: `${s.titleEn} — ${s.summary} Free & open source — if it helps, a Star on GitHub keeps updates coming.`,
      npmPackage: s.npmPackage,
      isAll: false,
      category: s.category,
      codexCategory: s.codexCategory,
      agyCategory: s.agyCategory,
      keywords: s.keywords,
      defaultPrompt: s.defaultPrompt,
      skills: [s],
      mcpArgs: [...s.mcpArgs, '--profile=core'],
    })),
    {
      name: 'dsh-pack-all',
      displayName: 'DSH Agent Pack (All-in-One)',
      shortDescription: 'AIHot, Remote, WeChat MP & CI/CD',
      version: PACK_VERSION,
      description: 'All-in-one DSH Agent Pack bundle (AIHot, Remote SSH/noVNC, WeChat MP, CI/CD) sharing a single local daemon and Web Workbench. Free & open source — if it helps, a Star on GitHub keeps updates coming.',
      npmPackage: '@hongmaple0820/dsh-agent-pack',
      isAll: true,
      category: 'developer-tools',
      codexCategory: 'Developer Tools',
      agyCategory: 'Developer Tools',
      keywords: ['dsh-agent-pack', 'mcp', 'mcp-apps', 'aihot', 'remote', 'wxmp', 'cicd'],
      defaultPrompt: 'Check DSH Agent Pack status and list available plugins.',
      skills: PACK_SKILLS,
      mcpArgs: ['--profile=core'],
    },
  ]
}

function makeMcpEntry({ bundle, mode = 'portable', bridgeScript, homeDir }) {
  const env = {}
  if (mode === 'local' && homeDir) {
    env.DSH_AGENT_PACK_HOME = homeDir
  }
  if (mode === 'local') {
    return {
      command: 'node',
      args: [bridgeScript, ...bundle.mcpArgs],
      ...(Object.keys(env).length > 0 ? { env } : {}),
    }
  }
  // Portable npx entry works identically across Windows, macOS, and Linux without machine-specific paths.
  if (bundle.isAll) {
    return {
      command: 'npx',
      args: ['-y', '-p', '@hongmaple0820/dsh-agent-pack', 'dsh-agent-pack-mcp', '--profile=core', '--bootstrap'],
    }
  }
  return {
    command: 'npx',
    args: ['-y', bundle.npmPackage, '--profile=core'],
  }
}

function formatBridgeCmd(entry) {
  return [entry.command, ...entry.args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a))].join(' ')
}

function buildSkillMarkdown(item, mcpCmd) {
  return `---
name: ${item.packageSlug}
description: ${item.summary}
---

# ${item.titleEn} (${item.titleZh})

This skill connects to the shared \`@hongmaple0820/dsh-agent-pack\` local daemon via MCP (single daemon shared across Antigravity, Claude Code, Codex, and ZCode).

## Core Tools
\`${item.coreHint}\`

## Interactive Visual Panels
- **In-Host Side Panel (MCP Apps \`ui://dsh-agent-pack/${item.id}\`)**: Supported natively in Antigravity (\`aux_pane\`), ZCode UI Plugins, and Codex Desktop.
- **Full Visual Workbench**: When the user needs heavy interactive features (multi-tab PTY terminal, noVNC remote desktop, SFTP chunk upload, WeChat QR login, or live WebSocket CI/CD logs), call \`agent_pack_open_panel\` with \`{ "pluginId": "${item.id}" }\` to get a one-time authenticated browser link.

## Switching Tool Budget
To minimize context token usage, this plugin defaults to \`core\` mode. If advanced tools are needed, call \`agent_pack_toggle_plugin\` with \`{ "pluginId": "${item.id}", "toolProfile": "full" }\`.

## Standalone CLI / MCP Command
\`\`\`bash
${mcpCmd}
\`\`\`
`
}

function buildRuleMarkdown() {
  return `# DSH Agent Pack Rule

- Prefer \`core\` tools to minimize context tokens; call \`agent_pack_toggle_plugin\` only when full tools are required.
- All \`@hongmaple0820/dsh-*\` plugins automatically share a single local daemon (\`127.0.0.1:47320\`) so SQLite state, SSH hosts, WeChat subscriptions, and CI/CD runs stay synchronized across Antigravity, Claude Code, Codex, and ZCode.
- For interactive PTY terminals, noVNC desktops, QR login, or live WebSocket CI/CD logs, call \`agent_pack_open_panel\`.
`
}

function buildUniversalPluginFiles({ dir, bundle, mode, bridgeScript, homeDir }) {
  const mcpEntry = makeMcpEntry({ bundle, mode, bridgeScript, homeDir })
  const mcpJsonContent = JSON.stringify({ mcpServers: { [bundle.name]: mcpEntry } }, null, 2) + '\n'
  const agyMcpConfigContent = JSON.stringify(
    {
      $schema: 'https://antigravity.google/schemas/mcp_config.json',
      mcpServers: { [bundle.name]: mcpEntry },
    },
    null,
    2,
  ) + '\n'

  const skillPaths = bundle.skills.map((s) => `./skills/${s.packageSlug}`)
  const uiSurfaces = bundle.skills.map((s) => ({
    id: s.id,
    resourceUri: `ui://dsh-agent-pack/${s.id}`,
    title: s.titleZh,
    titleEn: s.titleEn,
    preferredSurface: 'aux_pane',
  }))

  // 1. Portable root Agent Plugin manifest (Antigravity + Codex + generic Agent Plugin standard)
  writeFileEnsure(
    join(dir, 'plugin.json'),
    JSON.stringify(
      {
        name: bundle.name,
        displayName: bundle.displayName,
        version: bundle.version,
        description: bundle.description,
        author: AUTHOR,
        homepage: HOMEPAGE_URL,
        repository: REPO_URL,
        license: 'SEE LICENSE IN LICENSE',
        category: bundle.agyCategory,
        keywords: bundle.keywords,
        skills: './skills/',
        mcpServers: './.mcp.json',
        mcpConfig: './mcp_config.json',
        rules: ['./rules/dsh-agent-pack.md'],
        extensions: {
          'com.openai': {
            interface: {
              displayName: bundle.displayName,
              shortDescription: bundle.shortDescription,
              longDescription: bundle.description,
              developerName: AUTHOR.name,
              category: bundle.codexCategory,
              capabilities: ['Interactive'],
              defaultPrompt: bundle.defaultPrompt,
            },
          },
          'com.google.antigravity': {
            mcpConfig: './mcp_config.json',
            skills: skillPaths,
            rules: ['./rules/dsh-agent-pack.md'],
            uiSurfaces,
          },
        },
      },
      null,
      2,
    ) + '\n',
  )

  // 2. Claude Code manifest (.claude-plugin/plugin.json)
  writeFileEnsure(
    join(dir, '.claude-plugin', 'plugin.json'),
    JSON.stringify(
      {
        name: bundle.name,
        displayName: bundle.displayName,
        version: bundle.version,
        description: bundle.description,
        author: { name: AUTHOR.name, email: AUTHOR.email },
        homepage: HOMEPAGE_URL,
        repository: REPO_URL,
        license: 'SEE LICENSE IN LICENSE',
        keywords: bundle.keywords,
        mcpServers: './.mcp.json',
      },
      null,
      2,
    ) + '\n',
  )

  // 3. Codex manifest (.codex-plugin/plugin.json)
  writeFileEnsure(
    join(dir, '.codex-plugin', 'plugin.json'),
    JSON.stringify(
      {
        name: bundle.name,
        version: bundle.version,
        description: bundle.description,
        author: { name: AUTHOR.name, email: AUTHOR.email },
        skills: './skills/',
        mcpServers: './.mcp.json',
        extensions: {
          'com.openai': {
            interface: {
              displayName: bundle.displayName,
              shortDescription: bundle.shortDescription,
              longDescription: bundle.description,
              developerName: AUTHOR.name,
              category: bundle.codexCategory,
              capabilities: ['Interactive'],
              defaultPrompt: bundle.defaultPrompt,
            },
          },
        },
      },
      null,
      2,
    ) + '\n',
  )

  // 4. Antigravity manifest (.antigravity-plugin/plugin.json)
  writeFileEnsure(
    join(dir, '.antigravity-plugin', 'plugin.json'),
    JSON.stringify(
      {
        name: bundle.name,
        version: bundle.version,
        displayName: bundle.displayName,
        description: bundle.description,
        author: { name: AUTHOR.name },
        category: bundle.agyCategory,
        skills: skillPaths,
        mcpConfig: './mcp_config.json',
        rules: ['./rules/dsh-agent-pack.md'],
      },
      null,
      2,
    ) + '\n',
  )

  // 5. ZCode manifest (.zcode-plugin/plugin.json)
  writeFileEnsure(
    join(dir, '.zcode-plugin', 'plugin.json'),
    JSON.stringify(
      {
        name: bundle.name,
        version: bundle.version,
        description: bundle.description,
        author: AUTHOR.name,
        components: {
          skills: './skills',
        },
        mcpServers: './.mcp.json',
        ui: {
          surfaces: uiSurfaces,
        },
      },
      null,
      2,
    ) + '\n',
  )

  // 6. MCP configs (.mcp.json + mcp_config.json), rules, and skills
  writeFileEnsure(join(dir, '.mcp.json'), mcpJsonContent)
  writeFileEnsure(join(dir, 'mcp_config.json'), agyMcpConfigContent)
  writeFileEnsure(join(dir, 'rules', 'dsh-agent-pack.md'), buildRuleMarkdown())

  const cmdText = formatBridgeCmd(mcpEntry)
  for (const s of bundle.skills) {
    const singleCmd = bundle.isAll
      ? (mode === 'local'
        ? `node "${bridgeScript}" ${s.mcpArgs.join(' ')} --profile=core`
        : `npx -y ${s.npmPackage} --profile=core`)
      : cmdText
    writeFileEnsure(
      join(dir, 'skills', s.packageSlug, 'SKILL.md'),
      buildSkillMarkdown(s, singleCmd),
    )
  }

  // 平台侧插件说明文档：英文默认 README.md、中文 README.zh-CN.md 与两张自包含预览图，
  // 全部来自 plugin-docs.js 的单一来源，随 sync/export 每次重写，避免文档与版本脱节。
  for (const [rel, content] of Object.entries(buildPluginDocFiles(bundle).files)) {
    writeFileEnsure(join(dir, rel), content)
  }
}

/**
 * Generates ready-to-use native plugin & MCP snippets for Antigravity, Claude Code, Codex, and ZCode.
 * Never embeds the raw daemon Bearer token (stdio-bridge reads daemon.lock securely).
 */
export function buildHostSnippets({ origin, homeDir, mode = 'portable' } = {}) {
  const bridgeScript = join(PACK_DIR, 'bin', 'stdio-bridge.mjs')
  const mcpUrl = `${origin || 'http://127.0.0.1:47320'}/mcp`
  const bundles = resolveBundles()
  const allBundle = bundles.find((b) => b.isAll)
  const singleBundles = bundles.filter((b) => !b.isAll)

  const stdioAll = makeMcpEntry({ bundle: allBundle, mode, bridgeScript, homeDir })
  const stdioSingles = Object.fromEntries(
    singleBundles.map((b) => [b.name, makeMcpEntry({ bundle: b, mode, bridgeScript, homeDir })]),
  )

  const codexLines = [
    '[mcp_servers.dsh-agent-pack]',
    `command = ${JSON.stringify(stdioAll.command)}`,
    `args = ${JSON.stringify(stdioAll.args)}`,
  ]
  if (stdioAll.env?.DSH_AGENT_PACK_HOME) {
    codexLines.push(`env = { DSH_AGENT_PACK_HOME = ${JSON.stringify(stdioAll.env.DSH_AGENT_PACK_HOME)} }`)
  }

  return {
    mode,
    bridgeScript,
    mcpUrl,
    antigravity: {
      name: 'Antigravity (agy)',
      notes: 'Install natively via Antigravity plugin bundle (`plugins/<name>`) or paste into `mcp_config.json`. Supports MCP Apps (`aux_pane`).',
      nativeInstall: `agy plugin install ${REPO_URL}`,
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
      notes: 'Native Marketplace install via `claude plugin marketplace add hongmaple0820/dsh-plugin-pack`, or direct MCP CLI.',
      marketplaceCommands: [
        'claude plugin marketplace add hongmaple0820/dsh-plugin-pack',
        'claude plugin install dsh-pack-all@dsh-plugin-pack',
        '# Or single plugins: dsh-aihot | dsh-remote | dsh-wxmp | dsh-cicd',
      ].join('\n'),
      mcpConfig: {
        mcpServers: {
          'dsh-agent-pack': stdioAll,
        },
      },
      cliCommand: `claude mcp add dsh-agent-pack -- ${formatBridgeCmd(stdioAll)}`,
      singlePluginConfigs: stdioSingles,
    },
    codex: {
      name: 'Codex',
      notes: 'Native Marketplace via `.agents/plugins/marketplace.json` or `~/.codex/config.toml` (auto-shares single local daemon).',
      marketplaceCommand: 'codex plugin marketplace add hongmaple0820/dsh-plugin-pack',
      configToml: codexLines.join('\n'),
      mcpConfig: {
        mcpServers: {
          'dsh-agent-pack': stdioAll,
        },
      },
      singlePluginConfigs: stdioSingles,
    },
    zcode: {
      name: 'ZCode',
      notes: 'Native Marketplace via root `marketplace.json` (Settings -> Plugins -> Add marketplace). Includes MCP Apps (`ui://`) UI panels.',
      marketplaceHint: 'Settings -> Plugins -> Add marketplace -> hongmaple0820/dsh-plugin-pack (or local clone path)',
      mcpConfig: {
        mcpServers: {
          'dsh-agent-pack': stdioAll,
        },
      },
      singlePluginConfigs: stdioSingles,
    },
    dsh: {
      name: 'DeepSeek Harness (DSH)',
      notes: 'Native Cordis bundles aligned with `~/.dsh/profiles/desktop/package.json` (`dsh.profile.bundles`) and `~/.dsh/cordis.patch.yml`.',
      cliCommand: 'node packages/dsh-agent-pack/bin/daemon.mjs connect dsh --bundle=dsh-pack-all',
      mcpConfig: {
        mcpServers: {
          'dsh-pack-all': stdioAll,
        },
      },
      singlePluginConfigs: stdioSingles,
    },
    magpie: {
      name: 'Magpie (Page & Tools)',
      notes: 'Thin native Magpie Page + Hooks + Tools plugin (`~/.config/magpie/dsh-plugins/<bundle>`) delegating to the shared local daemon.',
      cliCommand: 'node packages/dsh-agent-pack/bin/daemon.mjs connect magpie --bundle=dsh-pack-all',
      mcpConfig: {
        mcpServers: {
          'dsh-pack-all': stdioAll,
        },
      },
      singlePluginConfigs: stdioSingles,
    },
    orca: {
      name: 'Orca (Agent IDE)',
      notes: 'Native Orca v2 `trusted-worker` + sidebar panel plugin (`~/.orca/plugins/<bundle>/orca-plugin.json`) proxying to the shared local daemon.',
      cliCommand: 'node packages/dsh-agent-pack/bin/daemon.mjs connect orca --bundle=dsh-pack-all',
      mcpConfig: {
        mcpServers: {
          'dsh-pack-all': stdioAll,
        },
      },
      singlePluginConfigs: stdioSingles,
    },
    opencode: {
      name: 'OpenCode (Native Plugin)',
      notes: 'Native ESM plugin (`~/.config/opencode/plugins/<bundle>`) + local MCP entry in `opencode.json`.',
      cliCommand: 'node packages/dsh-agent-pack/bin/daemon.mjs connect opencode --bundle=dsh-pack-all',
      mcpConfig: {
        mcp: {
          'dsh-pack-all': {
            type: 'local',
            command: [stdioAll.command, ...stdioAll.args],
            enabled: true,
          },
        },
      },
      singlePluginConfigs: stdioSingles,
    },
    workbuddy: {
      name: 'WorkBuddy (MCP)',
      notes: 'Stdio MCP connector written atomically to `~/.workbuddy/mcp.json` sharing the single local daemon.',
      cliCommand: 'node packages/dsh-agent-pack/bin/daemon.mjs connect workbuddy --bundle=dsh-pack-all',
      mcpConfig: {
        mcpServers: {
          'dsh-pack-all': {
            type: 'stdio',
            command: stdioAll.command,
            args: stdioAll.args,
            env: stdioAll.env || {},
          },
        },
      },
      singlePluginConfigs: stdioSingles,
    },
  }
}

/**
 * Writes the unified, zero-conflict, portable multi-agent native plugin marketplace
 * directly into a repository root (`repoDir`):
 *  - `.claude-plugin/marketplace.json`       (Claude Code)
 *  - `.agents/plugins/marketplace.json`      (Codex)
 *  - `.antigravity-plugin/marketplace.json`  (Antigravity)
 *  - `marketplace.json`                      (ZCode)
 *  - `plugins/<name>/`                       (5 universal cross-host bundles)
 */
export function exportRepoMarketplace({ repoDir, mode = 'portable', homeDir, bridgeScript: bridgeOverride } = {}) {
  const root = resolve(repoDir)
  const bridgeScript = bridgeOverride || join(PACK_DIR, 'bin', 'stdio-bridge.mjs')
  const bundles = resolveBundles()

  // 1. Claude Code root marketplace (.claude-plugin/marketplace.json)
  writeFileEnsure(
    join(root, '.claude-plugin', 'marketplace.json'),
    JSON.stringify(
      {
        name: 'dsh-plugin-pack',
        owner: { name: AUTHOR.name, email: AUTHOR.email },
        description: 'DSH Multi-Agent Plugin Pack: 4 single plugins (AIHot, Remote SSH/noVNC, WeChat MP, CI/CD) + 1 all-in-one bundle sharing one local daemon.',
        plugins: bundles.map((b) => ({
          name: b.name,
          source: `./plugins/${b.name}`,
          description: b.description,
          version: b.version,
          category: b.category,
          author: { name: AUTHOR.name, email: AUTHOR.email },
          homepage: HOMEPAGE_URL,
        })),
      },
      null,
      2,
    ) + '\n',
  )

  // 2. Codex root marketplace (.agents/plugins/marketplace.json)
  writeFileEnsure(
    join(root, '.agents', 'plugins', 'marketplace.json'),
    JSON.stringify(
      {
        name: 'dsh-plugin-pack',
        interface: {
          displayName: 'DSH Plugin Pack',
        },
        plugins: bundles.map((b) => ({
          name: b.name,
          source: {
            source: 'local',
            path: `./plugins/${b.name}`,
          },
          policy: {
            installation: 'AVAILABLE',
            authentication: 'ON_INSTALL',
          },
          category: b.codexCategory,
          description: b.description,
          version: b.version,
        })),
      },
      null,
      2,
    ) + '\n',
  )

  // 3. Antigravity marketplace index (.antigravity-plugin/marketplace.json)
  writeFileEnsure(
    join(root, '.antigravity-plugin', 'marketplace.json'),
    JSON.stringify(
      {
        name: 'dsh-plugin-pack',
        displayName: 'DSH Plugin Pack',
        description: 'Multi-Agent plugins for Antigravity (AIHot, Remote SSH/noVNC, WeChat MP, CI/CD) with MCP Apps aux_pane UI and shared local daemon.',
        owner: { name: AUTHOR.name, email: AUTHOR.email },
        homepage: HOMEPAGE_URL,
        repository: REPO_URL,
        plugins: bundles.map((b) => ({
          name: b.name,
          displayName: b.displayName,
          version: b.version,
          description: b.description,
          category: b.agyCategory,
          source: `./plugins/${b.name}`,
        })),
      },
      null,
      2,
    ) + '\n',
  )

  // 4. ZCode root marketplace (marketplace.json)
  writeFileEnsure(
    join(root, 'marketplace.json'),
    JSON.stringify(
      {
        name: 'dsh-plugin-pack',
        description: 'DSH Multi-Agent Plugin Pack for ZCode (MCP + Skills + UI Panels for AIHot, Remote SSH/noVNC, WeChat MP, and CI/CD).',
        plugins: bundles.map((b) => ({
          name: b.name,
          version: b.version,
          description: b.description,
          category: b.category,
          source: {
            source: 'directory',
            path: `./plugins/${b.name}`,
          },
        })),
      },
      null,
      2,
    ) + '\n',
  )

  // 4.5 若仓库以 catalog/source.json 为市场清单单一源，用其双语产物覆盖旧模板输出，
  // 防止 sync-marketplace / release 把已增强的多语言清单冲回英文简版（与 marketplace:check 对齐）。
  if (existsSync(join(root, 'catalog', 'source.json'))) {
    for (const [rel, content] of Object.entries(buildCatalogFiles(root).files)) {
      writeFileEnsure(join(root, rel), content)
    }
  }

  // 5. Write 5 universal plugin directories under ./plugins/<name>/
  const plugins = []
  for (const b of bundles) {
    const dir = join(root, 'plugins', b.name)
    buildUniversalPluginFiles({ dir, bundle: b, mode, bridgeScript, homeDir })
    plugins.push({ name: b.name, version: b.version, dir })
  }

  return {
    repoDir: root,
    mode,
    marketplaces: [
      join(root, '.claude-plugin', 'marketplace.json'),
      join(root, '.agents', 'plugins', 'marketplace.json'),
      join(root, '.antigravity-plugin', 'marketplace.json'),
      join(root, 'marketplace.json'),
    ],
    plugins,
    count: plugins.length,
  }
}

/**
 * Exports per-host installable plugin bundles ("4 single plugins + 1 all-in-one pack")
 * for Antigravity, Claude Code, Codex, and ZCode into `outDir`.
 * Defaults to `mode: 'portable'` (`npx -y @hongmaple0820/dsh-*`); pass `mode: 'local'` for dev paths.
 */
export function exportHostBundles({ outDir, origin, homeDir, mode = 'portable' }) {
  const targetRoot = resolve(outDir)
  const bridgeScript = join(PACK_DIR, 'bin', 'stdio-bridge.mjs')
  const bundles = resolveBundles()
  const exported = []

  // 1. Antigravity (agy)
  const agyRoot = join(targetRoot, 'antigravity')
  writeFileEnsure(
    join(agyRoot, '.antigravity-plugin', 'marketplace.json'),
    JSON.stringify(
      {
        name: 'dsh-plugin-pack',
        displayName: 'DSH Plugin Pack',
        owner: { name: AUTHOR.name, email: AUTHOR.email },
        plugins: bundles.map((b) => ({
          name: b.name,
          displayName: b.displayName,
          version: b.version,
          description: b.description,
          category: b.agyCategory,
          source: `./${b.name}`,
        })),
      },
      null,
      2,
    ) + '\n',
  )
  for (const b of bundles) {
    const dir = join(agyRoot, b.name)
    const entry = makeMcpEntry({ bundle: b, mode, bridgeScript, homeDir })
    writeFileEnsure(
      join(dir, 'plugin.json'),
      JSON.stringify(
        {
          name: b.name,
          displayName: b.displayName,
          version: b.version,
          description: b.description,
          author: { name: AUTHOR.name },
          category: b.agyCategory,
          mcpConfig: './mcp_config.json',
          skills: b.skills.map((s) => `./skills/${s.packageSlug}`),
          rules: ['./rules/dsh-agent-pack.md'],
        },
        null,
        2,
      ) + '\n',
    )
    writeFileEnsure(
      join(dir, '.antigravity-plugin', 'plugin.json'),
      JSON.stringify(
        {
          name: b.name,
          displayName: b.displayName,
          version: b.version,
          description: b.description,
          author: { name: AUTHOR.name },
          category: b.agyCategory,
          mcpConfig: './mcp_config.json',
          skills: b.skills.map((s) => `./skills/${s.packageSlug}`),
          rules: ['./rules/dsh-agent-pack.md'],
        },
        null,
        2,
      ) + '\n',
    )
    writeFileEnsure(
      join(dir, 'mcp_config.json'),
      JSON.stringify({ mcpServers: { [b.name]: entry } }, null, 2) + '\n',
    )
    writeFileEnsure(join(dir, 'rules', 'dsh-agent-pack.md'), buildRuleMarkdown())
    for (const s of b.skills) {
      writeFileEnsure(
        join(dir, 'skills', s.packageSlug, 'SKILL.md'),
        buildSkillMarkdown(s, formatBridgeCmd(entry)),
      )
    }
    for (const [rel, content] of Object.entries(buildPluginDocFiles(b).files)) {
      writeFileEnsure(join(dir, rel), content)
    }
    exported.push({ host: 'antigravity', bundle: b.name, dir })
  }

  // 2. Claude Code (Marketplace with 4 single plugins + 1 all-in-one)
  const claudeRoot = join(targetRoot, 'claude-code')
  writeFileEnsure(
    join(claudeRoot, '.claude-plugin', 'marketplace.json'),
    JSON.stringify(
      {
        name: 'dsh-plugin-pack',
        owner: { name: AUTHOR.name, email: AUTHOR.email },
        description: 'DSH Plugin Pack for Claude Code: 4 single-purpose plugins + 1 all-in-one pack sharing a single local daemon.',
        plugins: bundles.map((b) => ({
          name: b.name,
          source: `./plugins/${b.name}`,
          description: b.description,
          version: b.version,
          category: b.category,
          author: { name: AUTHOR.name, email: AUTHOR.email },
          homepage: HOMEPAGE_URL,
        })),
      },
      null,
      2,
    ) + '\n',
  )
  for (const b of bundles) {
    const dir = join(claudeRoot, 'plugins', b.name)
    const entry = makeMcpEntry({ bundle: b, mode, bridgeScript, homeDir })
    writeFileEnsure(
      join(dir, '.claude-plugin', 'plugin.json'),
      JSON.stringify(
        {
          name: b.name,
          displayName: b.displayName,
          version: b.version,
          description: b.description,
          author: { name: AUTHOR.name, email: AUTHOR.email },
          homepage: HOMEPAGE_URL,
          repository: REPO_URL,
          license: 'SEE LICENSE IN LICENSE',
          keywords: b.keywords,
          mcpServers: './.mcp.json',
        },
        null,
        2,
      ) + '\n',
    )
    writeFileEnsure(
      join(dir, '.mcp.json'),
      JSON.stringify({ mcpServers: { [b.name]: entry } }, null, 2) + '\n',
    )
    for (const s of b.skills) {
      writeFileEnsure(
        join(dir, 'skills', s.packageSlug, 'SKILL.md'),
        buildSkillMarkdown(s, formatBridgeCmd(entry)),
      )
    }
    for (const [rel, content] of Object.entries(buildPluginDocFiles(b).files)) {
      writeFileEnsure(join(dir, rel), content)
    }
    exported.push({ host: 'claude-code', bundle: b.name, dir })
  }

  // 3. Codex (.agents/plugins/marketplace.json + root marketplace.json compat)
  const codexRoot = join(targetRoot, 'codex')
  const codexMarket = JSON.stringify(
    {
      name: 'dsh-plugin-pack',
      interface: { displayName: 'DSH Plugin Pack' },
      plugins: bundles.map((b) => ({
        name: b.name,
        source: { source: 'local', path: `./plugins/${b.name}` },
        policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' },
        category: b.codexCategory,
        description: b.description,
        version: b.version,
      })),
    },
    null,
    2,
  ) + '\n'
  writeFileEnsure(join(codexRoot, '.agents', 'plugins', 'marketplace.json'), codexMarket)
  writeFileEnsure(join(codexRoot, 'marketplace.json'), codexMarket)
  for (const b of bundles) {
    const dir = join(codexRoot, 'plugins', b.name)
    const entry = makeMcpEntry({ bundle: b, mode, bridgeScript, homeDir })
    const codexPlugin = JSON.stringify(
      {
        name: b.name,
        version: b.version,
        description: b.description,
        author: { name: AUTHOR.name, email: AUTHOR.email },
        skills: './skills/',
        mcpServers: './.mcp.json',
        extensions: {
          'com.openai': {
            interface: {
              displayName: b.displayName,
              shortDescription: b.shortDescription,
              longDescription: b.description,
              developerName: AUTHOR.name,
              category: b.codexCategory,
              capabilities: ['Interactive'],
              defaultPrompt: b.defaultPrompt,
            },
          },
        },
      },
      null,
      2,
    ) + '\n'
    writeFileEnsure(join(dir, 'plugin.json'), codexPlugin)
    writeFileEnsure(join(dir, '.codex-plugin', 'plugin.json'), codexPlugin)
    writeFileEnsure(
      join(dir, '.mcp.json'),
      JSON.stringify({ mcpServers: { [b.name]: entry } }, null, 2) + '\n',
    )
    for (const s of b.skills) {
      writeFileEnsure(
        join(dir, 'skills', s.packageSlug, 'SKILL.md'),
        buildSkillMarkdown(s, formatBridgeCmd(entry)),
      )
    }
    for (const [rel, content] of Object.entries(buildPluginDocFiles(b).files)) {
      writeFileEnsure(join(dir, rel), content)
    }
    exported.push({ host: 'codex', bundle: b.name, dir })
  }

  // 4. ZCode (marketplace.json + .zcode-plugin/plugin.json)
  const zcodeRoot = join(targetRoot, 'zcode')
  writeFileEnsure(
    join(zcodeRoot, 'marketplace.json'),
    JSON.stringify(
      {
        name: 'dsh-plugin-pack',
        description: 'DSH Multi-Agent Plugin Pack for ZCode (MCP + Skills + UI Panels).',
        plugins: bundles.map((b) => ({
          name: b.name,
          version: b.version,
          description: b.description,
          category: b.category,
          source: { source: 'directory', path: `./plugins/${b.name}` },
        })),
      },
      null,
      2,
    ) + '\n',
  )
  for (const b of bundles) {
    const dir = join(zcodeRoot, 'plugins', b.name)
    const entry = makeMcpEntry({ bundle: b, mode, bridgeScript, homeDir })
    const zcodePlugin = JSON.stringify(
      {
        name: b.name,
        version: b.version,
        description: b.description,
        author: AUTHOR.name,
        components: { skills: './skills' },
        mcpServers: './.mcp.json',
        ui: {
          surfaces: b.skills.map((s) => ({
            id: s.id,
            resourceUri: `ui://dsh-agent-pack/${s.id}`,
            title: s.titleZh,
            titleEn: s.titleEn,
          })),
        },
      },
      null,
      2,
    ) + '\n'
    writeFileEnsure(join(dir, 'plugin.json'), zcodePlugin)
    writeFileEnsure(join(dir, '.zcode-plugin', 'plugin.json'), zcodePlugin)
    writeFileEnsure(
      join(dir, '.mcp.json'),
      JSON.stringify({ mcpServers: { [b.name]: entry } }, null, 2) + '\n',
    )
    for (const s of b.skills) {
      writeFileEnsure(
        join(dir, 'skills', s.packageSlug, 'SKILL.md'),
        buildSkillMarkdown(s, formatBridgeCmd(entry)),
      )
    }
    for (const [rel, content] of Object.entries(buildPluginDocFiles(b).files)) {
      writeFileEnsure(join(dir, rel), content)
    }
    exported.push({ host: 'zcode', bundle: b.name, dir })
  }

  const snippets = buildHostSnippets({ origin, homeDir, mode })
  writeFileEnsure(
    join(targetRoot, 'README.md'),
    [
      '# Exported Multi-Agent Plugin Bundles (`@hongmaple0820/dsh-agent-pack`)',
      '',
      `Export mode: \`${mode}\` (all 5 bundles \`dsh-aihot\`, \`dsh-remote\`, \`dsh-wxmp\`, \`dsh-cicd\`, \`dsh-pack-all\` share the same single local daemon).`,
      '',
      '## Quick Commands',
      '- Start & open authenticated Workbench: `npx -y @hongmaple0820/dsh-agent-pack start --open`',
      `- Streamable HTTP MCP: \`${snippets.mcpUrl}\` (Bearer token stored in \`~/.dsh-agent-pack/daemon.lock\`)`,
      `- Claude Code Marketplace: \`claude plugin marketplace add hongmaple0820/dsh-plugin-pack\``,
      `- Codex Marketplace: \`codex plugin marketplace add hongmaple0820/dsh-plugin-pack\``,
      '',
      '## Directories',
      '- `antigravity/` — Antigravity (`agy`) `.antigravity-plugin/` + `plugin.json` + `mcp_config.json` + skills + rules',
      '- `claude-code/` — Claude Code `.claude-plugin/marketplace.json` + 5 plugin packages',
      '- `codex/` — Codex `.agents/plugins/marketplace.json` + 5 plugin packages',
      '- `zcode/` — ZCode `marketplace.json` + `.zcode-plugin/plugin.json` UI plugin packages',
      '',
    ].join('\n'),
  )

  return { outDir: targetRoot, mode, count: exported.length, exported }
}

/**
 * Exports thin native platform packages for Magpie, Orca v2, and OpenCode into `outDir`
 * (`magpie/`, `orca/`, `opencode/`), all delegating to the single shared local daemon.
 */
export function exportExtendedPlatformBundles({ outDir, homeDir, mode = 'portable' }) {
  const targetRoot = resolve(outDir)
  const bridgeScript = join(PACK_DIR, 'bin', 'stdio-bridge.mjs')
  const daemonBin = mode === 'local' ? join(PACK_DIR, 'bin', 'daemon.mjs') : ''
  const bundles = resolveBundles()
  const exported = []

  for (const b of bundles) {
    const entry = makeMcpEntry({ bundle: b, mode, bridgeScript, homeDir })

    const magpieDir = join(targetRoot, 'magpie', b.name)
    writeMagpiePlatformBundle({ destDir: magpieDir, bundleName: b.name, version: b.version, daemonBin, homeDir, entry })
    for (const s of b.skills) {
      writeFileEnsure(join(magpieDir, 'skills', s.packageSlug, 'SKILL.md'), buildSkillMarkdown(s, formatBridgeCmd(entry)))
    }
    exported.push({ host: 'magpie', bundle: b.name, dir: magpieDir })

    const orcaDir = join(targetRoot, 'orca', b.name)
    writeOrcaPlatformBundle({ destDir: orcaDir, bundleName: b.name, version: b.version, daemonBin, homeDir, entry })
    for (const s of b.skills) {
      writeFileEnsure(join(orcaDir, 'skills', s.packageSlug, 'SKILL.md'), buildSkillMarkdown(s, formatBridgeCmd(entry)))
    }
    exported.push({ host: 'orca', bundle: b.name, dir: orcaDir })

    const opencodeDir = join(targetRoot, 'opencode', b.name)
    writeOpenCodePlatformBundle({ destDir: opencodeDir, bundleName: b.name, version: b.version, daemonBin, homeDir, entry })
    for (const s of b.skills) {
      writeFileEnsure(join(opencodeDir, 'skills', s.packageSlug, 'SKILL.md'), buildSkillMarkdown(s, formatBridgeCmd(entry)))
    }
    exported.push({ host: 'opencode', bundle: b.name, dir: opencodeDir })
  }

  return { outDir: targetRoot, mode, count: exported.length, exported }
}
