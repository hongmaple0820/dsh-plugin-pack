/** Crisp 16x16 stroke icons using currentColor so they inherit host light and dark themes. */
import React from 'react'

const h = React.createElement

function svg(props, ...children) {
  return h('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 16 16',
    width: 15,
    height: 15,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.4,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
    className: 'local-user-data-icon',
    ...props,
  }, ...children)
}

export const IconShield = props => svg(props,
  h('path', { d: 'M8 1.75 13 3.8v3.9c0 3.1-2.1 5.45-5 6.55-2.9-1.1-5-3.45-5-6.55V3.8L8 1.75Z' }),
  h('path', { d: 'm5.8 8.1 1.5 1.5 3-3.1' }))

export const IconCloud = props => svg(props,
  h('path', { d: 'M4.5 12.25h7.25a2.75 2.75 0 0 0 .35-5.48A4 4 0 0 0 4.35 5.6 2.5 2.5 0 0 0 4.5 12.25Z' }))

export const IconCloudUpload = props => svg(props,
  h('path', { d: 'M4.3 11.75A2.5 2.5 0 0 1 4.1 6.8a4 4 0 0 1 7.65-.9 2.6 2.6 0 0 1 .4 5.15' }),
  h('path', { d: 'M8 14V8.5m0 0-2 2m2-2 2 2' }))

export const IconCloudDownload = props => svg(props,
  h('path', { d: 'M4.3 11.75A2.5 2.5 0 0 1 4.1 6.8a4 4 0 0 1 7.65-.9 2.6 2.6 0 0 1 .4 5.15' }),
  h('path', { d: 'M8 8.5V14m0 0-2-2m2 2 2-2' }))

export const IconGithub = props => svg({ ...props, fill: 'currentColor', stroke: 'none' },
  h('path', {
    fillRule: 'evenodd',
    clipRule: 'evenodd',
    d: 'M8 1.5a6.5 6.5 0 0 0-2.05 12.67c.33.06.45-.14.45-.31v-1.1c-1.81.39-2.2-.87-2.2-.87-.3-.75-.72-.95-.72-.95-.6-.4.04-.4.04-.4.66.05 1 .68 1 .68.58 1 1.53.71 1.9.55.06-.42.23-.71.42-.88-1.45-.16-2.97-.72-2.97-3.22 0-.71.26-1.3.68-1.75-.07-.17-.3-.83.06-1.73 0 0 .55-.18 1.8.67a6.2 6.2 0 0 1 3.28 0c1.25-.85 1.8-.67 1.8-.67.36.9.13 1.56.07 1.73.42.45.67 1.04.67 1.75 0 2.5-1.52 3.06-2.98 3.22.24.2.45.6.45 1.2v1.78c0 .18.12.38.45.31A6.5 6.5 0 0 0 8 1.5Z',
  }))

export const IconServer = props => svg(props,
  h('rect', { x: 2.25, y: 2.5, width: 11.5, height: 4.5, rx: 1.2 }),
  h('rect', { x: 2.25, y: 9, width: 11.5, height: 4.5, rx: 1.2 }),
  h('circle', { cx: 4.75, cy: 4.75, r: 0.6, fill: 'currentColor', stroke: 'none' }),
  h('circle', { cx: 4.75, cy: 11.25, r: 0.6, fill: 'currentColor', stroke: 'none' }))

export const IconDatabase = props => svg(props,
  h('ellipse', { cx: 8, cy: 3.75, rx: 5.25, ry: 1.85 }),
  h('path', { d: 'M2.75 3.75v8.5c0 1.02 2.35 1.85 5.25 1.85s5.25-.83 5.25-1.85v-8.5' }),
  h('path', { d: 'M2.75 8c0 1.02 2.35 1.85 5.25 1.85S13.25 9.02 13.25 8' }))

export const IconDownload = props => svg(props,
  h('path', { d: 'M8 2.5v7.25m0 0-2.75-2.75M8 9.75l2.75-2.75' }),
  h('path', { d: 'M2.75 11.25v1.5a1 1 0 0 0 1 1h8.5a1 1 0 0 0 1-1v-1.5' }))

export const IconUpload = props => svg(props,
  h('path', { d: 'M8 9.75V2.5m0 0L5.25 5.25M8 2.5l2.75 2.75' }),
  h('path', { d: 'M2.75 11.25v1.5a1 1 0 0 0 1 1h8.5a1 1 0 0 0 1-1v-1.5' }))

export const IconHistory = props => svg(props,
  h('path', { d: 'M3.1 6.2A5.25 5.25 0 1 1 3.7 11' }),
  h('path', { d: 'M2.75 3.25v3.2h3.2' }),
  h('path', { d: 'M8 5.25V8l2 1.25' }))

export const IconRefresh = props => svg(props,
  h('path', { d: 'M13.25 8a5.25 5.25 0 0 1-9.3 3.3' }),
  h('path', { d: 'M2.75 8a5.25 5.25 0 0 1 9.3-3.3' }),
  h('path', { d: 'M12.3 2.5v2.4H9.9' }),
  h('path', { d: 'M3.7 13.5v-2.4h2.4' }))

export const IconCheck = props => svg(props,
  h('path', { d: 'm3.25 8.25 3 3 6.5-6.5' }))

export const IconAlert = props => svg(props,
  h('path', { d: 'M8 2.25 14 13H2L8 2.25Z' }),
  h('path', { d: 'M8 6.25v3' }),
  h('circle', { cx: 8, cy: 11.1, r: 0.55, fill: 'currentColor', stroke: 'none' }))

export const IconTrash = props => svg(props,
  h('path', { d: 'M2.75 4.25h10.5M6 4.25V3a.75.75 0 0 1 .75-.75h2.5A.75.75 0 0 1 10 3v1.25' }),
  h('path', { d: 'M4.25 4.25 4.8 13a1 1 0 0 0 1 .95h4.4a1 1 0 0 0 1-.95l.55-8.75' }))

export const IconLock = props => svg(props,
  h('rect', { x: 3.25, y: 7.25, width: 9.5, height: 6.5, rx: 1.5 }),
  h('path', { d: 'M5.5 7.25V5.25a2.5 2.5 0 0 1 5 0v2' }))

export const IconFile = props => svg(props,
  h('path', { d: 'M4 2.25h5.25L12.5 5.5v8.25a.75.75 0 0 1-.75.75H4a.75.75 0 0 1-.75-.75V3a.75.75 0 0 1 .75-.75Z' }),
  h('path', { d: 'M9 2.25V5.5h3.5' }))

export const IconSliders = props => svg(props,
  h('path', { d: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11' }),
  h('circle', { cx: 5.5, cy: 4.5, r: 1.25, fill: 'var(--dsw-alias-bg-base)' }),
  h('circle', { cx: 10.5, cy: 8, r: 1.25, fill: 'var(--dsw-alias-bg-base)' }),
  h('circle', { cx: 6.5, cy: 11.5, r: 1.25, fill: 'var(--dsw-alias-bg-base)' }))

export const IconChat = props => svg(props,
  h('path', { d: 'M3 3.25h10a1 1 0 0 1 1 1v6.25a1 1 0 0 1-1 1H6.5L3.25 13.75V11.5H3a1 1 0 0 1-1-1V4.25a1 1 0 0 1 1-1Z' }))

export const IconSidebar = props => svg(props,
  h('rect', { x: 2, y: 2.5, width: 12, height: 11, rx: 1.5 }),
  h('path', { d: 'M6 2.5v11' }))

export const IconTag = props => svg(props,
  h('path', { d: 'M2.5 8.3V3.25a.75.75 0 0 1 .75-.75h5.05a.75.75 0 0 1 .53.22l4.45 4.45a.75.75 0 0 1 0 1.06l-4.55 4.55a.75.75 0 0 1-1.06 0L2.72 8.83a.75.75 0 0 1-.22-.53Z' }),
  h('circle', { cx: 5.6, cy: 5.6, r: 0.75, fill: 'currentColor', stroke: 'none' }))

export const IconBranch = props => svg(props,
  h('circle', { cx: 4.5, cy: 3.75, r: 1.4 }),
  h('circle', { cx: 4.5, cy: 12.25, r: 1.4 }),
  h('circle', { cx: 11.5, cy: 6, r: 1.4 }),
  h('path', { d: 'M4.5 5.15v5.7M11.5 7.4c0 2.3-2 3.1-7 3.1' }))

export const IconSearch = props => svg(props,
  h('circle', { cx: 7.25, cy: 7.25, r: 4.5 }),
  h('path', { d: 'm10.6 10.6 2.9 2.9' }))
