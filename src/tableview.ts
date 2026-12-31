/**
 * tableview.ts —— 双龙牌牌桌图片渲染（按真实对局视频 1920x854 页面还原）
 *
 * 还原要素（真实对局，非回放；已去除聊天/理牌/微信/储豆罐等与对局本身无关的入口）：
 *  - 蓝灰水墨龙纹牌桌 + 左右深色边饰；顶部中央蓝牌堆+「双龙牌 · 群龙争霸普通场」+「模式 / 底分 / 封顶」
 *  - 对家（顶部三段：牌组 | 头像+昵称+金币+×N | 听牌「胡牌X张」）；上家左侧、下家右侧（头像+昵称+金币+×N + 牌组 + 听牌面板）
 *  - 本家：左下头像+金币+×N、上方听牌面板「胡牌X张」+ 可胡牌面；底部横排大手牌（uid 角标）+ 金框摸牌区；
 *    手牌可补杠时牌顶橙色小圆「补杠」标；摸牌区右侧「自摸（倍率）」白字 + 橙色圆钮「补杠/杠/改色/复制…」/ 蓝紫圆钮「换/过」
 *  - 右下本家牌组（顺子x9 / 同花顺x6 橙色高亮）+ 底部状态栏「×N | 番型数：X」
 *  - 场景下方窄提示条保留插件操作说明（机会牌候选、改色说明等）
 * 另提供三类独立图片（均在相关指令/时机单独发送）：
 *  - 「番型明细」：对应真实对局点击番型数弹出的「胡 X张 总计 Y倍」浅蓝网格面板（双龙番型明细）；
 *  - 「牌型推荐」：推演大番推荐面板（双龙推荐）；
 *  - 「终局结算」：单局结束后四家排行 + 胡牌牌面 + 总倍率 + 牌型标签的结算页。
 * 纯函数、不依赖对局引擎，便于单独预览。
 */

import { FAN_SCENE_ART } from './sceneart'

export type TableCardKind = 'normal' | 'lai' | 'changeColor' | 'chance'

export interface TableCardView {
  kind: TableCardKind
  /** 点数文本（5~10/J/Q/K/A） */
  rank?: string
  /** 花色符号 ♠♦♥♣ */
  suit?: string
  /** 红桃/方块为红色 */
  red?: boolean
  /** 手牌 uid（角标显示） */
  uid?: number
}

export interface TableGroupView {
  groupId: number
  /** 展示牌面 */
  cards: TableCardView[]
  /** 牌组实际张数 */
  total: number
  /** 牌组类型展示名（刻子/顺子/同花/同花刻/同花顺） */
  typeLabel: string
  isAnGang: boolean
  isSelfMake: boolean
  /** 是否为同花牌组（含同花刻/同花顺）——真实页面以橙红高亮显示 */
  isTonghua: boolean
}

export interface TableWinCardView {
  card: TableCardView
  remaining: number
  /** 该完成牌的最高倍率（番型明细弹窗中显示） */
  multi?: number
}

export type TableTingStatus = 'none' | 'ting' | 'hu'

export interface TableTingView {
  status: TableTingStatus
  /** 玩家已胡牌（仍可能通过点炮继续胡） */
  isHu?: boolean
  winCount: number
  remainingCount: number
  totalMulti?: number
  bestMulti: number
  fanCount: number
  winCards: TableWinCardView[]
  /** 未展示的更多可胡牌型种数 */
  moreCount: number
}

/** 叠花：四种花色的叠花计数 */
export interface TableFlowerView {
  total: number
  suits: Array<{ symbol: string; red: boolean; count: number }>
}

export interface TableLastDiscardView {
  card: TableCardView
  label: string
}

export interface TableFanItemView {
  name: string
  rate: number
}

/** 真实对局大圆操作按钮 / 自摸发光字 */
export type TableActionTone = 'white' | 'orange' | 'purple' | 'blue' | 'gold'

export interface TableActionView {
  label: string
  /** 按钮下方小字（如 改花色 / 换一张 / 倍率） */
  sub?: string
  tone: TableActionTone
  /** 点击后发送的私聊指令（网页交互牌桌使用；图片模式忽略） */
  cmd?: string
}

/** 机会牌选牌页候选牌（真实对局「请选择你想要的牌」大牌面 + 补杠/胡倍率标） */
export interface TableChanceCandidateView {
  card: TableCardView
  canGang: boolean
  /** 角标文字：普通回合机会牌为「杠」（暗杠/补杠），已胡自动回合为「补杠」 */
  gangLabel?: string
  canHu: boolean
  huMulti?: number
}

/** 功能牌使用页：机会牌选牌（请选择你想要的牌） */
export interface TableChanceView {
  title: string
  tip: string
  candidates: TableChanceCandidateView[]
  pendingText?: string
  /** 候选牌点击后的指令前缀：普通机会牌等待序号输入（留空），已胡自动回合用「双龙胡牌选择 」 */
  cmdPrefix?: string
  /** 取消并放回按钮的点击指令（仅普通机会牌分步选择需要） */
  cancelCmd?: string
}

/** 多选候选操作项（吃/碰/明杠/暗杠/补杠多选时点击选择） */
export interface TableChoiceItemView {
  /** 操作名，如「碰牌 1」 */
  label: string
  /** 候选说明（牌面组合 / 牌组变化） */
  sub?: string
  /** 点击后发送的完整私聊指令 */
  cmd: string
}

/** 多选候选操作面板 */
export interface TableChoicePanelView {
  title: string
  items: TableChoiceItemView[]
  /** 状态守卫：面板仅在对应对局状态仍存在时显示，避免分步流程被打断后残留 */
  guard?: 'huColorChoice'
}

export interface TableSeatView {
  /** 本家 / 上家 / 对家 / 下家 */
  label: string
  /** 玩家N / 电脑 */
  playerText: string
  /** 座位号 */
  seatIndex: number
  isSelf: boolean
  isHu: boolean
  isTurn: boolean
  handCount: number
  groups: TableGroupView[]
  /** 金币（累计得分）文本（如 5736万 / 5.538亿 / 0） */
  coins: string
  /** 已胡次数（×N 徽章） */
  huCount: number
  /** 该家听牌「胡牌 X张」面板（真实对局四家均展示） */
  ting?: TableTingView
}

export interface TableViewModel {
  roomId: number
  modeLabel: string
  /** 底分 */
  baseScore: number
  /** 封顶文本（如 99.9万倍） */
  capText: string
  poolLeft: number
  poolTotal: number
  statusNote?: string
  up: TableSeatView
  across: TableSeatView
  down: TableSeatView
  self: TableSeatView
  selfHand: TableCardView[]
  poolCard: TableCardView | null
  selfFlowers: TableFlowerView
  lastDiscard: TableLastDiscardView | null
  ting: TableTingView
  opsTitle: string
  ops: string[]
  opsNote?: string
  prompt?: string
  /** 场次名（默认真实对局「双龙牌 · 群龙争霸普通场」） */
  sceneName?: string
  /** 中央出牌区展示的最近出牌（可多张，如 9 7 改 ? 改） */
  discardTiles?: TableCardView[]
  /** 与 selfHand 等长：true 表示该手牌可补杠（牌顶橙色小圆「补杠」标） */
  selfGangMarks?: boolean[]
  /** 摸牌区牌是否可补杠 */
  poolGangMark?: boolean
  /** 本家大圆操作按钮（自摸 / 补杠 / 改色 / 换 / 复制 / 杠 / 碰 / 吃 / 胡 / 过） */
  actionButtons?: TableActionView[]
  /** 中央倒计时圆环数字（可选；无则不显示圆环） */
  countdown?: number
  /** 操作按钮组上方「多选」提示（可选牌/目标多于一个时） */
  multiTag?: string
  /** 功能牌使用页：机会牌选牌遮罩 */
  chance?: TableChanceView
  /** 多选候选操作面板（吃/碰/明杠/暗杠/补杠存在多个候选时可点击选择） */
  choicePanel?: TableChoicePanelView
}

export interface FanDetailCellView {
  card: TableCardView
  /** 牌池中该具体牌的剩余张数（真实弹窗牌面右上角小圆数字） */
  remaining: number
  /** 完成牌倍率（真实弹窗牌面下方「1024倍」等） */
  multi: number
}

/** 独立「番型明细」图片数据（对应游戏内点击「番型数」弹出的「胡 X张 总计 Y倍」面板） */
export interface FanDetailViewModel {
  roomId?: number
  modeLabel?: string
  fanCount: number
  bestMulti?: number
  /** 弹窗标题：胡牌总张数（物理剩余张数之和） */
  winTotal?: number
  /** 弹窗标题：总计倍率（Σ 剩余张数 × 单张倍率） */
  totalMulti?: number
  /** 弹窗网格：每张可胡牌（牌面 + 剩余张数 + 倍率） */
  cells?: FanDetailCellView[]
  /** 兼容旧数据：番型名 × 倍率列表 */
  items?: TableFanItemView[]
  /** 未听牌等提示文字 */
  note?: string
}

const ESC_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

function esc(text: unknown): string {
  return String(text ?? '').replace(/[&<>"']/g, ch => ESC_MAP[ch] || ch)
}

/** 倍率原样整数（番型明细弹窗用：1024倍 / 18000倍 / 387000倍） */
export function formatMultiRaw(v: number): string {
  const n = Number.isFinite(v) ? v : 0
  return `${Math.round(n)}`
}

/**
 * 倍率缩写（截断保留，不四舍五入）：1024 → 1024，18432 → 1.8万，73728 → 7.3万，387000 → 38.7万
 * 用于：自摸/胡按钮副标、机会牌候选胡倍率标、番型明细弹窗标题与单格倍率
 */
export function formatMultiShort(v: number): string {
  const n = Number.isFinite(v) ? v : 0
  const trim = (s: string) => s.replace(/\.?0+$/, '')
  if (n >= 100000000) {
    const scaled = Math.floor((n / 100000000) * 100) / 100
    return `${trim(scaled.toFixed(2))}亿`
  }
  if (n >= 10000) {
    const scaled = Math.floor((n / 10000) * 10) / 10
    return `${trim(scaled.toFixed(1))}万`
  }
  return `${Math.round(n)}`
}

/** 渲染一张牌；size:'xs'|'sm'|'md'|'lg' */
function renderCard(card: TableCardView, size: string, opts: { uid?: boolean } = {}): string {
  const cls = [
    'card',
    size,
    card.kind === 'normal' ? (card.red ? 'red' : '') : card.kind,
  ].filter(Boolean).join(' ')
  const uidHtml = opts.uid && card.uid !== undefined ? `<span class="uid">${esc(card.uid)}</span>` : ''
  if (card.kind === 'lai') {
    return `<div class="${cls}">${uidHtml}<span class="glyph">癞</span><span class="orn">◈</span></div>`
  }
  if (card.kind === 'changeColor') {
    return `<div class="${cls}">${uidHtml}<span class="glyph">改</span><span class="subglyph">❖</span></div>`
  }
  if (card.kind === 'chance') {
    return `<div class="${cls}">${uidHtml}<span class="glyph">?</span><span class="subglyph">⚄</span></div>`
  }
  return `<div class="${cls}">${uidHtml}<span class="rank">${esc(card.rank || '')}</span><span class="suit">${esc(card.suit || '')}</span></div>`
}

/** 牌组面板：上方标签（同花组橙红高亮），下方小牌面 */
function renderGroupBlock(g: TableGroupView, opts: { right?: boolean } = {}): string {
  const tonghua = g.isTonghua || g.typeLabel.includes('同花')
  const label = `#${g.groupId} ${g.typeLabel}x${g.total}`
  // 真实对局牌组面板最多展示 4 张牌面，暗杠在牌面右下角标橙色「暗」角标
  const shown = g.cards.slice(0, 4)
  const cards = shown.map(c => renderCard(c, 'xs')).join('')
  const flag = g.isAnGang ? '<span class="g-flag">暗</span>' : ''
  return `<div class="group-block ${opts.right ? 'right' : ''} ${tonghua ? 'tonghua' : ''}">
    <div class="group-head"><span>${esc(label)}</span></div>
    <div class="group-cards">${cards}${flag}</div>
  </div>`
}

function renderGroups(groups: TableGroupView[], opts: { right?: boolean } = {}): string {
  if (!groups.length) return ''
  return `<div class="groups ${opts.right ? 'right' : ''}">${groups.map(g => renderGroupBlock(g, opts)).join('')}</div>`
}

function renderWinTile(w: TableWinCardView): string {
  const c = w.card
  if (c.kind === 'lai') return `<div class="win-tile lai"><span>癞</span></div>`
  if (c.kind === 'changeColor') return `<div class="win-tile changeColor"><span>改</span></div>`
  if (c.kind === 'chance') return `<div class="win-tile chance"><span>?</span></div>`
  const cls = c.red ? 'red' : ''
  return `<div class="win-tile ${cls}"><span class="wt-rank">${esc(c.rank || '')}</span><span class="wt-suit">${esc(c.suit || '')}</span></div>`
}

/** 听牌面板「胡牌 X张」+ 可胡牌面（真实对局四家都显示，橙红面板） */
function renderTingPanel(ting: TableTingView | undefined, opts: { compact?: boolean } = {}): string {
  if (!ting || ting.winCount <= 0) return ''
  const maxCards = opts.compact ? 5 : 7
  const tiles = ting.winCards.slice(0, maxCards).map(renderWinTile).join('')
  const more = ting.winCards.length > maxCards ? `<span class="hu-more">+${ting.winCards.length - maxCards}</span>` : ''
  return `<div class="hu-panel ${opts.compact ? 'compact' : ''}">
    <div class="hu-head"><span>胡牌</span><b>${ting.winCount}张</b></div>
    <div class="hu-tiles">${tiles}${more}</div>
  </div>`
}

/** 大圆操作按钮（真实对局右下：橙色/蓝紫圆钮 + 白色发光「自摸」字） */
function renderActionButtons(buttons: TableActionView[], multiTag?: string): string {
  if (!buttons.length) return ''
  const html = buttons.map(b => {
    const cmdAttr = b.cmd ? ` data-cmd="${esc(b.cmd)}"` : ''
    if (b.tone === 'white') {
      const sub = b.sub ? `<span class="ab-sub">${esc(b.sub)}</span>` : ''
      return `<div class="action-glow"${cmdAttr}><span class="ab-glow-label">${esc(b.label)}</span>${sub}</div>`
    }
    const sub = b.sub ? `<span class="ab-sub">${esc(b.sub)}</span>` : ''
    return `<div class="action-btn tone-${b.tone}"${cmdAttr}><span class="ab-circle">${esc(b.label)}</span>${sub}</div>`
  }).join('')
  const tag = multiTag ? `<span class="multi-tag">${esc(multiTag)}</span>` : ''
  // 「过」固定占据操作栏最右槽位；本状态没有「过」时右侧留出同宽空位，
  // 避免「过」点击后新画面在同一个像素位置换成「补杠」等其它指令导致误触
  const noPass = buttons.some(b => b.cmd === '双龙过') ? '' : ' no-pass'
  return `<div class="action-buttons${noPass}">${html}${tag}</div>`
}

/** 机会牌选牌页（「请选择你想要的牌」大牌面 + 补杠/胡倍率标 + 副标题提示） */
function renderChanceOverlay(chance: TableChanceView): string {
  const cards = chance.candidates.map((c, i) => {
    const gang = c.canGang ? `<span class="ch-gang ${c.gangLabel && c.gangLabel.length > 1 ? 'wide' : ''}">${esc(c.gangLabel || '杠')}</span>` : ''
    const hu = c.canHu ? `<span class="ch-hu">胡 ${esc(formatMultiShort(c.huMulti || 0))}倍</span>` : ''
    return `<div class="ch-card-wrap" data-cmd="${esc((chance.cmdPrefix || '') + (i + 1))}">${renderCard(c.card, 'xl')}${gang}${hu}</div>`
  }).join('')
  const pending = chance.pendingText
    ? `<div class="ch-pending"><span class="ch-spin"></span>${esc(chance.pendingText)}</div>` : ''
  const cancel = chance.cancelCmd
    ? `<div class="ch-cancel" data-cmd="${esc(chance.cancelCmd)}">取消并放回</div>` : ''
  return `<div class="chance-overlay">
    <div class="ch-head"><i></i><span>${esc(chance.title)}</span><i></i></div>
    <div class="ch-cards">${cards}</div>
    <div class="ch-tip">${esc(chance.tip)}<span class="ch-q">?</span></div>
    ${cancel}
    ${pending}
  </div>`
}

/** 多选候选操作面板（吃/碰/明杠/暗杠/补杠多选时点击直接发送对应指令） */
function renderChoicePanel(panel: TableChoicePanelView): string {
  const items = panel.items.map(it => `<div class="cp-item" data-cmd="${esc(it.cmd)}">
      <span class="cp-main"><b>${esc(it.label)}</b>${it.sub ? `<span class="cp-sub">${esc(it.sub)}</span>` : ''}</span>
      <span class="cp-go">点击选择</span>
    </div>`).join('')
  return `<div class="choice-panel">
    <div class="cp-head">${esc(panel.title)}</div>
    <div class="cp-list">${items}</div>
  </div>`
}

const CARD_CSS = `
  .card { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; flex: 0 0 auto;
    background: linear-gradient(180deg, #fdfdfb 0%, #eef1ee 100%); border-radius: 5px; color: #1a1c1f; line-height: 1;
    box-shadow: 0 2px 5px rgba(0,0,0,.36), inset 0 0 0 1px rgba(0,0,0,.09); }
  .card .rank { font-family: "Arial Black", "Microsoft YaHei", sans-serif; font-weight: 900; letter-spacing: -.5px; }
  .card .suit { font-weight: 800; opacity: .92; }
  .card .glyph { font-weight: 900; }
  .card .subglyph { font-weight: 700; opacity: .8; }
  .card .orn { opacity: .8; }
  .card.red { color: #d32626; }
  .card .uid { position: absolute; top: 1px; left: 2px; font-size: 7px; font-weight: 700; color: #8c948e; font-family: Consolas, "Courier New", monospace; letter-spacing: -.4px; z-index: 2; }
  .card.xs { width: 23px; height: 31px; border-radius: 3px; }
  .card.xs .rank { font-size: 12px; }
  .card.xs .suit { font-size: 9px; margin-top: 1px; }
  .card.xs .glyph { font-size: 13px; }
  .card.xs .orn, .card.xs .subglyph { font-size: 6px; margin-top: 1px; }
  .card.sm { width: 34px; height: 47px; border-radius: 4px; }
  .card.sm .rank { font-size: 18px; }
  .card.sm .suit { font-size: 13px; margin-top: 1px; }
  .card.sm .glyph { font-size: 19px; }
  .card.sm .orn, .card.sm .subglyph { font-size: 8px; margin-top: 1px; }
  .card.md { width: 42px; height: 58px; border-radius: 5px; box-shadow: 0 4px 9px rgba(0,0,0,.42), inset 0 0 0 1px rgba(0,0,0,.09); }
  .card.md .rank { font-size: 23px; }
  .card.md .suit { font-size: 16px; margin-top: 2px; }
  .card.md .glyph { font-size: 24px; }
  .card.md .orn, .card.md .subglyph { font-size: 10px; margin-top: 2px; }
  .card.lg { width: 55px; height: 80px; border-radius: 6px; box-shadow: 0 4px 9px rgba(0,0,0,.42), inset 0 0 0 1px rgba(0,0,0,.08); }
  .card.lg .rank { font-size: 31px; }
  .card.lg .suit { font-size: 20px; margin-top: 3px; }
  .card.lg .glyph { font-size: 32px; }
  .card.lg .orn, .card.lg .subglyph { font-size: 12px; margin-top: 2px; }
  .card.lg .uid { font-size: 9px; top: 2px; left: 3px; }
  .card.xl { width: 104px; height: 136px; border-radius: 8px; box-shadow: 0 5px 14px rgba(0,0,0,.45), inset 0 0 0 1px rgba(0,0,0,.08); }
  .card.xl .rank { font-size: 56px; }
  .card.xl .suit { font-size: 36px; margin-top: 4px; }
  .card.xl .glyph { font-size: 58px; }
  .card.xl .orn, .card.xl .subglyph { font-size: 20px; margin-top: 4px; }
  .card.lai { background: linear-gradient(165deg, #fff8dc 0%, #ffe088 45%, #efb13a 100%); color: #8e2f0c; border: 1px solid #e8a532;
    box-shadow: 0 3px 8px rgba(0,0,0,.38), 0 0 10px rgba(255,190,80,.45), inset 0 0 8px rgba(255,255,255,.55); }
  .card.lai .glyph { font-family: "KaiTi", "STKaiti", "Microsoft YaHei", serif; }
  .card.lai .uid { color: #8a5b12; }
  .card.changeColor { background: linear-gradient(165deg, #f6ecff 0%, #d9b8ff 52%, #ab7cf5 100%); color: #3d1678; border: 1px solid #c9a0ff; }
  .card.chance { background: linear-gradient(165deg, #ecf9ff 0%, #b9e5ff 52%, #6fc2f6 100%); color: #0b3f70; border: 1px solid #8fd0f8; }
`

const APP_CSS = `
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #1a2333; }
  body { width: 1200px; font-family: "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Segoe UI", "Segoe UI Symbol", sans-serif; color: #eef4ff; }
  .app { width: 1200px; background: #1a2333; }
  .scene { position: relative; width: 1200px; height: 534px; overflow: hidden;
    background:
      radial-gradient(ellipse at 50% 46%, rgba(178,198,228,.34), transparent 58%),
      radial-gradient(ellipse at 14% 14%, rgba(128,150,188,.34), transparent 46%),
      radial-gradient(ellipse at 88% 84%, rgba(52,66,96,.55), transparent 58%),
      linear-gradient(152deg, #7888a4 0%, #5e6e8c 26%, #4c5b7a 55%, #3a4762 80%, #2f3a52 100%);
  }
  .scene::before { content: ''; position: absolute; inset: 0; pointer-events: none;
    background-image:
      repeating-linear-gradient(118deg, rgba(255,255,255,.028) 0 2px, transparent 2px 12px),
      repeating-linear-gradient(28deg, rgba(0,0,0,.05) 0 1px, transparent 1px 10px),
      radial-gradient(circle at 50% 50%, transparent 54%, rgba(8,14,26,.52) 100%);
    opacity: .8;
  }
  .edge { position: absolute; top: 0; bottom: 0; width: 16px; z-index: 2;
    background: linear-gradient(90deg, rgba(10,16,28,.85), rgba(22,32,52,.55) 55%, transparent); }
  .edge.left { left: 0; }
  .edge.right { right: 0; transform: scaleX(-1); }
  .center-deco { position: absolute; inset: 0; width: 1200px; height: 534px; pointer-events: none; z-index: 0; }

  /* 顶部信息栏：仅保留牌桌对局信息（场次/模式/底分封顶），不带外部页面入口 */
  .scene-head { position: absolute; top: 6px; left: 50%; transform: translateX(-50%); z-index: 3; display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .deck-icon { display: flex; gap: 2px; }
  .deck-icon i { width: 9px; height: 17px; border-radius: 2px; background: linear-gradient(180deg, #8fc6ff 0%, #3f86e8 60%, #2a63c4 100%); border: 1px solid rgba(224,240,255,.85); box-shadow: 0 1px 3px rgba(0,0,0,.35); }
  .scene-title { font-size: 12px; font-weight: 800; color: rgba(255,255,255,.96); text-shadow: 0 1px 2px rgba(0,0,0,.6); letter-spacing: .5px; white-space: nowrap; }
  .scene-sub { font-size: 11px; font-weight: 700; color: rgba(255,255,255,.92); text-shadow: 0 1px 2px rgba(0,0,0,.6); white-space: nowrap; }

  /* 头像 */
  .avatar { position: relative; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 900; color: #fff; flex: 0 0 auto; text-shadow: 0 1px 3px rgba(0,0,0,.65);
    background: radial-gradient(circle at 35% 28%, #9fc6f8 0%, #4a78b8 52%, #24406f 100%);
    border: 2px solid #e9c57d; box-shadow: 0 0 0 2px rgba(60,150,110,.42), 0 3px 8px rgba(0,0,0,.45);
  }
  .avatar.up { background: radial-gradient(circle at 35% 28%, #d8b08a 0%, #8f6544 52%, #4f3524 100%); }
  .avatar.across { background: radial-gradient(circle at 35% 28%, #f3a9c8 0%, #c44b8a 52%, #7a2452 100%); }
  .avatar.down { background: radial-gradient(circle at 35% 28%, #c7d7ee 0%, #7e96bd 52%, #45587a 100%); }
  .avatar.self { background: radial-gradient(circle at 35% 28%, #ffe0ee 0%, #ff92c0 52%, #c94884 100%); border-color: #ffe2a2; }
  .avatar.turn { border-color: #ffe08a; box-shadow: 0 0 0 3px rgba(255,205,90,.7), 0 0 14px rgba(255,200,80,.7), 0 3px 8px rgba(0,0,0,.45); }
  .avatar.hu { filter: saturate(.82) brightness(.94); }
  .avatar.size-sm { width: 44px; height: 44px; font-size: 15px; }
  .avatar.size-lg { width: 50px; height: 50px; font-size: 17px; }

  .player-meta { display: flex; flex-direction: column; gap: 1px; min-width: 0; text-shadow: 0 1px 2px rgba(0,0,0,.7); }
  .player-meta.name-first { align-items: flex-start; }
  .player-meta.center { align-items: center; text-align: center; }
  .pm-name { font-size: 12px; font-weight: 800; color: #fff; max-width: 108px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pm-coins { display: flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 900; color: #ffeab4; white-space: nowrap; }
  .coin-icon { width: 12px; height: 12px; border-radius: 50%; display: inline-block; flex: 0 0 auto; background: radial-gradient(circle at 35% 30%, #fff6c2 0%, #ffbf2c 55%, #c47a00 100%); box-shadow: inset 0 0 0 1px rgba(120,70,0,.55), 0 1px 2px rgba(0,0,0,.45); }
  .pm-multi { display: inline-flex; align-items: center; gap: 3px; font-size: 11px; font-weight: 900; color: #fff; white-space: nowrap; }
  .pm-multi .gem { width: 10px; height: 10px; display: inline-block; transform: rotate(45deg); border-radius: 2px; background: linear-gradient(135deg, #ffd36e, #ff7a3d); box-shadow: 0 0 5px rgba(255,120,50,.6); }
  .hu-flag, .turn-flag { font-size: 8px; font-weight: 800; padding: 0 4px; border-radius: 3px; line-height: 13px; }
  .hu-flag { background: #ff8550; color: #2c0d00; }
  .turn-flag { background: linear-gradient(180deg, #ffe08a, #e3a935); color: #4a2c00; }
  .self-tag { font-size: 9px; font-weight: 800; color: #4a2c00; background: linear-gradient(180deg, #ffe08a, #e3a935); border-radius: 4px; padding: 0 4px; line-height: 13px; text-shadow: none; }

  /* 牌组 */
  .groups { display: flex; gap: 8px; align-items: flex-start; }
  .groups.right { justify-content: flex-end; }
  .group-block { display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .group-head { display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 800; color: #fff; padding: 1px 7px; border-radius: 3px; white-space: nowrap;
    background: rgba(24,30,44,.82); border: 1px solid rgba(255,255,255,.16); text-shadow: 0 1px 1px rgba(0,0,0,.6);
  }
  .group-block.tonghua .group-head { background: linear-gradient(180deg, #ff9a3c 0%, #e85a20 100%); border-color: #ffd0a0; color: #fff; box-shadow: 0 0 8px rgba(255,120,50,.6); }
  .group-cards { display: flex; gap: 1px; }
  .group-block.tonghua .card { box-shadow: 0 0 0 1px #ff9a3c, 0 0 8px rgba(255,110,40,.55), 0 2px 4px rgba(0,0,0,.35); }
  .group-cards { position: relative; align-items: center; }
  .g-flag { position: absolute; right: -5px; bottom: -3px; width: 15px; height: 15px; border-radius: 3px; display: flex; align-items: center; justify-content: center;
    font-size: 9px; font-weight: 900; color: #fff; background: linear-gradient(180deg, #ffa23e 0%, #f0671a 100%); border: 1px solid #ffd9ae; box-shadow: 0 1px 3px rgba(0,0,0,.45); z-index: 2; }

  /* 对家（顶部三段） */
  .across-zone { position: absolute; top: 66px; left: 50%; transform: translateX(-50%); width: 880px; display: grid; grid-template-columns: 1fr auto 1fr; align-items: start; gap: 10px; z-index: 3; }
  .across-left { display: flex; justify-content: flex-end; }
  .across-right { display: flex; justify-content: flex-start; }
  .across-center { display: flex; align-items: center; gap: 6px; padding: 3px 10px 4px; border-radius: 22px; background: rgba(18,28,46,.42); border: 1px solid rgba(255,255,255,.14); }
  .across-center .player-meta { flex-direction: row; align-items: center; gap: 6px; }
  .across-center .pm-name { max-width: 96px; }

  /* 左右家 */
  .seat-side { position: absolute; width: 240px; z-index: 4; display: flex; flex-direction: column; gap: 6px; }
  .seat-side.left { left: 22px; top: 84px; }
  .seat-side.right { right: 22px; top: 84px; align-items: flex-end; }
  .side-head { display: flex; align-items: center; gap: 7px; }
  .seat-side.right .side-head { flex-direction: row-reverse; }
  .side-groups { padding-left: 4px; }
  .seat-side.right .side-groups { padding-right: 4px; display: flex; justify-content: flex-end; }
  .side-ting { margin-top: 28px; }
  .seat-side.right .side-ting { display: flex; justify-content: flex-end; }

  /* 听牌「胡牌X张」面板 */
  .hu-panel { display: inline-flex; flex-direction: column; gap: 2px; padding: 4px 6px 5px; border-radius: 4px;
    background: linear-gradient(180deg, rgba(168,66,36,.94) 0%, rgba(118,36,18,.9) 100%);
    border: 1px solid rgba(255,176,96,.7); box-shadow: 0 2px 7px rgba(0,0,0,.38), inset 0 1px 0 rgba(255,220,180,.22);
  }
  .hu-panel.compact { padding: 3px 5px 4px; }
  .hu-head { display: flex; align-items: baseline; gap: 4px; font-size: 10px; font-weight: 800; color: #ffe9c8; white-space: nowrap; text-shadow: 0 1px 1px rgba(0,0,0,.55); }
  .hu-head b { font-size: 11px; color: #fff; }
  .hu-tiles { display: flex; gap: 2px; align-items: center; flex-wrap: nowrap; }
  .win-tile { position: relative; width: 22px; height: 28px; border-radius: 3px; background: linear-gradient(180deg, #fff, #eceeea 100%); color: #17191c; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; box-shadow: 0 1px 3px rgba(0,0,0,.35), inset 0 0 0 1px rgba(0,0,0,.08); flex: 0 0 auto; }
  .win-tile.red { color: #d32626; }
  .win-tile.lai { background: linear-gradient(160deg, #fff7d6, #ffd878 60%, #f0ac36); color: #8e2f0c; font-family: "KaiTi", "STKaiti", serif; font-weight: 900; font-size: 13px; }
  .win-tile.changeColor { background: linear-gradient(160deg, #f6ecff, #d9b8ff 60%, #ab7cf5); color: #3d1678; font-weight: 900; font-size: 13px; }
  .win-tile.chance { background: linear-gradient(160deg, #ecf9ff, #b9e5ff 60%, #6fc2f6); color: #0b3f70; font-weight: 900; font-size: 13px; }
  .win-tile .wt-rank { font-size: 12px; font-weight: 900; }
  .win-tile .wt-suit { font-size: 8px; font-weight: 700; margin-top: 1px; }
  .hu-more { font-size: 9px; color: rgba(255,255,255,.85); }

  /* 中央出牌区 + 倒计时 */
  .discard-zone { position: absolute; left: 50%; top: 166px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 5px; z-index: 3; }
  .discard-row { display: flex; gap: 3px; align-items: center; min-height: 58px; }
  .discard-row .card { box-shadow: 0 0 0 1px rgba(255,255,255,.35), 0 3px 8px rgba(0,0,0,.42); }
  .discard-empty { font-size: 11px; color: rgba(255,255,255,.55); text-shadow: 0 1px 2px rgba(0,0,0,.5); padding: 20px 0; }
  .discard-label { font-size: 9px; color: rgba(255,255,255,.78); text-shadow: 0 1px 2px rgba(0,0,0,.55); }
  .countdown-ring { width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; font-weight: 900; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.55);
    background: radial-gradient(circle at 50% 36%, rgba(126,166,232,.95), rgba(52,84,152,.95) 62%, rgba(28,48,94,.96));
    border: 2px solid rgba(228,240,255,.9); box-shadow: 0 0 0 3px rgba(128,170,230,.24), 0 0 14px rgba(122,172,255,.55);
  }

  /* 本家区域 */
  .self-info { position: absolute; left: 18px; bottom: 14px; display: flex; align-items: flex-end; gap: 7px; z-index: 5; }
  .self-info .player-meta { gap: 1px; padding-bottom: 2px; }
  .self-info .pm-name { font-size: 12px; }
  .self-info .pm-coins { font-size: 14px; }
  .self-ting { position: absolute; left: 20px; bottom: 96px; z-index: 5; }

  .hand-zone { position: absolute; left: 50%; bottom: 38px; transform: translateX(-50%); display: flex; align-items: flex-end; gap: 3px; z-index: 4; }
  .hand-slot { position: relative; display: flex; flex-direction: column; align-items: center; }
  .hand-slot .card { box-shadow: 0 4px 9px rgba(0,0,0,.42), inset 0 0 0 1px rgba(0,0,0,.08); }
  .hand-slot .card.lai { box-shadow: 0 4px 10px rgba(0,0,0,.4), 0 0 12px rgba(255,190,80,.5), inset 0 0 8px rgba(255,255,255,.55); }
  .gang-mark { position: absolute; top: -17px; left: 50%; transform: translateX(-50%); font-size: 9px; font-weight: 800; color: #fff; background: linear-gradient(180deg, #ffa24a, #ee6d1f); border: 1px solid #ffd9b0; border-radius: 999px; padding: 1px 6px; white-space: nowrap; box-shadow: 0 2px 5px rgba(0,0,0,.4); z-index: 3; }
  .pool-sep { width: 14px; flex: 0 0 auto; }
  .pool-slot { position: relative; display: flex; flex-direction: column; align-items: center; }
  .pool-slot .card.pool { box-shadow: 0 0 0 2px #ffd66e, 0 0 14px rgba(255,214,120,.55), 0 4px 9px rgba(0,0,0,.42); }
  .empty-hand { font-size: 12px; color: rgba(255,255,255,.55); padding-bottom: 24px; }

  /* 本家牌组（右下） */
  .self-groups { position: absolute; right: 16px; bottom: 34px; z-index: 5; display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
  .self-groups .groups { flex-direction: row; gap: 9px; align-items: flex-end; }
  .self-groups .group-head { font-size: 11px; padding: 2px 9px; }
  .self-groups .group-block.tonghua .group-head { box-shadow: 0 0 10px rgba(255,110,40,.75); }

  /* 大圆操作按钮 / 自摸发光字 */
  .action-buttons { position: absolute; right: 128px; bottom: 126px; z-index: 6; display: flex; align-items: flex-end; gap: 10px; }
  .action-buttons.no-pass { padding-right: 62px; }
  .action-glow { display: flex; flex-direction: column; align-items: center; line-height: 1; }
  .ab-glow-label { font-size: 32px; font-weight: 900; color: #fff; letter-spacing: 3px; text-shadow: 0 0 10px rgba(255,150,60,.85), 0 2px 4px rgba(0,0,0,.7), 0 0 22px rgba(255,110,30,.55); }
  .ab-sub { font-size: 10px; font-weight: 800; color: #ffe08a; text-shadow: 0 1px 2px rgba(0,0,0,.7); margin-top: 2px; white-space: nowrap; }
  .action-btn { display: flex; flex-direction: column; align-items: center; gap: 1px; }
  .ab-circle { width: 52px; height: 52px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 900; color: #fff; white-space: nowrap; text-shadow: 0 1px 2px rgba(0,0,0,.45); letter-spacing: 1px;
    box-shadow: 0 4px 10px rgba(0,0,0,.42), inset 0 2px 0 rgba(255,255,255,.45), inset 0 -3px 6px rgba(0,0,0,.22);
    border: 2px solid rgba(255,255,255,.62);
  }
  .action-btn.tone-orange .ab-circle { background: radial-gradient(circle at 36% 28%, #ffc057 0%, #ff8a2a 46%, #e35f12 100%); }
  .action-btn.tone-purple .ab-circle { background: radial-gradient(circle at 36% 28%, #c7a4ff 0%, #8f62ee 50%, #5f36c2 100%); }
  .action-btn.tone-blue .ab-circle { background: radial-gradient(circle at 36% 28%, #9bd6ff 0%, #4b94f0 52%, #2462c8 100%); }
  .action-btn.tone-gold .ab-circle { background: radial-gradient(circle at 36% 28%, #fff0a8 0%, #f2c24c 50%, #c78f1a 100%); color: #5a3600; }
  .action-btn .ab-sub { margin-top: 1px; }

  /* 底部状态栏：×N | 番型数：X（仅保留牌局相关数值） */
  .status-bar { position: absolute; right: 14px; bottom: 8px; z-index: 6; display: flex; align-items: center; gap: 7px; }
  .bar-multi { display: inline-flex; align-items: center; gap: 3px; font-size: 15px; font-weight: 900; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.7); }
  .bar-multi .gem { width: 13px; height: 13px; display: inline-block; transform: rotate(45deg); border-radius: 2px; background: linear-gradient(135deg, #ffd36e, #ff7a3d); box-shadow: 0 0 6px rgba(255,120,50,.7); }
  .bar-sep { width: 1px; height: 14px; background: rgba(255,255,255,.32); }
  .fan-stat { display: inline-flex; align-items: baseline; gap: 2px; font-size: 13px; font-weight: 800; color: rgba(255,255,255,.94); text-shadow: 0 1px 2px rgba(0,0,0,.7); white-space: nowrap; }
  .fan-stat b { font-size: 15px; color: #fff; }
  /* 底部状态栏 · 叠花等级小标（每次渲染按本家实时 flowerLevel 生成） */
  .flower-stat { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
  .flower-stat .fl-label { font-size: 12px; font-weight: 800; color: rgba(255,255,255,.92); text-shadow: 0 1px 2px rgba(0,0,0,.7); letter-spacing: 1px; }
  .fl-suit { display: inline-flex; align-items: center; gap: 1px; font-size: 12px; font-weight: 800; color: #eef4ff; padding: 0 4px; line-height: 16px; border-radius: 4px; background: rgba(255,255,255,.1); text-shadow: 0 1px 2px rgba(0,0,0,.7); }
  .fl-suit.red { color: #ffb3ac; }
  .fl-suit b { font-size: 13px; font-weight: 900; margin-left: 1px; color: #fff; }
  .fl-suit.red b { color: #ffd6d0; }

  .multi-tag { position: absolute; top: -22px; right: 0; font-size: 10px; font-weight: 900; color: #fff; padding: 1px 9px; border-radius: 4px; white-space: nowrap;
    background: linear-gradient(180deg, #ff8a3c 0%, #e04f14 100%); border: 1px solid #ffcf9e; box-shadow: 0 2px 6px rgba(0,0,0,.4); letter-spacing: 1px; }

  /* 中央牌堆剩余数蓝色方牌 */
  .deck-count { min-width: 36px; height: 32px; padding: 0 7px; border-radius: 5px; display: flex; align-items: center; justify-content: center;
    font-size: 18px; font-weight: 900; color: #dcebff; letter-spacing: .5px; background: linear-gradient(180deg, #4f7fd6 0%, #355fae 100%);
    border: 1px solid rgba(190,218,255,.75); box-shadow: 0 2px 7px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.35); text-shadow: 0 1px 2px rgba(0,0,0,.45); }

  /* 机会牌选牌页 */
  .chance-overlay { position: absolute; inset: 0; z-index: 30; display: flex; flex-direction: column; align-items: center; padding-top: 14px;
    background: linear-gradient(180deg, rgba(38,64,140,.86) 0%, rgba(56,90,176,.76) 42%, rgba(44,72,148,.6) 66%, rgba(34,54,112,.22) 80%, rgba(24,40,84,0) 100%); }
  .ch-head { display: flex; align-items: center; gap: 14px; font-size: 24px; font-weight: 900; color: #fff; letter-spacing: 2px; text-shadow: 0 2px 6px rgba(0,0,0,.55), 0 0 14px rgba(150,190,255,.55); }
  .ch-head i { width: 150px; height: 2px; background: linear-gradient(90deg, transparent, rgba(255,255,255,.72)); display: inline-block; }
  .ch-head i:last-child { transform: scaleX(-1); }
  .ch-cards { display: flex; align-items: center; justify-content: center; gap: 20px; margin-top: 22px; min-height: 170px; }
  .ch-card-wrap { position: relative; filter: drop-shadow(0 8px 16px rgba(0,0,0,.4)); }
  .ch-gang { position: absolute; right: -8px; top: -8px; width: 34px; height: 34px; border-radius: 999px; display: flex; align-items: center; justify-content: center;
    font-size: 17px; font-weight: 900; color: #fff; background: radial-gradient(circle at 36% 28%, #ffc057 0%, #ff7b22 55%, #dd4f0e 100%);
    border: 2px solid #ffe0b0; box-shadow: 0 0 10px rgba(255,130,40,.8), 0 2px 5px rgba(0,0,0,.4); text-shadow: 0 1px 2px rgba(0,0,0,.35); }
  .ch-gang.wide { width: auto; min-width: 34px; padding: 0 6px; font-size: 12px; letter-spacing: 1px; right: -10px; }
  .ch-hu { position: absolute; left: 50%; bottom: -14px; transform: translateX(-50%); white-space: nowrap; font-size: 12px; font-weight: 900; color: #fff;
    padding: 2px 11px; border-radius: 999px; background: linear-gradient(180deg, #ffb347 0%, #f06f12 100%); border: 1px solid #ffe0b0; box-shadow: 0 2px 6px rgba(0,0,0,.4); }
  .ch-tip { margin-top: 34px; display: inline-flex; align-items: center; gap: 7px; font-size: 16px; font-weight: 800; color: #fff; letter-spacing: .5px; text-shadow: 0 1px 3px rgba(0,0,0,.55); }
  .ch-q { width: 20px; height: 20px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 900; color: #fff; background: rgba(255,255,255,.24); border: 1px solid rgba(255,255,255,.65); }
  .ch-cancel { margin-top: 12px; padding: 6px 22px; border-radius: 999px; font-size: 13px; font-weight: 800; color: #eaf2ff;
    background: rgba(255,255,255,.13); border: 1px solid rgba(210,228,255,.6); box-shadow: 0 2px 8px rgba(0,0,0,.35); }
  .ch-pending { position: absolute; left: 26px; bottom: 44px; display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 16px; border-radius: 999px; font-size: 12px; font-weight: 800; color: #eaf2ff;
    background: linear-gradient(180deg, #6d9be0 0%, #3a66b4 100%); border: 1px solid rgba(210,228,255,.7); box-shadow: 0 3px 8px rgba(0,0,0,.4); }
  .ch-spin { width: 12px; height: 12px; border-radius: 50%; border: 2px solid rgba(255,255,255,.45); border-top-color: #fff; display: inline-block; }

  /* 多选候选操作面板（吃/碰/明杠/暗杠/补杠多选时点击选择） */
  .choice-panel { position: absolute; inset: 0; z-index: 28; display: flex; flex-direction: column; align-items: center; justify-content: center;
    background: rgba(8,13,26,.74); padding: 18px 24px; }
  .cp-head { font-size: 18px; font-weight: 900; color: #fff; letter-spacing: 1px; margin-bottom: 12px; text-shadow: 0 2px 6px rgba(0,0,0,.6); }
  .cp-list { display: flex; flex-direction: column; gap: 8px; width: 660px; max-height: 400px; overflow-y: auto; }
  .cp-item { display: flex; align-items: center; gap: 12px; padding: 9px 14px; border-radius: 10px; cursor: pointer;
    background: linear-gradient(180deg, rgba(62,94,160,.94) 0%, rgba(40,64,118,.94) 100%); border: 1px solid rgba(160,196,255,.45);
    box-shadow: 0 3px 10px rgba(0,0,0,.35); }
  .cp-item:hover { filter: brightness(1.16); border-color: rgba(255,214,120,.8); }
  .cp-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .cp-main b { font-size: 15px; font-weight: 900; color: #ffe9b0; }
  .cp-sub { font-size: 12px; color: #dbe6f7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cp-go { flex: 0 0 auto; font-size: 12px; font-weight: 800; color: #9ec4ff; }

  /* 场景下方：插件提示条（原文字说明保留） */
  .tips { padding: 8px 14px 10px; background: #141c2b; }
  .prompt-strip { padding: 7px 12px; border-radius: 8px; display: flex; gap: 8px; align-items: flex-start; background: rgba(255,214,120,.1); border: 1px solid rgba(255,214,120,.34); margin-bottom: 6px; }
  .prompt-tag { flex: 0 0 auto; font-size: 10px; font-weight: 900; color: #4a2c00; background: linear-gradient(180deg, #ffe08a, #e3a935); padding: 2px 8px; border-radius: 5px; }
  .prompt-text { flex: 1 1 auto; min-width: 0; font-size: 12px; line-height: 1.55; color: #fff4d6; white-space: pre-wrap; word-break: break-word; }
  .ops-lines { padding: 6px 10px; border-radius: 8px; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.14); font-size: 11px; line-height: 1.6; color: #dbe6f7; white-space: pre-wrap; word-break: break-word; }
`

const SCENE_SVG = `<svg class="center-deco" viewBox="0 0 1200 534" aria-hidden="true">
  <g fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="2">
    <circle cx="600" cy="250" r="208"/>
    <circle cx="600" cy="250" r="170" stroke-dasharray="3 8"/>
    <circle cx="600" cy="250" r="118"/>
  </g>
  <g fill="none" stroke="rgba(24,38,64,0.36)" stroke-linecap="round">
    <path d="M400 320 C480 388 590 372 620 312 C648 258 580 218 540 248 C505 274 525 322 570 322 C640 322 700 268 740 208 C775 156 730 118 690 143" stroke-width="20"/>
    <path d="M400 320 C480 388 590 372 620 312 C648 258 580 218 540 248 C505 274 525 322 570 322 C640 322 700 268 740 208 C775 156 730 118 690 143" stroke-width="5" stroke="rgba(214,228,252,0.14)"/>
    <path d="M440 186 C472 158 520 164 532 194 C541 219 516 236 498 219" stroke-width="10"/>
  </g>
  <text x="965" y="118" text-anchor="middle" font-size="30" font-weight="900" fill="rgba(224,234,250,0.14)" letter-spacing="4">双龙戏珠</text>
  <text x="965" y="146" text-anchor="middle" font-size="12" font-weight="700" fill="rgba(224,234,250,0.12)" letter-spacing="7">欢乐双龙</text>
</svg>`

function renderAvatar(seat: TableSeatView, size: 'sm' | 'lg'): string {
  const posCls = seat.isSelf ? 'self' : (seat.seatIndex === 1 ? 'down' : seat.seatIndex === 2 ? 'across' : 'up')
  const cls = ['avatar', 'size-' + size, posCls, seat.isTurn ? 'turn' : '', seat.isHu ? 'hu' : ''].filter(Boolean).join(' ')
  const inner = seat.isSelf ? '我' : (seat.playerText === '电脑' ? '电' : '玩')
  return `<div class="${cls}">${esc(inner)}</div>`
}

function renderMeta(seat: TableSeatView, align: 'center' | 'name-first' = 'center', showName = true): string {
  const tags: string[] = []
  if (seat.isHu) tags.push('<span class="hu-flag">已胡</span>')
  if (seat.isTurn) tags.push('<span class="turn-flag">回合</span>')
  return `<div class="player-meta ${align}">
    ${showName ? `<span class="pm-name">${esc(seat.playerText)}</span>` : ''}
    <span class="pm-coins"><span class="coin-icon"></span>${esc(seat.coins)}</span>
    <span class="pm-multi"><span class="gem"></span>×${seat.huCount} ${tags.join(' ')}</span>
  </div>`
}

function renderTopbar(model: TableViewModel): string {
  return `<div class="scene-head">
      <div class="deck-icon"><i></i><i></i><i></i></div>
      <div class="scene-title">${esc(model.sceneName || '双龙牌 · 群龙争霸普通场')}</div>
      <div class="scene-sub">${esc(model.modeLabel)} &nbsp; 底分：${esc(model.baseScore)} &nbsp; 封顶：${esc(model.capText)}</div>
    </div>`
}

function renderAcross(across: TableSeatView): string {
  return `<div class="across-zone">
    <div class="across-left">${renderGroups(across.groups)}</div>
    <div class="across-center">
      ${renderAvatar(across, 'sm')}
      ${renderMeta(across, 'center', true)}
    </div>
    <div class="across-right">${renderTingPanel(across.ting, { compact: true })}</div>
  </div>`
}

function renderSideSeat(seat: TableSeatView, side: 'left' | 'right'): string {
  return `<div class="seat-side ${side}">
    <div class="side-head">
      ${renderAvatar(seat, 'lg')}
      ${renderMeta(seat, 'name-first')}
    </div>
    <div class="side-groups">${renderGroups(seat.groups)}</div>
    <div class="side-ting">${renderTingPanel(seat.ting, { compact: true })}</div>
  </div>`
}

/** 主牌局页面 HTML（1200 × 534 场景 + 下方提示条） */
export function buildTableViewHTML(model: TableViewModel): string {
  const self = model.self
  const marks = model.selfGangMarks || []
  const handSlots = model.selfHand.length
    ? model.selfHand.map((c, i) => {
        const cmdAttr = c.uid !== undefined ? ` data-cmd="双龙出牌 ${esc(c.uid)}"` : ''
        return `<div class="hand-slot"${cmdAttr}>${marks[i] ? '<span class="gang-mark">补杠</span>' : ''}${renderCard(c, 'lg', { uid: true })}</div>`
      }).join('')
    : '<span class="empty-hand">无手牌</span>'
  const poolHtml = model.poolCard
    ? `<span class="pool-sep"></span><div class="pool-slot" data-cmd="双龙出牌">${model.poolGangMark ? '<span class="gang-mark">补杠</span>' : ''}${renderCard(model.poolCard, 'lg pool', { uid: true })}</div>`
    : ''

  const discardTiles: TableCardView[] = model.discardTiles && model.discardTiles.length
    ? model.discardTiles
    : (model.lastDiscard ? [model.lastDiscard.card] : [])
  const discardHtml = discardTiles.length
    ? discardTiles.slice(0, 7).map(c => renderCard(c, 'md')).join('')
    : '<span class="discard-empty">等待出牌</span>'
  const deckCountHtml = `<div class="deck-count">${esc(model.poolLeft)}</div>`
  const discardLabel = model.lastDiscard && !(model.discardTiles && model.discardTiles.length)
    ? `<span class="discard-label">${esc(model.lastDiscard.label)}</span>` : ''
  const countdownHtml = model.countdown !== undefined
    ? `<div class="countdown-ring">${esc(model.countdown)}</div>`
    : ''

  const buttons = model.actionButtons || []
  const buttonHtml = renderActionButtons(buttons, model.multiTag)
  const chanceHtml = model.chance ? renderChanceOverlay(model.chance) : ''
  const choiceHtml = model.choicePanel ? renderChoicePanel(model.choicePanel) : ''

  const promptHtml = model.prompt
    ? `<div class="prompt-strip"><span class="prompt-tag">提示</span><div class="prompt-text">${esc(model.prompt)}</div></div>`
    : ''
  // 未映射为圆形按钮的操作项（长说明/出牌/候选列表）保留在提示条
  const isMappedOp = (op: string) => buttons.some(b =>
    op === b.label || op.startsWith(`${b.label}（`) || op.startsWith(`${b.label}(`)
    || ((b.label === '自摸' || b.label === '胡') && /^胡（倍率/.test(op)),
  )
  const leftoverOps = model.ops.filter(op => op && !isMappedOp(op))
  const opsLinesHtml = leftoverOps.length
    ? `<div class="ops-lines">可用操作：\n${leftoverOps.map(op => esc(op)).join('\n')}${model.opsNote ? `\n${esc(model.opsNote)}` : ''}</div>`
    : (model.opsNote ? `<div class="ops-lines">${esc(model.opsNote)}</div>` : '')
  const tipsHtml = promptHtml || opsLinesHtml
    ? `<div class="tips">${promptHtml}${opsLinesHtml}</div>`
    : ''

  const selfTing = renderTingPanel(model.ting.winCount > 0 ? model.ting : self.ting, { compact: false })

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>双龙牌 · 房间 #${esc(model.roomId)}</title>
<style>
${CARD_CSS}
${APP_CSS}
</style>
</head>
<body>
<div class="app">
  <div class="scene">
    <div class="edge left"></div>
    <div class="edge right"></div>
    ${SCENE_SVG}
    ${renderTopbar(model)}
    ${renderAcross(model.across)}
    ${renderSideSeat(model.up, 'left')}
    ${renderSideSeat(model.down, 'right')}

    <div class="discard-zone">
      ${deckCountHtml}
      <div class="discard-row">${discardHtml}</div>
      ${discardLabel}
      ${countdownHtml}
    </div>

    <div class="self-ting">${selfTing}</div>
    <div class="self-info">
      ${renderAvatar(self, 'lg')}
      <div class="player-meta name-first">
        <span class="pm-name">${esc(self.playerText)} <span class="self-tag">${esc(self.label)}</span></span>
        <span class="pm-coins"><span class="coin-icon"></span>${esc(self.coins)}</span>
        <span class="pm-multi"><span class="gem"></span>×${self.huCount}${self.isTurn ? ' <span class="turn-flag">回合</span>' : ''}${self.isHu ? ' <span class="hu-flag">已胡</span>' : ''}</span>
      </div>
    </div>

    <div class="hand-zone">
      ${handSlots}${poolHtml}
    </div>

    ${buttonHtml}

    <div class="self-groups">
      ${renderGroups(self.groups, { right: true })}
    </div>

    <div class="status-bar">
      <span class="bar-multi"><span class="gem"></span>×${self.huCount}</span>
      <span class="bar-sep"></span>
      <span class="fan-stat">番型数：<b>${model.ting.fanCount}</b></span>
      <span class="bar-sep"></span>
      <span class="flower-stat"><span class="fl-label">叠花</span>${(model.selfFlowers?.suits || []).map(s => `<span class="fl-suit${s.red ? ' red' : ''}">${esc(s.symbol)}<b>${s.count}</b></span>`).join('')}</span>
    </div>
    ${choiceHtml}
    ${chanceHtml}
  </div>
  ${tipsHtml}
</div>
${INTERACTIVE_SCRIPT}
</body>
</html>`
}

/** 网页交互牌桌：仅在 iframe 内生效，点击带 data-cmd 的元素直接把指令交给父页面发送 */
const INTERACTIVE_SCRIPT = `<script>
if (window.parent !== window) {
  // 新牌桌加载后先锁定一小段时间：服务端在点击后毫秒级直推新牌桌并整页替换 iframe，
  // 操作栏按钮位置相近，连点的第二下若落在新画面上可能按到另一个指令。
  // 另外必须在本页完成一次「按下 -> 抬起」才生效（按住跨页/按键合成不会触发），
  // 且一旦发送过指令就锁住整张旧牌桌，避免重复发送（新牌桌到达或超时后自动解锁）。
  var armedAt = Date.now()
  var LOCK_MS = 560
  var sent = false
  var downAt = 0
  function markDown() { downAt = Date.now() }
  document.addEventListener('pointerdown', markDown, true)
  if (!window.PointerEvent) {
    document.addEventListener('touchstart', markDown, true)
    document.addEventListener('mousedown', markDown, true)
  }
  document.addEventListener('click', function (e) {
    if (sent) return
    var now = Date.now()
    if (now - armedAt < LOCK_MS) return
    if (!downAt || downAt - armedAt < LOCK_MS) return
    var el = e.target;
    while (el && el !== document.body) {
      if (el.getAttribute && el.getAttribute('data-cmd')) {
        sent = true
        downAt = 0
        document.documentElement.classList.add('cmd-sent')
        // 兜底：若服务端迟迟没有推送新牌桌，超时后恢复可点
        setTimeout(function () {
          if (sent) {
            sent = false
            document.documentElement.classList.remove('cmd-sent')
          }
        }, 2500)
        window.parent.postMessage({ type: 'xxsl:cmd', text: el.getAttribute('data-cmd') }, '*');
        return;
      }
      el = el.parentElement;
    }
  });
  var style = document.createElement('style');
  style.textContent = '[data-cmd]{cursor:pointer} [data-cmd]:hover{filter:brightness(1.12)}'
    + ' .cmd-sent [data-cmd]{pointer-events:none!important;opacity:.55;filter:grayscale(.35)}';
  document.head.appendChild(style);
}
</script>`

/** 独立「番型明细」图片：还原真实对局点击番型数弹出的「胡 X张 总计 Y倍」浅蓝网格面板 */
export function buildFanDetailHTML(view: FanDetailViewModel): string {
  const cells = view.cells || []

  const cellHtml = (c: FanDetailCellView): string => {
    const isZero = c.remaining <= 0
    const isLai = c.card.kind === 'lai'
    const cardCls = isLai ? 'lai' : (c.card.kind === 'changeColor' ? 'changeColor' : (c.card.kind === 'chance' ? 'chance' : (c.card.red ? 'red' : '')))
    const face = isLai
      ? '<span class="fcard lai"><b>癞</b></span>'
      : (c.card.kind === 'normal'
        ? `<span class="fcard ${cardCls}"><b>${esc(c.card.rank || '')}</b><i>${esc(c.card.suit || '')}</i></span>`
        : `<span class="fcard ${cardCls}"><b>${c.card.kind === 'changeColor' ? '改' : '?'}</b></span>`)
    return `<div class="fcell ${isZero ? 'zero' : ''}">
      <div class="fcell-card">${face}<span class="fcell-rem">${c.remaining}</span></div>
      <div class="fcell-multi">${esc(formatMultiShort(c.multi))}倍</div>
    </div>`
  }

  let body = ''
  if (cells.length) {
    body = `<div class="fcell-grid">${cells.map(cellHtml).join('')}</div>`
  } else if ((view.items || []).length) {
    const chips = (view.items || []).map(it => `<div class="chip"><span class="chip-name">${esc(it.name)}</span><span class="chip-rate">${esc(it.rate)}倍</span></div>`).join('')
    body = `<div class="fan-grid">${chips}</div>`
  } else {
    body = `<div class="fan-empty">${esc(view.note || '当前未听牌，暂无具体番型')}</div>`
  }

  const hasTitleData = view.winTotal !== undefined || view.totalMulti !== undefined
  const titleHtml = hasTitleData
    ? `<span class="fan-title-main"><em>胡</em>${esc(view.winTotal ?? 0)}张&nbsp;&nbsp;<small>总计</small>${esc(formatMultiShort(view.totalMulti ?? 0))}倍</span>`
    : `<span class="fan-title-main"><em>番型数</em>${esc(view.fanCount)}</span>`

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>番型明细</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #1a2333; }
  body { width: 900px; font-family: "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Segoe UI", sans-serif; }
  .app { width: 900px; padding: 16px; background:
      radial-gradient(ellipse at 50% 40%, rgba(160,186,226,.34), transparent 62%),
      linear-gradient(150deg, #70809c 0%, #55658a 38%, #3c4b6c 100%);
  }
  .fan-panel { border-radius: 8px; padding: 8px 12px 12px;
    background: linear-gradient(180deg, rgba(226,240,254,.97) 0%, rgba(202,222,247,.97) 100%);
    border: 1px solid rgba(255,255,255,.92);
    box-shadow: 0 10px 28px rgba(0,0,0,.45), inset 0 1px 0 #fff, inset 0 0 0 2px rgba(150,186,232,.4);
  }
  .fan-head { position: relative; display: flex; align-items: center; justify-content: space-between; padding: 2px 4px 8px; margin-bottom: 8px; border-bottom: 1px solid rgba(120,150,196,.35); }
  .fan-title-main { flex: 1 1 auto; text-align: center; font-size: 20px; font-weight: 900; color: #2c3f61; letter-spacing: .5px; white-space: nowrap; }
  .fan-title-main em { font-style: normal; color: #e64a32; margin-right: 2px; }
  .fan-title-main small { font-size: 13px; font-weight: 800; color: #465a7e; }
  .fan-close { width: 24px; height: 24px; position: relative; flex: 0 0 auto; }
  .fan-close::before, .fan-close::after { content: ''; position: absolute; left: 4px; top: 11px; width: 17px; height: 3px; border-radius: 2px; background: #5c7bb0; }
  .fan-close::before { transform: rotate(45deg); }
  .fan-close::after { transform: rotate(-45deg); }
  .fcell-grid { display: grid; grid-template-columns: repeat(9, minmax(0, 1fr)); gap: 7px 6px; }
  .fcell { display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .fcell-card { position: relative; width: 100%; display: flex; justify-content: center; }
  .fcard { width: 46px; height: 32px; border-radius: 4px; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; background: linear-gradient(180deg, #fff 0%, #eef1ef 100%); color: #1f2328; border: 1px solid rgba(90,110,140,.4); box-shadow: 0 1px 2px rgba(40,60,90,.25); }
  .fcard b { font-size: 15px; font-weight: 900; }
  .fcard i { font-style: normal; font-size: 9px; font-weight: 700; margin-top: 1px; }
  .fcell.zero .fcard { filter: grayscale(1); opacity: .55; }
  .fcell.zero .fcell-rem { background: linear-gradient(180deg, #a9b7cd, #7f8fa9); }
  .fcell.zero .fcell-multi { color: #8b98ac; }
  .fcard.red { color: #d32626; }
  .fcard.lai { background: linear-gradient(160deg, #fff7d6, #ffd878 60%, #f0ac36); color: #8e2f0c; border-color: #e8a532; }
  .fcard.lai b { font-family: "KaiTi", "STKaiti", serif; }
  .fcard.changeColor { background: linear-gradient(160deg, #f6ecff, #d9b8ff 60%, #ab7cf5); color: #3d1678; }
  .fcard.chance { background: linear-gradient(160deg, #ecf9ff, #b9e5ff 60%, #6fc2f6); color: #0b3f70; }
  .fcell-rem { position: absolute; right: 2px; top: -4px; min-width: 14px; height: 14px; padding: 0 3px; border-radius: 7px; background: linear-gradient(180deg, #6fa8ee, #3f72c8); color: #fff; font-size: 9px; font-weight: 800; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 2px rgba(0,0,0,.3); }
  .fcell-multi { font-size: 11px; font-weight: 800; color: #5b6c86; white-space: nowrap; }
  .fan-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px 12px; }
  .chip { display: flex; align-items: stretch; height: 30px; border-radius: 5px; box-shadow: 0 1px 2px rgba(40,60,100,.25); }
  .chip-name { flex: 1 1 auto; display: flex; align-items: center; padding: 0 9px; min-width: 0; background: linear-gradient(180deg, #b9d0eb 0%, #9bb9df 100%); color: #1d2f4d; font-size: 13px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-radius: 5px 0 0 5px; }
  .chip-rate { position: relative; flex: 0 0 auto; min-width: 66px; display: flex; align-items: center; justify-content: center; padding: 0 8px 0 12px; background: linear-gradient(180deg, #ffc466 0%, #ff9526 55%, #f07a00 100%); color: #fff; font-size: 13px; font-weight: 900; white-space: nowrap; clip-path: polygon(9px 0, 100% 0, 100% 100%, 9px 100%, 0 50%); margin-left: -1px; }
  .fan-empty { font-size: 13px; font-weight: 700; color: #52627e; padding: 18px 4px 10px; text-align: center; }
  .fan-foot { margin-top: 9px; display: flex; justify-content: space-between; font-size: 10px; color: #5d6f8d; font-weight: 600; padding: 0 2px; }
</style>
</head>
<body>
<div class="app">
  <div class="fan-panel">
    <div class="fan-head">
      <span style="width:24px"></span>
      ${titleHtml}
      <span class="fan-close"></span>
    </div>
    ${body}
    <div class="fan-foot">
      <span>双龙牌 · ${esc(view.modeLabel || '对局')}${view.roomId ? ` · 房间 #${esc(view.roomId)}` : ''}</span>
      <span>番型数：${esc(view.fanCount)}${view.bestMulti ? ` · 最高 ×${esc(view.bestMulti)}` : ''}</span>
    </div>
  </div>
</div>
</body>
</html>`
}

// ===================== 牌型推荐（「双龙推荐」指令独立图片） =====================

export interface RecommendItemView {
  name: string
  rate: number
  requireLai?: boolean
  /** 模拟牌组（含花色/癞子的实际牌面） */
  groups: TableCardView[][]
  needCards: string[]
  needDraw: string[]
  remark?: string
}

export interface RecommendViewModel {
  roomId?: number
  modeLabel?: string
  items: RecommendItemView[]
  note?: string
}

function renderRecCard(c: TableCardView): string {
  if (c.kind === 'lai') return `<span class="rcard lai"><b>癞</b><i>◈</i></span>`
  if (c.kind === 'changeColor') return `<span class="rcard changeColor"><b>改</b></span>`
  if (c.kind === 'chance') return `<span class="rcard chance"><b>?</b></span>`
  return `<span class="rcard ${c.red ? 'red' : ''}"><b>${esc(c.rank || '')}</b><i>${esc(c.suit || '')}</i></span>`
}

/** 独立「牌型推荐」面板图：推演大番推荐（番名/倍率/模拟牌组/条件/需摸） */
export function buildRecommendHTML(view: RecommendViewModel): string {
  const items = view.items || []
  const MAX_ITEMS = 12
  const shown = items.slice(0, MAX_ITEMS)
  const itemHtml = (it: RecommendItemView): string => {
    const tags = [
      it.requireLai ? '<span class="rec-tag lai">依赖癞子</span>' : '',
      it.needDraw.length ? `<span class="rec-tag draw">需摸 ${esc(it.needDraw.join(' '))}</span>` : '',
    ].filter(Boolean).join('')
    const groups = it.groups.length
      ? it.groups.map(g => `<span class="rec-group">${g.map(renderRecCard).join('')}</span>`).join('<span class="rec-plus">+</span>')
      : '<span class="rec-group-empty">无模拟牌组</span>'
    const condParts: string[] = []
    if (it.needCards.length) condParts.push(`条件：${esc(it.needCards.join('；'))}`)
    if (it.remark) condParts.push(esc(it.remark))
    return `<div class="rec-item">
      <div class="rec-head">
        <span class="rec-name">${esc(it.name)}</span>
        <span class="rec-rate">×${esc(formatMultiShort(it.rate))}</span>
        ${tags}
      </div>
      <div class="rec-groups">${groups}</div>
      ${condParts.length ? `<div class="rec-cond">${condParts.join(' · ')}</div>` : ''}
    </div>`
  }
  const body = shown.length
    ? `<div class="rec-list">${shown.map(itemHtml).join('')}</div>${items.length > MAX_ITEMS ? `<div class="rec-more">其余 ${items.length - MAX_ITEMS} 条推荐已省略（共 ${items.length} 条）</div>` : ''}`
    : `<div class="fan-empty">${esc(view.note || '无可达成的大番')}</div>`

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>牌型推荐</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #1a2333; }
  body { width: 900px; font-family: "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Segoe UI", sans-serif; }
  .app { width: 900px; padding: 16px; background:
      radial-gradient(ellipse at 50% 40%, rgba(160,186,226,.34), transparent 62%),
      linear-gradient(150deg, #70809c 0%, #55658a 38%, #3c4b6c 100%);
  }
  .rec-panel { border-radius: 8px; padding: 8px 12px 12px;
    background: linear-gradient(180deg, rgba(226,240,254,.97) 0%, rgba(202,222,247,.97) 100%);
    border: 1px solid rgba(255,255,255,.92);
    box-shadow: 0 10px 28px rgba(0,0,0,.45), inset 0 1px 0 #fff, inset 0 0 0 2px rgba(150,186,232,.4);
  }
  .fan-head { position: relative; display: flex; align-items: center; justify-content: space-between; padding: 2px 4px 8px; margin-bottom: 9px; border-bottom: 1px solid rgba(120,150,196,.35); }
  .fan-title-main { flex: 1 1 auto; text-align: center; font-size: 20px; font-weight: 900; color: #2c3f61; letter-spacing: .5px; white-space: nowrap; }
  .fan-title-main em { font-style: normal; color: #e64a32; margin-right: 6px; }
  .fan-close { width: 24px; height: 24px; position: relative; flex: 0 0 auto; }
  .fan-close::before, .fan-close::after { content: ''; position: absolute; left: 4px; top: 11px; width: 17px; height: 3px; border-radius: 2px; background: #5c7bb0; }
  .fan-close::before { transform: rotate(45deg); }
  .fan-close::after { transform: rotate(-45deg); }
  .rec-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
  .rec-item { border-radius: 6px; padding: 8px 10px 9px; display: flex; flex-direction: column; gap: 6px;
    background: linear-gradient(180deg, #fff 0%, #eef4fd 100%); border: 1px solid rgba(130,165,215,.5); box-shadow: 0 1px 3px rgba(50,80,130,.16); }
  .rec-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .rec-name { font-size: 15px; font-weight: 900; color: #1f3355; letter-spacing: .5px; }
  .rec-rate { font-size: 12px; font-weight: 900; color: #fff; padding: 1px 8px; border-radius: 999px; white-space: nowrap;
    background: linear-gradient(180deg, #ffb347, #f06f12); border: 1px solid #ffd9ae; box-shadow: 0 1px 3px rgba(160,70,0,.3); }
  .rec-tag { font-size: 10px; font-weight: 800; padding: 1px 6px; border-radius: 4px; white-space: nowrap; }
  .rec-tag.lai { color: #8e2f0c; background: linear-gradient(180deg, #fff3cc, #ffd878); border: 1px solid #e8a532; }
  .rec-tag.draw { color: #0b3f70; background: linear-gradient(180deg, #e8f6ff, #b9e5ff); border: 1px solid #8fd0f8; }
  .rec-groups { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .rec-group { display: inline-flex; gap: 2px; padding: 2px 4px; border-radius: 5px; background: rgba(40,70,120,.1); }
  .rec-group-empty { font-size: 11px; color: #6b7f9e; }
  .rec-plus { font-size: 15px; font-weight: 900; color: #5d7196; }
  .rcard { width: 34px; height: 44px; border-radius: 4px; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1;
    background: linear-gradient(180deg, #fff, #eef1ef); color: #1f2328; border: 1px solid rgba(90,110,140,.4); box-shadow: 0 1px 2px rgba(40,60,90,.25); }
  .rcard b { font-size: 15px; font-weight: 900; }
  .rcard i { font-style: normal; font-size: 9px; font-weight: 700; margin-top: 1px; }
  .rcard.red { color: #d32626; }
  .rcard.lai { background: linear-gradient(160deg, #fff7d6, #ffd878 60%, #f0ac36); color: #8e2f0c; border-color: #e8a532; }
  .rcard.lai b { font-family: "KaiTi", "STKaiti", serif; }
  .rcard.changeColor { background: linear-gradient(160deg, #f6ecff, #d9b8ff 60%, #ab7cf5); color: #3d1678; }
  .rcard.chance { background: linear-gradient(160deg, #ecf9ff, #b9e5ff 60%, #6fc2f6); color: #0b3f70; }
  .rec-cond { font-size: 10px; line-height: 1.5; color: #4d6080; font-weight: 600; }
  .rec-more { margin-top: 9px; font-size: 11px; color: #5d6f8d; font-weight: 700; text-align: center; }
  .fan-empty { font-size: 13px; font-weight: 700; color: #52627e; padding: 18px 4px 10px; text-align: center; }
  .fan-foot { margin-top: 9px; display: flex; justify-content: space-between; font-size: 10px; color: #5d6f8d; font-weight: 600; padding: 0 2px; }
</style>
</head>
<body>
<div class="app">
  <div class="rec-panel">
    <div class="fan-head">
      <span style="width:24px"></span>
      <span class="fan-title-main"><em>牌型推荐</em>推演大番</span>
      <span class="fan-close"></span>
    </div>
    ${body}
    <div class="fan-foot">
      <span>双龙牌 · ${esc(view.modeLabel || '对局')}${view.roomId ? ` · 房间 #${esc(view.roomId)}` : ''}</span>
      <span>共 ${items.length} 条推荐</span>
    </div>
  </div>
</div>
</body>
</html>`
}

// ===================== 终局排行结算（单局结束后单独图片） =====================

export interface GameEndSeatView {
  /** 相对本家视角：上家 / 本家 / 下家 / 对家 */
  label: string
  /** 玩家名/电脑 */
  name: string
  /** 分数变化文本（带 + / -，如 +5.53亿 / -4.576亿 / 0） */
  deltaText: string
  sign: 'plus' | 'minus' | 'zero'
  seatIndex: number
  isSelf: boolean
}

export interface GameEndViewModel {
  roomId?: number
  modeLabel?: string
  /** 顶部四家卡片：按 上家、本家、下家、对家 顺序 */
  seats: GameEndSeatView[]
  /** 中间展台：胡牌牌面（可空） */
  winCards: TableCardView[]
  /** 中间展台：本家（胡牌者）最终牌组 */
  groups: TableGroupView[]
  /** 总倍率文本（如 11.46亿倍），无胡牌时为空 */
  multiText?: string
  /** 牌型标签（大番/小番/单组番名称） */
  fanTags: string[]
  /** 无胡牌等提示 */
  note?: string
  /** 单人/高级不计分说明 */
  modeNote?: string
  /** 底部按钮文案（默认「下一局」） */
  actionLabel?: string
}

function renderGameEndGroup(g: TableGroupView): string {
  const tonghua = g.isTonghua || g.typeLabel.includes('同花')
  return `<div class="ge-group ${tonghua ? 'tonghua' : ''}">
    <div class="ge-group-head">${esc(g.typeLabel)}x${g.total}</div>
    <div class="ge-group-cards">${g.cards.slice(0, 4).map(c => renderCard(c, 'sm')).join('')}</div>
  </div>`
}

const GAME_END_CSS = `
  .ge-scene { position: relative; }
  .ge-seats { position: absolute; top: 28px; left: 50%; transform: translateX(-50%); display: flex; gap: 16px; z-index: 5; }
  .ge-seat { position: relative; width: 224px; padding: 34px 10px 11px; border-radius: 10px; display: flex; flex-direction: column; align-items: center; gap: 3px;
    background: linear-gradient(180deg, rgba(255,255,255,.97) 0%, rgba(236,243,253,.95) 100%);
    border: 2px solid rgba(210,225,246,.95); box-shadow: 0 8px 18px rgba(0,0,0,.4); }
  .ge-seat.self { border-color: #ffc35e; background: linear-gradient(180deg, #fffaf0 0%, #ffe9c4 100%);
    box-shadow: 0 0 0 2px rgba(255,190,80,.35), 0 8px 20px rgba(0,0,0,.45); }
  .ge-pos { position: absolute; left: 8px; top: 8px; font-size: 10px; font-weight: 900; color: #fff; padding: 1px 7px; border-radius: 4px; letter-spacing: .5px;
    background: linear-gradient(180deg, #6da4e8, #3f72c8); box-shadow: 0 1px 3px rgba(0,0,0,.3); }
  .ge-seat.self .ge-pos { background: linear-gradient(180deg, #ffa94a, #ee6d1f); }
  .ge-avatar { position: absolute; top: -22px; left: 50%; transform: translateX(-50%); width: 52px; height: 52px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; font-size: 19px; font-weight: 900; color: #fff;
    border: 2px solid #fff; box-shadow: 0 3px 8px rgba(0,0,0,.4); text-shadow: 0 1px 3px rgba(0,0,0,.55); }
  .ge-avatar.pos-self { background: radial-gradient(circle at 35% 28%, #ffe0ee 0%, #ff92c0 52%, #c94884 100%); }
  .ge-avatar.pos-up { background: radial-gradient(circle at 35% 28%, #d8b08a 0%, #8f6544 52%, #4f3524 100%); }
  .ge-avatar.pos-down { background: radial-gradient(circle at 35% 28%, #c7d7ee 0%, #7e96bd 52%, #45587a 100%); }
  .ge-avatar.pos-across { background: radial-gradient(circle at 35% 28%, #f3a9c8 0%, #c44b8a 52%, #7a2452 100%); }
  .ge-name { font-size: 13px; font-weight: 900; color: #24385c; max-width: 196px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ge-coins { display: flex; align-items: center; gap: 4px; font-size: 16px; font-weight: 900; white-space: nowrap; }
  .ge-seat.plus .ge-delta { color: #ff6a00; }
  .ge-seat.minus .ge-delta { color: #2e5f8f; }
  .ge-seat.zero .ge-delta { color: #5a6b82; }
  .ge-seat.self .ge-delta { font-size: 17px; }

  .ge-stage { position: absolute; left: 0; right: 0; top: 176px; height: 224px; z-index: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
    background: linear-gradient(180deg, rgba(255,246,222,0) 0%, rgba(255,246,222,.5) 12%, rgba(255,243,210,.72) 50%, rgba(255,238,196,.46) 88%, rgba(255,238,196,0) 100%); }
  .ge-stage-inner { display: flex; align-items: center; justify-content: center; gap: 26px; }
  .ge-win-cards { display: flex; gap: 4px; align-items: center; }
  .ge-win-cards .card.lg { box-shadow: 0 6px 16px rgba(0,0,0,.35), 0 0 0 2px rgba(255,255,255,.65); }
  .ge-groups { display: flex; gap: 12px; align-items: flex-end; }
  .ge-group { display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .ge-group-head { font-size: 11px; font-weight: 900; color: #fff; padding: 2px 9px; border-radius: 4px; white-space: nowrap;
    background: rgba(32,44,66,.85); border: 1px solid rgba(255,255,255,.25); text-shadow: 0 1px 1px rgba(0,0,0,.5); }
  .ge-group.tonghua .ge-group-head { background: linear-gradient(180deg, #ff9a3c, #e85a20); border-color: #ffd0a0; box-shadow: 0 0 8px rgba(255,120,50,.55); }
  .ge-group-cards { display: flex; gap: 2px; }
  .ge-group.tonghua .card { box-shadow: 0 0 0 1px #ff9a3c, 0 0 10px rgba(255,110,40,.6), 0 2px 5px rgba(0,0,0,.35); }
  .ge-ribbon { display: inline-flex; align-items: center; justify-content: center; height: 42px; padding: 0 36px; border-radius: 6px;
    font-size: 24px; font-weight: 900; color: #fff; letter-spacing: 1px; text-shadow: 0 1px 3px rgba(120,40,0,.55);
    background: linear-gradient(180deg, #ffb24a 0%, #ff8a1e 45%, #f26400 100%);
    border: 1px solid #ffe0b0; box-shadow: 0 4px 12px rgba(180,70,0,.45), inset 0 1px 0 rgba(255,255,255,.55); }
  .ge-note { font-size: 16px; font-weight: 800; color: #eaf2ff; text-shadow: 0 1px 3px rgba(0,0,0,.55); padding: 26px 0; }

  .ge-tags { position: absolute; left: 50%; top: 406px; transform: translateX(-50%); z-index: 4; display: flex; align-items: center; gap: 6px;
    font-size: 13px; font-weight: 800; color: #eaf2ff; padding: 4px 16px; border-radius: 999px; white-space: nowrap; max-width: 1080px; overflow: hidden;
    background: rgba(26,38,60,.74); border: 1px solid rgba(255,255,255,.2); text-shadow: 0 1px 2px rgba(0,0,0,.55); }
  .ge-q { width: 18px; height: 18px; border-radius: 50%; background: rgba(255,255,255,.2); border: 1px solid rgba(255,255,255,.55); display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 900; color: #fff; flex: 0 0 auto; }
  .ge-action { position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 5; min-width: 188px; height: 44px; padding: 0 30px; border-radius: 999px;
    display: flex; align-items: center; justify-content: center; font-size: 18px; font-weight: 900; color: #7a3c00; letter-spacing: 2px;
    background: linear-gradient(180deg, #ffe27a 0%, #ffc02e 55%, #f09a00 100%); border: 2px solid #fff0c0;
    box-shadow: 0 4px 12px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.7); }
  .ge-mode-note { position: absolute; right: 26px; bottom: 22px; z-index: 5; font-size: 11px; font-weight: 700; color: rgba(255,255,255,.75); text-shadow: 0 1px 2px rgba(0,0,0,.6); }
`

/** 独立「终局排行结算」页面（1200×534）：四家分数变化 + 胡牌牌面/牌组 + 总倍率 + 牌型标签 + 下一局 */
export function buildGameEndHTML(view: GameEndViewModel): string {
  const seats = view.seats || []
  const posCls = (s: GameEndSeatView): string => s.isSelf ? 'self' : (s.label === '上家' ? 'up' : (s.label === '下家' ? 'down' : 'across'))
  const avatarChar = (name: string): string => {
    if (name.startsWith('电脑')) return '电'
    const arr = Array.from(name || '')
    return arr.length ? arr[0] : '?'
  }
  const seatHtml = seats.map(s => `<div class="ge-seat ${s.isSelf ? 'self' : ''} ${s.sign}">
      <span class="ge-pos">${esc(s.label)}</span>
      <div class="ge-avatar pos-${posCls(s)}">${esc(avatarChar(s.name))}</div>
      <div class="ge-name">${esc(s.name)}</div>
      <div class="ge-coins"><span class="coin-icon"></span><span class="ge-delta">${esc(s.deltaText)}</span></div>
    </div>`).join('')

  const winCards = (view.winCards || []).slice(0, 3)
  const groups = view.groups || []
  const winHtml = winCards.length ? `<div class="ge-win-cards">${winCards.map(c => renderCard(c, 'lg')).join('')}</div>` : ''
  const groupsHtml = groups.length ? `<div class="ge-groups">${groups.map(renderGameEndGroup).join('')}</div>` : ''
  const stageInner = winHtml || groupsHtml
    ? `<div class="ge-stage-inner">${winHtml}${groupsHtml}</div>`
    : `<div class="ge-note">${esc(view.note || '本局无胡牌')}</div>`
  const ribbonHtml = view.multiText ? `<div class="ge-ribbon">${esc(view.multiText)}</div>` : ''

  const tags = (view.fanTags || []).slice(0, 6).map(t => esc(t))
  const tagsInner = tags.length
    ? `${tags.join('、')}… <span class="ge-q">?</span><span>牌型</span>`
    : `<span class="ge-q">?</span><span>牌型</span>`

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>双龙牌 · 终局结算</title>
<style>
${CARD_CSS}
${APP_CSS}
${GAME_END_CSS}
</style>
</head>
<body>
<div class="app">
  <div class="scene ge-scene">
    <div class="edge left"></div>
    <div class="edge right"></div>
    <div class="ge-seats">${seatHtml}</div>
    <div class="ge-stage">
      ${stageInner}
      ${ribbonHtml}
    </div>
    <div class="ge-tags">${tagsInner}</div>
    <div class="ge-action">${esc(view.actionLabel || '下一局')}</div>
    ${view.modeNote ? `<div class="ge-mode-note">${esc(view.modeNote)}</div>` : ''}
  </div>
</div>
</body>
</html>`
}

// ===================== 大番特效卡（整幅场景插画 + 行楷番名 + 同时命中分屏） =====================
// 每个大番一张 1200×534 场景插画（云海/月夜海面/青绿山水/紫霞/火海/雷暴等完整场景 + 斜线动势），
// 卡面只保留场景与底部行楷烫金番名（左上角标签与右上角倍率均已去掉）。
// 同一手牌同时命中多个大番时自动分屏（2~5 屏网格），每屏各自场景与番名；最多展示 5 个。

export interface BigFanEffectItem {
  /** 大番名称（须为 bigFans 中的番名，匹配对应场景与标题配色） */
  name: string
  /** 大番倍率（如 48；仅数据留存，卡面不显示） */
  rate: number
}

export interface BigFanEffectView {
  /** 单个大番（兼容单图用法） */
  name?: string
  rate?: number
  /** 同时命中的多个大番：>1 时按数量分屏（最多 5 个，按传入顺序截断） */
  fans?: BigFanEffectItem[]
  /** 预留：胡牌者标注（卡面不再显示） */
  caster?: string
}

/** 同时命中分屏上限：最多 5 个大番 */
export const MAX_BIG_FAN_SPLIT = 5

interface BigFanTitleTheme {
  /** 番名渐变：亮部 / 中部 / 暗部 */
  t1: string; t2: string; t3: string
  /** 内描边亮色 */
  stroke: string
  /** 外层深色厚描边 */
  deep: string
  /** 外发光 / 光带 / 星火颜色 */
  glow: string
}

/** 12 个大番标题配色（按番名气韵；未知番名回退金色） */
const BIG_FAN_TITLE_THEMES: Record<string, BigFanTitleTheme> = {
  神威大天龙: { t1: '#fffbe6', t2: '#ffd45a', t3: '#e8900a', stroke: '#ffe9a8', deep: '#3f1200', glow: '#ffb62e' },
  龙腾天地: { t1: '#fff6c4', t2: '#ffc22e', t3: '#ff5e00', stroke: '#ffe9b0', deep: '#3c0800', glow: '#ff6a14' },
  潜龙独步: { t1: '#e6fbff', t2: '#7fdcff', t3: '#1f9ae8', stroke: '#bfeaff', deep: '#04162e', glow: '#2ea8ff' },
  游龙成双: { t1: '#f0fff6', t2: '#92f6c4', t3: '#22c07e', stroke: '#c8ffe2', deep: '#04241a', glow: '#2be092' },
  伏龙渺渺: { t1: '#f6eeff', t2: '#cfa8ff', t3: '#8450e0', stroke: '#e3ccff', deep: '#160a34', glow: '#a56bff' },
  巨龙无极: { t1: '#ffd08a', t2: '#ff7a22', t3: '#d81e10', stroke: '#ffdf8a', deep: '#3a1400', glow: '#ffb42a' },
  神龙摆尾: { t1: '#fff3d6', t2: '#ffb45c', t3: '#ff4e16', stroke: '#ffd2a0', deep: '#360a00', glow: '#ff7a2e' },
  双龙戏珠: { t1: '#effdff', t2: '#96f2ff', t3: '#1cb8dc', stroke: '#c8f8ff', deep: '#032230', glow: '#35d8f8' },
  黑龙降世: { t1: '#fff6cc', t2: '#ffd65a', t3: '#e4a20a', stroke: '#ffe08a', deep: '#050913', glow: '#4f86ff' },
  绯龙舞云: { t1: '#ffe9f0', t2: '#ffa2c4', t3: '#f03c74', stroke: '#ffc6d8', deep: '#320514', glow: '#ff4f8a' },
  赤龙生焰: { t1: '#fff0b8', t2: '#ffa03c', t3: '#ff3212', stroke: '#ffcfa0', deep: '#360400', glow: '#ff4a1a' },
  青龙御风: { t1: '#f0ffe6', t2: '#a0f6aa', t3: '#24c86e', stroke: '#c0ffdc', deep: '#032418', glow: '#2fe08a' },
}

const BIG_FAN_DEFAULT_THEME: BigFanTitleTheme = BIG_FAN_TITLE_THEMES['神威大天龙']

/** 生成静态星火与光斑（按番名取确定性种子，各卡图案稳定） */
function makeBigFanSparks(seed: number, count: number): string {
  let s = (seed % 233280) || 12345
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
  const out: string[] = []
  for (let i = 0; i < 4; i++) {
    const size = Math.round(70 + rnd() * 150)
    const x = Math.round(rnd() * (1200 - size))
    const y = Math.round(rnd() * Math.max(60, 534 - size))
    const op = (0.06 + rnd() * 0.12).toFixed(2)
    out.push(`<i class="fx-bokeh" style="left:${x}px;top:${y}px;width:${size}px;height:${size}px;opacity:${op}"></i>`)
  }
  for (let i = 0; i < count; i++) {
    const size = +(1.4 + rnd() * 4.0).toFixed(1)
    const x = Math.round(rnd() * 96 + 2)
    const y = Math.round(rnd() * 92 + 2)
    const op = (0.25 + rnd() * 0.6).toFixed(2)
    out.push(`<i class="fx-sp" style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;opacity:${op}"></i>`)
  }
  return out.join('')
}

/** 斜向速度光带（静态线条，强化斜线动势） */
function makeBigFanStreaks(seed: number, split: boolean): string {
  let s = (seed % 233280) || 12345
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
  const out: string[] = []
  const n = split ? 2 : 3
  for (let i = 0; i < n; i++) {
    const w = (split ? 20 : 26) + rnd() * (split ? 22 : 26)
    const left = -6 + rnd() * 46
    const top = 8 + i * (split ? 24 : 18) + rnd() * 12
    const h = (1.5 + rnd() * 1.6).toFixed(1)
    const op = (0.28 + rnd() * 0.3).toFixed(2)
    out.push(`<i class="fx-streak" style="left:${left.toFixed(1)}%;top:${top.toFixed(1)}%;width:${w.toFixed(1)}%;height:${h}px;--o:${op}"></i>`)
  }
  return out.join('')
}

const BIG_FAN_EFFECT_CSS = `
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #04060c; }
  .fx-app { width: 1200px; height: 534px; }
  .fx-card { position: relative; width: 1200px; height: 534px; overflow: hidden; isolation: isolate;
    font-family: "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", sans-serif; color: #fff; background: #05070c; }

  .fx-panes { position: absolute; inset: 0; z-index: 0; display: grid; gap: 4px; background: #04060c; }
  .fx-panes.n1 { grid-template-columns: 1fr; grid-template-rows: 1fr; }
  .fx-panes.n2 { grid-template-columns: 1fr 1fr; grid-template-rows: 1fr; }
  .fx-panes.n3 { grid-template-columns: 1fr 1fr 1fr; grid-template-rows: 1fr; }
  .fx-panes.n4 { grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; }
  .fx-panes.n5 { grid-template-columns: repeat(6, 1fr); grid-template-rows: 1fr 1fr; }
  .fx-panes.n5 .fx-pane:nth-child(1), .fx-panes.n5 .fx-pane:nth-child(2) { grid-column: span 3; }
  .fx-panes.n5 .fx-pane:nth-child(n+3) { grid-column: span 2; }

  /* 整幅场景插画作卡底 */
  .fx-pane { position: relative; overflow: hidden; min-width: 0; min-height: 0; isolation: isolate;
    background-color: #04060c; background-size: cover; background-position: center center; background-repeat: no-repeat; }
  .fx-panes:not(.n1) .fx-pane { box-shadow: inset 0 0 0 1px rgba(255,255,255,.22); }

  /* 场景暗角 + 底部压暗：保证番名在任何场景上都清晰 */
  .fx-shade { position: absolute; inset: 0; z-index: 2; pointer-events: none;
    background:
      linear-gradient(180deg, rgba(0,0,0,.24) 0%, transparent 24%, transparent 58%, rgba(0,0,0,.5) 86%, rgba(0,0,0,.7) 100%),
      radial-gradient(ellipse at 50% 44%, transparent 50%, rgba(0,0,0,.46) 100%); }
  .fx-panes:not(.n1) .fx-shade {
    background:
      linear-gradient(180deg, rgba(0,0,0,.12) 0%, transparent 20%, transparent 48%, rgba(0,0,0,.56) 84%, rgba(0,0,0,.78) 100%),
      radial-gradient(ellipse at 50% 44%, transparent 44%, rgba(0,0,0,.5) 100%); }

  /* 斜向速度光带（静态动势） */
  .fx-streaks { position: absolute; inset: 0; z-index: 3; pointer-events: none; overflow: hidden; }
  .fx-streak { position: absolute; border-radius: 999px; transform: rotate(-17deg); transform-origin: center;
    background: linear-gradient(90deg, transparent 0%, var(--fx-hi) 44%, #ffffff 58%, transparent 100%);
    filter: drop-shadow(0 0 6px var(--fx-glow)); opacity: var(--o, .4); }

  .fx-sparks { position: absolute; inset: 0; z-index: 4; pointer-events: none; overflow: hidden; }
  .fx-sp { position: absolute; border-radius: 50%; background: var(--fx-hi); box-shadow: 0 0 7px 1px var(--fx-glow); }
  .fx-bokeh { position: absolute; border-radius: 50%; background: radial-gradient(circle, var(--fx-glow) 0%, transparent 68%); }

  .fx-title-wrap { position: absolute; left: 50%; bottom: 3.5%; transform: translateX(-50%) rotate(-2.5deg); z-index: 6; display: inline-block; line-height: 1; white-space: nowrap; }
  .fx-title { font-family: "STXingkai", "华文行楷", "STKaiti", "KaiTi", "楷体", "STLiti", serif; font-weight: 400;
    white-space: nowrap; line-height: 1.04; padding: 0 14px; letter-spacing: 12px; }
  .fx-title.len4 { font-size: 136px; }
  .fx-title.len5 { font-size: 114px; }
  .fx-title-under, .fx-title-glow { position: absolute; left: 0; top: 0; width: 100%; }
  .fx-title-under { z-index: 1; color: transparent; -webkit-text-stroke: 20px var(--fx-deep);
    filter: drop-shadow(0 0 22px var(--fx-glow)) drop-shadow(0 0 46px var(--fx-glow)) drop-shadow(0 7px 0 rgba(0,0,0,.5)); }
  .fx-title-glow { z-index: 2; color: transparent; -webkit-text-stroke: 9px var(--fx-stroke); }
  .fx-title-fill { position: relative; z-index: 3; background: linear-gradient(180deg, var(--fx-t1) 0%, var(--fx-t2) 46%, var(--fx-t3) 100%);
    -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 2px 0 rgba(0,0,0,.35)); }

  /* 分屏缩放：番名字号 / 描边 / 标题位置 */
  .fx-panes.n2 .fx-title-wrap { bottom: 4%; }
  .fx-panes.n2 .fx-title { letter-spacing: 7px; } .fx-panes.n2 .fx-title.len4 { font-size: 94px; } .fx-panes.n2 .fx-title.len5 { font-size: 78px; }
  .fx-panes.n3 .fx-title { letter-spacing: 5px; } .fx-panes.n3 .fx-title.len4 { font-size: 78px; } .fx-panes.n3 .fx-title.len5 { font-size: 64px; }
  .fx-panes.n4 .fx-title { letter-spacing: 6px; } .fx-panes.n4 .fx-title.len4 { font-size: 80px; } .fx-panes.n4 .fx-title.len5 { font-size: 66px; }
  .fx-panes.n5 .fx-title { letter-spacing: 5px; } .fx-panes.n5 .fx-title.len4 { font-size: 66px; } .fx-panes.n5 .fx-title.len5 { font-size: 54px; }
  .fx-panes.n5 .fx-pane:nth-child(1) .fx-title.len4, .fx-panes.n5 .fx-pane:nth-child(2) .fx-title.len4 { font-size: 74px; }
  .fx-panes.n5 .fx-pane:nth-child(1) .fx-title.len5, .fx-panes.n5 .fx-pane:nth-child(2) .fx-title.len5 { font-size: 60px; }
  .fx-panes.n2 .fx-title-under { -webkit-text-stroke-width: 15px; }
  .fx-panes.n2 .fx-title-glow { -webkit-text-stroke-width: 7px; }
  .fx-panes.n3 .fx-title-under, .fx-panes.n4 .fx-title-under { -webkit-text-stroke-width: 13px; }
  .fx-panes.n3 .fx-title-glow, .fx-panes.n4 .fx-title-glow { -webkit-text-stroke-width: 6px; }
  .fx-panes.n5 .fx-title-under { -webkit-text-stroke-width: 11px; }
  .fx-panes.n5 .fx-title-glow { -webkit-text-stroke-width: 5px; }
`

/** 单个大番屏（1 屏时即整张场景特效卡；2~5 屏时其中一格） */
function renderBigFanPane(item: BigFanEffectItem, idx: number, paneCount: number): string {
  const name = item.name || '大番'
  const th = BIG_FAN_TITLE_THEMES[name] || BIG_FAN_DEFAULT_THEME
  const scene = FAN_SCENE_ART[name] || FAN_SCENE_ART['神威大天龙']
  let seed = 0
  for (const ch of name) seed = (seed * 131 + ch.codePointAt(0)!) % 233280
  const lenCls = Array.from(name).length >= 5 ? 'len5' : 'len4'
  const vars = [
    `--fx-t1:${th.t1}`, `--fx-t2:${th.t2}`, `--fx-t3:${th.t3}`,
    `--fx-stroke:${th.stroke}`, `--fx-deep:${th.deep}`, `--fx-glow:${th.glow}`, `--fx-hi:${th.stroke}`,
  ].join(';')
  return `<div class="fx-pane" style="${vars};background-image:url(${scene})">
      <div class="fx-shade"></div>
      <div class="fx-streaks">${makeBigFanStreaks(seed, paneCount > 1)}</div>
      <div class="fx-sparks">${makeBigFanSparks(seed, paneCount > 1 ? 16 : 36)}</div>
      <div class="fx-title-wrap">
        <div class="fx-title ${lenCls} fx-title-under" aria-hidden="true">${esc(name)}</div>
        <div class="fx-title ${lenCls} fx-title-glow" aria-hidden="true">${esc(name)}</div>
        <div class="fx-title ${lenCls} fx-title-fill">${esc(name)}</div>
      </div>
    </div>`
}

/**
 * 大番特效卡（1200×534 静态图）：
 *  - 单个大番：整卡一幅场景插画（云海/山河/火海等 + 斜线动势）+ 底部行楷烫金番名；
 *  - 同时命中多个大番：自动分屏（2/3 竖分屏、4 田字格、5 上二下三），每屏各自场景与番名，最多 5 个；
 *  - 卡面不含左上角标签与右上角倍率（倍率由胡牌消息给出）。
 */
export function buildBigFanEffectHTML(view: BigFanEffectView): string {
  const raw: BigFanEffectItem[] = view.fans && view.fans.length
    ? view.fans
    : [{ name: view.name || '大番', rate: view.rate ?? 0 }]
  const items = raw
    .filter(it => it && it.name)
    .slice(0, MAX_BIG_FAN_SPLIT)
    .map(it => ({ name: it.name, rate: it.rate ?? 0 }))
  const n = Math.max(1, items.length)
  const panesHtml = items.map((it, i) => renderBigFanPane(it, i, n)).join('')

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>大番特效</title>
<style>
${BIG_FAN_EFFECT_CSS}
</style>
</head>
<body>
<div class="app fx-app">
  <div class="fx-card">
    <div class="fx-panes n${n}">${panesHtml}</div>
  </div>
</div>
</body>
</html>`
}
