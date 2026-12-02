/**
 * @hongmaple0820/dsh-sidebar-layout · Host 半边（占位）。
 *
 * 本包全部功能运行在浏览器客户端（client.js），通过渐进增强接入 DSH 官方 Client 服务
 * （`sessions`、`uiSession`、`uiWorkspace`、`layout`、`slots`、`remote`），提供：
 * - 侧栏空间引擎：分开滚动、可拖拽分隔条（百分比记忆/双击重置/边缘吸附）、滚动边界羽化、
 *   导航区「列表 / 紧凑双列 / 图标 Dock」切换、面板置顶与隐藏收纳、双向折叠与计数、紧凑密度与快捷键；
 * - 会话状态雷达：标题+正文全文搜索、按状态筛选、变更时间/状态优先排序、日期分组视图（含活跃穿透置顶）；
 * - 左下角持久化提醒栈：完成/异常/待审批/待回复弹窗（需人为关闭、一键跳转、直接审批/直接回复）。
 *
 * Host 侧零工具、零路由、零依赖；保留 `apply()` 作为 bundle patch 的标准挂载点。
 */

export const inject = []

export const name = '@hongmaple0820/dsh-sidebar-layout'

export function apply(ctx) {
  ctx?.logger?.debug?.('dsh-sidebar-layout v2.0: 侧栏调度台与会话雷达全在客户端运行，Host 侧无操作')
}
