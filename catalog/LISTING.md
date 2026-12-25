# DSH 多智能体插件包

> 一次安装，为 DeepSeek Harness 装上热点、远程、公众号与 CI/CD 四双眼睛。

**作者：** 鸿枫 / hongmaple · [https://scale-os.hongmaple.top/](https://scale-os.hongmaple.top/) · 2496155694@qq.com

[简体中文](LISTING.md) · [在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/) · [使用教程](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/docs/TUTORIALS.md) · [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack)

[![License](https://img.shields.io/badge/License-DSH_Plugin_Pack_%E7%A4%BE%E5%8C%BA%E8%AE%B8%E5%8F%AF%E5%8D%8F%E8%AE%AE_v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)
[![i18n](https://img.shields.io/badge/i18n-zh_%7C_en-0ea5e9.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D_22-339933.svg)](https://nodejs.org/)
[![Star](https://img.shields.io/badge/GitHub_Star-dsh--plugin--pack-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/stargazers)

## 这是什么

DSH 插件包是面向 DeepSeek Harness（DSH）的开箱即用扩展合集：4 个单插件（AIHot 热点、Remote 远程运维、WeChat MP 公众号、CI/CD 流水线）加 1 个全合一运行时，共享同一个本地 Daemon 与 Web 工作台。零额外第三方运行时依赖，全部已发布到 npm 公共作用域 @hongmaple0820/dsh-*，完整支持中英双语。无论你是想追踪 AI 热点、远程管理服务器、订阅公众号，还是做本地优先的持续交付，都能在 Agent 里直接用自然语言完成。

## 为什么用它

- 4 个单插件 + 1 个全合一包，按需安装、互不干扰
- 共享单一本地 Daemon 与 Web 工作台，MCP / 原生插件双通道
- 中英双语完整国际化，语言热切换
- 零额外第三方运行时依赖，使用发布制品免费（含商用）
- 14 个主流 Agent 宿主一键接入（Claude Code / Codex / Cursor / Antigravity / WorkBuddy 等）

## 界面预览

<p align="center"><img src="https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png" alt="DSH 公众号雷达工作台" width="720"/></p>

<sub>DSH 公众号雷达工作台</sub>

<p align="center"><img src="https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/install-flow.svg" alt="安装与接入流程" width="720"/></p>

<sub>安装与接入流程</sub>

## 插件一览

### AI 热点与模型动态中心 `dsh-aihot`

> 最新、热门、深度、周报月报，一次看完 AI 圈。

AIHot 热点插件为你聚合 AI 领域的最新与热门资讯、专题深度、周报月报，支持正文免跳出阅读、磁盘级 SWR 容灾缓存，还附带免费额度卡册与大模型重置日历排行榜。适合想跟进模型动态、抢免费 token 的开发者。在 Agent 里直接问「今天 AI 有什么热点」即可。

- **能力**：最新 / 热门 / 专题 / 深度资讯与周报月报 · 正文免跳出阅读与 SWR 容灾缓存 · 免费额度卡册与大模型重置日历
- **规模**：8 个工具 · 12 条路由
- **分类**：效率工具
- **npm**：`@hongmaple0820/dsh-aihot` · [文档](../packages/dsh-aihot/README.md)

### 远程运维工作台 `dsh-remote`

> SSH、SFTP、隧道与桌面，一个 Agent 管完远程机器。

Remote 插件把远程运维搬进 Agent：SSH 执行与 10 台并发巡检、~/.ssh/config 导入、SFTP 浏览与在线编辑、8KB 分块传输、本地端口转发、WebSocket 多标签 PTY 终端，以及免客户端的 noVNC 桌面。让「帮我看看某台服务器的负载」变成一句话。

- **能力**：SSH 执行与集群并发巡检 · SFTP 浏览 / 在线编辑 / 分块传输 · 多标签 PTY 与免客户端 noVNC 桌面
- **规模**：17 个工具 · 36 条路由
- **分类**：开发工具
- **npm**：`@hongmaple0820/dsh-remote` · [文档](../packages/dsh-remote/README.md)

<img src="https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png" alt="远程工作台界面示意" width="360"/>

### 微信公众号热点雷达 `dsh-wxmp`

> 免登录订阅公众号合集，热文发现与每日简报一站搞定。

WeChat MP 插件帮你追踪微信公众号文章：免登录合集订阅、热文发现、全文 Markdown 解析与 7 种格式导出，还支持 RSS 2.0 与 Webhook 推送。想每天自动收到某个领域的好文简报？交给它。

- **能力**：免登录合集订阅与热文发现 · 全文 Markdown 解析与 7 种格式导出 · RSS 2.0 与 Webhook 推送
- **规模**：21 个工具 · 32 条路由
- **分类**：效率工具
- **npm**：`@hongmaple0820/dsh-wxmp` · [文档](../packages/dsh-wxmp/README.md)

<img src="https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png" alt="公众号雷达热文面板" width="360"/>

### 本地优先 CI/CD `dsh-cicd`

> 写 pipe.yml 就能跑本地流水线，审批、回滚、审计全都有。

CI/CD 插件提供本地优先的轻量持续交付：pipe.yml 编排与三栏实时预览、本地 / 云端 Runner v2 构建、CAS 制品库、5 种发布策略、一键回滚，以及 RBAC 与防篡改哈希链审计。适合不想被重型 CI 绑架的小团队与个人项目。

- **能力**：pipe.yml 编排与三栏实时预览 · CAS 制品库与 5 种发布策略 · 一键回滚与 RBAC 哈希链审计
- **规模**：37 个工具 · 50 条路由
- **分类**：开发工具
- **npm**：`@hongmaple0820/dsh-cicd` · [文档](../packages/dsh-cicd/README.md)

### DSH 全合一 Agent 包 `dsh-pack-all`

> 一个常驻 Daemon，把四款插件和 14 个宿主一次接好。

全合一把四个插件打包成统一运行时与可视化工作台：单一常驻 Daemon + MCP Hub（Streamable HTTP / SSE 实时刷新 / stdio 自愈桥 / 插件熔断），14 个宿主一键接入，doctor 自愈体检与离线 Web 工作台。一次挂载，服务 Claude Code、Codex、ZCode、Antigravity、DSH、WorkBuddy、Cursor、Windsurf 等。

- **能力**：单一 Daemon + MCP Hub，四种传输通道 · 14 个主流宿主一键接入 · doctor 自愈体检与离线 Web 工作台
- **规模**：运行时 · 4 个元工具 · Web 工作台
- **分类**：开发工具
- **npm**：`@hongmaple0820/dsh-agent-pack` · [文档](../packages/dsh-agent-pack/README.md)

## 快速开始

1. 要求：Node.js >= 22 / DeepSeek Harness (DSH) 或兼容宿主 / a compatible host
2. 安装：`npm i @hongmaple0820/dsh-aihot` （或按需安装单个插件）
3. 按 [教程](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/docs/TUTORIALS.md) 接入你的 Agent 宿主。

## 社区 / Community

- **开源协议**：[DSH Plugin Pack 社区许可协议 v2.0（制品免费·含商用）](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)
- **知识库**：[https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/)
- **问题反馈**：[https://github.com/hongmaple0820/dsh-plugin-pack/issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues)
- **微信公众号**：鸿枫技术栈 · **微信**：mapleCx330 · **QQ**：2496155694（群 628043364，仅限技术交流）
- **Bilibili**：https://space.bilibili.com/435181713 · **X**：https://x.com/hongmaple0820

> ⭐ **如果这套插件帮你省了时间，欢迎去仓库点一个 Star ⭐ —— 这是作者继续维护的最大动力。**

> [⭐ Star dsh-plugin-pack on GitHub](https://github.com/hongmaple0820/dsh-plugin-pack/stargazers)

### 为什么值得 Star

- **让更多开发者搜到它** —— GitHub 搜索与推荐看 Star 数，一次点击会让下一个需要它的人更容易发现
- **告诉作者值得继续做** —— Star 是最直接的「有用」信号，新功能围绕真实需求迭代（[路线图](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/ROADMAP.md) 公开）
- **免费且不解锁任何功能** —— 点 Star 不花钱，也不解锁任何东西

### Star 之后顺手三件事

- **订阅新版本** —— 在仓库点 **Watch → Custom → Releases only**，或收藏 [CHANGELOG.md](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **参与进来** —— 在 [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) 里筛 `good first issue`，或[开一条 Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) 说需求
- **分享出去** —— 把[在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/)转给同事或群友，或到[官网社区](https://hongmaple0820.github.io/dsh-plugin-pack/#community)看看[赞赏 / 赞助说明](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor)（完全自愿、不解锁功能）
