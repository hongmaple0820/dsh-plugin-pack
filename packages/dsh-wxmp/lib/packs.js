/**
 * 精选领域公众号订阅包（零额外依赖）。
 *
 * 供「订阅」页一键批量检索并按领域自动归类订阅，降低冷启动门槛。
 */

export const SUBSCRIPTION_PACKS = [
  {
    id: 'ai_frontier',
    name: 'AI 与大模型前沿',
    category: 'AI',
    desc: '第一时间跟踪大模型发布、开源论文、Agent 工程与具身智能动态',
    accounts: ['量子位', '机器之心', '新智元', 'AI科技评论', '夕小瑶科技说', 'Datawhale', 'Founder Park', '十字路口Crossing'],
  },
  {
    id: 'dev_arch',
    name: '研发与架构实战',
    category: '技术',
    desc: '高并发架构、AI 编程工具、工程效能与一线研发团队复盘',
    accounts: ['InfoQ', '美团技术团队', '字节跳动技术团队', '腾讯技术工程', '阿里技术', '阮一峰的网络日志'],
  },
  {
    id: 'tech_biz',
    name: '科技与商业深度',
    category: '商业',
    desc: '科技巨头战略、创业公司深访与产业格局分析',
    accounts: ['晚点LatePost', '极客公园', '36氪', '虎嗅APP', '甲子光年', '硅星人Pro'],
  },
  {
    id: 'product_eff',
    name: '产品与效率工具',
    category: '产品',
    desc: 'AI 产品设计、独立开发、工作流与高效工具测评',
    accounts: ['少数派', '爱范儿', '数字生命卡兹克', '歸藏的AI工具箱', '人人都是产品经理'],
  },
  {
    id: 'macro_invest',
    name: '投资与宏观洞察',
    category: '投资',
    desc: '科技一级市场、财报拆解、芯片供应链与全球资本动向',
    accounts: ['远川研究所', '饭统戴老板', '真叫卢俊', '红杉汇', '半导体行业观察'],
  },
]
