/* 赞助商数据源 · Single source of truth for sponsors / partners.
 *
 * 约定 / Rules:
 *  - 每个条目必须同时提供 zh / en 文案，键名完全一致（docs:health 会校验）。
 *  - url 必须是 https 外链，页面渲染时统一加 rel="sponsored noopener"（合规披露）。
 *  - 只放与本项目工具链真正相关的赞助商；不做纯广告位，不得虚构功能或数据。
 *  - logo 用文字标记（mark），不引用远程图片，避免失效图片与第三方请求。
 *  - 新增条目后无需改 site.js：横幅轮播与赞助页会自动渲染。
 */
window.DSH_PARTNERS = {
  updated: '2026-12-22',
  disclosure: {
    zh: '赞助位会带来少量返佣，用于插件维护与多宿主测试；你通过这里购买的价格不会因此变高。价格与权益以对方官网为准，我们不为其性能背书。',
    en: 'Sponsor links earn a small commission that funds plugin maintenance and multi-host testing; you never pay more because of this. Pricing and terms are set by the vendor, and we do not vouch for their performance.',
  },
  items: [
    {
      id: 'opendesign-go',
      badge: { zh: '本期赞助', en: 'SPONSOR' },
      mark: 'OD',
      url:
        'https://go.open-design.ai/?utm_source=affiliate&utm_medium=creator&utm_campaign=affiliate_evergreen&utm_content=aff_097&ref=899f3749b63f4190961a5d37396e860a',
      zh: {
        name: 'OpenDesign Router · Go 计划',
        tagline: '一个 Key 打 100+ 多模态模型，团队不按席位收费。',
        short: '多模型统一 API：语言 / 图像 / 视频 / 音频，团队共享积分池。',
        why: [
          '跑多 Agent 最贵的往往不是插件，而是模型 API——统一入口能少开几个账户、少管几套密钥。',
          '支持 CC Switch / Magpie 导入配置，也能直接喂给 Claude Code、Codex、Cursor、OpenCode 这类编码 Agent。',
          '上游故障自动切换、失败不计费，适合把「多模型兜底」这件事外包出去。',
        ],
        cta: '看看 Go 计划 ↗',
        tags: ['100+ 模型', '无限席位', 'CC Switch 导入'],
      },
      en: {
        name: 'OpenDesign Router · Go plan',
        tagline: 'One key for 100+ multimodal models, with no per-seat pricing.',
        short: 'One API across language, image, video and audio models with a shared team credit pool.',
        why: [
          'For multi-agent work the model API usually costs more than the plugins — one endpoint means fewer accounts and fewer key sets to rotate.',
          'Configs import through CC Switch / Magpie, and drop straight into coding agents such as Claude Code, Codex, Cursor and OpenCode.',
          'Automatic upstream failover with no charge on failed calls makes it a reasonable fallback layer for multi-model setups.',
        ],
        cta: 'See the Go plan ↗',
        tags: ['100+ models', 'Unlimited seats', 'CC Switch import'],
      },
    },
  ],
}
