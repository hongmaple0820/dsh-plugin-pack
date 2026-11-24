"use strict";
/**
 * @local/dsh-wxmp · Client 半边（web UI）。
 *
 * 在左侧栏注册全局面板行「公众号」，并在 layout 的 `main` 槽上注册 keyed 页面：
 * - 顶栏：三段式滑块导航（文章 / 订阅 / 通知）+ 右侧登录状态胶囊（点击弹出扫码登录 / 账号管理）。
 * - 文章：左栏公众号过滤 + 分类胶囊 + 智能搜索框（支持关键词过滤，粘贴 mp.weixin.qq.com 链接自动识别直读）
 *         + 分页加载更多 + 右侧滑出正文抽屉（完整 Markdown 渲染、一键复制 Markdown 喂 AI、缓存直出/强制刷新）。
 * - 订阅：统一同步/自动更新状态条 + 聚合 RSS 一键复制 + 单搜/批量添加 + 极简订阅卡片
 *         （点击分类胶囊行内编辑、一键复制 RSS、弹窗选范围+7格式导出并自动下载、两步确认退订防误触）。
 * - 通知：Webhook 列表 / URL 校验添加 / 一键测试推送 / 两步确认删除。
 *
 * 约束：只用 `require('react')`/`require('react-dom')`；颜色只用 `--dsw-alias-*` token；
 * 不 iframe、不碰别人的 DOM。数据全走 Host 代理路由 `/api/plugins/wxmp/*`。
 * webServer carrier 只支持 GET/HEAD：所有写操作走 GET + `?_method=...`。
 * 头像/图片一律 `referrerpolicy="no-referrer"`。
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-wxmp',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } = React

    const STYLE_ID = '@local/dsh-wxmp/page.css'
    const PANEL_ID = 'wxmp'

    const CSS = `
/* ── Motion & Design Tokens (unified language) ── */
.wxmp-panel,.wxmp-portal{
  --wx-ease-out:cubic-bezier(0.22,1,0.36,1);
  --wx-ease-spring:cubic-bezier(0.32,0.72,0,1);
  --wx-ease-std:cubic-bezier(0.25,0.1,0.25,1);
  --wx-dur-press:90ms;
  --wx-dur-fast:150ms;
  --wx-dur-med:240ms;
  --wx-dur-sheet:320ms;
}
.wxmp-panel{display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}
.wxmp-page{position:relative;display:flex;flex-direction:column;box-sizing:border-box;width:100%;height:100%;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px}
.wxmp-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;padding:14px 20px 28px}

/* ── Topbar & Sliding Segmented Control ── */
.wxmp-topbar{position:relative;flex:0 0 auto;z-index:3;display:flex;align-items:center;gap:10px;box-sizing:border-box;padding:10px 20px 9px;background:var(--dsw-alias-bg-base);border-bottom:.5px solid var(--dsw-alias-border-l2)}
.wxmp-tabs-wrap{flex:0 1 auto;min-width:0;overflow:hidden}
.wxmp-tabs{position:relative;display:inline-flex;align-items:center;gap:2px;flex-wrap:nowrap;padding:3px;border-radius:var(--dsw-radius-md, 9px);background:var(--dsw-alias-bg-layer-1);border:.5px solid var(--dsw-alias-border-l2)}
.wxmp-tab-pill{position:absolute;top:3px;bottom:3px;left:0;border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l3),0 1px 2px rgba(0,0,0,.04);pointer-events:none;transition:transform var(--wx-dur-med) var(--wx-ease-spring),width var(--wx-dur-med) var(--wx-ease-spring),opacity var(--wx-dur-fast) var(--wx-ease-std);will-change:transform}
.wxmp-tab{position:relative;z-index:1;flex:none;appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:20px;font-weight:500;height:26px;padding:0 12px;border-radius:var(--dsw-radius-sm, 6px);cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:5px;transition:color var(--wx-dur-fast) var(--wx-ease-std),transform var(--wx-dur-press) var(--wx-ease-std)}
.wxmp-tab:hover{color:var(--dsw-alias-label-primary)}
.wxmp-tab:active{transform:scale(0.97)}
.wxmp-tab[aria-selected="true"]{color:var(--dsw-alias-label-primary)}
.wxmp-tab-count{font-size:11px;line-height:16px;padding:0 5px;border-radius:99px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;transition:background-color var(--wx-dur-fast) var(--wx-ease-std),color var(--wx-dur-fast) var(--wx-ease-std)}
.wxmp-tab[aria-selected="true"] .wxmp-tab-count{color:var(--dsw-alias-label-secondary)}
.wxmp-topbar-tools{display:flex;align-items:center;gap:8px;margin-left:auto;flex:0 0 auto;min-width:0}

/* ── Account Pill ── */
.wxmp-account-pill{appearance:none;display:inline-flex;align-items:center;gap:7px;height:30px;box-sizing:border-box;padding:0 10px 0 6px;border:.5px solid var(--dsw-alias-border-l2);border-radius:99px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;max-width:220px;transition:background-color var(--wx-dur-fast) var(--wx-ease-std),border-color var(--wx-dur-fast) var(--wx-ease-std),transform var(--wx-dur-press) var(--wx-ease-std)}
.wxmp-account-pill:hover{background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l3)}
.wxmp-account-pill:active{transform:scale(0.97)}
.wxmp-account-pill.is-unauth{padding:0 12px;border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.wxmp-account-pill-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}
.wxmp-dot{position:relative;flex:none;width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-label-tertiary)}
.wxmp-dot.is-ok{background:var(--dsw-alias-state-success-primary, #16a34a)}
.wxmp-dot.is-ok.is-pulse::after{content:"";position:absolute;inset:-3px;border-radius:50%;border:1.5px solid var(--dsw-alias-state-success-primary, #16a34a);opacity:0;animation:wx-pulse 2.4s var(--wx-ease-out) infinite}
.wxmp-dot.is-warn{background:var(--dsw-alias-state-warn-primary, #d97706)}
.wxmp-dot.is-err{background:var(--dsw-alias-state-error-primary, #dc2626)}
@keyframes wx-pulse{0%{transform:scale(0.75);opacity:.65}70%{transform:scale(1.6);opacity:0}100%{transform:scale(1.6);opacity:0}}

/* ── Buttons, Inputs, Chips ── */
.wxmp-button{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;box-sizing:border-box;padding:0 11px;border:.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;font-weight:500;border-radius:var(--dsw-radius-sm, 6px);cursor:pointer;white-space:nowrap;transition:background-color var(--wx-dur-fast) var(--wx-ease-std),border-color var(--wx-dur-fast) var(--wx-ease-std),color var(--wx-dur-fast) var(--wx-ease-std),transform var(--wx-dur-press) var(--wx-ease-std),opacity var(--wx-dur-fast) var(--wx-ease-std)}
.wxmp-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.wxmp-button:active:not(:disabled){transform:scale(0.97)}
.wxmp-button:disabled{opacity:.5;cursor:default}
.wxmp-button-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-on-brand, #fff)}
.wxmp-button-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-on-brand, #fff);opacity:.9}
.wxmp-button-ghost{border-color:transparent;background:transparent}
.wxmp-button-ghost:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.wxmp-button-danger{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.wxmp-button-danger:hover:not(:disabled){background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-on-brand, #fff)}
.wxmp-button-success{color:var(--dsw-alias-state-success-primary, #16a34a);border-color:var(--dsw-alias-state-success-primary, #16a34a)}
.wxmp-button-sm{height:24px;padding:0 8px;font-size:12px}
.wxmp-button svg,.wxmp-icon{flex:none;width:14px;height:14px}
.wxmp-spin{animation:wx-spin .85s linear infinite}
@keyframes wx-spin{to{transform:rotate(360deg)}}
.wxmp-pop{animation:wx-pop 200ms var(--wx-ease-spring)}
@keyframes wx-pop{0%{transform:scale(0.75);opacity:.4}100%{transform:scale(1);opacity:1}}

.wxmp-search{display:flex;align-items:center;gap:6px;flex:1 1 240px;min-width:160px;height:32px;box-sizing:border-box;padding:0 6px 0 10px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1);transition:border-color var(--wx-dur-fast) var(--wx-ease-std),box-shadow var(--wx-dur-fast) var(--wx-ease-std)}
.wxmp-search:focus-within{border-color:var(--dsw-alias-brand-primary)}
.wxmp-search svg{flex:none;width:14px;height:14px;color:var(--dsw-alias-label-tertiary)}
.wxmp-search input{flex:1 1 auto;min-width:0;border:0;outline:none;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px}
.wxmp-search input::placeholder{color:var(--dsw-alias-label-dimmed)}
.wxmp-input-clear{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-tertiary);width:20px;height:20px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;transition:background-color var(--wx-dur-fast) var(--wx-ease-std),color var(--wx-dur-fast) var(--wx-ease-std)}
.wxmp-input-clear:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}

.wxmp-tab:focus-visible,.wxmp-button:focus-visible,.wxmp-chip:focus-visible,.wxmp-account-pill:focus-visible,.wxmp-article-item:focus-visible,.wxmp-export-fmt:focus-visible,.wxmp-name-btn:focus-visible,.wxmp-cat-tag:focus-visible,.wxmp-input-clear:focus-visible,.wxmp-link:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}

.wxmp-chip{appearance:none;display:inline-flex;align-items:center;gap:5px;height:26px;box-sizing:border-box;padding:0 10px;border:.5px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;border-radius:var(--dsw-radius-sm, 6px);cursor:pointer;white-space:nowrap;transition:background-color var(--wx-dur-fast) var(--wx-ease-std),color var(--wx-dur-fast) var(--wx-ease-std),border-color var(--wx-dur-fast) var(--wx-ease-std),transform var(--wx-dur-press) var(--wx-ease-std)}
.wxmp-chip:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.wxmp-chip:active{transform:scale(0.97)}
.wxmp-chip[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);font-weight:500}
.wxmp-chip-count{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}

/* ── View Transitions & Shimmer Skeleton ── */
.wxmp-view-enter{animation:wx-view-enter 200ms var(--wx-ease-out)}
@keyframes wx-view-enter{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
.wxmp-skeleton{display:flex;flex-direction:column;gap:8px}
.wxmp-skeleton-row{position:relative;overflow:hidden;height:62px;border-radius:var(--dsw-radius-lg, 10px);background:var(--dsw-alias-bg-skeleton, var(--dsw-alias-bg-layer-1));border:.5px solid var(--dsw-alias-border-l1)}
.wxmp-skeleton-row::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent 0%,var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12)) 50%,transparent 100%);transform:translateX(-100%);animation:wx-shimmer 1.35s ease-in-out infinite}
@keyframes wx-shimmer{to{transform:translateX(100%)}}

/* ── Collapsible Grid Container ── */
.wxmp-collapse{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows var(--wx-dur-med) var(--wx-ease-out),opacity var(--wx-dur-fast) var(--wx-ease-std)}
.wxmp-collapse.is-open{grid-template-rows:1fr;opacity:1}
.wxmp-collapse-inner{overflow:hidden;min-height:0}

/* ── Cards & Lists ── */
.wxmp-section{display:flex;flex-direction:column;gap:10px}
.wxmp-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.wxmp-section-label{margin:0;font-size:13px;line-height:20px;font-weight:600;color:var(--dsw-alias-label-primary);display:inline-flex;align-items:center;gap:6px}
.wxmp-meta{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;white-space:nowrap;font-variant-numeric:tabular-nums}
.wxmp-list{display:flex;flex-direction:column;gap:8px}
.wxmp-card{display:flex;align-items:center;gap:12px;padding:11px 14px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg, 10px);background:var(--dsw-alias-bg-layer-1);transition:background-color var(--wx-dur-fast) var(--wx-ease-std),border-color var(--wx-dur-fast) var(--wx-ease-std)}
.wxmp-card:hover{background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l3)}
.wxmp-card-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:3px}
.wxmp-name-row{display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap}
.wxmp-name{font-size:13px;line-height:20px;font-weight:600;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wxmp-name-btn{appearance:none;border:0;background:transparent;padding:0;font:inherit;font-size:13px;line-height:20px;font-weight:600;color:var(--dsw-alias-label-primary);cursor:pointer;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;transition:color var(--wx-dur-fast) var(--wx-ease-std)}
.wxmp-name-btn:hover{color:var(--dsw-alias-brand-primary)}
.wxmp-sub{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
.wxmp-row-actions{display:flex;align-items:center;gap:6px;flex:0 0 auto;flex-wrap:wrap;justify-content:flex-end}

/* ── Avatar with Monogram Fallback ── */
.wxmp-avatar{flex:none;width:36px;height:36px;border-radius:var(--dsw-radius-md, 8px);object-fit:cover;background:var(--dsw-alias-bg-layer-2);display:inline-flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;color:var(--dsw-alias-label-secondary);border:.5px solid var(--dsw-alias-border-l1);user-select:none}
.wxmp-avatar-sm{width:20px;height:20px;border-radius:50%;font-size:10px}
.wxmp-avatar-lg{width:46px;height:46px;border-radius:50%;font-size:18px}

/* ── Category Tag & Inline Editor ── */
.wxmp-cat-tag{appearance:none;display:inline-flex;align-items:center;gap:3px;height:20px;padding:0 7px;border-radius:99px;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:16px;cursor:pointer;transition:background-color var(--wx-dur-fast) var(--wx-ease-std),border-color var(--wx-dur-fast) var(--wx-ease-std),color var(--wx-dur-fast) var(--wx-ease-std)}
.wxmp-cat-tag:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.wxmp-cat-tag.is-empty{border-style:dashed;background:transparent;color:var(--dsw-alias-label-tertiary);opacity:.75}
.wxmp-cat-tag.is-empty:hover{opacity:1}
.wxmp-inline-input{height:22px;width:96px;box-sizing:border-box;padding:0 7px;border:1px solid var(--dsw-alias-brand-primary);border-radius:99px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;line-height:18px;outline:none}

/* ── Status Banner / Onboarding / Empty / Error ── */
.wxmp-status-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 14px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg, 10px);background:var(--dsw-alias-bg-layer-1)}
.wxmp-status-left{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}
.wxmp-banner{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 14px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-lg, 10px);background:var(--dsw-alias-bg-layer-1)}
.wxmp-banner-text{display:flex;flex-direction:column;gap:2px;min-width:0}
.wxmp-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:48px 20px;color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:20px;text-align:center}
.wxmp-state-title{font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary)}
.wxmp-state-error{color:var(--dsw-alias-state-error-primary)}
.wxmp-alert{margin:0;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}

/* ── Articles Split Layout ── */
.wxmp-articles{display:flex;flex:1 1 auto;min-height:0;gap:12px;padding:14px 20px 20px;box-sizing:border-box;overflow:hidden}
.wxmp-articles-side{flex:0 0 196px;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:2px;padding:8px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg, 10px);background:var(--dsw-alias-bg-layer-1)}
.wxmp-articles-side .wxmp-chip{width:100%;justify-content:flex-start;height:30px;padding:0 8px}
.wxmp-articles-side-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 auto;text-align:left}
.wxmp-articles-main{flex:1 1 auto;min-width:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:10px;padding-right:2px}
.wxmp-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.wxmp-chip-bar{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.wxmp-article-item{display:flex;flex-direction:column;gap:5px;padding:12px 14px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg, 10px);background:var(--dsw-alias-bg-layer-1);cursor:pointer;text-align:left;font:inherit;color:inherit;transition:background-color var(--wx-dur-fast) var(--wx-ease-std),border-color var(--wx-dur-fast) var(--wx-ease-std),transform var(--wx-dur-press) var(--wx-ease-std)}
.wxmp-article-item:hover{background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l3)}
.wxmp-article-item:active{transform:scale(0.992)}
.wxmp-article-item.is-active{border-color:var(--dsw-alias-brand-primary)}
.wxmp-article-title{font-size:14px;line-height:21px;font-weight:500;color:var(--dsw-alias-label-primary)}
.wxmp-article-digest{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.wxmp-article-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;font-variant-numeric:tabular-nums}
.wxmp-badge{display:inline-flex;align-items:center;padding:0 6px;border-radius:var(--dsw-radius-xs, 4px);border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:17px}
.wxmp-link{color:var(--dsw-alias-brand-primary);text-decoration:none;cursor:pointer;font-size:12px;line-height:18px}
.wxmp-link:hover{text-decoration:underline}

/* ── Batch Textarea ── */
.wxmp-batch-box{display:flex;flex-direction:column;gap:8px;padding:12px;margin-top:8px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg, 10px);background:var(--dsw-alias-bg-layer-1)}
.wxmp-textarea{width:100%;box-sizing:border-box;min-height:88px;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;resize:vertical;outline:none;transition:border-color var(--wx-dur-fast) var(--wx-ease-std)}
.wxmp-textarea:focus{border-color:var(--dsw-alias-brand-primary)}

/* ── Drawer (Smooth Enter + Exit) ── */
.wxmp-drawer-backdrop{position:fixed;inset:0;z-index:1000;background:var(--dsw-alias-bg-mask-1, rgba(0,0,0,.38));opacity:0;transition:opacity var(--wx-dur-sheet) var(--wx-ease-out)}
.wxmp-drawer-backdrop.is-open{opacity:1}
.wxmp-drawer{position:fixed;top:0;right:0;bottom:0;z-index:1001;width:min(560px,94vw);display:flex;flex-direction:column;background:var(--dsw-alias-bg-layer-1);border-left:.5px solid var(--dsw-alias-border-l2);box-shadow:-12px 0 36px rgba(0,0,0,.14);transform:translateX(100%);transition:transform var(--wx-dur-sheet) var(--wx-ease-spring);will-change:transform}
.wxmp-drawer.is-open{transform:translateX(0)}
.wxmp-drawer-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:.5px solid var(--dsw-alias-border-l2)}
.wxmp-drawer-title{margin:0;font-size:15px;line-height:23px;font-weight:600;color:var(--dsw-alias-label-primary);flex:1 1 auto;min-width:0}
.wxmp-drawer-actions{display:flex;align-items:center;gap:6px;flex:none}
.wxmp-drawer-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:16px 20px 32px;display:flex;flex-direction:column;gap:12px}
.wxmp-drawer-meta{display:flex;align-items:center;gap:10px;flex-wrap:wrap;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;padding-bottom:10px;border-bottom:.5px solid var(--dsw-alias-border-l1)}

/* ── Rich Markdown Typography ── */
.wxmp-md{display:flex;flex-direction:column;gap:10px;color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.78;overflow-wrap:anywhere;animation:wx-view-enter 180ms var(--wx-ease-out)}
.wxmp-md-h1{margin:6px 0 2px;font-size:17px;line-height:26px;font-weight:600;color:var(--dsw-alias-label-primary)}
.wxmp-md-h2{margin:6px 0 2px;font-size:15px;line-height:24px;font-weight:600;color:var(--dsw-alias-label-primary)}
.wxmp-md-h3{margin:4px 0 0;font-size:14px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary)}
.wxmp-md-p{margin:0;color:var(--dsw-alias-label-secondary)}
.wxmp-md-ul,.wxmp-md-ol{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:4px;color:var(--dsw-alias-label-secondary)}
.wxmp-md-quote{margin:0;padding:8px 12px;border-left:2.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-base);border-radius:0 var(--dsw-radius-sm, 6px) var(--dsw-radius-sm, 6px) 0;color:var(--dsw-alias-label-tertiary);font-size:13px}
.wxmp-md-pre{margin:0;padding:10px 12px;border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-base);border:.5px solid var(--dsw-alias-border-l2);overflow-x:auto;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-primary)}
.wxmp-md-code{padding:1px 5px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px}
.wxmp-md-hr{border:0;border-top:.5px solid var(--dsw-alias-border-l2);margin:6px 0}
.wxmp-md-img{display:block;max-width:100%;height:auto;border-radius:var(--dsw-radius-md, 8px);margin:4px 0;background:var(--dsw-alias-bg-layer-2)}

/* ── Modal Sheet (Login / Account / Export) ── */
.wxmp-modal-backdrop{position:fixed;inset:0;z-index:1010;display:flex;align-items:center;justify-content:center;padding:16px;background:var(--dsw-alias-bg-mask-1, rgba(0,0,0,.42));opacity:0;transition:opacity var(--wx-dur-med) var(--wx-ease-out)}
.wxmp-modal-backdrop.is-open{opacity:1}
.wxmp-modal{width:min(460px,100%);max-height:90vh;overflow-y:auto;display:flex;flex-direction:column;gap:14px;padding:18px 20px;box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xl, 14px);background:var(--dsw-alias-bg-layer-1);box-shadow:0 20px 48px rgba(0,0,0,.2);transform:scale(0.96) translateY(8px);opacity:0;transition:transform var(--wx-dur-med) var(--wx-ease-spring),opacity var(--wx-dur-fast) var(--wx-ease-out);will-change:transform,opacity}
.wxmp-modal-backdrop.is-open .wxmp-modal{transform:scale(1) translateY(0);opacity:1}
.wxmp-modal-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.wxmp-modal-title{margin:0;font-size:15px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary)}
.wxmp-qr-stage{display:flex;flex-direction:column;align-items:center;gap:10px;padding:16px 12px;border-radius:var(--dsw-radius-lg, 10px);background:var(--dsw-alias-bg-base);border:.5px solid var(--dsw-alias-border-l1)}
.wxmp-qrcode{width:196px;height:196px;border-radius:var(--dsw-radius-md, 8px);background:#fff;padding:8px;box-sizing:border-box;object-fit:contain;transition:opacity var(--wx-dur-med) var(--wx-ease-out),transform var(--wx-dur-med) var(--wx-ease-spring)}
.wxmp-profile-card{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:var(--dsw-radius-lg, 10px);background:var(--dsw-alias-bg-base);border:.5px solid var(--dsw-alias-border-l1)}
.wxmp-export-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.wxmp-export-fmt{appearance:none;display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);cursor:pointer;text-align:left;font:inherit;transition:border-color var(--wx-dur-fast) var(--wx-ease-std),background-color var(--wx-dur-fast) var(--wx-ease-std),transform var(--wx-dur-press) var(--wx-ease-std)}
.wxmp-export-fmt:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-interactive-bg-hover)}
.wxmp-export-fmt:active:not(:disabled){transform:scale(0.98)}
.wxmp-export-fmt:disabled{opacity:.55;cursor:default}
.wxmp-export-fmt-title{font-size:13px;font-weight:600;line-height:18px}
.wxmp-export-fmt-desc{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}

/* ── Floating Toast ── */
.wxmp-toast-wrap{position:fixed;left:50%;bottom:24px;z-index:1050;transform:translateX(-50%);pointer-events:none}
.wxmp-toast{pointer-events:auto;display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:99px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border:.5px solid var(--dsw-alias-border-l3);box-shadow:0 8px 24px rgba(0,0,0,.16);font-size:12px;line-height:18px;font-weight:500;opacity:0;transform:translateY(10px) scale(0.96);transition:transform var(--wx-dur-med) var(--wx-ease-spring),opacity var(--wx-dur-fast) var(--wx-ease-out);cursor:pointer}
.wxmp-toast.is-open{opacity:1;transform:translateY(0) scale(1)}
.wxmp-toast.is-error{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.wxmp-toast.is-success{border-color:var(--dsw-alias-state-success-primary, #16a34a)}

/* ── Responsive ── */
@media (max-width:900px){
  .wxmp-topbar{padding:8px 14px}
  .wxmp-body{padding:12px 14px 24px}
  .wxmp-articles{flex-direction:column;padding:10px 14px 18px}
  .wxmp-articles-side{flex:0 0 auto;flex-direction:row;overflow-x:auto;overflow-y:hidden;padding:6px 18px 6px 6px;gap:4px;scrollbar-width:none;-webkit-mask-image:linear-gradient(to right,#000 0%,#000 calc(100% - 20px),transparent 100%);mask-image:linear-gradient(to right,#000 0%,#000 calc(100% - 20px),transparent 100%)}
  .wxmp-articles-side::-webkit-scrollbar{display:none}
  .wxmp-articles-side .wxmp-chip{width:auto;flex:none;height:28px}
}
@media (max-width:560px){
  .wxmp-topbar{flex-wrap:wrap;gap:8px}
  .wxmp-topbar-tools{margin-left:auto}
  .wxmp-card{flex-wrap:wrap;align-items:flex-start}
  .wxmp-row-actions{width:100%;justify-content:flex-start;padding-top:4px}
  .wxmp-export-grid{grid-template-columns:1fr}
  .wxmp-drawer{width:100vw}
}

/* ── Reduced Motion ── */
@media (prefers-reduced-motion:reduce){
  .wxmp-panel,.wxmp-panel *,.wxmp-panel *::before,.wxmp-panel *::after,
  .wxmp-portal,.wxmp-portal *,.wxmp-portal *::before,.wxmp-portal *::after{
    animation-duration:0.01ms !important;
    animation-iteration-count:1 !important;
    transition-duration:0.01ms !important;
  }
}
`

    const TABS = [
      { id: 'articles', label: '文章' },
      { id: 'subs', label: '订阅' },
      { id: 'webhooks', label: '通知' },
    ]

    const EXPORT_RANGES = [
      { id: 'all', label: '全部文章' },
      { id: 'days:7', label: '最近 7 天' },
      { id: 'days:30', label: '最近 30 天' },
      { id: 'days:180', label: '最近半年' },
      { id: 'incremental', label: '增量归档' },
    ]

    const EXPORT_FORMATS = [
      { id: 'md', title: 'Markdown 合集', desc: '.zip · 适合喂 AI / Obsidian' },
      { id: 'html', title: 'HTML 单文件', desc: '.html · 带目录，浏览器直看' },
      { id: 'epub', title: 'EPUB 电子书', desc: '.epub · 内嵌图片，离线阅读' },
      { id: 'docx', title: 'Word 文档', desc: '.docx · 可编辑，图片内嵌' },
      { id: 'pdf', title: 'PDF 文档', desc: '.pdf · 固定排版（最多 200 篇）' },
      { id: 'xlsx', title: 'Excel 清单', desc: '.xlsx · 标题 / 作者 / 链接清单表' },
      { id: 'json', title: 'JSON 数据', desc: '.json · 适合二次开发与分析' },
    ]

    const WX_ARTICLE_RE = /^https:\/\/mp\.weixin\.qq\.com\/\S+/i

    /* ── Pure Helpers ── */

    function toMs(ts) {
      const v = Number(ts)
      if (!Number.isFinite(v) || v <= 0) return 0
      return v < 1e11 ? v * 1000 : v
    }

    function relativeTime(ts) {
      const ms = toMs(ts)
      if (!ms) return ''
      const diff = Math.max(0, Date.now() - ms)
      if (diff < 60000) return '刚刚'
      if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前'
      if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前'
      return Math.floor(diff / 86400000) + ' 天前'
    }

    function friendlyDate(tsOrStr) {
      let d = null
      const ms = toMs(tsOrStr)
      if (ms) d = new Date(ms)
      else if (tsOrStr) d = new Date(tsOrStr)
      if (!d || Number.isNaN(d.getTime())) return ''
      const now = new Date()
      const pad = (n) => String(n).padStart(2, '0')
      const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
      const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
      const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
      const dayDiff = Math.round((startToday - startTarget) / 86400000)
      if (dayDiff === 0) return `今天 ${hm}`
      if (dayDiff === 1) return `昨天 ${hm}`
      if (d.getFullYear() === now.getFullYear()) return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    }

    function fullDateTitle(tsOrStr) {
      const ms = toMs(tsOrStr)
      const d = ms ? new Date(ms) : (tsOrStr ? new Date(tsOrStr) : null)
      if (!d || Number.isNaN(d.getTime())) return ''
      return d.toLocaleString('zh-CN', { hour12: false })
    }

    /** 过期时间（支持秒或毫秒）→ 剩余时间与告警级别。 */
    function expireInfo(expireAt) {
      const ms = toMs(expireAt)
      if (!ms) return { text: '', level: 'ok' }
      const left = ms - Date.now()
      if (left <= 0) return { text: '凭证已过期', level: 'err' }
      const hours = Math.floor(left / 3600000)
      const days = Math.floor(hours / 24)
      const remHours = hours % 24
      if (days >= 1) return { text: `剩余 ${days} 天${remHours > 0 ? ` ${remHours} 小时` : ''}`, level: 'ok' }
      if (hours >= 1) return { text: `剩余 ${hours} 小时，建议续期`, level: 'warn' }
      return { text: '即将过期，请重新扫码', level: 'warn' }
    }

    function formatBytes(bytes) {
      const n = Number(bytes)
      if (!Number.isFinite(n) || n <= 0) return ''
      if (n < 1024) return n + ' B'
      if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
      return (n / (1024 * 1024)).toFixed(2) + ' MB'
    }

    function copyText(text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          return navigator.clipboard.writeText(text).then(() => true, () => false)
        }
        const area = document.createElement('textarea')
        area.value = text
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        let ok = false
        try { ok = document.execCommand('copy') } catch { ok = false }
        area.remove()
        return Promise.resolve(ok)
      } catch {
        return Promise.resolve(false)
      }
    }

    async function getJson(path, signal) {
      const response = await fetch(path, { signal, headers: { accept: 'application/json' } })
      const payload = await response.json().catch(() => null)
      if (!response.ok || payload === null || payload.ok !== true) {
        if (payload && payload.loginExpired) {
          throw Object.assign(new Error(payload.error || '微信登录凭证已过期，请重新扫码登录'), { code: 'loginExpired' })
        }
        throw new Error((payload && payload.error) || `请求失败（HTTP ${response.status}）`)
      }
      return payload
    }

    function triggerDownload(url, filename) {
      const a = document.createElement('a')
      a.href = url
      if (filename) a.download = decodeURIComponent(filename)
      a.rel = 'noreferrer'
      document.body.appendChild(a)
      a.click()
      a.remove()
    }

    /* ── Crisp 16x16 SVG Icons ── */

    function Icon({ name, className }) {
      const cls = 'wxmp-icon' + (className ? ' ' + className : '')
      const props = { className: cls, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' }
      if (name === 'search') return h('svg', props, h('circle', { cx: 7, cy: 7, r: 4.5 }), h('path', { d: 'M10.5 10.5L14 14' }))
      if (name === 'refresh') return h('svg', props, h('path', { d: 'M13.5 8a5.5 5.5 0 1 1-1.4-3.7' }), h('path', { d: 'M13.5 2.5v2.8h-2.8' }))
      if (name === 'check') return h('svg', props, h('path', { d: 'M3 8.5l3.2 3.2L13 4.8' }))
      if (name === 'copy') return h('svg', props, h('rect', { x: 5.5, y: 5.5, width: 7.5, height: 8.5, rx: 1.5 }), h('path', { d: 'M3.5 10.5H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h5.5a1 1 0 0 1 1 1v.5' }))
      if (name === 'rss') return h('svg', props, h('circle', { cx: 3.5, cy: 12.5, r: 1, fill: 'currentColor', stroke: 'none' }), h('path', { d: 'M2.5 8a5.5 5.5 0 0 1 5.5 5.5' }), h('path', { d: 'M2.5 3.5a10 10 0 0 1 10 10' }))
      if (name === 'download') return h('svg', props, h('path', { d: 'M8 2.5v7.5' }), h('path', { d: 'M5 7.5L8 10.5l3-3' }), h('path', { d: 'M3 13h10' }))
      if (name === 'close') return h('svg', props, h('path', { d: 'M4 4l8 8M12 4l-8 8' }))
      if (name === 'link') return h('svg', props, h('path', { d: 'M6.5 9.5l3-3' }), h('path', { d: 'M8.5 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1' }), h('path', { d: 'M7.5 11.5l-1 1a2.5 2.5 0 0 1-3.5-3.5l1-1' }))
      if (name === 'external') return h('svg', props, h('path', { d: 'M6 3.5H3.5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V10' }), h('path', { d: 'M9 2.5h4.5V7' }), h('path', { d: 'M13.5 2.5L7.5 8.5' }))
      return null
    }

    /* ── Animated Presence Hook (smooth mount + unmount) ── */

    function useAnimatedOpen(active, duration = 260) {
      const [mounted, setMounted] = useState(active)
      const [open, setOpen] = useState(false)
      useEffect(() => {
        if (active) {
          setMounted(true)
          let raf2 = 0
          const raf1 = window.requestAnimationFrame(() => {
            raf2 = window.requestAnimationFrame(() => setOpen(true))
          })
          return () => {
            window.cancelAnimationFrame(raf1)
            if (raf2) window.cancelAnimationFrame(raf2)
          }
        }
        setOpen(false)
        const timer = window.setTimeout(() => setMounted(false), duration)
        return () => window.clearTimeout(timer)
      }, [active, duration])
      return { mounted, open }
    }

    /* ── Shared Small Components ── */

    function Avatar({ src, alt, size }) {
      const [broken, setBroken] = useState(false)
      useEffect(() => { setBroken(false) }, [src])
      const cls = 'wxmp-avatar' + (size === 'sm' ? ' wxmp-avatar-sm' : size === 'lg' ? ' wxmp-avatar-lg' : '')
      const initial = (alt || '').trim().slice(0, 1).toUpperCase() || '公'
      if (!src || broken) {
        return h('span', { className: cls, 'aria-hidden': 'true' }, initial)
      }
      return h('img', {
        className: cls,
        src,
        alt: alt || '',
        referrerPolicy: 'no-referrer',
        loading: 'lazy',
        onError: () => setBroken(true),
      })
    }

    function Skeleton({ rows = 3 }) {
      return h('div', { className: 'wxmp-skeleton', 'aria-busy': 'true' },
        Array.from({ length: rows }, (_, i) => h('div', { className: 'wxmp-skeleton-row', key: i })))
    }

    function EmptyState({ title, text, action }) {
      return h('div', { className: 'wxmp-state' },
        title ? h('div', { className: 'wxmp-state-title' }, title) : null,
        text ? h('div', null, text) : null,
        action || null)
    }

    function ErrorState({ message, onRetry }) {
      return h('div', { className: 'wxmp-state wxmp-state-error' },
        h('div', null, message || '加载失败'),
        onRetry ? h('button', { className: 'wxmp-button', type: 'button', onClick: onRetry }, '重试') : null)
    }

    /** 两步确认危险按钮：防误触，不弹窗打断。 */
    function ConfirmButton({ label, confirmLabel, busy, onConfirm, size }) {
      const [armed, setArmed] = useState(false)
      useEffect(() => {
        if (!armed) return
        const timer = window.setTimeout(() => setArmed(false), 4000)
        return () => window.clearTimeout(timer)
      }, [armed])

      if (armed) {
        return h(React.Fragment, null,
          h('button', {
            className: 'wxmp-button wxmp-button-danger' + (size === 'sm' ? ' wxmp-button-sm' : ''),
            type: 'button',
            disabled: busy,
            onClick: () => { setArmed(false); onConfirm() },
          }, busy ? '处理中…' : (confirmLabel || '确认')),
          h('button', {
            className: 'wxmp-button wxmp-button-ghost' + (size === 'sm' ? ' wxmp-button-sm' : ''),
            type: 'button',
            disabled: busy,
            onClick: () => setArmed(false),
          }, '取消'))
      }
      return h('button', {
        className: 'wxmp-button wxmp-button-ghost' + (size === 'sm' ? ' wxmp-button-sm' : ''),
        type: 'button',
        disabled: busy,
        onClick: () => setArmed(true),
      }, label)
    }

    function Toast({ toast, onDismiss }) {
      const { mounted, open } = useAnimatedOpen(Boolean(toast && toast.text), 220)
      const [shown, setShown] = useState(toast)
      useEffect(() => { if (toast && toast.text) setShown(toast) }, [toast])
      if (!mounted || !shown) return null
      return ReactDOM.createPortal(
        h('div', { className: 'wxmp-portal wxmp-toast-wrap', role: 'status', 'aria-live': 'polite' },
          h('div', {
            className: 'wxmp-toast' + (open ? ' is-open' : '') + (shown.tone === 'error' ? ' is-error' : shown.tone === 'success' ? ' is-success' : ''),
            onClick: onDismiss,
          },
            shown.tone === 'success' ? h(Icon, { name: 'check' }) : null,
            h('span', null, shown.text))),
        document.body)
    }

    /* ── Rich Markdown Renderer (safe, zero-dep, images no-referrer) ── */

    function renderInline(text) {
      const out = []
      const re = /!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g
      let last = 0
      let match
      let key = 0
      while ((match = re.exec(text)) !== null) {
        if (match.index > last) out.push(text.slice(last, match.index))
        if (match[2]) {
          out.push(h('img', {
            key: 'i' + key++, className: 'wxmp-md-img', src: match[2], alt: match[1] || '',
            referrerPolicy: 'no-referrer', loading: 'lazy',
          }))
        } else if (match[4]) {
          out.push(h('a', {
            key: 'a' + key++, className: 'wxmp-link', href: match[4],
            target: '_blank', rel: 'noreferrer', referrerPolicy: 'no-referrer',
          }, match[3]))
        } else if (match[5]) {
          out.push(h('code', { key: 'c' + key++, className: 'wxmp-md-code' }, match[5]))
        } else if (match[6]) {
          out.push(h('strong', { key: 'b' + key++ }, match[6]))
        } else if (match[7]) {
          out.push(h('em', { key: 'e' + key++ }, match[7]))
        }
        last = re.lastIndex
      }
      if (last < text.length) out.push(text.slice(last))
      return out.length === 1 ? out[0] : out
    }

    function renderMarkdown(text) {
      const lines = String(text || '').split(/\r?\n/)
      const blocks = []
      let list = null // { type: 'ul'|'ol', items: [] }
      let quote = null
      let code = null
      let key = 0

      const flushList = () => {
        if (!list) return
        blocks.push(h(list.type, {
          key: 'l' + key++,
          className: list.type === 'ul' ? 'wxmp-md-ul' : 'wxmp-md-ol',
        }, list.items.map((item, idx) => h('li', { key: idx }, renderInline(item)))))
        list = null
      }
      const flushQuote = () => {
        if (!quote) return
        blocks.push(h('blockquote', { key: 'q' + key++, className: 'wxmp-md-quote' }, renderInline(quote.join(' '))))
        quote = null
      }

      for (const raw of lines) {
        const trimmed = raw.trim()
        if (trimmed.startsWith('```')) {
          if (code !== null) {
            blocks.push(h('pre', { key: 'p' + key++, className: 'wxmp-md-pre' }, h('code', null, code.join('\n'))))
            code = null
          } else {
            flushList(); flushQuote()
            code = []
          }
          continue
        }
        if (code !== null) { code.push(raw); continue }
        if (!trimmed) { flushList(); flushQuote(); continue }

        if (/^---+$/.test(trimmed)) {
          flushList(); flushQuote()
          blocks.push(h('hr', { key: 'hr' + key++, className: 'wxmp-md-hr' }))
        } else if (/^#{1,6}\s+/.test(trimmed)) {
          flushList(); flushQuote()
          const m = trimmed.match(/^(#+)\s+(.*)$/)
          const depth = Math.min(3, m[1].length)
          blocks.push(h('p', { key: 'h' + key++, className: 'wxmp-md-h' + depth }, renderInline(m[2])))
        } else if (trimmed.startsWith('>')) {
          flushList()
          if (!quote) quote = []
          quote.push(trimmed.replace(/^>\s?/, ''))
        } else if (/^[-*]\s+/.test(trimmed)) {
          flushQuote()
          if (!list || list.type !== 'ul') { flushList(); list = { type: 'ul', items: [] } }
          list.items.push(trimmed.replace(/^[-*]\s+/, ''))
        } else if (/^\d+\.\s+/.test(trimmed)) {
          flushQuote()
          if (!list || list.type !== 'ol') { flushList(); list = { type: 'ol', items: [] } }
          list.items.push(trimmed.replace(/^\d+\.\s+/, ''))
        } else {
          flushList(); flushQuote()
          blocks.push(h('p', { key: 't' + key++, className: 'wxmp-md-p' }, renderInline(trimmed)))
        }
      }
      if (code !== null) {
        blocks.push(h('pre', { key: 'p' + key++, className: 'wxmp-md-pre' }, h('code', null, code.join('\n'))))
      }
      flushList()
      flushQuote()
      return h('div', { className: 'wxmp-md' }, blocks)
    }

    /* ── Account / QR Login Modal ── */

    function AccountModal({ active, authState, onClose, onAuthChanged, showToast }) {
      const { mounted, open } = useAnimatedOpen(active, 240)
      const [session, setSession] = useState(null)
      const [qrStatus, setQrStatus] = useState('idle') // idle | loading | pending | scanned | expired | failed | error
      const [qrError, setQrError] = useState('')
      const [logoutBusy, setLogoutBusy] = useState(false)

      const activeRef = useRef(active)
      activeRef.current = active
      const startSeqRef = useRef(0)

      const startLogin = useCallback(async () => {
        const seq = ++startSeqRef.current
        setQrStatus('loading')
        setQrError('')
        try {
          const payload = await getJson('/api/plugins/wxmp/login/start?_method=post')
          if (!activeRef.current || seq !== startSeqRef.current) return
          setSession({ sessionId: payload.sessionId })
          setQrStatus('pending')
        } catch (err) {
          if (!activeRef.current || seq !== startSeqRef.current) return
          setQrStatus('error')
          setQrError(err.message || '获取二维码失败')
        }
      }, [])

      // 打开弹窗且未登录时，直接自动拉二维码（省去多点一次「开始登录」）
      useEffect(() => {
        if (!active) {
          setSession(null)
          setQrStatus('idle')
          setQrError('')
          return
        }
        if (authState.status !== 'logged_in') {
          startLogin()
        }
      }, [active, authState.status, startLogin])

      // 二维码轮询
      useEffect(() => {
        if (!active || !session || !session.sessionId) return
        const controller = new AbortController()
        let alive = true
        let timer = 0
        const poll = () => {
          getJson(`/api/plugins/wxmp/login/status?sessionId=${encodeURIComponent(session.sessionId)}`, controller.signal)
            .then((payload) => {
              if (!alive) return
              const s = payload.status || 'pending'
              if (s === 'logged_in') {
                setSession(null)
                setQrStatus('idle')
                onAuthChanged({
                  status: 'logged_in',
                  nickname: payload.nickname,
                  headImg: payload.headImg,
                  expireAt: payload.expireAt,
                })
                showToast('登录成功', 'success')
                onClose()
              } else if (s === 'expired' || s === 'failed') {
                setQrStatus(s)
                setSession(null)
              } else {
                setQrStatus(s)
                timer = window.setTimeout(poll, 2000)
              }
            })
            .catch((err) => {
              if (!alive || (err && err.name === 'AbortError')) return
              setQrStatus('error')
              setQrError(err.message || '登录状态查询失败')
              setSession(null)
            })
        }
        poll()
        return () => { alive = false; controller.abort(); window.clearTimeout(timer) }
      }, [active, session, onAuthChanged, onClose, showToast])

      useEffect(() => {
        if (!active) return
        const onKey = (e) => { if (e.key === 'Escape') onClose() }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [active, onClose])

      const logout = useCallback(async () => {
        setLogoutBusy(true)
        try {
          await getJson('/api/plugins/wxmp/login/logout?_method=post')
          onAuthChanged({ status: 'none', nickname: '', headImg: '', expireAt: 0 })
          showToast('已退出登录', 'info')
        } catch (err) {
          showToast(err.message || '退出失败', 'error')
        } finally {
          setLogoutBusy(false)
        }
      }, [onAuthChanged, showToast])

      if (!mounted) return null
      const loggedIn = authState.status === 'logged_in' && !session && qrStatus === 'idle'
      const exp = expireInfo(authState.expireAt)

      return ReactDOM.createPortal(
        h('div', {
          className: 'wxmp-portal wxmp-modal-backdrop' + (open ? ' is-open' : ''),
          onClick: onClose,
        },
          h('div', {
            className: 'wxmp-modal',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': loggedIn ? '公众平台账号' : '扫码登录微信公众平台',
            onClick: (e) => e.stopPropagation(),
          },
            h('div', { className: 'wxmp-modal-head' },
              h('h3', { className: 'wxmp-modal-title' }, loggedIn ? '公众平台账号' : '扫码登录微信公众平台'),
              h('button', { className: 'wxmp-button wxmp-button-ghost wxmp-button-sm', type: 'button', onClick: onClose, 'aria-label': '关闭' }, h(Icon, { name: 'close' }))),
            loggedIn
              ? h(React.Fragment, null,
                  h('div', { className: 'wxmp-profile-card' },
                    h(Avatar, { src: authState.headImg, alt: authState.nickname, size: 'lg' }),
                    h('div', { className: 'wxmp-card-main' },
                      h('span', { className: 'wxmp-name' }, authState.nickname || '已登录公众号'),
                      h('span', { className: 'wxmp-sub' }, exp.text || '凭证有效（约 4 天）'))),
                  h('span', { className: 'wxmp-sub', style: { whiteSpace: 'normal' } }, '凭证由微信公众平台签发，约 4 天过期。续期或切换账号可直接重新扫码。'),
                  h('div', { className: 'wxmp-row-actions' },
                    h('button', { className: 'wxmp-button', type: 'button', onClick: startLogin }, '重新扫码续期'),
                    h(ConfirmButton, { label: '退出登录', confirmLabel: '确认退出', busy: logoutBusy, onConfirm: logout })))
              : h('div', { className: 'wxmp-qr-stage' },
                  qrStatus === 'loading'
                    ? h('div', { className: 'wxmp-state', style: { padding: '56px 0' } }, '正在生成二维码…')
                    : session && (qrStatus === 'pending' || qrStatus === 'scanned')
                      ? h(React.Fragment, null,
                          h('img', {
                            className: 'wxmp-qrcode',
                            src: `/api/plugins/wxmp/login/qrcode?sessionId=${encodeURIComponent(session.sessionId)}`,
                            alt: '微信公众平台登录二维码',
                            referrerPolicy: 'no-referrer',
                          }),
                          h('div', { className: 'wxmp-name', style: { marginTop: '4px' } },
                            qrStatus === 'scanned' ? '已扫码，请在手机上点确认' : '用公众号管理员微信扫码'),
                          h('span', { className: 'wxmp-sub' }, '登录后可搜索、订阅并同步任意公众号文章'))
                      : h('div', { className: 'wxmp-state', style: { padding: '28px 0' } },
                          h('div', { className: qrStatus === 'error' || qrStatus === 'failed' ? 'wxmp-state-error' : '' },
                            qrStatus === 'expired' ? '二维码已过期' : (qrError || '登录未完成，请重试')),
                          h('button', { className: 'wxmp-button wxmp-button-primary', type: 'button', onClick: startLogin }, '刷新二维码'))))),
        document.body)
    }

    /* ── Export Modal (Time Range + 7 Formats + Auto Download) ── */

    function ExportModal({ target, onClose, showToast }) {
      const { mounted, open } = useAnimatedOpen(Boolean(target), 240)
      const [shown, setShown] = useState(target)
      const [range, setRange] = useState('all')
      const [busyFmt, setBusyFmt] = useState('')
      const [result, setResult] = useState(null) // { info, downloadPath, filename }
      const [error, setError] = useState('')

      const exportSeqRef = useRef(0)
      useEffect(() => {
        exportSeqRef.current += 1
        if (target) {
          setShown(target)
          setRange('all')
          setBusyFmt('')
          setResult(null)
          setError('')
        }
      }, [target])

      useEffect(() => {
        if (!target) return
        const onKey = (e) => { if (e.key === 'Escape') onClose() }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [target, onClose])

      const runExport = useCallback(async (format) => {
        if (!shown || !shown.fakeid) return
        const seq = ++exportSeqRef.current
        setBusyFmt(format)
        setError('')
        setResult(null)
        try {
          const url = `/api/plugins/wxmp/export/${encodeURIComponent(shown.fakeid)}.${format}?_method=prepare&range=${encodeURIComponent(range)}`
          const payload = await getJson(url)
          if (seq !== exportSeqRef.current) return
          const sizeStr = formatBytes(payload.bytes)
          const info = `已生成 ${payload.count} 篇${payload.truncated ? '（已截断）' : ''}${sizeStr ? ' · ' + sizeStr : ''}`
          setResult({ info, downloadPath: payload.downloadPath, filename: payload.filename })
          if (payload.downloadPath) {
            triggerDownload(payload.downloadPath, payload.filename)
          }
          showToast(`${shown.nickname || shown.fakeid} 导出成功（${payload.count} 篇）`, 'success')
        } catch (err) {
          if (seq !== exportSeqRef.current) return
          setError(err.message || '导出失败')
        } finally {
          if (seq === exportSeqRef.current) setBusyFmt('')
        }
      }, [shown, range, showToast])

      if (!mounted || !shown) return null
      return ReactDOM.createPortal(
        h('div', {
          className: 'wxmp-portal wxmp-modal-backdrop' + (open ? ' is-open' : ''),
          onClick: onClose,
        },
          h('div', {
            className: 'wxmp-modal',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': '导出文章',
            onClick: (e) => e.stopPropagation(),
          },
            h('div', { className: 'wxmp-modal-head' },
              h('h3', { className: 'wxmp-modal-title' }, `导出「${shown.nickname || shown.fakeid}」`),
              h('button', { className: 'wxmp-button wxmp-button-ghost wxmp-button-sm', type: 'button', onClick: onClose, 'aria-label': '关闭' }, h(Icon, { name: 'close' }))),
            h('span', { className: 'wxmp-sub', style: { whiteSpace: 'normal' } },
              `纯读本地库（当前共 ${shown.articleCount || 0} 篇），不触发微信抓取。`),
            h('div', { className: 'wxmp-section', style: { gap: '6px' } },
              h('span', { className: 'wxmp-meta' }, '时间范围'),
              h('div', { className: 'wxmp-chip-bar' },
                EXPORT_RANGES.map((r) =>
                  h('button', {
                    key: r.id,
                    type: 'button',
                    className: 'wxmp-chip',
                    'aria-pressed': range === r.id,
                    disabled: Boolean(busyFmt),
                    onClick: () => setRange(r.id),
                  }, r.label)))),
            h('div', { className: 'wxmp-section', style: { gap: '6px' } },
              h('span', { className: 'wxmp-meta' }, '选择格式（点击即生成并下载）'),
              h('div', { className: 'wxmp-export-grid' },
                EXPORT_FORMATS.map((fmt) =>
                  h('button', {
                    key: fmt.id,
                    type: 'button',
                    className: 'wxmp-export-fmt',
                    disabled: Boolean(busyFmt),
                    onClick: () => runExport(fmt.id),
                  },
                    h('span', { className: 'wxmp-export-fmt-title' },
                      busyFmt === fmt.id ? '生成中…' : fmt.title),
                    h('span', { className: 'wxmp-export-fmt-desc' }, fmt.desc))))),
            error ? h('p', { className: 'wxmp-alert' }, error) : null,
            result ? h('div', { className: 'wxmp-status-bar' },
              h('span', { className: 'wxmp-sub', style: { color: 'var(--dsw-alias-label-primary)' } }, result.info),
              result.downloadPath ? h('a', {
                className: 'wxmp-link',
                href: result.downloadPath,
                download: result.filename ? decodeURIComponent(result.filename) : undefined,
                rel: 'noreferrer',
              }, '重新下载 ↗') : null) : null)),
        document.body)
    }

    /* ── Article Reader Drawer (Smooth Slide + Copy Markdown for AI) ── */

    function ArticleDrawer({ target, onClose, showToast }) {
      const { mounted, open } = useAnimatedOpen(Boolean(target), 320)
      const [shown, setShown] = useState(target)
      const [state, setState] = useState({ status: 'idle', article: null, error: '' })
      const [fetchReq, setFetchReq] = useState({ link: '', force: false, nonce: 0 })
      const [copied, setCopied] = useState(false)
      const copyTimerRef = useRef(0)

      useEffect(() => () => window.clearTimeout(copyTimerRef.current), [])

      useEffect(() => {
        if (target) {
          setShown(target)
          setCopied(false)
          const url = target.sourceUrl || target.link || ''
          setFetchReq((prev) => ({ link: url, force: false, nonce: prev.nonce + 1 }))
        }
      }, [target])

      useEffect(() => {
        if (!target || !fetchReq.nonce) return
        const url = fetchReq.link
        if (!url) { setState({ status: 'error', article: null, error: '缺少文章链接' }); return }
        const controller = new AbortController()
        let alive = true
        setState({ status: 'loading', article: null, error: '' })
        const qs = `/api/plugins/wxmp/article?link=${encodeURIComponent(url)}` + (fetchReq.force ? '&refresh=1' : '')
        getJson(qs, controller.signal)
          .then((payload) => { if (alive) setState({ status: 'ready', article: payload.article || null, error: '' }) })
          .catch((err) => {
            if (!alive || (err && err.name === 'AbortError')) return
            setState({ status: 'error', article: null, error: err.message || '加载失败' })
          })
        return () => { alive = false; controller.abort() }
      }, [target, fetchReq])

      useEffect(() => {
        if (!target) return
        const onKey = (e) => { if (e.key === 'Escape') onClose() }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [target, onClose])

      const copyMarkdown = useCallback(async () => {
        const art = state.article
        if (!art) return
        const title = art.title || (shown && shown.title) || '微信公众号文章'
        const meta = [
          art.author || (shown && shown.author) ? `作者：${art.author || shown.author}` : '',
          art.publishTimeStr || (shown && shown.publishTimeStr) ? `发布时间：${fullDateTitle(art.publishTime || art.publishTimeStr || shown.publishTime || shown.publishTimeStr)}` : '',
          art.sourceUrl || (shown && (shown.sourceUrl || shown.link)) ? `原文：${art.sourceUrl || shown.sourceUrl || shown.link}` : '',
        ].filter(Boolean).join(' | ')
        const fullMd = `# ${title}\n\n${meta ? `> ${meta}\n\n` : ''}${art.markdown || ''}`.trim()
        const ok = await copyText(fullMd)
        if (!ok) { showToast('复制失败', 'error'); return }
        setCopied(true)
        showToast('已复制 Markdown，可直接粘贴给 AI', 'success')
        window.clearTimeout(copyTimerRef.current)
        copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000)
      }, [state.article, shown, showToast])

      if (!mounted || !shown) return null
      const art = state.article
      const title = (art && art.title) || shown.title || '文章正文'
      const author = (art && art.author) || shown.author || ''
      const timeVal = (art && (art.publishTime || art.publishTimeStr)) || shown.publishTime || shown.publishTimeStr
      const sourceUrl = (art && art.sourceUrl) || shown.sourceUrl || shown.link

      return ReactDOM.createPortal(
        h('div', { className: 'wxmp-portal' },
          h('div', { className: 'wxmp-drawer-backdrop' + (open ? ' is-open' : ''), onClick: onClose }),
          h('aside', {
            className: 'wxmp-drawer' + (open ? ' is-open' : ''),
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': '文章正文',
          },
            h('div', { className: 'wxmp-drawer-head' },
              h('h3', { className: 'wxmp-drawer-title' }, title),
              h('div', { className: 'wxmp-drawer-actions' },
                state.status === 'ready' && art && art.markdown
                  ? h('button', {
                      className: 'wxmp-button wxmp-button-sm' + (copied ? ' wxmp-button-success' : ''),
                      type: 'button',
                      onClick: copyMarkdown,
                      title: '复制带元数据的 Markdown 正文，方便直接发给 AI 阅读',
                    },
                      h(Icon, { name: copied ? 'check' : 'copy', className: copied ? 'wxmp-pop' : '' }),
                      copied ? '已复制' : '复制 MD')
                  : null,
                state.status === 'ready' && art && art.cached
                  ? h('button', {
                      className: 'wxmp-button wxmp-button-ghost wxmp-button-sm',
                      type: 'button',
                      title: '从微信重新抓取最新正文',
                      onClick: () => setFetchReq((prev) => ({ link: prev.link, force: true, nonce: prev.nonce + 1 })),
                    }, h(Icon, { name: 'refresh' }))
                  : null,
                h('button', {
                  className: 'wxmp-button wxmp-button-ghost wxmp-button-sm',
                  type: 'button',
                  onClick: onClose,
                  'aria-label': '关闭',
                }, h(Icon, { name: 'close' })))),
            h('div', { className: 'wxmp-drawer-body' },
              h('div', { className: 'wxmp-drawer-meta' },
                author ? h('span', null, author) : null,
                timeVal ? h('span', { title: fullDateTitle(timeVal) }, friendlyDate(timeVal)) : null,
                art && art.cached ? h('span', { className: 'wxmp-badge' }, '本地缓存') : null,
                sourceUrl ? h('a', {
                  className: 'wxmp-link',
                  href: sourceUrl,
                  target: '_blank',
                  rel: 'noreferrer',
                  referrerPolicy: 'no-referrer',
                  style: { marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '3px' },
                }, '查看原文', h(Icon, { name: 'external' })) : null),
              state.status === 'loading' ? h(Skeleton, { rows: 5 })
                : state.status === 'error' ? h(ErrorState, { message: state.error, onRetry: () => setFetchReq((prev) => ({ ...prev, nonce: prev.nonce + 1 })) })
                : art && art.markdown ? renderMarkdown(art.markdown)
                : h(EmptyState, { text: '正文为空，可点右上角查看原文。' })))),
        document.body)
    }

    /* ── Tab 1: Articles ── */

    function ArticlesTab({
      subscriptions, authState, selectedAccount, onSelectAccount,
      activeArticle, onOpenArticle, onSync, syncing, refreshSignal,
      onOpenLogin, onGoSubs, showToast,
    }) {
      const [catFilter, setCatFilter] = useState('')
      const [inputText, setInputText] = useState('')
      const [debouncedKw, setDebouncedKw] = useState('')
      const [state, setState] = useState({ status: 'loading', articles: [], nextSince: null, loadingMore: false, error: '' })
      const [nonce, setNonce] = useState(0)
      const filterVerRef = useRef(0)

      const subById = useMemo(() => new Map((subscriptions || []).map((s) => [String(s.fakeid), s])), [subscriptions])
      const categories = useMemo(() => {
        const set = []
        for (const s of subscriptions || []) {
          const c = String(s.category || '').trim()
          if (c && !set.includes(c)) set.push(c)
        }
        return set
      }, [subscriptions])

      // 自动清理失效的筛选条件，防止用户被困在空态
      useEffect(() => {
        if (selectedAccount && subscriptions && subscriptions.length > 0 && !subById.has(String(selectedAccount))) {
          onSelectAccount('')
        }
      }, [selectedAccount, subscriptions, subById, onSelectAccount])

      useEffect(() => {
        if (catFilter && !categories.includes(catFilter)) setCatFilter('')
      }, [catFilter, categories])

      const trimmedInput = inputText.trim()
      const isWechatUrl = WX_ARTICLE_RE.test(trimmedInput)

      // 搜索关键词防抖 200ms；粘贴微信链接时不触发列表重查
      useEffect(() => {
        if (isWechatUrl) return
        if (!trimmedInput) { setDebouncedKw(''); return }
        const timer = window.setTimeout(() => setDebouncedKw(trimmedInput), 200)
        return () => window.clearTimeout(timer)
      }, [trimmedInput, isWechatUrl])

      // 切到某个具体公众号时，清空分类过滤避免冲突
      const pickAccount = useCallback((fakeid) => {
        onSelectAccount(fakeid)
        if (fakeid) setCatFilter('')
      }, [onSelectAccount])

      useEffect(() => {
        const ver = ++filterVerRef.current
        const controller = new AbortController()
        let alive = true
        setState((prev) => ({ ...prev, status: prev.articles.length ? 'ready' : 'loading', loadingMore: false, error: '' }))
        const params = new URLSearchParams({ limit: '50' })
        if (selectedAccount) params.set('fakeid', selectedAccount)
        if (catFilter) params.set('category', catFilter)
        if (debouncedKw) params.set('keyword', debouncedKw)
        getJson(`/api/plugins/wxmp/articles?${params.toString()}`, controller.signal)
          .then((payload) => {
            if (!alive || ver !== filterVerRef.current) return
            setState({
              status: 'ready',
              articles: Array.isArray(payload.articles) ? payload.articles : [],
              nextSince: payload.nextSince || null,
              loadingMore: false,
              error: '',
            })
          })
          .catch((err) => {
            if (!alive || ver !== filterVerRef.current || (err && err.name === 'AbortError')) return
            setState({ status: 'error', articles: [], nextSince: null, loadingMore: false, error: err.message || '加载失败' })
          })
        return () => { alive = false; controller.abort() }
      }, [selectedAccount, catFilter, debouncedKw, nonce, refreshSignal])

      const loadMore = useCallback(async () => {
        if (!state.nextSince || state.loadingMore) return
        const ver = filterVerRef.current
        setState((prev) => ({ ...prev, loadingMore: true }))
        try {
          const params = new URLSearchParams({ limit: '50', since: String(state.nextSince) })
          if (selectedAccount) params.set('fakeid', selectedAccount)
          if (catFilter) params.set('category', catFilter)
          if (debouncedKw) params.set('keyword', debouncedKw)
          const payload = await getJson(`/api/plugins/wxmp/articles?${params.toString()}`)
          if (ver !== filterVerRef.current) return
          const more = Array.isArray(payload.articles) ? payload.articles : []
          setState((prev) => {
            const seen = new Set(prev.articles.map((a) => a.link))
            const merged = [...prev.articles, ...more.filter((a) => !seen.has(a.link))]
            return { ...prev, articles: merged, nextSince: payload.nextSince || null, loadingMore: false }
          })
        } catch (err) {
          if (ver !== filterVerRef.current) return
          setState((prev) => ({ ...prev, loadingMore: false }))
          showToast((err && err.message) || '加载更多失败', 'error')
        }
      }, [state.nextSince, state.loadingMore, selectedAccount, catFilter, debouncedKw, showToast])

      const openPastedUrl = useCallback(() => {
        if (!isWechatUrl) return
        onOpenArticle({ title: '正在读取公众号文章…', link: trimmedInput, sourceUrl: trimmedInput })
      }, [isWechatUrl, trimmedInput, onOpenArticle])

      const totalCount = useMemo(() => (subscriptions || []).reduce((sum, s) => sum + (s.articleCount || 0), 0), [subscriptions])

      return h('div', { className: 'wxmp-articles wxmp-view-enter' },
        subscriptions && subscriptions.length > 0
          ? h('nav', { className: 'wxmp-articles-side', 'aria-label': '公众号筛选' },
              h('button', {
                className: 'wxmp-chip',
                type: 'button',
                'aria-pressed': selectedAccount === '',
                onClick: () => pickAccount(''),
              },
                h('span', { className: 'wxmp-articles-side-name' }, '全部文章'),
                totalCount > 0 ? h('span', { className: 'wxmp-chip-count' }, totalCount) : null),
              subscriptions.map((entry) =>
                h('button', {
                  key: entry.fakeid,
                  className: 'wxmp-chip',
                  type: 'button',
                  'aria-pressed': selectedAccount === entry.fakeid,
                  title: entry.nickname || entry.fakeid,
                  onClick: () => pickAccount(entry.fakeid),
                },
                  h(Avatar, { src: entry.headImg, alt: entry.nickname, size: 'sm' }),
                  h('span', { className: 'wxmp-articles-side-name' }, entry.nickname || entry.fakeid),
                  entry.articleCount > 0 ? h('span', { className: 'wxmp-chip-count' }, entry.articleCount) : null)))
          : null,
        h('div', { className: 'wxmp-articles-main' },
          h('div', { className: 'wxmp-toolbar' },
            h('div', { className: 'wxmp-search' },
              h(Icon, { name: isWechatUrl ? 'link' : 'search' }),
              h('input', {
                type: 'text',
                value: inputText,
                placeholder: '搜索文章，或粘贴微信文章链接直接阅读',
                'aria-label': '搜索文章或粘贴微信文章链接',
                spellCheck: false,
                onChange: (e) => setInputText(e.target.value),
                onKeyDown: (e) => {
                  if (e.key === 'Enter' && isWechatUrl) openPastedUrl()
                  if (e.key === 'Escape') { e.stopPropagation(); setInputText('') }
                },
              }),
              inputText ? h('button', {
                className: 'wxmp-input-clear',
                type: 'button',
                'aria-label': '清空',
                onClick: () => setInputText(''),
              }, h(Icon, { name: 'close' })) : null,
              isWechatUrl ? h('button', {
                className: 'wxmp-button wxmp-button-primary wxmp-button-sm',
                type: 'button',
                onClick: openPastedUrl,
              }, '直接阅读') : null),
            subscriptions && subscriptions.length > 0
              ? h('button', {
                  className: 'wxmp-button',
                  type: 'button',
                  disabled: syncing,
                  onClick: onSync,
                  title: '同步所有订阅的最新文章与正文',
                },
                  h(Icon, { name: 'refresh', className: syncing ? 'wxmp-spin' : '' }),
                  syncing ? '同步中…' : '同步')
              : null),
          categories.length > 0 && !selectedAccount
            ? h('div', { className: 'wxmp-chip-bar', 'aria-label': '按分类筛选' },
                h('button', { className: 'wxmp-chip', type: 'button', 'aria-pressed': catFilter === '', onClick: () => setCatFilter('') }, '全部分类'),
                categories.map((cat) =>
                  h('button', { key: cat, className: 'wxmp-chip', type: 'button', 'aria-pressed': catFilter === cat, onClick: () => setCatFilter(cat) }, cat)))
            : null,
          state.status === 'loading' ? h(Skeleton, { rows: 4 })
            : state.status === 'error' ? h(ErrorState, { message: state.error, onRetry: () => setNonce((v) => v + 1) })
            : state.articles.length === 0
              ? (subscriptions && subscriptions.length > 0
                  ? (() => {
                      const hasFilter = Boolean(debouncedKw || catFilter)
                      return h(EmptyState, {
                        title: hasFilter ? '没有匹配的文章' : '还没有同步到文章',
                        text: hasFilter ? '换个关键词或分类试试，或清空筛选。' : '点右上角「同步」拉取已订阅公众号的最新文章。',
                        action: hasFilter
                          ? h('button', { className: 'wxmp-button', type: 'button', onClick: () => { setInputText(''); setDebouncedKw(''); setCatFilter('') } }, '清空筛选')
                          : h('button', { className: 'wxmp-button wxmp-button-primary', type: 'button', disabled: syncing, onClick: onSync }, syncing ? '同步中…' : '立即同步'),
                      })
                    })()
                  : h(EmptyState, {
                      title: authState.status === 'logged_in' ? '还没有订阅公众号' : '开始使用公众号助手',
                      text: authState.status === 'logged_in'
                        ? '去「订阅」搜索关注公众号，或直接在上方粘贴任意微信文章链接阅读。'
                        : '扫码登录后可搜索并自动同步公众号；不登录也可以在上方直接粘贴微信文章链接阅读。',
                      action: authState.status === 'logged_in'
                        ? h('button', { className: 'wxmp-button wxmp-button-primary', type: 'button', onClick: onGoSubs }, '去添加订阅')
                        : h('button', { className: 'wxmp-button wxmp-button-primary', type: 'button', onClick: onOpenLogin }, '扫码登录'),
                    }))
              : h(React.Fragment, null,
                  h('div', { className: 'wxmp-list' }, state.articles.map((article) => {
                    const sub = subById.get(String(article.fakeid))
                    const isActive = activeArticle && activeArticle.link === article.link
                    const timeStr = friendlyDate(article.publishTime || article.publishTimeStr)
                    return h('div', {
                      key: article.link || article.id,
                      className: 'wxmp-article-item' + (isActive ? ' is-active' : ''),
                      role: 'button',
                      tabIndex: 0,
                      onClick: () => onOpenArticle(article),
                      onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpenArticle(article) } },
                    },
                      h('span', { className: 'wxmp-article-title' }, article.title || '（无标题）'),
                      article.digest ? h('p', { className: 'wxmp-article-digest' }, article.digest) : null,
                      h('div', { className: 'wxmp-article-meta' },
                        sub ? h('span', null, sub.nickname || article.fakeid) : null,
                        article.author && (!sub || article.author !== sub.nickname) ? h('span', null, article.author) : null,
                        timeStr ? h('span', { title: fullDateTitle(article.publishTime || article.publishTimeStr) }, timeStr) : null,
                        article.hasContent ? h('span', { className: 'wxmp-badge' }, '已缓存') : null,
                        article.sourceUrl ? h('a', {
                          className: 'wxmp-link',
                          href: article.sourceUrl,
                          target: '_blank',
                          rel: 'noreferrer',
                          referrerPolicy: 'no-referrer',
                          style: { marginLeft: 'auto' },
                          onClick: (e) => e.stopPropagation(),
                        }, '原文 ↗') : null))
                  })),
                  state.nextSince
                    ? h('div', { style: { display: 'flex', justifyContent: 'center', paddingTop: '4px' } },
                        h('button', {
                          className: 'wxmp-button',
                          type: 'button',
                          disabled: state.loadingMore,
                          onClick: loadMore,
                        }, state.loadingMore ? '加载中…' : '加载更多'))
                    : null)))
    }

    /* ── Inline Category Pill Editor ── */

    function CategoryTag({ value, busy, onSave }) {
      const [editing, setEditing] = useState(false)
      const [draft, setDraft] = useState(value || '')
      const inputRef = useRef(null)

      useEffect(() => { setDraft(value || '') }, [value])
      useEffect(() => {
        if (editing && inputRef.current) {
          inputRef.current.focus()
          inputRef.current.select()
        }
      }, [editing])

      const commit = useCallback(() => {
        setEditing(false)
        const next = draft.trim()
        if (next !== (value || '').trim()) onSave(next)
      }, [draft, value, onSave])

      if (editing) {
        return h('input', {
          ref: inputRef,
          className: 'wxmp-inline-input',
          type: 'text',
          value: draft,
          placeholder: '输入分类回车',
          'aria-label': '编辑分类',
          maxLength: 32,
          spellCheck: false,
          onChange: (e) => setDraft(e.target.value),
          onBlur: commit,
          onKeyDown: (e) => {
            if (e.key === 'Enter') { e.preventDefault(); commit() }
            if (e.key === 'Escape') { e.stopPropagation(); setDraft(value || ''); setEditing(false) }
          },
        })
      }
      return h('button', {
        type: 'button',
        className: 'wxmp-cat-tag' + (value ? '' : ' is-empty'),
        disabled: busy,
        title: value ? '点击修改分类' : '点击添加分类',
        onClick: () => setEditing(true),
      }, busy ? '保存中…' : (value || '+ 分类'))
    }

    /* ── Tab 2: Subscriptions ── */

    function SubsTab({
      subscriptions, subsState, authState, onReloadSubs, onSync, syncing,
      pollStatus, pollBusy, onPollToggle, onOpenLogin, onOpenExport, onJumpAccount, showToast,
    }) {
      const [query, setQuery] = useState('')
      const [results, setResults] = useState(null)
      const [searching, setSearching] = useState(false)
      const [searchError, setSearchError] = useState('')
      const [searchNeedsLogin, setSearchNeedsLogin] = useState(false)
      const [busyId, setBusyId] = useState('')
      const [catBusy, setCatBusy] = useState('')
      const [catFilter, setCatFilter] = useState('')
      const [copiedId, setCopiedId] = useState('')
      const [batchOpen, setBatchOpen] = useState(false)
      const [batchText, setBatchText] = useState('')
      const [batchBusy, setBatchBusy] = useState(false)
      const [batchReport, setBatchReport] = useState(null)

      const subscribedIds = useMemo(() => new Set((subscriptions || []).map((s) => s.fakeid)), [subscriptions])
      const categories = useMemo(() => {
        const list = []
        for (const s of subscriptions || []) {
          const c = String(s.category || '').trim()
          if (c && !list.includes(c)) list.push(c)
        }
        return list
      }, [subscriptions])

      const searchSeqRef = useRef(0)
      const copyTimerRef = useRef(0)
      useEffect(() => () => window.clearTimeout(copyTimerRef.current), [])

      useEffect(() => {
        if (catFilter && !categories.includes(catFilter)) setCatFilter('')
      }, [catFilter, categories])

      const visibleSubs = useMemo(() => {
        if (!catFilter) return subscriptions || []
        return (subscriptions || []).filter((s) => String(s.category || '').trim() === catFilter)
      }, [subscriptions, catFilter])

      const search = useCallback(async (text) => {
        const q = (text || '').trim()
        if (!q) return
        const seq = ++searchSeqRef.current
        setSearching(true)
        setSearchError('')
        setSearchNeedsLogin(false)
        try {
          const payload = await getJson(`/api/plugins/wxmp/search?query=${encodeURIComponent(q)}`)
          if (seq !== searchSeqRef.current) return
          setResults(Array.isArray(payload.list) ? payload.list : [])
        } catch (err) {
          if (seq !== searchSeqRef.current) return
          setSearchError(err.message || '搜索失败')
          setSearchNeedsLogin(err && err.code === 'loginExpired')
          setResults(null)
        } finally {
          if (seq === searchSeqRef.current) setSearching(false)
        }
      }, [])

      const subscribe = useCallback(async (entry) => {
        if (!entry || !entry.fakeid) return
        setBusyId(entry.fakeid)
        try {
          const params = new URLSearchParams({
            _method: 'post',
            fakeid: entry.fakeid,
            nickname: entry.nickname || '',
            alias: entry.alias || '',
            headImg: entry.headImg || entry.roundHeadImg || '',
          })
          await getJson(`/api/plugins/wxmp/subscribe?${params.toString()}`)
          showToast(`已订阅「${entry.nickname || entry.fakeid}」`, 'success')
          onReloadSubs()
        } catch (err) {
          showToast(err.message || '订阅失败', 'error')
        } finally {
          setBusyId('')
        }
      }, [onReloadSubs, showToast])

      const unsubscribe = useCallback(async (entry) => {
        if (!entry || !entry.fakeid) return
        setBusyId(entry.fakeid)
        try {
          await getJson(`/api/plugins/wxmp/subscribe?_method=delete&fakeid=${encodeURIComponent(entry.fakeid)}`)
          showToast(`已退订「${entry.nickname || entry.fakeid}」`, 'info')
          onReloadSubs()
        } catch (err) {
          showToast(err.message || '退订失败', 'error')
        } finally {
          setBusyId('')
        }
      }, [onReloadSubs, showToast])

      const saveCategory = useCallback(async (entry, nextCategory) => {
        setCatBusy(entry.fakeid)
        try {
          const params = new URLSearchParams({ _method: 'set_category', fakeid: entry.fakeid, category: nextCategory })
          await getJson(`/api/plugins/wxmp/subscriptions?${params.toString()}`)
          showToast(nextCategory ? `已归类为「${nextCategory}」` : '已清除分类', 'success')
          onReloadSubs()
        } catch (err) {
          showToast(err.message || '保存分类失败', 'error')
        } finally {
          setCatBusy('')
        }
      }, [onReloadSubs, showToast])

      const copyRss = useCallback(async (fakeid, label) => {
        const url = window.location.origin + '/api/plugins/wxmp/rss/' + encodeURIComponent(fakeid) + '.xml'
        const ok = await copyText(url)
        if (!ok) { showToast('复制失败', 'error'); return }
        setCopiedId(fakeid)
        showToast(`${label || 'RSS 链接'}已复制`, 'success')
        window.clearTimeout(copyTimerRef.current)
        copyTimerRef.current = window.setTimeout(() => setCopiedId((cur) => (cur === fakeid ? '' : cur)), 2000)
      }, [showToast])

      const runBatch = useCallback(async () => {
        const names = [...new Set(batchText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean))].slice(0, 20)
        if (!names.length) return
        setBatchBusy(true)
        setBatchReport(null)
        const known = new Set(subscribedIds)
        const added = []
        const existed = []
        const picks = []
        const failed = []
        for (const name of names) {
          try {
            const payload = await getJson(`/api/plugins/wxmp/search?query=${encodeURIComponent(name)}`)
            const list = Array.isArray(payload.list) ? payload.list : []
            if (list.length === 0) {
              failed.push({ name, reason: '未找到公众号' })
              continue
            }
            const exact = list.find((it) => it.nickname === name)
            const chosen = exact || (list.length === 1 ? list[0] : null)
            if (chosen) {
              if (known.has(chosen.fakeid)) {
                existed.push(chosen.nickname || name)
              } else {
                const params = new URLSearchParams({
                  _method: 'post',
                  fakeid: chosen.fakeid,
                  nickname: chosen.nickname || '',
                  alias: chosen.alias || '',
                  headImg: chosen.headImg || chosen.roundHeadImg || '',
                })
                await getJson(`/api/plugins/wxmp/subscribe?${params.toString()}`)
                known.add(chosen.fakeid)
                added.push(chosen.nickname || name)
              }
            } else {
              picks.push({ name, candidates: list.slice(0, 4) })
            }
          } catch (err) {
            failed.push({ name, reason: err.message || '查询失败' })
            if (err && err.code === 'loginExpired') break
          }
        }
        setBatchReport({ added, existed, picks, failed })
        setBatchBusy(false)
        if (added.length) {
          showToast(`批量订阅成功 ${added.length} 个`, 'success')
          onReloadSubs()
        } else if (existed.length && !picks.length && !failed.length) {
          showToast(`这 ${existed.length} 个公众号此前已订阅`, 'info')
        }
      }, [batchText, subscribedIds, onReloadSubs, showToast])

      const intervalMin = pollStatus ? Math.max(1, Math.round((pollStatus.pollIntervalMs || 0) / 60000)) : 0

      return h('div', { className: 'wxmp-body wxmp-view-enter' },
        authState.status !== 'logged_in'
          ? h('div', { className: 'wxmp-banner' },
              h('div', { className: 'wxmp-banner-text' },
                h('span', { className: 'wxmp-name' }, '尚未登录微信公众平台'),
                h('span', { className: 'wxmp-sub' }, '搜索新公众号和同步更新需要先扫码登录（凭证约 4 天有效）')),
              h('button', { className: 'wxmp-button wxmp-button-primary', type: 'button', onClick: onOpenLogin }, '立即扫码登录'))
          : null,

        /* Search + Batch Add */
        h('div', { className: 'wxmp-section', style: { gap: '6px' } },
          h('div', { className: 'wxmp-toolbar' },
            h('div', { className: 'wxmp-search' },
              h(Icon, { name: 'search' }),
              h('input', {
                type: 'search',
                value: query,
                placeholder: '搜索公众号名称添加订阅…',
                'aria-label': '搜索公众号',
                spellCheck: false,
                onChange: (e) => setQuery(e.target.value),
                onKeyDown: (e) => {
                  if (e.key === 'Enter') search(query)
                  if (e.key === 'Escape') { e.stopPropagation(); setQuery(''); setResults(null); setSearchError('') }
                },
              }),
              query ? h('button', {
                className: 'wxmp-input-clear',
                type: 'button',
                'aria-label': '清空搜索',
                onClick: () => { setQuery(''); setResults(null); setSearchError('') },
              }, h(Icon, { name: 'close' })) : null,
              h('button', {
                className: 'wxmp-button wxmp-button-primary wxmp-button-sm',
                type: 'button',
                disabled: searching || !query.trim(),
                onClick: () => search(query),
              }, searching ? '搜索中…' : '搜索')),
            h('button', {
              className: 'wxmp-button',
              type: 'button',
              'aria-expanded': batchOpen,
              onClick: () => setBatchOpen((v) => !v),
            }, batchOpen ? '收起批量' : '批量添加')),

          /* Collapsible Batch Panel */
          h('div', { className: 'wxmp-collapse' + (batchOpen ? ' is-open' : '') },
            h('div', { className: 'wxmp-collapse-inner' },
              h('div', { className: 'wxmp-batch-box' },
                h('textarea', {
                  className: 'wxmp-textarea',
                  value: batchText,
                  placeholder: '每行粘贴一个公众号名称（单次最多 20 个）\n例如：\n36氪\n极客公园',
                  'aria-label': '批量公众号名称',
                  spellCheck: false,
                  onChange: (e) => setBatchText(e.target.value),
                }),
                h('div', { className: 'wxmp-section-head' },
                  h('span', { className: 'wxmp-sub' }, '精确匹配自动订阅，重名会列出来供你确认。'),
                  h('button', {
                    className: 'wxmp-button wxmp-button-primary wxmp-button-sm',
                    type: 'button',
                    disabled: batchBusy || !batchText.trim(),
                    onClick: runBatch,
                  }, batchBusy ? '处理中…' : '开始批量订阅')),
                batchReport ? h('div', { className: 'wxmp-section', style: { gap: '6px' } },
                  batchReport.added.length ? h('span', { className: 'wxmp-sub', style: { color: 'var(--dsw-alias-state-success-primary, #16a34a)' } },
                    `已新订阅 ${batchReport.added.length} 个：${batchReport.added.join('、')}`) : null,
                  batchReport.existed && batchReport.existed.length ? h('span', { className: 'wxmp-sub' },
                    `已在订阅中（跳过 ${batchReport.existed.length} 个）：${batchReport.existed.join('、')}`) : null,
                  batchReport.picks.map((p) =>
                    h('div', { key: p.name, className: 'wxmp-section', style: { gap: '4px' } },
                      h('span', { className: 'wxmp-sub' }, `「${p.name}」有多个候选，请点击订阅：`),
                      p.candidates.map((c) =>
                        h('div', { className: 'wxmp-card', key: c.fakeid, style: { padding: '8px 10px' } },
                          h(Avatar, { src: c.roundHeadImg, alt: c.nickname, size: 'sm' }),
                          h('div', { className: 'wxmp-card-main' },
                            h('span', { className: 'wxmp-name' }, c.nickname),
                            h('span', { className: 'wxmp-sub' }, c.alias || c.fakeid)),
                          h('button', {
                            className: 'wxmp-button wxmp-button-sm' + (subscribedIds.has(c.fakeid) ? '' : ' wxmp-button-primary'),
                            type: 'button',
                            disabled: busyId === c.fakeid || subscribedIds.has(c.fakeid),
                            onClick: () => subscribe(c),
                          }, subscribedIds.has(c.fakeid) ? '已订阅' : '订阅'))))),
                  batchReport.failed.length ? h('span', { className: 'wxmp-alert' },
                    `未添加：${batchReport.failed.map((f) => `${f.name}（${f.reason}）`).join('；')}`) : null) : null))),

          searchError ? h('p', { className: 'wxmp-alert' },
            searchError,
            searchNeedsLogin ? h('button', { className: 'wxmp-button wxmp-button-sm', type: 'button', onClick: onOpenLogin }, '去扫码登录') : null) : null,
          searching ? h(Skeleton, { rows: 2 }) : null,
          !searching && results
            ? (results.length === 0
                ? h(EmptyState, { text: '没有找到相关公众号，试试更精确的名称。' })
                : h('div', { className: 'wxmp-section' },
                    h('div', { className: 'wxmp-section-head' },
                      h('p', { className: 'wxmp-section-label' }, `搜索结果（${results.length}）`),
                      h('button', { className: 'wxmp-button wxmp-button-ghost wxmp-button-sm', type: 'button', onClick: () => setResults(null) }, '收起')),
                    h('div', { className: 'wxmp-list' }, results.map((entry) => {
                      const already = subscribedIds.has(entry.fakeid)
                      return h('div', { className: 'wxmp-card', key: entry.fakeid },
                        h(Avatar, { src: entry.headImg || entry.roundHeadImg, alt: entry.nickname }),
                        h('div', { className: 'wxmp-card-main' },
                          h('span', { className: 'wxmp-name' }, entry.nickname || '（未命名）'),
                          h('span', { className: 'wxmp-sub' }, entry.alias || entry.fakeid)),
                        already
                          ? h('span', { className: 'wxmp-badge' }, '已订阅')
                          : h('button', {
                              className: 'wxmp-button wxmp-button-primary wxmp-button-sm',
                              type: 'button',
                              disabled: busyId === entry.fakeid,
                              onClick: () => subscribe(entry),
                            }, busyId === entry.fakeid ? '添加中…' : '订阅'))
                    }))))
            : null),

        /* Unified Sync & Auto-Poll Status Bar */
        subscriptions && subscriptions.length > 0
          ? h('div', { className: 'wxmp-status-bar' },
              h('div', { className: 'wxmp-status-left' },
                pollStatus
                  ? h(React.Fragment, null,
                      h('span', { className: 'wxmp-dot ' + (pollStatus.paused ? 'is-warn' : 'is-ok is-pulse') }),
                      h('span', { className: 'wxmp-meta' },
                        pollStatus.paused
                          ? '自动更新已暂停'
                          : (intervalMin > 0 ? `自动更新 · 每 ${intervalMin} 分钟` : '手动同步模式') +
                            (pollStatus.lastPollAt ? ` · 上次 ${relativeTime(pollStatus.lastPollAt)}` : '')))
                  : h('span', { className: 'wxmp-meta' }, `共 ${subscriptions.length} 个订阅`)),
              h('div', { className: 'wxmp-row-actions' },
                h('button', {
                  className: 'wxmp-button wxmp-button-sm' + (copiedId === 'all' ? ' wxmp-button-success' : ''),
                  type: 'button',
                  title: '复制包含所有订阅公众号的聚合 RSS 链接',
                  onClick: () => copyRss('all', '聚合 RSS 链接'),
                },
                  h(Icon, { name: copiedId === 'all' ? 'check' : 'rss', className: copiedId === 'all' ? 'wxmp-pop' : '' }),
                  copiedId === 'all' ? '已复制' : '聚合 RSS'),
                pollStatus && pollStatus.pollIntervalMs > 0
                  ? h('button', {
                      className: 'wxmp-button wxmp-button-sm',
                      type: 'button',
                      disabled: pollBusy,
                      onClick: () => onPollToggle(pollStatus.paused ? 'resume' : 'pause'),
                    }, pollBusy ? '处理中…' : (pollStatus.paused ? '恢复自动' : '暂停自动'))
                  : null,
                h('button', {
                  className: 'wxmp-button wxmp-button-primary wxmp-button-sm',
                  type: 'button',
                  disabled: syncing,
                  onClick: onSync,
                },
                  h(Icon, { name: 'refresh', className: syncing ? 'wxmp-spin' : '' }),
                  syncing ? '同步中…' : '立即同步')))
          : null,

        /* Subscribed List */
        h('div', { className: 'wxmp-section' },
          h('div', { className: 'wxmp-section-head' },
            h('p', { className: 'wxmp-section-label' },
              '我的订阅',
              subscriptions && subscriptions.length > 0 ? h('span', { className: 'wxmp-meta' }, `(${subscriptions.length})`) : null),
            categories.length > 0
              ? h('div', { className: 'wxmp-chip-bar' },
                  h('button', { className: 'wxmp-chip', type: 'button', 'aria-pressed': catFilter === '', onClick: () => setCatFilter('') }, '全部'),
                  categories.map((c) =>
                    h('button', { key: c, className: 'wxmp-chip', type: 'button', 'aria-pressed': catFilter === c, onClick: () => setCatFilter(c) }, c)))
              : null),
          subsState.status === 'loading' ? h(Skeleton, { rows: 3 })
            : subsState.status === 'error' ? h(ErrorState, { message: subsState.error, onRetry: onReloadSubs })
            : !visibleSubs.length
              ? h(EmptyState, {
                  title: catFilter ? `「${catFilter}」分类下暂无订阅` : '还没有订阅任何公众号',
                  text: catFilter ? '点击上方「全部」查看其它订阅。' : '在上方输入公众号名称搜索，或使用「批量添加」一次关注多个号。',
                })
              : h('div', { className: 'wxmp-list' }, visibleSubs.map((entry) =>
                  h('div', { className: 'wxmp-card', key: entry.fakeid },
                    h(Avatar, { src: entry.headImg, alt: entry.nickname }),
                    h('div', { className: 'wxmp-card-main' },
                      h('div', { className: 'wxmp-name-row' },
                        h('button', {
                          type: 'button',
                          className: 'wxmp-name-btn',
                          title: '查看该公众号的文章',
                          onClick: () => onJumpAccount(entry.fakeid),
                        }, entry.nickname || '（未命名）'),
                        h(CategoryTag, {
                          value: entry.category || '',
                          busy: catBusy === entry.fakeid,
                          onSave: (next) => saveCategory(entry, next),
                        })),
                      h('span', { className: 'wxmp-sub' },
                        `${entry.articleCount || 0} 篇文章` +
                        (entry.lastPoll ? ` · ${relativeTime(entry.lastPoll)}同步` : ' · 尚未同步') +
                        (entry.alias ? ` · ${entry.alias}` : ''))),
                    h('div', { className: 'wxmp-row-actions' },
                      h('button', {
                        className: 'wxmp-button wxmp-button-sm' + (copiedId === entry.fakeid ? ' wxmp-button-success' : ''),
                        type: 'button',
                        title: '复制该公众号的 RSS 2.0 链接',
                        onClick: () => copyRss(entry.fakeid, `${entry.nickname || 'RSS'} 链接`),
                      },
                        h(Icon, { name: copiedId === entry.fakeid ? 'check' : 'rss', className: copiedId === entry.fakeid ? 'wxmp-pop' : '' }),
                        copiedId === entry.fakeid ? '已复制' : 'RSS'),
                      h('button', {
                        className: 'wxmp-button wxmp-button-sm',
                        type: 'button',
                        title: '选择时间范围和格式导出该号文章',
                        onClick: () => onOpenExport(entry),
                      }, h(Icon, { name: 'download' }), '导出'),
                      h(ConfirmButton, {
                        label: '退订',
                        confirmLabel: '确认退订',
                        size: 'sm',
                        busy: busyId === entry.fakeid,
                        onConfirm: () => unsubscribe(entry),
                      })))))))
    }

    /* ── Tab 3: Webhooks ── */

    function WebhooksTab({ showToast }) {
      const [state, setState] = useState({ status: 'loading', list: [], error: '' })
      const [url, setUrl] = useState('')
      const [busy, setBusy] = useState(false)
      const [testingUrl, setTestingUrl] = useState('')
      const [inputError, setInputError] = useState('')

      const load = useCallback(() => {
        const controller = new AbortController()
        let alive = true
        setState((prev) => ({ ...prev, status: prev.list.length ? 'ready' : 'loading', error: '' }))
        getJson('/api/plugins/wxmp/webhooks?_method=list', controller.signal)
          .then((payload) => {
            if (!alive) return
            const list = Array.isArray(payload.webhooks) ? payload.webhooks : Array.isArray(payload.list) ? payload.list : []
            setState({ status: 'ready', list, error: '' })
          })
          .catch((err) => {
            if (!alive || (err && err.name === 'AbortError')) return
            setState({ status: 'error', list: [], error: err.message || '加载失败' })
          })
        return () => { alive = false; controller.abort() }
      }, [])

      useEffect(() => load(), [load])

      const add = useCallback(async () => {
        const value = url.trim()
        if (!value) return
        if (!/^https?:\/\/\S+/i.test(value)) {
          setInputError('请输入有效的 http:// 或 https:// 地址')
          return
        }
        setBusy(true)
        setInputError('')
        try {
          const params = new URLSearchParams({ _method: 'add', url: value })
          await getJson(`/api/plugins/wxmp/webhooks?${params.toString()}`)
          setUrl('')
          showToast('已添加 Webhook', 'success')
          load()
        } catch (err) {
          setInputError(err.message || '添加失败')
        } finally {
          setBusy(false)
        }
      }, [url, load, showToast])

      const testOne = useCallback(async (target) => {
        setTestingUrl(target)
        try {
          const params = new URLSearchParams({ _method: 'test', url: target })
          const res = await getJson(`/api/plugins/wxmp/webhooks?${params.toString()}`)
          if (res.delivered > 0) showToast('测试推送已送达', 'success')
          else showToast('推送失败：' + ((res.failed && res.failed[0] && res.failed[0].error) || '目标无响应'), 'error')
        } catch (err) {
          showToast(err.message || '测试推送失败', 'error')
        } finally {
          setTestingUrl('')
        }
      }, [showToast])

      const remove = useCallback(async (target) => {
        setBusy(true)
        try {
          const params = new URLSearchParams({ _method: 'remove', url: target })
          await getJson(`/api/plugins/wxmp/webhooks?${params.toString()}`)
          showToast('已删除 Webhook', 'info')
          load()
        } catch (err) {
          showToast(err.message || '删除失败', 'error')
        } finally {
          setBusy(false)
        }
      }, [load, showToast])

      return h('div', { className: 'wxmp-body wxmp-view-enter' },
        h('div', { className: 'wxmp-section' },
          h('div', { className: 'wxmp-section-head' },
            h('p', { className: 'wxmp-section-label' }, '新文章推送（Webhook）')),
          h('span', { className: 'wxmp-sub', style: { whiteSpace: 'normal' } },
            '定时轮询或手动同步发现新文章时，向以下地址 POST JSON（event: articles_added）。'),
          h('div', { className: 'wxmp-search', style: { flex: 'none' } },
            h(Icon, { name: 'link' }),
            h('input', {
              type: 'url',
              value: url,
              placeholder: 'https://example.com/webhook',
              'aria-label': 'Webhook URL',
              spellCheck: false,
              onChange: (e) => { setUrl(e.target.value); if (inputError) setInputError('') },
              onKeyDown: (e) => { if (e.key === 'Enter') add() },
            }),
            h('button', {
              className: 'wxmp-button wxmp-button-primary wxmp-button-sm',
              type: 'button',
              disabled: busy || !url.trim(),
              onClick: add,
            }, busy ? '添加中…' : '添加')),
          inputError ? h('p', { className: 'wxmp-alert' }, inputError) : null,
          state.status === 'loading' ? h(Skeleton, { rows: 2 })
            : state.status === 'error' ? h(ErrorState, { message: state.error, onRetry: load })
            : state.list.length === 0
              ? h(EmptyState, { title: '还没有配置 Webhook', text: '添加飞书、企业微信或自建接收地址，有新文章时自动通知。' })
              : h('div', { className: 'wxmp-list' }, state.list.map((entry, idx) => {
                  const target = typeof entry === 'string' ? entry : (entry && entry.url) || ''
                  return h('div', { className: 'wxmp-card', key: target + '#' + idx },
                    h('div', { className: 'wxmp-card-main' },
                      h('span', { className: 'wxmp-name', style: { whiteSpace: 'normal', overflowWrap: 'anywhere', fontWeight: 500 } }, target)),
                    h('div', { className: 'wxmp-row-actions' },
                      h('button', {
                        className: 'wxmp-button wxmp-button-sm',
                        type: 'button',
                        disabled: testingUrl === target || busy,
                        onClick: () => testOne(target),
                      }, testingUrl === target ? '发送中…' : '测试'),
                      h(ConfirmButton, {
                        label: '删除',
                        confirmLabel: '确认删除',
                        size: 'sm',
                        busy,
                        onConfirm: () => remove(target),
                      })))
                }))))
    }

    /* ── Main Page Shell ── */

    function Page() {
      const [tab, setTab] = useState('articles')
      const [tabAutoPicked, setTabAutoPicked] = useState(false)
      const [authState, setAuthState] = useState({ status: 'loading', nickname: '', headImg: '', expireAt: 0 })
      const [subsState, setSubsState] = useState({ status: 'loading', list: [], error: '' })
      const [selectedAccount, setSelectedAccount] = useState('')
      const [articleTarget, setArticleTarget] = useState(null)
      const [exportTarget, setExportTarget] = useState(null)
      const [accountModalOpen, setAccountModalOpen] = useState(false)
      const [syncing, setSyncing] = useState(false)
      const [pollStatus, setPollStatus] = useState(null)
      const [pollBusy, setPollBusy] = useState(false)
      const [refreshSignal, setRefreshSignal] = useState(0)
      const [toast, setToast] = useState(null)

      const toastTimerRef = useRef(0)
      const showToast = useCallback((text, tone = 'info') => {
        window.clearTimeout(toastTimerRef.current)
        setToast({ text, tone, id: Date.now() })
        toastTimerRef.current = window.setTimeout(() => setToast(null), 2600)
      }, [])
      const dismissToast = useCallback(() => {
        window.clearTimeout(toastTimerRef.current)
        setToast(null)
      }, [])
      useEffect(() => () => window.clearTimeout(toastTimerRef.current), [])

      /* Sliding segmented tab indicator measurement */
      const tabsRef = useRef(null)
      const tabBtnRefs = useRef({})
      const [pill, setPill] = useState({ left: 0, width: 0, ready: false })

      const measurePill = useCallback(() => {
        const btn = tabBtnRefs.current[tab]
        if (!btn) return
        setPill({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true })
      }, [tab])

      useLayoutEffect(() => {
        measurePill()
      }, [measurePill, subsState.list.length])

      useEffect(() => {
        const el = tabsRef.current
        if (!el || typeof ResizeObserver === 'undefined') return
        const ro = new ResizeObserver(measurePill)
        ro.observe(el)
        return () => ro.disconnect()
      }, [measurePill])

      /* Initial load: auth + subscriptions + pollStatus */
      const loadAuth = useCallback(() => {
        const controller = new AbortController()
        getJson('/api/plugins/wxmp/login/status', controller.signal)
          .then((payload) => {
            setAuthState({
              status: payload.status || 'none',
              nickname: payload.nickname || '',
              headImg: payload.headImg || '',
              expireAt: payload.expireAt || 0,
            })
          })
          .catch(() => setAuthState({ status: 'none', nickname: '', headImg: '', expireAt: 0 }))
        return () => controller.abort()
      }, [])

      const reloadSubs = useCallback(() => {
        const controller = new AbortController()
        let alive = true
        setSubsState((prev) => ({ ...prev, status: prev.list.length ? 'ready' : 'loading', error: '' }))
        getJson('/api/plugins/wxmp/subscriptions', controller.signal)
          .then((payload) => {
            if (!alive) return
            const list = Array.isArray(payload.list) ? payload.list : []
            setSubsState({ status: 'ready', list, error: '' })
          })
          .catch((err) => {
            if (!alive || (err && err.name === 'AbortError')) return
            setSubsState({ status: 'error', list: [], error: err.message || '加载失败' })
          })
        return () => { alive = false; controller.abort() }
      }, [])

      const loadPollStatus = useCallback(() => {
        const controller = new AbortController()
        getJson('/api/plugins/wxmp/rss/poll?_method=status', controller.signal)
          .then((payload) => {
            setPollStatus({
              paused: !!payload.paused,
              pollIntervalMs: Number(payload.pollIntervalMs) || 0,
              lastPollAt: payload.lastPollAt || null,
            })
          })
          .catch(() => {})
        return () => controller.abort()
      }, [])

      useEffect(() => loadAuth(), [loadAuth])
      useEffect(() => reloadSubs(), [reloadSubs])
      useEffect(() => loadPollStatus(), [loadPollStatus])

      // 首次加载完成时智能落位：已登录但 0 订阅 → 直接进「订阅」方便搜号；其余留「文章」。
      useEffect(() => {
        if (tabAutoPicked) return
        if (authState.status === 'loading' || subsState.status === 'loading') return
        setTabAutoPicked(true)
        if (authState.status === 'logged_in' && subsState.list.length === 0) {
          setTab('subs')
        }
      }, [tabAutoPicked, authState.status, subsState.status, subsState.list.length])

      // 统一同步动作：走 poll（拉最新 + 补正文 + 触发 webhook），完成后自动刷新订阅与文章列表
      const sync = useCallback(async () => {
        if (authState.status !== 'logged_in') {
          showToast('请先扫码登录微信公众平台', 'info')
          setAccountModalOpen(true)
          return
        }
        setSyncing(true)
        try {
          const payload = await getJson('/api/plugins/wxmp/rss/poll?_method=post')
          setPollStatus({
            paused: !!payload.paused,
            pollIntervalMs: Number(payload.pollIntervalMs) || 0,
            lastPollAt: payload.lastPollAt || Date.now(),
          })
          if (payload.loginExpired) {
            setAuthState((prev) => ({ ...prev, status: 'expired' }))
            showToast('微信登录已过期，请重新扫码', 'error')
            setAccountModalOpen(true)
          } else if (payload.skipped) {
            showToast(payload.reason === 'busy' ? '已有同步任务正在进行中' : '自动更新已暂停，请先恢复后再同步', 'info')
          } else if (payload.added > 0) {
            showToast(`同步完成，新增 ${payload.added} 篇文章`, 'success')
          } else {
            showToast('已是最新，暂无新文章', 'info')
          }
          reloadSubs()
          setRefreshSignal((v) => v + 1)
        } catch (err) {
          if (err && err.code === 'loginExpired') {
            setAuthState((prev) => ({ ...prev, status: 'expired' }))
            setAccountModalOpen(true)
          }
          showToast(err.message || '同步失败', 'error')
        } finally {
          setSyncing(false)
        }
      }, [authState.status, reloadSubs, showToast])

      const togglePoll = useCallback(async (method) => {
        setPollBusy(true)
        try {
          const payload = await getJson(`/api/plugins/wxmp/rss/poll?_method=${encodeURIComponent(method)}`)
          setPollStatus({
            paused: !!payload.paused,
            pollIntervalMs: Number(payload.pollIntervalMs) || 0,
            lastPollAt: payload.lastPollAt || null,
          })
          showToast(payload.paused ? '已暂停自动更新' : '已恢复自动更新', 'info')
        } catch (err) {
          showToast(err.message || '操作失败', 'error')
        } finally {
          setPollBusy(false)
        }
      }, [showToast])

      const jumpToAccount = useCallback((fakeid) => {
        setSelectedAccount(fakeid)
        setTab('articles')
      }, [])

      const exp = expireInfo(authState.expireAt)

      return h('div', { className: 'wxmp-page' },
        h('div', { className: 'wxmp-topbar' },
          h('div', { className: 'wxmp-tabs-wrap' },
            h('div', { className: 'wxmp-tabs', role: 'tablist', ref: tabsRef },
              h('div', {
                className: 'wxmp-tab-pill',
                'aria-hidden': 'true',
                style: {
                  width: pill.width + 'px',
                  transform: `translateX(${pill.left}px)`,
                  opacity: pill.ready ? 1 : 0,
                },
              }),
              TABS.map((entry) =>
                h('button', {
                  key: entry.id,
                  ref: (el) => { tabBtnRefs.current[entry.id] = el },
                  type: 'button',
                  role: 'tab',
                  className: 'wxmp-tab',
                  'aria-selected': entry.id === tab,
                  onClick: () => setTab(entry.id),
                },
                  entry.label,
                  entry.id === 'subs' && subsState.list.length > 0
                    ? h('span', { className: 'wxmp-tab-count' }, subsState.list.length)
                    : null)))),
          h('div', { className: 'wxmp-topbar-tools' },
            authState.status === 'logged_in'
              ? h('button', {
                  className: 'wxmp-account-pill',
                  type: 'button',
                  title: exp.text || '微信公众平台已登录',
                  onClick: () => setAccountModalOpen(true),
                },
                  h(Avatar, { src: authState.headImg, alt: authState.nickname, size: 'sm' }),
                  h('span', { className: 'wxmp-account-pill-name' }, authState.nickname || '已登录'),
                  h('span', { className: 'wxmp-dot ' + (exp.level === 'ok' ? 'is-ok' : exp.level === 'warn' ? 'is-warn' : 'is-err') }))
              : h('button', {
                  className: 'wxmp-account-pill is-unauth',
                  type: 'button',
                  onClick: () => setAccountModalOpen(true),
                },
                  authState.status === 'expired' ? h('span', { className: 'wxmp-dot is-warn' }) : null,
                  authState.status === 'expired' ? '登录已过期 · 重新扫码' : '扫码登录'))),

        tab === 'articles' ? h(ArticlesTab, {
          subscriptions: subsState.list,
          authState,
          selectedAccount,
          onSelectAccount: setSelectedAccount,
          activeArticle: articleTarget,
          onOpenArticle: setArticleTarget,
          onSync: sync,
          syncing,
          refreshSignal,
          onOpenLogin: () => setAccountModalOpen(true),
          onGoSubs: () => setTab('subs'),
          showToast,
        }) : null,

        tab === 'subs' ? h(SubsTab, {
          subscriptions: subsState.list,
          subsState,
          authState,
          onReloadSubs: reloadSubs,
          onSync: sync,
          syncing,
          pollStatus,
          pollBusy,
          onPollToggle: togglePoll,
          onOpenLogin: () => setAccountModalOpen(true),
          onOpenExport: setExportTarget,
          onJumpAccount: jumpToAccount,
          showToast,
        }) : null,

        tab === 'webhooks' ? h(WebhooksTab, { showToast }) : null,

        h(ArticleDrawer, { target: articleTarget, onClose: () => setArticleTarget(null), showToast }),
        h(ExportModal, { target: exportTarget, onClose: () => setExportTarget(null), showToast }),
        h(AccountModal, {
          active: accountModalOpen,
          authState,
          onClose: () => setAccountModalOpen(false),
          onAuthChanged: setAuthState,
          showToast,
        }),
        h(Toast, { toast, onDismiss: dismissToast }))
    }

    /** 左侧栏全局面板行的字形：16×16，data-dsh-panel-entry 是 shell 认行的唯一钩子。 */
    function WxmpPanelIcon({ size = 16 }) {
      return h('svg', {
        'data-dsh-panel-entry': PANEL_ID,
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
        h('rect', { x: 1.75, y: 2.75, width: 9, height: 9, rx: 1.5 }),
        h('circle', { cx: 5.25, cy: 6.5, r: 0.4, fill: 'currentColor', stroke: 'none' }),
        h('circle', { cx: 7.5, cy: 6.5, r: 0.4, fill: 'currentColor', stroke: 'none' }),
        h('path', { d: 'M11.5 6.2c1.5 0.4 2.5 1.5 2.5 2.9 0 0.8-0.3 1.5-0.9 2.1' }),
        h('path', { d: 'M10.8 10.2c0.4 0.5 1 0.8 1.7 0.8' }))
    }

    function WxmpPanelPage() {
      return h('div', { className: 'wxmp-panel', 'data-dsh-panel-view': PANEL_ID }, h(Page))
    }

    function installStyles() {
      if (typeof document === 'undefined') return () => {}
      const existing = document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`)
      if (existing) return () => {}
      const tag = document.createElement('style')
      tag.dataset.plugin = '@local/dsh-wxmp'
      tag.dataset.pluginCss = STYLE_ID
      tag.textContent = CSS
      document.head.appendChild(tag)
      return () => { tag.remove() }
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.effect(() => installStyles(), 'dsh-wxmp: page styles')

        ctx.effect(
          () =>
            ctx.slots.inject('sidebar.panellist', () =>
              ctx.slots.register(
                { name: 'sidebar.panellist', id: PANEL_ID, order: 60, label: () => '公众号' },
                WxmpPanelIcon,
              ),
            ),
          'dsh-wxmp: 公众号 sidebar row',
        )

        ctx.effect(
          () =>
            ctx.slots.inject('main', () =>
              ctx.slots.register({ name: 'main', key: PANEL_ID }, WxmpPanelPage),
            ),
          'dsh-wxmp: 公众号 panel page',
        )
      },
    }
  },
})
