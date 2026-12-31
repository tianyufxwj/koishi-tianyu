/**
 * index.ts —— koishi-plugin-shuanglong 插件入口
 * 双龙牌（欢乐斗地主双龙牌简化版）：房间管理、私聊操作、对局调度、番型推演、排行榜
 *
 * 文件结构：
 *   1. 导入
 *   2. 配置与数据表
 *   3. 房间状态类型与全局状态
 *   4. 通用工具（消息发送 / 房间查询 / 响应裁决 / 状态清理）
 *   5. 牌面与视图格式化
 *   6. 插件主入口 apply()（数据表注册 / 群聊指令 / 私聊指令 / 通用指令 / 对局流程函数）
 *   7. 结算 endGame()
 */

// ===================== 1. 导入 =====================
import { Context, Schema, Session } from 'koishi'
import {
  createShuangLongGame,
  runPlayerTurn,
  runHuPlayerTurn,
  runAIPlayerTurn,
  runAdvancedAIPlayerTurn,
  aiEvaluateResponseAction,
  pickBestDiscardUid,
  playerDoDiscard,
  openDiscardResponse,
  canPengResponse,
  canChiResponse,
  canMingGangResponse,
  makeCopyCard,
  playerDoChi,
  playerDoPeng,
  playerDoMingGang,
  playerDoAnGang,
  playerDoAddGang,
  playerDoHu,
  doAddGangWithCard,
  addGangLosesSpecialGroup,
  recomputeGroupType,
  handleHuPlayerResponse,
  checkPlayerHu,
  setGameWaitingSelect,
  resolvePlayCard,
  execChanceCard,
  finishChanceSelect,
  drawOne,
  isNormalGameCard,
  isGameOver,
  canChiPengGang,
  applyFlowerLevel,
  applyLaiGangFlowerBonus,
  formatCard,
  getPlayerFanDeduction,
  getAllFanListOutput,
  getTingPaiInfo,
  countHuFanItems,
  TOTAL_POOL_SIZE,
  PLAYER_COUNT,
  type ShuangLongGame,
  type ShuangLongPlayer,
  type GameCard,
  type Suit,
  type ChiOperateParam,
  type PengOperateParam,
  type GangOperateParam,
  type AddGangParam,
} from './shuanglong'
import {
  isKeziCards,
  isShunziCards,
  isTonghuaCards,
  deduceUltimateBigFan,
  type Card,
  type Group,
  type FanConfig,
  type FanItem,
  type HuDetectResult,
} from './fanlist'
import { settleHuScore } from './score'
import {
  buildTableViewHTML,
  buildFanDetailHTML,
  buildRecommendHTML,
  buildGameEndHTML,
  buildBigFanEffectHTML,
  formatMultiShort,
  type BigFanEffectItem,
  type FanDetailViewModel,
  type GameEndSeatView,
  type GameEndViewModel,
  type RecommendItemView,
  type RecommendViewModel,
  type TableActionView,
  type TableCardView,
  type TableChanceView,
  type TableChoiceItemView,
  type TableChoicePanelView,
  type TableGroupView,
  type TableSeatView,
  type TableTingView,
  type TableViewModel,
  type TableWinCardView,
} from './tableview'

// ===================== 2. 配置与数据表 =====================

export interface Config {
  adminUsers: string[]
  /** 牌局图片模式：将手牌/牌组/听牌/操作/提示渲染成牌桌图片发送（需 puppeteer 服务，失败自动回退文字） */
  imageView: boolean
  withColor: {
    baseScore: number
    minHuMulti: number
    maxMultiCap: number
    surrenderThreshold: number
  }
  withoutColor: {
    baseScore: number
    minHuMulti: number
    maxMultiCap: number
    surrenderThreshold: number
  }
}

export const Config: Schema<Config> = Schema.object({
  adminUsers: Schema.array(Schema.string()).description('管理员QQ号列表').default([]),
  imageView: Schema.boolean()
    .description('牌局图片模式：把大部分手牌/牌组/听牌/操作/提示文字渲染成线上牌局页面风格的图片发送（含大番静态特效卡；需启用 puppeteer 服务；不可用时自动回退为文字）')
    .default(false),
  withColor: Schema.object({
    baseScore: Schema.number().description('改色模式底分').default(20),
    minHuMulti: Schema.number().description('改色模式起胡倍率').default(100000),
    maxMultiCap: Schema.number().description('改色模式封顶倍率').default(10000000),
    surrenderThreshold: Schema.number().description('改色模式认输阈值（单场负分）').default(-1000000000),
  }),
  withoutColor: Schema.object({
    baseScore: Schema.number().description('无改色模式底分').default(10),
    minHuMulti: Schema.number().description('无改色模式起胡倍率').default(8000),
    maxMultiCap: Schema.number().description('无改色模式封顶倍率').default(100000),
    surrenderThreshold: Schema.number().description('无改色模式认输阈值（单场负分）').default(-8000000),
  }),
})

declare module 'koishi' {
  interface Tables {
    player_stats: {
      qq: string
      nickname: string | null
      score: number
    }
    shuanglong_user: {
      qq: string
      openid: string
      platform: string
      nickname: string | null
    }
  }
}

// ===================== 3. 房间状态类型与全局状态 =====================

/** 玩家对打出牌的响应选择 */
interface PendingChoice {
  playerUid: string
  op: 'hu' | 'peng' | 'chi' | 'mingGang' | 'anGang' | 'addGang' | 'pass'
  params?: any  // 具体参数，如手牌uid列表、源牌uid、组id等
}

/** 房间：一个群最多一间，包含对局状态与等待响应状态 */
interface Room {
  roomId: number
  guildId: string   // 绑定群 ID；单人模式私聊自动建房时可能为 ''（不登记 guildToRoom）
  platform: string
  owner: string
  mode: 'withColor' | 'noColor'
  players: string[]
  game: ShuangLongGame | null
  status: 'waiting' | 'playing'
  scores: number[]
  // ---- 等待响应状态 ----
  pendingChoices: Map<string, PendingChoice>  // uid -> 选择
  pendingSourcePlayerUid: string | null       // 出牌者
  pendingSourcePlayerIdx: number | null       // 出牌者在 game.players 中的索引
  pendingCardUid: number | null               // 打出牌的uid
  pendingCandidateUids: string[] | null       // 需要响应的玩家
  pendingHuConfirmUid: string | null          // 正在等待胡确认的玩家
  isResponse: boolean                         // 是否为响应别人打出牌
  huPlayerPendingChoice: {
    playerUid: string
    type: 'huGang' | 'changeColor' | 'chance'
    // huGang 相关
    pendingCard?: GameCard
    canHu?: boolean
    canGang?: boolean
    isResponse?: boolean
    sourceCard?: GameCard
    gangGroupId?: number
    discarderIdx?: number      // D类：放炮时出牌方索引（isResponse 场景）
    // changeColor 相关
    changeCard?: GameCard
    /** 已胡自动回合改牌组：已选中的目标牌（下一步选择新花色） */
    selectedColorCard?: { groupId: number; index: number }
    // chance 相关
    candidates?: Array<{
      card: GameCard
      canHu: boolean
      huResult?: HuDetectResult
      canGang: boolean
      gangGroupId?: number
    }>
  } | null
  isSingleMode: boolean  // 是否为单人模式
  aiLevel: 'easy' | 'advanced'  // 单人模式 AI 等级（easy=摸啥打啥不胡；advanced=尽力胡、计本局分不入排行榜）
  /** 正在结算或已结束（结算中/结束后为 true）：阻止并发的旧回合链继续推牌桌、重复推进或重复结算；下一局开始时清除 */
  ending?: boolean
  /** 最近一次胡牌信息（单局结束后用于渲染终局排行结算图片：胡牌者/倍率/番型名/胡的牌） */
  lastHuInfo?: {
    playerIdx: number
    multi: number
    isZiMo: boolean
    names: string[]
    winCard?: GameCard
  }
}

const rooms = new Map<number, Room>()
const guildToRoom = new Map<string, Room>()
const userToRoom = new Map<string, Room>()
let nextRoomId = 1000
const AI_UID_PREFIX = 'AI:'
function isAiUid(uid: string | undefined | null): boolean {
  return !!uid && uid.startsWith(AI_UID_PREFIX)
}

// ===================== 4. 通用工具 =====================

const recentSessions = new Map<string, { session: Session; ts: number }>()
const recentFallbackNotice = new Map<string, number>()

/** 记录最近会话（用于被动消息窗口内可靠回复；QQ 适配器主动私聊/群聊受窗口限制） */
function rememberSession(session: Session) {
  if (!session || !session.userId) return
  const now = Date.now()
  if (session.guildId) {
    recentSessions.set(`guild:${session.platform}:${session.guildId}`, { session, ts: now })
  } else {
    recentSessions.set(`user:${session.platform}:${session.userId}`, { session, ts: now })
  }
  if (recentSessions.size > 400) {
    for (const [k, v] of recentSessions) {
      if (now - v.ts > 10 * 60 * 1000) recentSessions.delete(k)
    }
  }
}

/** 查找最近可用的被动会话（默认 4.5 分钟窗口内，适配器 MSG_TIMEOUT 为 5 分钟） */
function findRecentSession(platform: string | undefined, kind: 'user' | 'guild', id: string, maxAge = 270000): Session | null {
  const now = Date.now()
  if (platform) {
    const rec = recentSessions.get(`${kind}:${platform}:${id}`)
    if (rec && now - rec.ts <= maxAge) return rec.session
  }
  for (const [k, rec] of recentSessions) {
    if (!k.startsWith(`${kind}:`)) continue
    if (!k.endsWith(`:${id}`)) continue
    if (platform && !k.startsWith(`${kind}:${platform}:`)) continue
    if (now - rec.ts <= maxAge) return rec.session
  }
  return null
}

/** 按平台选择可用 Bot（避免把消息错发给另一适配器的 Bot） */
function pickBots(ctx: Context, platform?: string) {
  const all = [...ctx.bots]
  if (platform) {
    const matched = all.filter(b => b.platform === platform)
    if (matched.length > 0) return matched
  }
  return all
}

/** 私聊推送失败时，在群内给出节流提示（多人群聊场景下用户可据此主动私聊刷新状态） */
async function notifyPrivateFallback(room: Room, uid: string, ctx: Context) {
  if (!room.guildId) return
  const key = `${room.roomId}:${uid}`
  const now = Date.now()
  if (now - (recentFallbackNotice.get(key) || 0) < 15000) return
  recentFallbackNotice.set(key, now)
  await broadcastToGuild(room.guildId, room.platform, ctx,
    `[双龙牌] 私聊消息推送给玩家 ${uid} 失败，请私聊机器人发送「双龙手牌」或「双龙操作」查看最新状态。`)
}

/**
 * 安全发送私聊消息：
 * 1) 优先使用该玩家最近的私聊会话做被动回复（QQ 官方 C2C 主动消息受限，被动窗口内最可靠）
 * 2) 否则用对应平台 Bot 主动发送私聊
 * 3) 全部失败且存在群聊时，群内节流提示（不抛出异常）
 */
async function safeSendPrivateMessage(uid: string | undefined, content: string, ctx: Context, platform?: string, room?: Room): Promise<boolean> {
  if (!uid) {
    ctx.logger('shuanglong').warn(`尝试发送私聊给无效 uid: ${uid}，跳过`)
    return false
  }
  const recent = findRecentSession(platform, 'user', uid)
  if (recent) {
    try {
      await recent.send(content)
      return true
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e))
      ctx.logger('shuanglong').debug(`通过最近会话发送私聊给 ${uid} 失败，尝试主动发送: ${err.message}`)
    }
  }
  let lastErr: Error | null = null
  for (const bot of pickBots(ctx, platform)) {
    try {
      await bot.sendPrivateMessage(uid, content)
      return true
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e))
    }
  }
  ctx.logger('shuanglong').warn(`发送私聊给 ${uid} 失败${lastErr ? ': ' + lastErr.message : ''}`)
  if (room) await notifyPrivateFallback(room, uid, ctx)
  return false
}

/** 向指定群广播消息（优先使用最近群会话被动回复，否则按平台 Bot 直接发送） */
async function broadcastToGuild(guildId: string, platform: string, ctx: Context, content: string): Promise<boolean> {
  if (!guildId) return false
  const recent = findRecentSession(platform, 'guild', guildId)
  if (recent) {
    try {
      await recent.send(content)
      return true
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e))
      ctx.logger('shuanglong').debug(`通过最近群会话发送失败，尝试主动发送: ${err.message}`)
    }
  }
  let lastErr: Error | null = null
  for (const bot of pickBots(ctx, platform)) {
    try {
      await bot.sendMessage(guildId, content)
      return true
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e))
    }
  }
  ctx.logger('shuanglong').warn(`广播到群 ${guildId} 失败${lastErr ? ': ' + lastErr.message : ''}`)
  return false
}

/** 广播消息：单人模式私聊房主，否则群聊广播 */
async function broadcastRoomMessage(room: Room, ctx: Context, content: string) {
  if (room.isSingleMode) {
    await safeSendPrivateMessage(room.owner, content, ctx, room.platform, room)
  } else {
    await broadcastToGuild(room.guildId, room.platform, ctx, content)
  }
}

/** 通过会话获取群聊房间 */
function getRoomBySession(session: Session): Room | null {
  const guildId = session.guildId
  if (!guildId) return null
  return guildToRoom.get(guildId) || null
}

function isUserInRoom(userId: string): boolean {
  return userToRoom.has(userId)
}

function isUserInThisRoom(userId: string, room: Room): boolean {
  return room.players.includes(userId)
}

function isOwner(userId: string, room: Room): boolean {
  return room.owner === userId
}

function isAdmin(userId: string, config: Config): boolean {
  return config.adminUsers.includes(userId)
}

/** 获取玩家在房间中的索引 */
function getPlayerIdx(room: Room, uid: string): number {
  return room.players.indexOf(uid)
}

/** 判断是否所有候选玩家都已响应 */
function allCandidatesResponded(room: Room): boolean {
  if (!room.pendingCandidateUids) return false
  const unresponded = room.pendingCandidateUids.filter(uid => !room.pendingChoices.has(uid))
  return unresponded.length === 0
}

/**
 * 裁决响应优先级：明杠 > 碰 > 吃 > 胡
 * 同优先级按座位顺序（从出牌者下家开始）
 */
function resolveWinner(room: Room): { winnerUid: string; op: string; params?: any } | null {
  const candidateUids = room.pendingCandidateUids
  if (!candidateUids || candidateUids.length === 0) return null

  const choices = candidateUids
    .map(uid => ({ uid, choice: room.pendingChoices.get(uid) }))
    .filter(item => item.choice && item.choice.op !== 'pass')

  if (choices.length === 0) return null

  const priorityOrder = ['mingGang', 'peng', 'chi', 'hu']
  for (const op of priorityOrder) {
    const matched = choices.filter(item => item.choice!.op === op)
    if (matched.length > 0) {
      const sorted = matched.sort((a, b) => {
        const idxA = candidateUids.indexOf(a.uid)
        const idxB = candidateUids.indexOf(b.uid)
        return idxA - idxB
      })
      return {
        winnerUid: sorted[0].uid,
        op: sorted[0].choice!.op,
        params: sorted[0].choice!.params,
      }
    }
  }
  return null
}

/** 清理等待响应/挂起状态 */
function clearPendingState(room: Room) {
  room.pendingChoices.clear()
  room.pendingSourcePlayerUid = null
  room.pendingSourcePlayerIdx = null
  room.pendingCardUid = null
  room.pendingCandidateUids = null
  room.pendingHuConfirmUid = null
  room.huPlayerPendingChoice = null
  room.isResponse = false
}

/** 卡池中是否存在可暗杠的 4 张组合（仅普通牌，癞子不计入暗杠） */
function canAnGangWith(cards: GameCard[]): boolean {
  const cs = cards.filter(c => c.func === null)
  for (let i = 0; i < cs.length; i++) {
    for (let j = i + 1; j < cs.length; j++) {
      for (let k = j + 1; k < cs.length; k++) {
        for (let l = k + 1; l < cs.length; l++) {
          const quad = [cs[i], cs[j], cs[k], cs[l]]
          if (isKeziCards(quad) || isShunziCards(quad) || isTonghuaCards(quad)) return true
        }
      }
    }
  }
  return false
}

// ---------- 吃/碰/明杠/暗杠：快捷候选（无参数自动执行；多选按序号） ----------

interface OperationCandidate {
  /** 需要从手牌（或手牌+摸牌区）取出的牌 uid，按升序排列 */
  uids: number[]
  cards: GameCard[]
  /** 牌组类型标签：刻子/顺子/同花/同花刻/同花顺 */
  typeLabel: string
  /** 排序权重，越小越靠前（同花刻/同花顺 > 刻子 > 顺子 > 同花） */
  priority: number
}

/** 展示候选组合的最大条数；超出部分提示用 uid 精确指定 */
const MAX_OPERATION_CANDIDATES = 12

function combinations<T>(arr: T[], k: number): T[][] {
  const out: T[][] = []
  const pick: T[] = []
  const walk = (start: number) => {
    if (pick.length === k) {
      out.push([...pick])
      return
    }
    for (let i = start; i <= arr.length - (k - pick.length); i++) {
      pick.push(arr[i])
      walk(i + 1)
      pick.pop()
    }
  }
  walk(0)
  return out
}

function classifyCandidateType(cards: Card[]): { typeLabel: string; priority: number } {
  const kezi = isKeziCards(cards)
  const shunzi = isShunziCards(cards)
  const tonghua = isTonghuaCards(cards)
  if (kezi && tonghua) return { typeLabel: '同花刻', priority: 0 }
  if (shunzi && tonghua) return { typeLabel: '同花顺', priority: 1 }
  if (kezi) return { typeLabel: '刻子', priority: 2 }
  if (shunzi) return { typeLabel: '顺子', priority: 3 }
  if (tonghua) return { typeLabel: '同花', priority: 4 }
  return { typeLabel: '牌组', priority: 9 }
}

function makeOperationCandidate(handCards: GameCard[], judgeCards: Card[]): OperationCandidate {
  const sorted = [...handCards].sort((a, b) => a.uid - b.uid)
  const { typeLabel, priority } = classifyCandidateType(judgeCards)
  return { uids: sorted.map(c => c.uid), cards: sorted, typeLabel, priority }
}

function sortOperationCandidates(list: OperationCandidate[]): OperationCandidate[] {
  const seen = new Set<string>()
  const unique = list.filter(c => {
    const key = c.uids.join(',')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  unique.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority
    for (let i = 0; i < Math.min(a.uids.length, b.uids.length); i++) {
      if (a.uids[i] !== b.uids[i]) return a.uids[i] - b.uids[i]
    }
    return 0
  })
  return unique
}

/** 手牌中所有可吃的 2 张普通牌组合（与打出的普通牌成顺子，不含癞子） */
function buildChiCandidates(hand: GameCard[], outCard: GameCard): OperationCandidate[] {
  if (outCard.func !== null) return []
  const normals = hand.filter(c => c.func === null).sort((a, b) => a.uid - b.uid)
  const list: OperationCandidate[] = []
  for (const [a, b] of combinations(normals, 2)) {
    const judge = [a, b, outCard]
    if (isShunziCards(judge)) list.push(makeOperationCandidate([a, b], judge))
  }
  return sortOperationCandidates(list)
}

/** 手牌中所有可碰的 2 张普通牌组合（与打出的普通牌成刻子，不含癞子） */
function buildPengCandidates(hand: GameCard[], outCard: GameCard): OperationCandidate[] {
  if (outCard.func !== null) return []
  const normals = hand.filter(c => c.func === null).sort((a, b) => a.uid - b.uid)
  const list: OperationCandidate[] = []
  for (const [a, b] of combinations(normals, 2)) {
    const judge = [a, b, outCard]
    if (isKeziCards(judge)) list.push(makeOperationCandidate([a, b], judge))
  }
  return sortOperationCandidates(list)
}

/** 手牌中所有可明杠的 3 张普通牌组合（与打出的普通牌成刻子/顺子且非同花，不含癞子） */
function buildMingGangCandidates(hand: GameCard[], outCard: GameCard): OperationCandidate[] {
  if (outCard.func !== null) return []
  const normals = hand.filter(c => c.func === null).sort((a, b) => a.uid - b.uid)
  const list: OperationCandidate[] = []
  for (const [a, b, c] of combinations(normals, 3)) {
    const judge = [a, b, c, outCard]
    if ((isKeziCards(judge) || isShunziCards(judge)) && !isTonghuaCards(judge)) {
      list.push(makeOperationCandidate([a, b, c], judge))
    }
  }
  return sortOperationCandidates(list)
}

/** 手牌 + 摸牌区中所有可暗杠的 4 张普通牌组合（刻子/顺子/同花，不含癞子/改色/机会牌） */
function buildAnGangCandidates(player: ShuangLongPlayer): OperationCandidate[] {
  const available = [...player.hand, ...(player.pool ? [player.pool] : [])]
    .filter(c => c.func === null)
    .sort((a, b) => a.uid - b.uid)
  const list: OperationCandidate[] = []
  for (const quad of combinations(available, 4)) {
    if (isKeziCards(quad) || isShunziCards(quad) || isTonghuaCards(quad)) {
      list.push(makeOperationCandidate(quad, quad))
    }
  }
  return sortOperationCandidates(list)
}

/** 补杠候选：确定牌组 + 用来补杠的牌（摸牌区优先，其次手牌；仅普通牌或癞子） */
interface AddGangCandidate {
  groupId: number
  card: GameCard
  fromPool: boolean
  /** 当前牌组描述，如 同花刻x4 */
  currentLabel: string
  /** 补杠后牌组描述，如 同花刻x5 */
  resultLabel: string
}

function buildAddGangCandidates(player: ShuangLongPlayer): AddGangCandidate[] {
  const list: AddGangCandidate[] = []
  const sources: Array<{ card: GameCard; fromPool: boolean }> = []
  if (player.pool) sources.push({ card: player.pool, fromPool: true })
  for (const c of [...player.hand].sort((a, b) => a.uid - b.uid)) {
    sources.push({ card: c, fromPool: false })
  }
  const groups = [...player.groups].sort((a, b) => a.groupId - b.groupId)
  for (const g of groups) {
    if (g.cards.length >= 10) continue
    const currentLabel = `${GROUP_TYPE_MAP[g.type] || g.type}x${g.cards.length}`
    for (const { card, fromPool } of sources) {
      if (card.func !== null && card.func !== 'lai') continue
      const test = [...g.cards, card]
      if (!(isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test))) continue
      const { typeLabel } = classifyCandidateType(test)
      list.push({
        groupId: g.groupId,
        card,
        fromPool,
        currentLabel,
        resultLabel: `${typeLabel}x${test.length}`,
      })
    }
  }
  // 摸牌区牌优先，其次按牌组id、牌uid排序
  list.sort((a, b) => {
    if (a.fromPool !== b.fromPool) return a.fromPool ? -1 : 1
    if (a.groupId !== b.groupId) return a.groupId - b.groupId
    return a.card.uid - b.card.uid
  })
  return list
}

function formatAddGangCandidates(candidates: AddGangCandidate[]): string {
  const listed = candidates.slice(0, MAX_OPERATION_CANDIDATES)
  const lines = [`当前共有 ${candidates.length} 种补杠选择，请点击候选项或发送「双龙补杠 <序号>」选择：`]
  listed.forEach((cand, i) => {
    const from = cand.fromPool ? '摸牌区' : '手牌'
    lines.push(`${i + 1}. 牌组#${cand.groupId}（${cand.currentLabel}）+ ${from} ${formatCandidateCard(cand.card)} → ${cand.resultLabel}`)
  })
  if (candidates.length > listed.length) {
    lines.push(`仅列出前 ${listed.length} 种；其余请发送「双龙补杠 <组id> <手牌uid>」直接指定（组id见牌桌牌组#，手牌uid见「双龙手牌」）`)
  } else {
    lines.push('也可发送「双龙补杠 <组id> <手牌uid>」直接指定（组id见牌桌牌组#，手牌uid见「双龙手牌」）')
  }
  return lines.join('\n')
}

/** 已胡自动回合中，待补杠牌可追加的牌组（与 web 多选面板顺序一致，按玩家牌组顺序） */
function buildHuGangGroups(player: ShuangLongPlayer, pendingCard: GameCard | null | undefined): Group[] {
  if (!pendingCard) return []
  return player.groups.filter(g => g.cards.length < 10
    && (isKeziCards([...g.cards, pendingCard]) || isShunziCards([...g.cards, pendingCard]) || isTonghuaCards([...g.cards, pendingCard])))
}

function formatHuGangCandidates(groups: Group[], pendingCard: GameCard): string {
  const lines = [`当前共有 ${groups.length} 个牌组可用 ${formatCardShort(pendingCard)} 补杠，请点击候选项或发送「双龙补杠 <序号>」选择：`]
  groups.forEach((g, i) => {
    lines.push(`${i + 1}. 牌组#${g.groupId}（${GROUP_TYPE_MAP[g.type] || g.type}x${g.cards.length}）`)
  })
  return lines.join('\n')
}

// ---------- 改色牌：候选（手牌 / 牌组前4张普通牌） ----------

/** 花色+点数文本（不带 uid，如 ♦5） */
function formatSuitRank(rank: number, suit: number): string {
  const rankStr = RANK_MAP[rank] || String(rank)
  const suitStr = SUIT_MAP[suit] || ''
  return `${suitStr}${rankStr}`
}

const SUIT_SYMBOL_MAP: Record<string, number> = {
  '♠': 0, '黑桃': 0,
  '♦': 1, '方块': 1, '方片': 1,
  '♥': 2, '红桃': 2, '红心': 2,
  '♣': 3, '梅花': 3,
}

/** 仅解析花色符号/中文名（不解析数字，避免与选项序号混淆）；也容忍 ♦5 这类带点数的输入 */
function parseSuitSymbolInput(input: string): number | null {
  const s = String(input ?? '').trim()
  if (!s) return null
  if (SUIT_SYMBOL_MAP[s] !== undefined) return SUIT_SYMBOL_MAP[s]
  const first = Array.from(s)[0]
  return SUIT_SYMBOL_MAP[first] !== undefined ? SUIT_SYMBOL_MAP[first] : null
}

/** 牌组中某张可改色牌的新花色选项 */
interface ColorSuitOption {
  suit: number
  /** 改后牌面（如 ♦5） */
  cardLabel: string
  /** 改后牌组类型（如 同花顺x3） */
  resultLabel: string
  /** 牌组类型权重，越小越优（同花刻0/同花顺1/刻子2/顺子3/同花4） */
  priority: number
  /** 是否比当前牌组类型更优 */
  improved: boolean
}

/** 牌组中可改色的单张普通牌（附3个合法新花色选项） */
interface ColorGroupCardChoice {
  groupId: number
  /** 组内下标（0起始，仅前4张） */
  index: number
  card: GameCard
  /** 当前牌组描述（如 顺子x3） */
  groupLabel: string
  suitOptions: ColorSuitOption[]
}

/** 手牌中可改色的普通牌（按 uid 排序；癞子/改色/机会牌不可改色） */
function buildColorHandTargets(player: ShuangLongPlayer): GameCard[] {
  return player.hand
    .filter(c => c.func === null && c.suit !== undefined)
    .sort((a, b) => a.uid - b.uid)
}

/**
 * 牌组中可改色的目标牌：每个牌组前4张普通牌；全同花牌组不参与（改色会破坏同花）。
 * 已胡后：可改牌组时只能改牌组；改牌组不可用时兜底为「换一张」（弃置改色牌并摸一张）。
 * 每张牌附带改后仍合法的3个新花色选项，并标注是否提升牌组类型。
 */
function buildColorGroupChoices(player: ShuangLongPlayer): {
  choices: ColorGroupCardChoice[]
  tonghuaGroupIds: number[]
  totalGroups: number
} {
  const choices: ColorGroupCardChoice[] = []
  const tonghuaGroupIds: number[] = []
  const groups = [...player.groups].sort((a, b) => a.groupId - b.groupId)
  for (const g of groups) {
    if (isTonghuaCards(g.cards)) {
      tonghuaGroupIds.push(g.groupId)
      continue
    }
    const baseType = classifyCandidateType(g.cards)
    const groupLabel = `${GROUP_TYPE_MAP[g.type] || baseType.typeLabel}x${g.cards.length}`
    const limit = Math.min(4, g.cards.length)
    for (let idx = 0; idx < limit; idx++) {
      const card = g.cards[idx] as GameCard
      if (card.func) continue
      if (card.suit === undefined) continue
      const oldSuit = card.suit
      const suitOptions: ColorSuitOption[] = []
      for (let newSuit = 0; newSuit < 4; newSuit++) {
        if (newSuit === oldSuit) continue
        card.suit = newSuit as Suit
        const valid = isKeziCards(g.cards) || isShunziCards(g.cards) || isTonghuaCards(g.cards)
        const afterType = valid ? classifyCandidateType(g.cards) : null
        card.suit = oldSuit
        if (!afterType) continue
        suitOptions.push({
          suit: newSuit,
          cardLabel: formatSuitRank(card.rank, newSuit),
          resultLabel: `${afterType.typeLabel}x${g.cards.length}`,
          priority: afterType.priority,
          improved: afterType.priority < baseType.priority,
        })
      }
      if (suitOptions.length === 0) continue
      suitOptions.sort((a, b) => a.priority - b.priority || a.suit - b.suit)
      choices.push({ groupId: g.groupId, index: idx, card, groupLabel, suitOptions })
    }
  }
  return { choices, tonghuaGroupIds, totalGroups: groups.length }
}

/** 已胡改色：改牌组不可用的原因；可用时返回 null */
function describeHuColorGroupUnavailable(player: ShuangLongPlayer): string | null {
  const { choices, tonghuaGroupIds, totalGroups } = buildColorGroupChoices(player)
  if (choices.length > 0) return null
  if (totalGroups === 0) return '当前没有牌组'
  if (tonghuaGroupIds.length === totalGroups) return `牌组${tonghuaGroupIds.map(id => `#${id}`).join('、')}全为同花，改色会破坏同花牌组`
  return '牌组前4张没有可改色的普通牌'
}

/** 牌组牌候选展示：牌组#1（顺子x3）第2张 ♦6[201] */
function formatColorGroupCardChoice(ch: ColorGroupCardChoice): string {
  return `牌组#${ch.groupId}（${ch.groupLabel}）第${ch.index + 1}张 ${formatCandidateCard(ch.card)}`
}

/** 已胡自动回合 · 改牌组牌候选字母序号（A~Z） */
const HUICOLOR_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
function parseHuColorLetter(input: string): number {
  const s = String(input ?? '').trim()
  if (!/^[A-Za-z]$/.test(s)) return -1
  return HUICOLOR_LETTERS.indexOf(s.toUpperCase())
}

/** 改色新花色选项列表：1. 改为 ♠6（同花顺x4 ★） */
function formatColorSuitOptionLines(opts: ColorSuitOption[]): string[] {
  return opts.map((opt, i) => `${i + 1}. 改为 ${opt.cardLabel}（${opt.resultLabel}${opt.improved ? ' ★' : ''}）`)
}

/** 已胡自动回合改色：构造「按字母选要改色的牌组牌」可点击面板 */
function buildHuColorPickPanel(choices: ColorGroupCardChoice[]): TableChoicePanelView {
  const listed = choices.slice(0, HUICOLOR_LETTERS.length)
  return {
    title: '已胡自动回合 · 选择要改色的牌组牌',
    guard: 'huColorChoice',
    items: [
      ...listed.map((ch, i) => ({
        label: `${HUICOLOR_LETTERS[i]}. ${formatColorGroupCardChoice(ch)}`,
        sub: ch.suitOptions.length ? `可选 ${ch.suitOptions.length} 种新花色` : undefined,
        cmd: `双龙胡牌选择 ${HUICOLOR_LETTERS[i]}`,
      })),
      { label: '重看列表', sub: '刷新可选牌组牌', cmd: '双龙胡牌选择 改牌组' },
    ],
  }
}

/** 已胡自动回合改色：构造「选新花色」可点击面板 */
function buildHuColorSuitPanel(ch: ColorGroupCardChoice): TableChoicePanelView {
  const lines = formatColorSuitOptionLines(ch.suitOptions)
  return {
    title: `已胡自动回合 · 将 ${formatColorGroupCardChoice(ch)} 改为哪个花色`,
    guard: 'huColorChoice',
    items: [
      ...ch.suitOptions.map((opt, i) => ({
        label: lines[i].replace(/^\d+\.\s*/, ''),
        sub: opt.improved ? '★ 提升牌组类型' : '保持牌组类型',
        cmd: `双龙胡牌选择 ${i + 1}`,
      })),
      { label: '重新选牌', sub: '返回牌组牌列表', cmd: '双龙胡牌选择 改牌组' },
    ],
  }
}

/** 单张候选牌展示：♠7[12] */
function formatCandidateCard(c: GameCard): string {
  return `${formatCardShort(c)}[${c.uid}]`
}

/** 多选提示：列出前 MAX_OPERATION_CANDIDATES 种，用户发送「指令 序号」即可选择 */
function formatOperationCandidates(
  cmd: string,
  noun: string,
  candidates: OperationCandidate[],
  uidCount: number,
  outCard?: GameCard,
): string {
  const listed = candidates.slice(0, MAX_OPERATION_CANDIDATES)
  const placeholder = Array.from({ length: uidCount }, (_, i) => `<uid${i + 1}>`).join(',')
  const outText = outCard ? ` + 打出 ${formatCandidateCard(outCard)}` : ''
  const lines = [`当前共有 ${candidates.length} 种${noun}组合，请发送「${cmd} <序号>」选择：`]
  listed.forEach((cand, i) => {
    const cardsText = cand.cards.map(formatCandidateCard).join(' ')
    lines.push(`${i + 1}. ${cardsText}${outText}（${cand.typeLabel}）`)
  })
  if (candidates.length > listed.length) {
    lines.push(`仅列出前 ${listed.length} 种；其余请发送「${cmd} ${placeholder}」直接指定`
      + `（uid 见「双龙手牌」）`)
  } else {
    lines.push(`也可发送「${cmd} ${placeholder}」直接指定（uid 见「双龙手牌」）`)
  }
  return lines.join('\n')
}

/**
 * 解析「快捷候选序号」：仅当只传了单个纯数字参数且没有附加参数时生效。
 * 旧版 uid 列表语法需要逗号分隔（如 1,2,3），因此单数字不会与手牌 uid 语法冲突。
 */
function parseCandidateIndexArg(raw?: string, hasExtraArg = false): number | null {
  if (hasExtraArg || raw === undefined) return null
  const s = String(raw).trim()
  if (!/^\d+$/.test(s)) return null
  return parseInt(s, 10)
}

/** 按序号从候选列表中选取；越界时返回报错文案 */
function pickCandidateByIndex(
  cmd: string,
  candidates: OperationCandidate[],
  index: number,
): { candidate?: OperationCandidate; error?: string } {
  const maxPickable = Math.min(candidates.length, MAX_OPERATION_CANDIDATES)
  if (index < 1 || index > maxPickable) {
    const scope = candidates.length > maxPickable
      ? `已列出前 ${maxPickable} 种，共 ${candidates.length} 种`
      : `当前共 ${candidates.length} 种`
    return { error: `序号 ${index} 超出范围（${scope}）；请重新发送「${cmd}」查看候选列表` }
  }
  return { candidate: candidates[index - 1] }
}

/** 创建并注册新房间（guildId 传 '' 表示私聊等无群场景，不绑定群）；房主即唯一成员 */
function createRoomRecord(guildId: string, platform: string, ownerUid: string, mode: 'withColor' | 'noColor'): Room {
  const roomId = nextRoomId++
  const room: Room = {
    roomId,
    guildId,
    platform,
    owner: ownerUid,
    mode,
    players: [ownerUid],
    game: null,
    status: 'waiting',
    scores: [],
    pendingChoices: new Map(),
    pendingSourcePlayerUid: null,
    pendingSourcePlayerIdx: null,
    pendingCardUid: null,
    pendingCandidateUids: null,
    pendingHuConfirmUid: null,
    huPlayerPendingChoice: null,
    isResponse: false,
    isSingleMode: false,
    aiLevel: 'easy',
    lastHuInfo: undefined,
  }
  rooms.set(roomId, room)
  if (guildId) guildToRoom.set(guildId, room)
  userToRoom.set(ownerUid, room)
  return room
}

// ===================== 5. 牌面与视图格式化 =====================

const RANK_MAP: Record<number, string> = { 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }
const SUIT_MAP: Record<number, string> = { 0: '♠', 1: '♦', 2: '♥', 3: '♣' }
const GROUP_TYPE_MAP: Record<string, string> = { kezi: '刻子', shunzi: '顺子', tonghua: '同花' }

/** 带uid与功能牌标记的完整牌面（用于候选牌提示） */
function formatCardWithSpace(c: Card | GameCard): string {
  const uidText = 'uid' in c ? `[${c.uid}]` : ''
  if ('func' in c && c.func) {
    if (c.func === 'lai') return `${uidText} 🟨 癞子`
    if (c.func === 'changeColor') return `${uidText} 🟪 改色`
    if (c.func === 'chance') return `${uidText} 🟦 机会`
  }
  const rankStr = RANK_MAP[c.rank] || String(c.rank)
  const suitStr = c.suit !== undefined ? SUIT_MAP[c.suit] : ''
  return `${uidText} ${suitStr}${rankStr}`
}

/** 不带uid的短牌面（用于牌组展示） */
function formatCardShort(c: Card): string {
  if (c.func) {
    if (c.func === 'lai') return '癞子'
    if (c.func === 'changeColor') return '改色'
    if (c.func === 'chance') return '机会'
  }
  const rankStr = RANK_MAP[c.rank] || String(c.rank)
  const suitStr = c.suit !== undefined ? SUIT_MAP[c.suit] : ''
  return suitStr + rankStr
}

/** 功能牌交互取消输入：0 / 取消 / 取消并放回 / 放弃 / cancel / q */
function isFuncCancelInput(input: string): boolean {
  const s = String(input ?? '').trim().toLowerCase()
  return s === '0' || s === '取消' || s === '取消并放回' || s === '放弃' || s === 'cancel' || s === 'q'
}

/**
 * 解析机会牌候选选择：返回选中候选下标（-1=无效）。
 * 纯数字 1~N 优先按序号解析（消除与 0~99 uid 的重叠歧义）；
 * 其余数字按 uid 匹配；写成 u<uid> / uid:<uid> / [<uid>] 时强制按 uid 匹配（兼容旧写法，交互提示只需序号）。
 */
function parseChanceCandidateIndex(input: string, candidates: Array<{ card: GameCard }>): number {
  const s = String(input ?? '').trim()
  if (!s) return -1
  if (/^(?:u|uid[=:]?|\[)/i.test(s)) {
    const m = s.match(/^(?:u(?:id)?[=:]?|\[)\s*(\d+)\s*\]?$/i)
    if (!m) return -1
    const uid = parseInt(m[1], 10)
    return candidates.findIndex(c => c.card.uid === uid)
  }
  const n = parseInt(s, 10)
  if (isNaN(n)) return -1
  if (n >= 1 && n <= candidates.length) return n - 1
  return candidates.findIndex(c => c.card.uid === n)
}

/** 带uid的手牌牌面（用于手牌列表） */
function formatCardForHand(card: GameCard): string {
  const uidText = `[${card.uid}]`
  if (card.func) {
    if (card.func === 'lai') return `${uidText} 🟨 癞子`
    if (card.func === 'changeColor') return `${uidText} 🟪 改色`
    if (card.func === 'chance') return `${uidText} 🟦 机会`
  }
  const rankStr = RANK_MAP[card.rank] || String(card.rank)
  const suitStr = SUIT_MAP[card.suit!] || ''
  return `${uidText} ${suitStr} ${rankStr}`
}

/** 格式化分数（万、亿、兆） */
function formatScore(score: number): string {
  const absScore = Math.abs(score)
  const sign = score < 0 ? '-' : ''
  let num = absScore
  let unit = ''
  if (absScore >= 1000000000000) {
    num = absScore / 1000000000000
    unit = '兆'
  } else if (absScore >= 100000000) {
    num = absScore / 100000000
    unit = '亿'
  } else if (absScore >= 10000) {
    num = absScore / 10000
    unit = '万'
  }
  return unit ? `${sign}${num.toFixed(1)}${unit}` : `${sign}${absScore}`
}

/** 玩家完整对局视图：各家牌组 + 本家手牌 + 摸牌区 */
function getFullGameView(room: Room, playerIdx: number): string {
  const game = room.game!
  const players = game.players
  const lines: string[] = []

  // 座位方向：上家（+3）、对家（+2）、下家（+1）
  const directions = [
    { label: '上家', offset: 3 },
    { label: '对家', offset: 2 },
    { label: '下家', offset: 1 },
  ]

  const pushGroups = (p: { groups: { groupId: number; cards: Card[]; type: string }[] }) => {
    if (p.groups.length === 0) {
      lines.push('  无牌组')
    } else {
      for (const g of p.groups) {
        const displayCards = g.cards.slice(0, 4) // 只显示前4张（起杠）
        const cardStr = displayCards.map(c => formatCardShort(c)).join(' ')
        const typeLabel = GROUP_TYPE_MAP[g.type] || g.type
        lines.push(`  牌组${g.groupId}: ${cardStr}（${g.cards.length}${typeLabel}）`)
      }
    }
  }

  for (const dir of directions) {
    const idx = (playerIdx + dir.offset) % PLAYER_COUNT
    lines.push(`${dir.label}（玩家${idx}）：`)
    pushGroups(players[idx])
  }

  lines.push('本家：')
  pushGroups(players[playerIdx])

  lines.push('你的手牌：')
  lines.push(players[playerIdx].hand.map(c => formatCardForHand(c)).join('\n'))

  lines.push('摸牌/场上牌：')
  lines.push(players[playerIdx].pool ? formatCard(players[playerIdx].pool!) : '空')

  lines.push(describeTingPai(game, playerIdx))

  return lines.join('\n')
}

/** 听牌提示文案：胡牌 X张（不同牌型数）+ 牌池剩余张数 + 番型数 */
function describeTingPai(game: ShuangLongGame, playerIdx: number): string {
  const p = game.players[playerIdx]
  const info = getTingPaiInfo(game, playerIdx)
  if (!info.ting) {
    return p.isHu ? '听牌：已胡牌（自动摸打中）· 番型数：0' : '听牌：未听牌 · 番型数：0'
  }
  const types = info.winCards.slice(0, 10)
    .map(w => `${formatCardShort(w.card)}×${w.remaining}`)
    .join(' ')
  const more = info.winCards.length > 10 ? ` 等${info.winCards.length}种` : ''
  const prefix = p.isHu ? '听牌（已胡牌自动摸打）' : '听牌'
  return `${prefix}：胡牌 ${info.winCount} 张（牌池剩余 ${info.remainingCount} 张） ${types}${more}\n番型数：${info.fanCount}（最高倍率 ×${info.bestMulti}）`
}

/**
 * 可用操作列表（供自动判定"仅能过"与推送视图使用）
 * 响应场景：胡/碰/吃/明杠/过；自摸确认：胡/过；胡牌自动回合：对应选择项；正常回合：出牌/暗杠/补杠/功能牌
 */
function getPlayerOperations(room: Room, playerIdx: number): string {
  const game = room.game!
  if (!game) return '可用操作：\n无'
  const player = game.players[playerIdx]
  const hand = player.hand
  const groups = player.groups
  const pendingCard = game.huPendingCard || game.lastDiscardedCard
  const sourcePlayerIdx = room.pendingSourcePlayerUid ? room.players.indexOf(room.pendingSourcePlayerUid) : -1

  const isResponding = !!room.pendingCandidateUids && room.pendingCandidateUids.includes(room.players[playerIdx])
  const isHuConfirm = room.pendingHuConfirmUid === room.players[playerIdx]

  if (isResponding) {
    const ops: string[] = []
    if (pendingCard) {
      const huRes = checkPlayerHu(game, playerIdx, pendingCard.func === 'lai')
      if (huRes.canHu) ops.push(`胡（倍率×${huRes.maxMulti}）`)
    }
    if (player.isHu) {
      // 已胡玩家只能点炮胡（自动胡牌），不能再吃/碰/明杠
      return ops.length > 0
        ? `可用操作：\n${ops.join('\n')}\n（已胡玩家自动胡牌）`
        : '可用操作：\n无'
    }
    if (pendingCard && canChiPengGang(groups.length) && canPengResponse(hand, pendingCard)) {
      ops.push('碰')
    }
    // 吃：仅出牌者的下家（该玩家的上家为出牌者）可吃
    if (pendingCard && sourcePlayerIdx !== -1 && playerIdx === (sourcePlayerIdx + 1) % PLAYER_COUNT
      && canChiPengGang(groups.length) && canChiResponse(hand, pendingCard)) {
      ops.push('吃')
    }
    if (pendingCard && canChiPengGang(groups.length) && canMingGangResponse(hand, pendingCard)) {
      ops.push('明杠')
    }
    ops.push('过')
    const quickCmds = ops
      .filter(o => o === '碰' || o === '吃' || o === '明杠')
      .map(o => `双龙${o}`)
    const quickNote = quickCmds.length
      ? `（快捷指令：${quickCmds.join(' / ')}，无参数自动执行，多选时按提示序号）`
      : ''
    return `可用操作：\n${ops.join('\n')}${quickNote ? `\n${quickNote}` : ''}`
  }

  if (isHuConfirm) {
    const ops: string[] = []
    if (pendingCard) {
      const huRes = checkPlayerHu(game, playerIdx, false)
      if (huRes.canHu) ops.push(`胡（倍率×${huRes.maxMulti}）`)
    }
    ops.push('过')
    return `可用操作：\n${ops.join('\n')}`
  }

  // 胡牌玩家的自动回合挂起选择（机会/改色/胡或补杠）
  const hpChoice = room.huPlayerPendingChoice
  if (hpChoice && hpChoice.playerUid === room.players[playerIdx]) {
    if (hpChoice.type === 'huGang') {
      const ops: string[] = []
      if (hpChoice.canHu) ops.push('胡')
      if (hpChoice.canGang) ops.push('补杠')
      if (!hpChoice.canHu) ops.push('打出')
      return `可用操作（胡牌自动回合）：\n${ops.join('\n')}\n请使用「双龙胡牌选择 <选项>」${hpChoice.canGang ? '（补杠请发送「双龙补杠 <序号>」点选牌组）' : ''}`
    }
    if (hpChoice.type === 'chance') {
      return `可用操作（机会牌）：\n请使用「双龙胡牌选择 <序号>」选择候选牌（发送「双龙胡牌选择 列表」可重看候选）`
    }
    if (hpChoice.type === 'changeColor') {
      return `可用操作（改色牌 · 已胡自动回合）：\n改牌组（先发「双龙胡牌选择 改牌组」列出可改色的牌，回复字母选牌后再按提示回复序号/花色符号选新花色；改后摸一张牌，★=提升牌组类型；可改牌组时不允许换一张）\n（改牌组不可用：无牌组/全为同花/牌组前4张无普通牌时，自动按「换一张」兜底：弃置改色牌并摸一张）`
    }
  }

  if (player.isHu) {
    return '可用操作：\n（您已胡牌，当前为自动摸打回合，无需手动操作）'
  }

  if (game.currentPlayerIndex === playerIdx && game.waitingOperateUids === null) {
    const ops: string[] = ['出牌']

    // 暗杠：4 张普通牌（含摸牌区普通牌）组成刻子/顺子/同花；癞子不计入暗杠
    if (canChiPengGang(groups.length)) {
      const allCards = [...hand]
      if (player.pool && player.pool.func === null) allCards.push(player.pool)
      if (canAnGangWith(allCards)) ops.push('暗杠')
    }

    // 补杠：只允许普通牌或癞子（改色/机会不能补杠）
    if (groups.length > 0) {
      let canAdd = false
      const candidateCards = [...hand]
      if (player.pool && (player.pool.func === null || player.pool.func === 'lai')) {
        candidateCards.push(player.pool)
      }
      for (const g of groups) {
        if (g.cards.length >= 10) continue
        for (const c of candidateCards) {
          if (c.func !== null && c.func !== 'lai') continue
          const test = [...g.cards, c]
          if (isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test)) {
            canAdd = true
            break
          }
        }
        if (canAdd) break
      }
      if (canAdd) ops.push('补杠')
    }

    // 功能牌：统一通过「双龙出牌」使用
    if ((player.pool && player.pool.func !== null) || hand.some(c => c.func !== null)) {
      ops.push('功能牌（用「双龙出牌」使用）')
    }
    const quickNotes: string[] = []
    if (ops.includes('暗杠')) quickNotes.push('（快捷指令：双龙暗杠，无参数自动执行，多选时按提示序号）')
    if (ops.includes('补杠')) quickNotes.push('（快捷指令：双龙补杠，列候选后点选序号，不会自动执行）')
    const quickNote = quickNotes.length ? `\n${quickNotes.join('\n')}` : ''
    return `可用操作：\n${ops.join('\n')}${quickNote}\n${describeTingPai(game, playerIdx)}`
  }

  return '可用操作：\n无'
}

/**
 * 「双龙操作」指令输出：直接复用可用操作列表
 */
function describeCurrentOperations(room: Room, userId: string): string {
  const idx = room.players.indexOf(userId)
  if (idx === -1) return '您不在房间中'
  return getPlayerOperations(room, idx)
}

// ---------- 牌桌图片视图（配置开关 imageView） ----------

interface TableRenderOpts {
  /** 显示在图片底部提示条的文字（换行保留） */
  prompt?: string
  /** 是否渲染可用操作面板（默认 true） */
  showOps?: boolean
  /** 顶部状态小标签 */
  statusNote?: string
  /** 功能牌选牌页数据（机会牌交互时由指令直接传入，优先于房间挂起状态） */
  chanceView?: TableChanceView
}

function cardToTableView(c: Card | GameCard): TableCardView {
  const uid = 'uid' in c ? (c as GameCard).uid : undefined
  if (c.func === 'lai') return { kind: 'lai', uid }
  if (c.func === 'changeColor') return { kind: 'changeColor', uid }
  if (c.func === 'chance') return { kind: 'chance', uid }
  return {
    kind: 'normal',
    rank: RANK_MAP[c.rank] || String(c.rank),
    suit: c.suit !== undefined ? SUIT_MAP[c.suit] : '',
    red: c.suit === 1 || c.suit === 2,
    uid,
  }
}

function buildTableGroupView(g: { groupId: number; cards: Card[]; type: string; isAnGang: boolean; isSelfMake: boolean }): TableGroupView {
  const cards = g.cards
  const kezi = isKeziCards(cards as any)
  const shunzi = isShunziCards(cards as any)
  const tonghua = isTonghuaCards(cards as any)
  let typeLabel = GROUP_TYPE_MAP[g.type] || g.type
  if (kezi && tonghua) typeLabel = '同花刻'
  else if (shunzi && tonghua) typeLabel = '同花顺'
  return {
    groupId: g.groupId,
    cards: cards.slice(0, 5).map(cardToTableView),
    total: cards.length,
    typeLabel,
    isAnGang: g.isAnGang,
    isSelfMake: g.isSelfMake,
    isTonghua: tonghua,
  }
}

/** 把 getPlayerOperations 的文本拆成 标题/操作项/备注，便于在图片中排版为标签 */
function parseOpsText(opsText: string): { title: string; ops: string[]; note?: string } {
  const lines = (opsText || '').split('\n').map(s => s.trim()).filter(Boolean)
  let title = '可用操作'
  const ops: string[] = []
  const notes: string[] = []
  for (const line of lines) {
    if (/^可用操作/.test(line)) {
      const m = line.match(/^([^:：]+)[:：]\s*(.*)$/)
      if (m) {
        title = m[1].trim()
        if (m[2].trim()) ops.push(m[2].trim())
      } else {
        title = line.replace(/[:：]\s*$/, '').trim()
      }
      continue
    }
    if (/^(听牌|番型数)/.test(line)) continue
    if (/^（.*）$/.test(line) || /^请使用/.test(line)) {
      notes.push(line)
      continue
    }
    ops.push(line)
  }
  return { title, ops, note: notes.length ? notes.join(' ') : undefined }
}

function formatCoins(v: number): string {
  const n = Number.isFinite(v) ? v : 0
  const sign = n < 0 ? '-' : ''
  const a = Math.abs(n)
  const trim = (str: string) => str.replace(/\.?0+$/, '')
  if (a >= 100000000) return `${sign}${trim((a / 100000000).toFixed(3))}亿`
  if (a >= 10000) return `${sign}${trim((a / 10000).toFixed(2))}万`
  return `${sign}${Math.round(a)}`
}

function formatCap(v: number): string {
  const a = Math.abs(Number.isFinite(v) ? v : 0)
  const trim = (str: string) => str.replace(/\.?0+$/, '')
  if (a >= 100000000) return `${trim((a / 100000000).toFixed(2))}亿倍`
  if (a >= 10000) return `${trim((a / 10000).toFixed(2))}万倍`
  return `${a}倍`
}

/** 某张牌能否补杠（追加到任一未满 10 张的牌组后仍为刻子/顺子/同花；普通牌或癞子可用） */
function canAddGangCard(player: ShuangLongPlayer, card: GameCard | null | undefined): boolean {
  if (!card) return false
  if (card.func !== null && card.func !== 'lai') return false
  return player.groups.some(g => g.cards.length < 10 && (
    isKeziCards([...g.cards, card]) || isShunziCards([...g.cards, card]) || isTonghuaCards([...g.cards, card])
  ))
}

/** 某家听牌视图（真实对局四家均可能显示「胡牌 X张」面板） */
function buildTingView(game: ShuangLongGame, playerIdx: number, info?: ReturnType<typeof getTingPaiInfo>): TableTingView {
  const p = game.players[playerIdx]
  const ti = info || getTingPaiInfo(game, playerIdx)
  const MAX_WIN_TILES = 8
  const winCards: TableWinCardView[] = ti.winCards.slice(0, MAX_WIN_TILES).map(w => ({
    card: cardToTableView(w.card),
    remaining: w.remaining,
    multi: w.maxMulti,
  }))
  return {
    status: ti.ting ? 'ting' : (p.isHu ? 'hu' : 'none'),
    isHu: p.isHu,
    winCount: ti.ting ? ti.winCount : 0,
    remainingCount: ti.ting ? ti.remainingCount : 0,
    totalMulti: ti.totalMulti,
    bestMulti: ti.bestMulti,
    fanCount: ti.fanCount,
    winCards,
    moreCount: Math.max(0, ti.winCards.length - MAX_WIN_TILES),
  }
}

/** 将可用操作文本映射为真实对局的大圆按钮（自摸白字发光 / 胡·碰·杠·补杠橙钮 / 吃紫钮 / 过蓝钮） */
function buildTableActionButtons(room: Room, playerIdx: number, game: ShuangLongGame, ops: string[]): { buttons: TableActionView[]; multiTag?: string } {
  const buttons: TableActionView[] = []
  const selfP = game.players[playerIdx]
  const uid = room.players[playerIdx]
  const isHuConfirm = !!uid && room.pendingHuConfirmUid === uid
  const hp = room.huPlayerPendingChoice
  const huChoiceActive = !!hp && hp.type === 'huGang' && hp.playerUid === uid
  for (const raw of ops) {
    const op = (raw || '').trim()
    if (!op) continue
    const huM = op.match(/^胡（倍率[×x]?(\d+)）$/)
    if (huM) {
      const multi = Number(huM[1])
      const sub = `${formatMultiShort(multi)}倍`
      if (isHuConfirm) buttons.push({ label: '自摸', sub, tone: 'white', cmd: '双龙胡' })
      else buttons.push({ label: '胡', sub, tone: 'orange', cmd: '双龙胡' })
      continue
    }
    if (op === '自摸') { buttons.push({ label: '自摸', tone: 'white', cmd: '双龙胡' }); continue }
    if (op === '胡') {
      // 胡牌自动回合（胡/补杠选择）：真实对局为白色发光「自摸 ×倍率」
      if (huChoiceActive && hp.canHu) {
        let sub: string | undefined
        try {
          const huRes = checkPlayerHu(game, playerIdx, false)
          if (huRes.canHu && huRes.maxMulti) sub = `${formatMultiShort(huRes.maxMulti)}倍`
        } catch { /* 忽略倍率推算异常，仅展示按钮 */ }
        buttons.push({ label: '自摸', sub, tone: 'white', cmd: '双龙胡牌选择 胡' })
      } else {
        buttons.push({ label: '胡', tone: 'orange', cmd: '双龙胡' })
      }
      continue
    }
    if (op === '过') { buttons.push({ label: '过', tone: 'blue', cmd: '双龙过' }); continue }
    if (op === '补杠') { buttons.push({ label: '补杠', tone: 'orange', cmd: huChoiceActive ? '双龙胡牌选择 补杠' : '双龙补杠' }); continue }
    if (op === '暗杠') { buttons.push({ label: '暗杠', tone: 'orange', cmd: '双龙暗杠' }); continue }
    if (op === '明杠') { buttons.push({ label: '杠', sub: '明杠', tone: 'orange', cmd: '双龙明杠' }); continue }
    if (op === '碰') { buttons.push({ label: '碰', tone: 'orange', cmd: '双龙碰' }); continue }
    if (op === '吃') { buttons.push({ label: '吃', tone: 'purple', cmd: '双龙吃' }); continue }
    if (op === '打出') { buttons.push({ label: '打出', tone: 'blue', cmd: huChoiceActive ? '双龙胡牌选择 打出' : '双龙出牌' }); continue }
  }
  let multiTag: string | undefined
  if (ops.includes('补杠')) {
    const handCount = selfP.hand.filter(c => canAddGangCard(selfP, c)).length
    const poolCount = canAddGangCard(selfP, selfP.pool) ? 1 : 0
    if (handCount + poolCount > 1) multiTag = '多选'
  }
  return { buttons, multiTag }
}

/** 该座位是否存在待处理的胡牌自动回合选择（机会/改色/胡或补杠），此时不叠加普通功能按钮 */
function hp0(room: Room, playerIdx: number): boolean {
  const hp = room.huPlayerPendingChoice
  return !!(hp && hp.playerUid === room.players[playerIdx])
}

/** 组装牌桌图片所需的结构化数据 */
function buildTableViewModel(room: Room, playerIdx: number, config: Config, opts: TableRenderOpts = {}): TableViewModel {
  const game = room.game!
  const players = game.players
  const selfPlayer = players[playerIdx]
  const modeConfig = room.mode === 'withColor' ? config.withColor : config.withoutColor

  const relativeLabel = (idx: number): string => {
    if (idx === playerIdx) return '本家'
    if (idx === (playerIdx + 3) % PLAYER_COUNT) return '上家'
    if (idx === (playerIdx + 2) % PLAYER_COUNT) return '对家'
    return '下家'
  }

  const selfInfo = getTingPaiInfo(game, playerIdx)
  const seats: TableSeatView[] = players.map((p, idx) => {
    const uid = room.players[idx]
    return {
      label: relativeLabel(idx),
      playerText: isAiUid(uid) ? '电脑' : `玩家${idx}`,
      seatIndex: idx,
      isSelf: idx === playerIdx,
      isHu: p.isHu,
      isTurn: game.currentPlayerIndex === idx,
      handCount: p.hand.length,
      groups: p.groups.map(buildTableGroupView),
      coins: formatCoins((room.scores && room.scores[idx]) || 0),
      huCount: p.huCount || 0,
      ting: idx === playerIdx ? buildTingView(game, idx, selfInfo) : buildTingView(game, idx),
    }
  })

  const info = selfInfo
  const ting = seats[playerIdx].ting!

  // 叠花：四种花色计数（♠0 ♦1 ♥2 ♣3）
  const fl: any = selfPlayer.flowerLevel || { 0: 0, 1: 0, 2: 0, 3: 0 }
  const flowerSuits = [
    { symbol: '♠', red: false, count: Number(fl[0] || 0) },
    { symbol: '♦', red: true, count: Number(fl[1] || 0) },
    { symbol: '♥', red: true, count: Number(fl[2] || 0) },
    { symbol: '♣', red: false, count: Number(fl[3] || 0) },
  ]
  const selfFlowers = {
    total: flowerSuits.reduce((sum, x) => sum + x.count, 0),
    suits: flowerSuits,
  }

  // 场上最近一张牌：优先待响应牌（胡/碰/杠/吃判定的牌），否则最后出牌
  const pendingCard = game.huPendingCard || game.lastDiscardedCard
  const lastDiscard = pendingCard
    ? {
        card: cardToTableView(pendingCard),
        label: game.huPendingCard ? '待响应的牌' : '最后出牌',
      }
    : null

  // 中央出牌区：最近打出的牌（真实对局按时间横排展示）
  const discardTiles: TableCardView[] = (game.discardHistory || []).slice(-7).map(cardToTableView)

  // 本家手牌/摸牌区可补杠标记（牌顶橙色小圆「补杠」）
  const selfGangMarks = selfPlayer.hand.map(c => canAddGangCard(selfPlayer, c))
  const poolGangMark = canAddGangCard(selfPlayer, selfPlayer.pool)

  let opsTitle = ''
  let ops: string[] = []
  let opsNote: string | undefined
  if (opts.showOps !== false) {
    const parsed = parseOpsText(getPlayerOperations(room, playerIdx))
    opsTitle = parsed.title
    ops = parsed.ops
    opsNote = parsed.note
  }
  const { buttons: baseButtons, multiTag } = buildTableActionButtons(room, playerIdx, game, ops)
  // 功能牌按钮（真实对局持有癞子/改色牌时直接显示的功能按钮）：复制/换一张/改花色
  let actionButtons = baseButtons
  const selfTurnReady = opts.showOps !== false
    && game.currentPlayerIndex === playerIdx
    && game.waitingOperateUids === null
    && !selfPlayer.isHu
    && !room.pendingHuConfirmUid
    && !hp0(room, playerIdx)
  if (selfTurnReady) {
    const extra: TableActionView[] = []
    const laiCard = [...selfPlayer.hand, selfPlayer.pool].find(c => c && c.func === 'lai')
    const changeCard = [...selfPlayer.hand, selfPlayer.pool].find(c => c && c.func === 'changeColor')
    const cmdOf = (card: any) => card && card.uid !== undefined ? `双龙出牌 ${card.uid}` : undefined
    if (laiCard) {
      if (!game.firstHuOccurred && selfPlayer.hand.some(c => isNormalGameCard(c))) {
        extra.push({ label: '复制', tone: 'orange', cmd: cmdOf(laiCard) })
      }
      extra.push({ label: '换', sub: '换一张', tone: 'blue', cmd: cmdOf(laiCard) })
    }
    if (changeCard) extra.push({ label: '改', sub: '改花色', tone: 'purple', cmd: cmdOf(changeCard) })
    if (extra.length) actionButtons = [...extra, ...baseButtons]
  }

  // 机会牌选牌页（功能牌交互：请选择你想要的牌）
  let chance: TableChanceView | undefined = opts.chanceView
  const hp = room.huPlayerPendingChoice
  if (!chance && hp && hp.type === 'chance' && hp.playerUid === room.players[playerIdx] && hp.candidates && hp.candidates.length) {
    chance = {
      title: '请选择你想要的牌',
      tip: `本局第 ${selfPlayer.chanceUsedCount || 1} 次使用随机选牌，可翻 ${hp.candidates.length} 张`,
      candidates: hp.candidates.map(cd => ({
        card: cardToTableView(cd.card),
        canGang: !!cd.canGang,
        gangLabel: '补杠',
        canHu: !!cd.canHu,
        huMulti: cd.huResult?.maxMulti,
      })),
      pendingText: '使用机会牌选牌中…',
      cmdPrefix: '双龙胡牌选择 ',
    }
  }

  // 多个候选可选的吃/碰/明杠/暗杠/补杠选项
  let opChoices: TableChoicePanelView | undefined
  if (opts.showOps !== false) {
    const selfUid = room.players[playerIdx]
    const items: TableChoiceItemView[] = []
    const pushCandidates = (label: string, cmd: string, subs: string[], minCount = 2) => {
      if (subs.length < minCount) return
      subs.forEach((sub, i) => items.push({ label: `${label} ${i + 1}`, sub, cmd: `${cmd} ${i + 1}` }))
    }
    const isResponding = !!room.pendingCandidateUids && room.pendingCandidateUids.includes(selfUid)
    const respCard = game.huPendingCard || game.lastDiscardedCard
    if (isResponding && respCard && !selfPlayer.isHu) {
      const withOut = (cards: GameCard[], typeLabel: string) => `${cards.map(formatCardShort).join(' ')} + ${formatCardShort(respCard)}（${typeLabel}）`
      if (ops.includes('碰')) pushCandidates('碰牌', '双龙碰', buildPengCandidates(selfPlayer.hand, respCard).map(c => withOut(c.cards, c.typeLabel)))
      if (ops.includes('吃')) pushCandidates('吃牌', '双龙吃', buildChiCandidates(selfPlayer.hand, respCard).map(c => withOut(c.cards, c.typeLabel)))
      if (ops.includes('明杠')) pushCandidates('明杠', '双龙明杠', buildMingGangCandidates(selfPlayer.hand, respCard).map(c => withOut(c.cards, c.typeLabel)))
    } else if (selfTurnReady) {
      if (ops.includes('暗杠')) pushCandidates('暗杠', '双龙暗杠', buildAnGangCandidates(selfPlayer).map(c => `${c.cards.map(formatCardShort).join(' ')}（${c.typeLabel}）`))
      if (ops.includes('补杠')) pushCandidates('补杠', '双龙补杠', buildAddGangCandidates(selfPlayer).map(c => `牌组#${c.groupId}（${c.currentLabel}）+ ${c.fromPool ? '摸牌区' : '手牌'} ${formatCardShort(c.card)} → ${c.resultLabel}`), 1)
    } else {
      const hpChoice = room.huPlayerPendingChoice
      if (hpChoice && hpChoice.type === 'huGang' && hpChoice.canGang && hpChoice.playerUid === selfUid && hpChoice.pendingCard) {
        const pc = hpChoice.pendingCard
        // 已胡自动回合：只要可补杠就列出牌组候选（仅一个牌组也由玩家点选，不自动执行）
        const groups = buildHuGangGroups(selfPlayer, pc)
        groups.forEach((g, i) => items.push({
          label: `补杠 ${i + 1}`,
          sub: `牌组#${g.groupId}（${GROUP_TYPE_MAP[g.type] || g.type}x${g.cards.length}）+ ${formatCardShort(pc)}`,
          cmd: `双龙补杠 ${i + 1}`,
        }))
      }
    }
    if (items.length) opChoices = { title: '请选择操作（点击下方选项）', items }
  }

  return {
    roomId: room.roomId,
    modeLabel: room.mode === 'withColor' ? '改色模式' : '无改色模式',
    baseScore: modeConfig.baseScore,
    capText: formatCap(modeConfig.maxMultiCap),
    poolLeft: game.pool.length,
    poolTotal: TOTAL_POOL_SIZE,
    statusNote: opts.statusNote,
    up: seats[(playerIdx + 3) % PLAYER_COUNT],
    across: seats[(playerIdx + 2) % PLAYER_COUNT],
    down: seats[(playerIdx + 1) % PLAYER_COUNT],
    self: seats[playerIdx],
    selfHand: selfPlayer.hand.map(cardToTableView),
    poolCard: selfPlayer.pool ? cardToTableView(selfPlayer.pool) : null,
    selfFlowers,
    lastDiscard,
    ting,
    opsTitle,
    ops,
    opsNote,
    prompt: opts.prompt,
    discardTiles,
    selfGangMarks,
    poolGangMark,
    actionButtons,
    multiTag,
    chance,
    opChoices,
  }
}

function getPuppeteerService(ctx: Context): { render: (html: string, callback?: any) => Promise<string> } | null {
  try {
    const svc = typeof (ctx as any).get === 'function' ? (ctx as any).get('puppeteer') : undefined
    if (svc && typeof svc.render === 'function') return svc
  } catch { /* ignore */ }
  try {
    const svc = (ctx as any).puppeteer
    if (svc && typeof svc.render === 'function') return svc
  } catch { /* ignore */ }
  return null
}

/**
 * 图片模式入口：开关开启且 puppeteer 可用时返回 `<img src="data:image/png;base64,..."/>` 字符串；
 * 否则返回 null，由调用方回退为原文字视图（任何渲染异常都不会影响对局流程）。
 */
async function renderTableViewImage(ctx: Context, config: Config, room: Room, playerIdx: number, opts: TableRenderOpts = {}): Promise<string | null> {
  if (!config || !config.imageView || !room.game || room.ending) return null
  const model = buildTableViewModel(room, playerIdx, config, opts)
  const html = buildTableViewHTML(model)
  // 同一时刻上报牌桌视图模型，互不依赖 puppeteer 渲染结果
  if (stageSink) {
    try {
      const uid = room.players[playerIdx]
      if (uid) emitStage({ type: 'board', qq: uid, model })
    } catch { /* 上报异常不影响对局与图片模式 */ }
  }
  const puppeteer = getPuppeteerService(ctx)
  if (!puppeteer) {
    ctx.logger('shuanglong').warn('已开启牌局图片模式，但未检测到 puppeteer 服务，自动回退文字视图')
    return null
  }
  const start = Date.now()
  try {
    const img = await puppeteer.render(html, async (page: any, next: any) => {
      try {
        await page.setViewport({ width: 1260, height: 1500, deviceScaleFactor: 1 })
      } catch { /* ignore */ }
      const handle = (await page.$('.app')) || (await page.$('body'))
      return next(handle || undefined)
    })
    if (typeof img === 'string' && img.includes('<img')) {
      lastBoardRenderAt = Date.now()
      ctx.logger('shuanglong').debug(`牌局图片渲染完成（${Date.now() - start}ms）`)
      return img
    }
    ctx.logger('shuanglong').warn('牌局图片渲染返回异常，回退文字视图')
    return null
  } catch (e) {
    ctx.logger('shuanglong').warn(`牌局图片渲染失败，回退文字视图: ${e instanceof Error ? e.message : e}`)
    return null
  }
}

/** 当前听牌的具体番型明细数据（对应游戏内点击「番型数」弹出的「胡 X张 总计 Y倍」面板） */
function buildFanDetailView(room: Room, playerIdx: number): FanDetailViewModel {
  const game = room.game!
  const p = game.players[playerIdx]
  const info = getTingPaiInfo(game, playerIdx)
  const cells = info.ting
    ? (info.allWinCards || info.winCards).map(w => ({
        card: cardToTableView(w.card),
        remaining: w.remaining,
        multi: w.maxMulti,
      }))
    : []
  return {
    roomId: room.roomId,
    modeLabel: room.mode === 'withColor' ? '改色模式' : '无改色模式',
    fanCount: info.fanCount,
    bestMulti: info.bestMulti || undefined,
    winTotal: info.ting ? info.remainingCount : undefined,
    totalMulti: info.ting ? info.totalMulti : undefined,
    cells,
    items: info.ting ? (info.fanItems || []) : [],
    note: info.ting ? undefined : (p.isHu ? '已胡牌 · 自动摸打中，暂无听牌番型' : '当前未听牌，暂无具体番型'),
  }
}

/** 表格牌面文字（番型明细文字兜底用） */
function tableViewCardText(c: TableCardView): string {
  if (c.kind === 'lai') return '癞'
  if (c.kind === 'changeColor') return '改'
  if (c.kind === 'chance') return '?'
  return `${c.suit || ''}${c.rank || ''}`
}

/** 具体番型明细文字兜底（图片模式关闭或渲染失败时） */
function buildFanDetailText(view: FanDetailViewModel): string {
  const cells = view.cells || []
  if (cells.length) {
    const head = `胡 ${view.winTotal ?? 0}张 总计 ${formatMultiShort(view.totalMulti ?? 0)}倍（番型数：${view.fanCount}${view.bestMulti ? `，最高 ×${view.bestMulti}` : ''}）`
    const parts = cells.map(c => `${tableViewCardText(c.card)}×${c.remaining}（${formatMultiShort(c.multi)}倍）`)
    const rows: string[] = []
    for (let i = 0; i < parts.length; i += 4) rows.push(parts.slice(i, i + 4).join('  '))
    return `${head}\n${rows.join('\n')}`
  }
  if (!(view.items || []).length) return view.note || '当前未听牌，暂无具体番型'
  const head = `番型数：${view.fanCount}${view.bestMulti ? `（最高倍率 ×${view.bestMulti}）` : ''}`
  const rows: string[] = []
  const items = view.items || []
  for (let i = 0; i < items.length; i += 4) {
    rows.push(items.slice(i, i + 4).map(it => `${it.name}×${it.rate}`).join('  '))
  }
  return `${head}\n${rows.join('\n')}`
}

/** 具体番型独立图片：游戏内番型明细面板风格 */
async function renderFanDetailImage(ctx: Context, config: Config, room: Room, playerIdx: number): Promise<string | null> {
  if (!config || !config.imageView || !room.game) return null
  const view = buildFanDetailView(room, playerIdx)
  if (!(view.cells && view.cells.length) && !(view.items && view.items.length)) return null
  const puppeteer = getPuppeteerService(ctx)
  if (!puppeteer) return null
  try {
    const html = buildFanDetailHTML(view)
    const img = await puppeteer.render(html, async (page: any, next: any) => {
      try {
        await page.setViewport({ width: 960, height: 1400, deviceScaleFactor: 1 })
      } catch { /* ignore */ }
      const handle = (await page.$('.app')) || (await page.$('body'))
      return next(handle || undefined)
    })
    if (typeof img === 'string' && img.includes('<img')) return img
    return null
  } catch (e) {
    ctx.logger('shuanglong').warn(`番型明细图片渲染失败，回退文字: ${e instanceof Error ? e.message : e}`)
    return null
  }
}

/** 牌型推荐视图（「双龙推荐」指令独立图片）：推演大番 + 模拟牌组实际牌面（含花色/癞子） */
function buildRecommendView(room: Room, playerIdx: number): RecommendViewModel {
  const game = room.game!
  const player = game.players[playerIdx]
  const hints = deduceUltimateBigFan(player) || []
  const rankText = (r: number): string => RANK_MAP[r] || String(r)
  const suitText = (s: number | undefined): string => (s === undefined ? '' : (SUIT_MAP[s] || ''))
  const cardView = (c: Card): TableCardView => {
    if (c.func === 'lai') return { kind: 'lai' }
    if (c.func === 'changeColor') return { kind: 'changeColor' }
    if (c.func === 'chance') return { kind: 'chance' }
    return { kind: 'normal', rank: rankText(c.rank), suit: suitText(c.suit), red: c.suit === 1 || c.suit === 2 }
  }
  const parseDesc = (desc: string): TableCardView[] => desc.split('|').map(part => {
    const t = part.trim()
    if (t === '癞子' || t === 'lai') return { kind: 'lai' } as TableCardView
    const n = Number(t)
    if (Number.isFinite(n) && n > 0) return { kind: 'normal', rank: rankText(n), suit: '' } as TableCardView
    return { kind: 'normal', rank: t, suit: '' } as TableCardView
  })
  const items: RecommendItemView[] = hints.map(item => {
    const groups: TableCardView[][] = item.simGroupsCards && item.simGroupsCards.length
      ? item.simGroupsCards.map(g => g.map(c => cardView(c)))
      : (item.simGroupsDesc || []).map(parseDesc)
    return {
      name: item.name,
      rate: item.rate,
      requireLai: item.requireLai,
      groups,
      needCards: item.needCards || [],
      needDraw: (item.needDrawRanks || []).map(r => rankText(r)),
      remark: item.remark,
    }
  })
  return {
    roomId: room.roomId,
    modeLabel: room.mode === 'withColor' ? '改色模式' : '无改色模式',
    items,
    note: items.length ? undefined : '无可达成的大番',
  }
}

/** 「牌型推荐」独立图片：牌型推荐面板（双龙推荐指令，图片模式开启时发送） */
async function renderRecommendImage(ctx: Context, config: Config, room: Room, playerIdx: number): Promise<string | null> {
  if (!config || !config.imageView || !room.game) return null
  const puppeteer = getPuppeteerService(ctx)
  if (!puppeteer) return null
  try {
    const view = buildRecommendView(room, playerIdx)
    if (!view.items.length) return null
    const html = buildRecommendHTML(view)
    const img = await puppeteer.render(html, async (page: any, next: any) => {
      try {
        await page.setViewport({ width: 940, height: 1600, deviceScaleFactor: 1 })
      } catch { /* ignore */ }
      const handle = (await page.$('.app')) || (await page.$('body'))
      return next(handle || undefined)
    })
    if (typeof img === 'string' && img.includes('<img')) return img
    return null
  } catch (e) {
    ctx.logger('shuanglong').warn(`牌型推荐图片渲染失败，回退文字: ${e instanceof Error ? e.message : e}`)
    return null
  }
}

/** 终局排行结算数据（单局游戏结束后单独图片）：以胡牌者为本家视角，无胡牌时取最高分者 */
function buildGameEndView(room: Room): GameEndViewModel | null {
  const game = room.game
  if (!game) return null
  const players = game.players
  const n = players.length || 4
  const lastHu = room.lastHuInfo
  let selfIdx = lastHu ? lastHu.playerIdx : 0
  if (!lastHu) {
    let best = -Infinity
    for (let i = 0; i < n; i++) {
      const sc = room.scores[i] || 0
      if (sc > best) { best = sc; selfIdx = i }
    }
  }
  if (selfIdx < 0 || selfIdx >= n) selfIdx = 0
  const relLabel = (idx: number): string => {
    if (idx === selfIdx) return '本家'
    if (idx === (selfIdx + (n - 1)) % n) return '上家'
    if (idx === (selfIdx + 2) % n) return '对家'
    return '下家'
  }
  const seatOrder = [(selfIdx + (n - 1)) % n, selfIdx, (selfIdx + 1) % n, (selfIdx + 2) % n]
  const seats: GameEndSeatView[] = seatOrder.map(idx => {
    const uid = room.players[idx]
    const delta = room.scores[idx] || 0
    const sign: GameEndSeatView['sign'] = delta > 0 ? 'plus' : (delta < 0 ? 'minus' : 'zero')
    const deltaText = delta > 0 ? `+${formatCoins(delta)}` : formatCoins(delta)
    const name = isAiUid(uid) ? '电脑' : (uid || `玩家${idx}`)
    return {
      label: relLabel(idx),
      name,
      deltaText,
      sign,
      seatIndex: idx,
      isSelf: idx === selfIdx,
    }
  })
  const selfPlayer = players[selfIdx]
  const groups = (selfPlayer?.groups || []).map(buildTableGroupView)
  const winCards = lastHu && lastHu.winCard ? [cardToTableView(lastHu.winCard)] : []
  const modeNote = room.isSingleMode
    ? (room.aiLevel === 'advanced' ? '高级模式 · 仅本局计分，不计入排行榜' : '单人模式 · 仅本局计分，不计入排行榜')
    : undefined
  return {
    roomId: room.roomId,
    modeLabel: room.mode === 'withColor' ? '改色模式' : '无改色模式',
    seats,
    winCards,
    groups,
    multiText: lastHu && lastHu.multi ? `${formatMultiShort(lastHu.multi)}倍` : undefined,
    fanTags: lastHu ? lastHu.names : [],
    note: lastHu ? undefined : '牌库已空 · 本局无胡牌，不产生分数',
    modeNote,
  }
}

/** 「终局排行结算」独立图片：单局结束后发送（四家分数变化 + 胡牌牌面/牌组 + 总倍率 + 牌型标签） */
async function renderGameEndImage(ctx: Context, room: Room): Promise<string | null> {
  const config = activeConfig
  if (!config || !config.imageView || !room.game) return null
  const puppeteer = getPuppeteerService(ctx)
  if (!puppeteer) return null
  try {
    const view = buildGameEndView(room)
    if (!view) return null
    const html = buildGameEndHTML(view)
    const img = await puppeteer.render(html, async (page: any, next: any) => {
      try {
        await page.setViewport({ width: 1232, height: 1200, deviceScaleFactor: 1 })
      } catch { /* ignore */ }
      const handle = (await page.$('.app')) || (await page.$('body'))
      return next(handle || undefined)
    })
    if (typeof img === 'string' && img.includes('<img')) return img
    return null
  } catch (e) {
    ctx.logger('shuanglong').warn(`终局结算图片渲染失败，回退文字: ${e instanceof Error ? e.message : e}`)
    return null
  }
}

/** 大番特效卡（静态图片，1200×534）：胡出大番时单独发送；同时命中多个时自动分屏（最多 5 屏）；失败静默跳过 */
async function renderBigFanEffectImage(ctx: Context, fans: BigFanEffectItem[], caster?: string): Promise<string | null> {
  const config = activeConfig
  if (!config || !config.imageView) return null
  if (!fans || !fans.length) return null
  const puppeteer = getPuppeteerService(ctx)
  if (!puppeteer) return null
  try {
    const html = buildBigFanEffectHTML({ fans, caster })
    const img = await puppeteer.render(html, async (page: any, next: any) => {
      try {
        await page.setViewport({ width: 1232, height: 700, deviceScaleFactor: 1 })
      } catch { /* ignore */ }
      const handle = (await page.$('.app')) || (await page.$('body'))
      return next(handle || undefined)
    })
    if (typeof img === 'string' && img.includes('<img')) return img
    return null
  } catch (e) {
    ctx.logger('shuanglong').warn(`大番特效卡渲染失败，跳过: ${e instanceof Error ? e.message : e}`)
    return null
  }
}

// ===================== 6. 插件主入口 =====================

export const name = 'shuanglong'
export const using = ['database'] as const

/** 当前生效配置（endGame 等模块级函数渲染终局结算图片时需要判断 imageView 开关） */
let activeConfig: Config | null = null
/** 最近一次牌桌图片渲染时间（供外部接口区分牌桌推送与其他独立图片） */
let lastBoardRenderAt = 0
/** 对外接口回调：只上报状态与视图数据，渲染与交互状态由调用方维护 */
let stageSink: ((event: TableStageEvent) => void) | null = null
/** AI 回合之间的间隔（毫秒）：避免 AI 连续瞬间摸打，让出牌节奏可读 */
const AI_TURN_DELAY_MS = 1000
/** 已胡玩家自动摸打间隔（毫秒）：与 AI 回合一致，留出 1 秒节奏 */
const HU_AUTO_DELAY_MS = 1000

/** 对外接口事件 */
export type TableStageEvent =
  /** 某玩家的牌桌视图数据需要刷新（附当前视角的完整视图模型） */
  | { type: 'board'; qq: string; model: TableViewModel }
  /** 分步选择的等待选项面板（null 表示清除） */
  | { type: 'prompt'; qq: string; roomId: number; panel: TableChoicePanelView | null }
  /** 机会牌选牌页（null 表示清除） */
  | { type: 'chance'; qq: string; roomId: number; view: TableChanceView | null }
  /** 大番静态特效（html 为特效页） */
  | { type: 'bigFan'; roomId: number; players: string[]; html: string }
  /** 终局结算画面（html 为结算页） */
  | { type: 'gameEnd'; roomId: number; players: string[]; html: string }
  /** 房间成员/状态发生变化 */
  | { type: 'room' }

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function emitStage(event: TableStageEvent): void {
  try { stageSink?.(event) } catch { /* 上报异常不影响对局流程 */ }
}

/** 立即向某玩家上报当前视角的牌桌视图模型 */
function pushBoardModel(qq: string): void {
  if (!stageSink || !activeConfig) return
  try {
    const room = userToRoom.get(qq)
    if (!room || !room.game || room.ending) return
    const playerIdx = getPlayerIdx(room, qq)
    if (playerIdx === -1) return
    const model = buildTableViewModel(room, playerIdx, activeConfig, { showOps: true })
    emitStage({ type: 'board', qq, model })
  } catch { /* 上报异常不影响对局流程 */ }
}

/** 设置或清除某玩家的分步选择面板，并立即刷新该玩家牌桌；null / 空选项表示清除 */
function emitPrompt(qq: string, panel: TableChoicePanelView | null): void {
  const room = userToRoom.get(qq)
  emitStage({ type: 'prompt', qq, roomId: room?.roomId ?? -1, panel: panel && panel.items.length ? panel : null })
  pushBoardModel(qq)
}

/** 设置或清除某玩家的机会牌选牌页，并立即刷新该玩家牌桌 */
function emitChance(qq: string, view: TableChanceView | null): void {
  const room = userToRoom.get(qq)
  emitStage({ type: 'chance', qq, roomId: room?.roomId ?? -1, view })
  pushBoardModel(qq)
}

/**
 * 分步选择：上报选项面板后等待玩家输入。
 * 选项文本与手动输入完全等价，仍由 session.prompt 消费。
 */
async function promptChoice(session: Session, qq: string, panel: TableChoicePanelView | null): Promise<string | null> {
  if (panel) emitPrompt(qq, panel)
  try {
    const input = await session.prompt(60000)
    const text = String(input ?? '').trim()
    return text || null
  } finally {
    if (panel) emitPrompt(qq, null)
  }
}

/** 构造分步面板项：统一带「取消并放回」兜底选项 */
function choiceItems(labels: Array<{ label: string; sub?: string; cmd: string }>, cancelCmd = '0'): TableChoiceItemView[] {
  const items = labels.map(it => ({ label: it.label, sub: it.sub, cmd: it.cmd }))
  items.push({ label: '取消并放回', sub: '放弃本次操作，功能牌退回', cmd: cancelCmd })
  return items
}

/** 房间公共状态快照 */
export interface RoomSnapshotPlayer { qq: string; isOwner: boolean }
export interface RoomSnapshot {
  guildId: string
  roomId: number
  owner: string
  mode: 'withColor' | 'noColor'
  status: 'waiting' | 'playing'
  players: RoomSnapshotPlayer[]
  humanCount: number
  capacity: number
  isSingleMode: boolean
  aiLevel: 'easy' | 'advanced'
}

function buildRoomSnapshot(room: Room): RoomSnapshot {
  const humans = room.players.filter(uid => !isAiUid(uid))
  return {
    guildId: room.guildId,
    roomId: room.roomId,
    owner: room.owner,
    mode: room.mode,
    status: room.status,
    players: humans.map(qq => ({ qq, isOwner: qq === room.owner })),
    humanCount: humans.length,
    capacity: 4,
    isSingleMode: room.isSingleMode,
    aiLevel: room.aiLevel,
  }
}

function notifyRoomChanged(): void {
  emitStage({ type: 'room' })
}

export function apply(ctx: Context, config: Config) {
  activeConfig = config
  const logger = ctx.logger('shuanglong')

  // 接口服务：注册事件回调、读取房间快照与玩家视角的牌桌视图模型。
  // 不保存任何交互状态，也不直接生成交互 HTML。
  const disposeTableView = ctx.root.set('shuanglong.tableView', {
    get lastBoardRenderAt() { return lastBoardRenderAt },
    registerSink(cb: ((event: TableStageEvent) => void) | null): void {
      stageSink = cb
    },
    getRoomSnapshot(guildId: string): RoomSnapshot | null {
      const room = guildToRoom.get(guildId)
      return room ? buildRoomSnapshot(room) : null
    },
    getGuildIdOfUser(qq: string): string | null {
      const room = userToRoom.get(qq)
      return room ? room.guildId : null
    },
    getTableViewModel(qq: string): TableViewModel | null {
      const room = userToRoom.get(qq)
      if (!room || !room.game || room.ending) return null
      const playerIdx = getPlayerIdx(room, qq)
      if (playerIdx === -1) return null
      return buildTableViewModel(room, playerIdx, config, { showOps: true })
    },
  })
  ctx.on('dispose', () => {
    disposeTableView()
    ctx.root.set('shuanglong.tableView', undefined)
    stageSink = null
  })

  // 记录最近会话（被动回复窗口），用于 QQ 适配器下的可靠私聊/群聊推送
  ctx.middleware((session, next) => {
    rememberSession(session)
    return next()
  }, true)

  // ---------- 数据表注册 ----------
  ctx.model.extend('player_stats', {
    qq: { type: 'string', length: 20 },
    nickname: { type: 'string', nullable: true, length: 50 },
    score: { type: 'integer', initial: 0 },
  }, {
    primary: 'qq',   // qq 为主键
    unique: ['qq'],  // qq 值唯一
  })
  // 双龙账号表：记录真实 QQ 号、平台 openid（QQ 官方适配器等非数字 ID 平台）与昵称
  // 同一 QQ 号可对应多条 openid 记录（换 Bot / 多平台），主键为 (qq, openid)
  ctx.model.extend('shuanglong_user', {
    qq: { type: 'string', length: 20 },
    openid: { type: 'string', length: 100 },
    platform: { type: 'string', length: 20 },
    nickname: { type: 'string', nullable: true, length: 50 },
  }, {
    primary: ['qq', 'openid'],
  })

  // ===================== 群聊指令 =====================

  ctx.command('双龙开房 [模式:string]', '创建本群房间，默认改色房；传 无改色 / false / 0 创建无改色房')
    .action(async ({ session }, mode) => {
      if (!session) return '无法获取会话信息'
      const guildId = session.guildId
      if (!guildId) return '请在群聊中使用此指令'
      const userId = session.userId
      if (!userId) return '无法获取用户信息'
      if (guildToRoom.has(guildId)) return '本群已有房间，请先解散或退出'
      if (isUserInRoom(userId)) return '您已在其他房间中，不能重复创建'

      // 兼容旧的布尔写法（true/1/改色 为改色房；false/0/无改色 为无改色房），缺省仍为改色房
      const rawMode = String(mode ?? '').trim().toLowerCase()
      const noColor = rawMode === 'false' || rawMode === '0' || rawMode === '无改色' || rawMode === 'no' || rawMode === 'nocolor' || rawMode === 'no-color'
      const withColor = !noColor
      const room = createRoomRecord(guildId, session.platform, userId, withColor ? 'withColor' : 'noColor')
      notifyRoomChanged()

      return `房间已创建，房间号 ${room.roomId}，模式 ${withColor ? '改色' : '无改色'}，房主 ${userId}\n当前人数 1/4，等待其他玩家加入。`
    })

  ctx.command('双龙加入 <房间号:number>', '加入指定房间')
    .action(async ({ session }, roomId) => {
      if (!session) return '无法获取会话信息'
      const room = rooms.get(roomId)
      if (!room) return '房间不存在'
      if (room.status === 'playing') return '对局进行中，无法加入'
      if (room.players.length >= 4) return '房间已满'
      const userId = session.userId
      if (!userId) return '无法获取用户信息'
      if (isUserInRoom(userId)) return '您已在其他房间中，不能重复加入'

      room.players.push(userId)
      userToRoom.set(userId, room)
      const msg = `玩家 ${userId} 加入房间 ${roomId}，当前人数 ${room.players.length}/4`
      if (room.players.length === 4) {
        await broadcastRoomMessage(room, ctx, msg + '，房间已满，可以开始对局！')
      } else {
        await broadcastRoomMessage(room, ctx, msg)
      }
      notifyRoomChanged()
      return
    })

  ctx.command('双龙房间', '查看本群房间信息')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息'
      const room = getRoomBySession(session)
      if (!room) return '本群没有房间'
      const realPlayers = room.players.filter(uid => !isAiUid(uid))
      return `房间号 ${room.roomId}，房主 ${room.owner}，模式 ${room.mode === 'withColor' ? '改色' : '无改色'}，状态 ${room.status === 'waiting' ? '等待中' : '对局中'}，人数 ${realPlayers.length}/4\n玩家列表：${realPlayers.join(' ')}`
    })

  ctx.command('双龙解散 <房间号:number>', '解散房间（仅房主）')
    .action(async ({ session }, roomId) => {
      if (!session) return '无法获取会话信息'
      const room = rooms.get(roomId)
      if (!room) return '房间不存在'
      const userId = session.userId
      if (!userId) return '无法获取用户信息'
      if (!isOwner(userId, room)) return '只有房主可以解散'
      if (room.status === 'playing') return '对局进行中，不能解散'

      for (const uid of room.players) userToRoom.delete(uid)
      guildToRoom.delete(room.guildId)
      rooms.delete(roomId)
      await broadcastRoomMessage(room, ctx, `房间 ${roomId} 已解散`)
      notifyRoomChanged()
      return
    })

  ctx.command('双龙退出 <房间号:number>', '退出房间')
    .action(async ({ session }, roomId) => {
      if (!session) return '无法获取会话信息'
      const room = rooms.get(roomId)
      if (!room) return '房间不存在'
      const userId = session.userId
      if (!userId) return '无法获取用户信息'
      if (!isUserInThisRoom(userId, room)) return '您不在此房间中'
      if (room.status === 'playing') return '对局进行中，不能退出'

      if (room.players.length === 1) {
        guildToRoom.delete(room.guildId)
        rooms.delete(roomId)
        userToRoom.delete(userId)
        await broadcastRoomMessage(room, ctx, `房间 ${roomId} 已解散（最后一人退出）`)
        notifyRoomChanged()
        return '您已退出，房间已解散'
      }
      const idx = room.players.indexOf(userId)
      room.players.splice(idx, 1)
      userToRoom.delete(userId)
      if (isOwner(userId, room)) {
        room.owner = room.players[0]
        await broadcastRoomMessage(room, ctx, `房主 ${userId} 退出，新房主为 ${room.owner}`)
      }
      await broadcastRoomMessage(room, ctx, `玩家 ${userId} 退出房间，当前人数 ${room.players.length}/4`)
      notifyRoomChanged()
      return
    })

  ctx.command('双龙开始 [模式:string] [颜色:string]', '开始对局：单人模式无需开房直接开始，可带 改色/无改色 指定颜色；多人需满4人（需先开房，颜色由房间决定）')
    .action(async ({ session }, mode, colorArg) => {
      if (!session) return '无法获取会话信息'
      const userId = session.userId
      if (!userId) return '无法获取用户信息'
      const guildId = session.guildId || ''

      const isSingleMode = (mode === '单人' || mode === 'single' || mode === '单人高级' || mode === 'single_advanced' || mode === 'single-advanced')
      const isAdvancedAI = (mode === '单人高级' || mode === 'single_advanced' || mode === 'single-advanced')

      // 可选颜色参数（仅单人/单人高级模式）：指定自动建房/复用房的对局颜色，如"双龙开始 单人 改色"
      let reqColor: 'withColor' | 'noColor' | null = null
      if (colorArg !== undefined && colorArg !== null && String(colorArg).trim() !== '') {
        const t = String(colorArg).trim().toLowerCase()
        if (t === '改色' || t === 'color' || t === 'withcolor' || t === 'true' || t === '1') reqColor = 'withColor'
        else if (t === '无改色' || t === 'nocolor' || t === 'withoutcolor' || t === 'false' || t === '0') reqColor = 'noColor'
        else return '无法识别的改色参数，可用：改色 / 无改色（如：双龙开始 单人 改色）'
      }
      if (reqColor && !isSingleMode) return '改色参数仅用于单人/单人高级模式；多人对局的颜色由开房模式决定'

      // ---------- 定位房间 ----------
      // 单人模式：支持"不开房直接开始"——本群无房且自己未在其他房间时自动建房并开局；
      // 多人模式：仍必须先"双龙开房"凑满 4 人。
      let room: Room | null = null
      let autoCreated = false  // 单人模式自动建房（本局结束后房间保留，可再次开局）
      if (isSingleMode) {
        const myRoom = userToRoom.get(userId) || null
        const guildRoom = guildId ? (guildToRoom.get(guildId) || null) : null

        if (guildRoom) {
          // 本群已有房间：仅当自己是房主、房间空闲且仅剩自己时可复用（兼容旧的"先开房再开始"流程）
          if (guildRoom.status === 'playing') return '对局已在进行中'
          if (!isOwner(userId, guildRoom)) return '单人模式只能由房主开始'
          if (guildRoom.players.length !== 1) return '房间内已有其他玩家，无法以单人模式开始；请解散房间后重试'
          if (reqColor && guildRoom.mode !== reqColor)
            return `本群已有${guildRoom.mode === 'withColor' ? '改色' : '无改色'}房间，与指定${reqColor === 'withColor' ? '改色' : '无改色'}不符；请先解散该房间，或去掉颜色参数直接开始`
          room = guildRoom
        } else if (myRoom) {
          // 本群无房但自己已在其他房间：若是自己空闲的单人房则继续（如私聊开第二局），否则拒绝
          if (isOwner(userId, myRoom) && myRoom.status === 'waiting' && myRoom.players.length === 1) {
            if (reqColor && myRoom.mode !== reqColor)
              return `您已在另一${myRoom.mode === 'withColor' ? '改色' : '无改色'}房间中，与指定${reqColor === 'withColor' ? '改色' : '无改色'}不符；请先退出或解散该房间`
            room = myRoom
          } else {
            return '您已在其他房间中，请先退出或解散'
          }
        } else {
          // 完全无房：自动建房并直接开始（未指定颜色时默认无改色，便于快速开局）
          room = createRoomRecord(guildId, session.platform, userId, reqColor ?? 'noColor')
          autoCreated = true
        }
      } else {
        if (!guildId) return '请在群聊中使用此指令'
        const guildRoom = guildToRoom.get(guildId)
        if (!guildRoom) return '本群没有房间，请先使用"双龙开房"创建房间'
        if (guildRoom.status === 'playing') return '对局已在进行中'
        if (guildRoom.players.length !== 4) return `房间人数不足，当前 ${guildRoom.players.length}/4`
        if (!isUserInThisRoom(userId, guildRoom)) return '您不是此房间的成员'
        room = guildRoom
      }

      // 单人模式：补齐 4 个座位（索引 0 为真人，1~3 为 AI 占位，便于引擎与调度按座位索引对应）
      if (isSingleMode) {
        const humanUid = room.players[0] || userId
        room.players = [humanUid, `${AI_UID_PREFIX}1`, `${AI_UID_PREFIX}2`, `${AI_UID_PREFIX}3`]
      }

      // 创建游戏
      const modeConfig = room.mode === 'withColor' ? config.withColor : config.withoutColor
      // 起胡倍率与普通模式一致：单人高级模式也沿用房间模式的起胡门槛（不再因"AI 尽力胡"降到 1），
      // 与普通对局口径相同，仅计分/排行榜维度不同。
      const effectiveMinHuMulti = modeConfig.minHuMulti
      const fanConfig: FanConfig = { minHuMulti: effectiveMinHuMulti, enableChangeColor: room.mode === 'withColor' }
      const game = createShuangLongGame(fanConfig)
      room.game = game
      room.status = 'playing'
      room.ending = false
      room.scores = [0, 0, 0, 0]
      room.lastHuInfo = undefined
      room.isSingleMode = isSingleMode
      room.aiLevel = isAdvancedAI ? 'advanced' : 'easy'
      clearPendingState(room)
      notifyRoomChanged()

      const order = room.players.map((uid, idx) => `玩家${idx}(${uid})`)
      const colorTag = room.mode === 'withColor' ? '改色' : '无改色'
      const modeLabel = isAdvancedAI
        ? `（单人高级模式 · AI 尽力胡 · 本局计分不入排行榜 · ${colorTag}）`
        : (isSingleMode ? `（单人模式 · AI 代玩其余三家 · 本局计分不入排行榜 · ${colorTag}）` : '')
      await broadcastRoomMessage(room, ctx,
        `对局开始！${modeLabel}\n出牌顺序：${order.join(' -> ')}`
      )
      // 自动建房场景：在群里给一句回执（后续操作提示均走私聊）
      if (autoCreated && guildId) {
        await broadcastToGuild(guildId, room.platform, ctx, `单人${isAdvancedAI ? '高级' : ''}模式（${colorTag}）对局已开始（无需开房）！请在私聊中查看手牌并操作。`)
      }
      await executeCurrentTurn(room, ctx)
      return
    })

  ctx.command('双龙重置', '强制清空所有房间数据（仅管理员）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息'
      if (!session.userId) return '无法获取用户信息'
      if (!isAdmin(session.userId, config)) return '权限不足'
      for (const room of rooms.values()) {
        room.ending = true   // 让仍在执行的旧回合链尽快退出
        for (const uid of room.players) userToRoom.delete(uid)
        guildToRoom.delete(room.guildId)
      }
      rooms.clear()
      notifyRoomChanged()
      return '所有数据已清空'
    })

  ctx.command('双龙番型', '查看所有番型信息')
    .action(() => getAllFanListOutput())

  ctx.command('双龙番型明细', '查看当前听牌的具体番型明细（私聊；图片模式下渲染为番型面板图）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      if (!room.game) return '对局尚未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      const img = await renderFanDetailImage(ctx, config, room, playerIdx)
      if (img) return img
      return buildFanDetailText(buildFanDetailView(room, playerIdx))
    })

  ctx.command('双龙帮助', '查看帮助信息')
    .action(() => {
      return `双龙牌指令（带示例）

【群聊指令】
  双龙开房 [模式]      - 创建房间，模式 true=改色，false=无改色。例：双龙开房 true
  双龙加入 <房间号>    - 加入指定房间。例：双龙加入 1001
  双龙房间            - 查看本群房间信息
  双龙解散 <房间号>    - 解散房间（仅房主）。例：双龙解散 1001
  双龙退出 <房间号>    - 退出房间。例：双龙退出 1001
  双龙开始 [模式] [颜色] - 开始对局。单人模式无需开房：直接"双龙开始 单人"即自动建房开局（AI代玩其余三家，AI摸啥打啥不胡，本局照常计分但不入排行榜；默认无改色），可追加 改色/无改色 指定颜色，例："双龙开始 单人 改色"；
                         若为"单人高级"则AI尽力胡、本局照常计分但不入排行榜，起胡倍率与普通模式相同（须凑够番型门槛才会胡），例："双龙开始 单人高级 改色"。多人对局不加参数默认4人，需先开房凑满4人（颜色由房间决定，不支持颜色参数）。
  双龙重置            - 管理员清空所有数据
  双龙番型            - 查看所有番型列表
  双龙番型明细        - 查看当前听牌的具体番型明细（图片模式渲染为番型面板图）
  双龙帮助            - 本帮助

【私聊指令 - 游戏操作】（请在私聊中使用）
  双龙手牌            - 查看自己的手牌、摸牌区、已成型牌组
  双龙出牌 [牌uid]    - 出牌/使用功能牌（唯一功能牌入口）：无参数=打出摸牌区；指定功能牌uid=使用该功能牌（按提示操作）。例：双龙出牌 / 双龙出牌 123
  双龙吃 [手牌uids] [源uid] - 吃牌（响应时使用）。无参数自动执行唯一组合；多选时发送 双龙吃 <序号>；也可用 双龙吃 101,102 [103]
  双龙碰 [手牌uids] [源uid] - 碰牌（响应时使用）。无参数自动执行唯一组合；多选时发送 双龙碰 <序号>；也可用 双龙碰 201,202 [203]
  双龙明杠 [手牌uids] [源uid] - 明杠（响应时使用），3张手牌。无参数自动执行唯一组合；多选时发送 双龙明杠 <序号>；也可用 双龙明杠 301,302,303 [304]
  双龙暗杠 [手牌uids] - 暗杠（自己回合内），4张手牌。无参数自动执行唯一组合；多选时发送 双龙暗杠 <序号>；也可用 双龙暗杠 401,402,403,404
  双龙补杠 [组id或序号] [手牌uid] - 补杠（自己回合内）。无参数只列出候选、不自动执行，请点选候选项或发送 双龙补杠 <序号>；也可用 双龙补杠 1 501（组id 手牌uid），省略手牌uid则用摸牌区牌。已胡自动回合摸到可补杠的牌时发送 双龙补杠 列出可补杠牌组，再点选/发送 双龙补杠 <序号> 指定（等同 双龙胡牌选择 补杠）
  双龙胡             - 胡牌（响应别人打出或确认自摸）。例：双龙胡
  双龙过             - 放弃当前操作（响应或放弃胡牌）。例：双龙过
  双龙推荐            - 查看当前推演结果（推荐大番；图片模式发牌型推荐图）
  双龙认输            - 认输（需达到单场负分阈值）。例：双龙认输
  双龙操作            - 查看当前可执行操作列表（包括响应、自摸、正常回合的可用操作）
  双龙记牌            - 查看剩余可见牌分布（牌堆+其他玩家手牌/摸牌区）
  双龙胡牌选择 <选项> - 胡牌后自动回合中选择操作（胡/补杠/打出/改色/机会选择）。例：双龙胡牌选择 胡；已胡后改色：先发 双龙胡牌选择 改牌组 列出可改色的牌，再发 双龙胡牌选择 A 选牌，按提示回复序号/花色符号选新花色（可改牌组时须改牌组；不可用时自动换一张）

【通用指令】
  双龙注册 <昵称>     - 注册/修改账号昵称（记录 QQ 号、openid 与昵称）。例：双龙注册 张三
  双龙绑定QQ <QQ号>   - 绑定 QQ 号（QQ 官方适配器 openid 账号使用）。例：双龙绑定QQ 123456789
  双龙昵称 <昵称>     - 设置排行榜显示的昵称（同时写入账号表）。例：双龙昵称 张三
  双龙排行            - 查看所有玩家的累计分数排名

说明：
  · 功能牌（机会/癞子/改色）统一通过「双龙出牌」使用：摸牌区是功能牌时直接 双龙出牌，手牌功能牌用 双龙出牌 <功能牌uid>，之后按私聊提示选择操作。
  · 所有游戏操作指令（除开房、加入等群聊指令外）均需在私聊中发送。
  · <参数> 为必填，[参数] 为可选。
  · 牌的uid可通过 双龙手牌 查看，显示为 [数字] 形式。
  · 所有需要指定牌uid的操作，请先使用 双龙手牌 获取对应牌的uid。
  · 别人打出的牌uid会在群聊中显示，请从提示中获取（例如 "打出[123]"）。
  · 手牌uids 若有多个，用英文逗号分隔，不含空格。
  · 吃/碰/明杠/暗杠支持无参数自动选择：只有一种组合时直接执行；有多种时按提示发送「指令 序号」（如 双龙暗杠 1）选择。补杠不自动执行：无论几个候选，双龙补杠 都只列出候选，需点选候选项或发送 双龙补杠 <序号>。
  · 已胡后禁止暗杠、只允许补杠：自动摸打回合摸到可补杠的牌时发送 双龙补杠（或点选「补杠 N」）列出/选择牌组，发送 双龙补杠 <序号> 执行；也可用「双龙胡牌选择 补杠」列出可补杠牌组。
  · 也可继续用 手牌uids 写法直接指定；源uid可省略，默认取最近打出的牌。
  · 牌桌图片中每个牌组标题前的 #数字 即牌组id（如 #1 同花顺x6），手牌/摸牌区牌面左上角小字为牌uid。
  · 单人模式：无需开房，直接"双龙开始 单人"即可自动建房开局，默认无改色，可追加 改色/无改色 指定颜色（例："双龙开始 单人 改色"；也可沿用先开房再开始的旧流程）；其余三家由AI代玩（AI不胡、不补杠、响应默认过）。此模式本局照常计分，但不计入排行榜分数。
  · 单人高级模式：直接"双龙开始 单人高级"即可（默认无改色，可追加 改色/无改色，如"双龙开始 单人高级 改色"），AI 会尽力组牌胡牌（吃碰杠、机会牌选最优候选、向听最优弃牌）；本局照常计分、不入排行榜；起胡倍率与普通模式一致（改色房按改色门槛、无改色房按无改色门槛），仅全局首次胡牌须凑够番型倍率。
  · 起胡门槛：仅整局首次胡牌须达到场次起胡倍率；首次胡牌出现后，后续任何胡牌不再校验倍率门槛。
  · 改色牌：目标只能是普通牌（癞子等功能牌不可改色），且必须换成不同花色；未胡时目标牌组全为同花则自动按「换一张」兜底；已胡后只能改牌组（可改牌组时不允许换一张），改牌组不可用（无牌组/全为同花/牌组前4张无普通牌）时自动按「换一张」兜底（弃置改色牌并摸一张）。
  · 功能牌分步选择：机会牌、癞子、改色均按菜单一步步回复序号即可（每一步都可回复 0 或「取消」取消并放回当前功能牌）：机会牌回复候选序号；癞子回复 1/2/3 选操作，复制手牌/补杠再按列表回复序号；改色回复 1/2/3 选操作，改手牌/改牌组再按列表回复序号与花色序号（或花色符号 ♠/♦/♥/♣，★=提升牌组类型）。全程无需一次输入多个参数（旧的多参数写法仍兼容但不再需要）。已胡自动回合改色：先发「双龙胡牌选择 改牌组」列出可改色的牌，回复字母选牌，再按提示回复序号/花色符号选新花色；可改牌组时不允许换一张，改牌组不可用时自动按「换一张」兜底。`
    })

  // ===================== 私聊指令 =====================

  ctx.command('双龙手牌', '查看自己的手牌、摸牌区、group（私聊）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      if (!room.game) return '对局尚未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      const img = await renderTableViewImage(ctx, config, room, playerIdx, { showOps: true })
      if (img) return img
      return getFullGameView(room, playerIdx)
    })

  ctx.command('双龙出牌 [牌uid:number]', '出牌/使用功能牌（私聊）：无参数=打出摸牌区；指定功能牌uid=进入该功能牌操作菜单')
    .action(async ({ session }, uid) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      const player = game.players[playerIdx]
      if (game.currentPlayerIndex !== playerIdx) return '当前不是您的回合'
      if (game.waitingOperateUids !== null) return '当前正在等待操作响应，不能出牌'
      if (room.pendingHuConfirmUid === session.userId) return '当前有待确认的胡牌，请先使用「双龙胡」或「双龙过」'
      if (room.huPlayerPendingChoice && room.huPlayerPendingChoice.playerUid === session.userId) {
        if (room.huPlayerPendingChoice.type === 'huGang') {
          const opts: string[] = []
          if (room.huPlayerPendingChoice.canHu) opts.push('胡')
          if (room.huPlayerPendingChoice.canGang) opts.push('补杠')
          if (!room.huPlayerPendingChoice.canHu) opts.push('打出')
          return `当前有待完成的胡牌自动回合选择，请使用「双龙胡牌选择 <选项>」（可选：${opts.join('、')}）`
        }
        if (room.huPlayerPendingChoice.type === 'chance') return '当前有待选择的机会牌，请使用「双龙胡牌选择 <序号>」（发送「双龙胡牌选择 列表」可重看候选）'
        return '当前有待处理的改色牌，请使用「双龙胡牌选择 改牌组」查看候选并选择（改牌组不可用时自动「换一张」兜底）'
      }
      if (player.isHu) return '您已胡牌，当前为自动摸打回合，无需手动出牌'

      const playPool = (uid === undefined)
      // 统一使用 resolvePlayCard 取出牌（自动处理摸牌区合并）
      const removedCard = resolvePlayCard(player, playPool, uid)
      if (!removedCard) {
        return playPool ? '摸牌区没有牌' : '手牌中没有该牌'
      }

      if (removedCard.func === null) {
        // 普通牌，调用 playerDoDiscard 并传入已取出的牌（结果消息已由 handleGameResult 按序广播）
        const result = playerDoDiscard(game, playerIdx, playPool, uid, removedCard, room.players[playerIdx])
        await handleGameResult(room, ctx, result)
        return
      }

      // 功能牌，按类型交互
      let status: 'ok' | 'cancelled' | 'deckEmpty' = 'cancelled'
      try {
        if (removedCard.func === 'chance') {
          status = await handleChance(room, session, game, playerIdx, removedCard, playPool)
        } else if (removedCard.func === 'changeColor') {
          status = await handleChangeColor(room, session, game, playerIdx, removedCard, playPool)
        } else if (removedCard.func === 'lai') {
          status = await handleLai(room, session, game, playerIdx, removedCard, playPool)
        } else {
          if (playPool) player.pool = removedCard
          else player.hand.push(removedCard)
          return '未知功能牌类型'
        }
      } catch (e) {
        if (playPool) player.pool = removedCard
        else player.hand.push(removedCard)
        throw e
      }

      if (status === 'deckEmpty') {
        await endGame(room, ctx)
        return
      }
      if (status === 'cancelled') {
        return '操作已取消，可继续使用手牌出牌或再次使用功能牌'
      }

      // 功能牌处理成功后，若新摸到的普通牌/癞子位于摸牌区，再做一次自摸判胡
      const newCardReady = !!player.pool && game.huPendingCard === player.pool
        && player.pool.func !== 'changeColor' && player.pool.func !== 'chance'
      if (newCardReady) {
        game.isZiMo = true
        const huRes = checkPlayerHu(game, playerIdx, false)
        if (huRes.canHu) {
          room.pendingHuConfirmUid = session.userId
          const prompt = '功能牌操作完成，触发自摸胡！请使用「双龙胡」确认或「双龙过」放弃'
          const img = await renderTableViewImage(ctx, config, room, playerIdx, { prompt, showOps: true })
          if (img) return img
          const handView = getFullGameView(room, playerIdx)
          const opsView = getPlayerOperations(room, playerIdx)
          return `${handView}\n\n${opsView}\n\n${prompt}`
        }
      }

      const prompt = '功能牌操作完成，请继续操作'
      const img = await renderTableViewImage(ctx, config, room, playerIdx, { prompt, showOps: true })
      if (img) return img
      const handView = getFullGameView(room, playerIdx)
      const opsView = getPlayerOperations(room, playerIdx)
      return `${handView}\n\n${opsView}\n\n${prompt}`
    })

  ctx.command('双龙吃 [手牌uids:string] [源牌uid:number]', '吃牌（私聊）：无参数自动选择，多选时按提示序号')
    .action(async ({ session }, rawHandUidsStr, sourceUid) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (!room.pendingCandidateUids || !room.pendingCandidateUids.includes(session.userId)) {
        return '当前不允许吃牌'
      }

      const sourceCard = game.lastDiscardedCard
      if (!sourceCard) return '打出的牌不存在或已失效'
      if (sourceCard.func !== null) return '吃牌只能响应普通牌'
      if (sourceUid !== undefined && sourceCard.uid !== sourceUid) return '打出的牌不存在或已失效'
      const srcIdx = room.pendingSourcePlayerUid ? getPlayerIdx(room, room.pendingSourcePlayerUid) : -1
      if (srcIdx === -1) return '无法确定出牌者'
      if (playerIdx !== (srcIdx + 1) % PLAYER_COUNT) return '只能吃上家的牌'
      const player = game.players[playerIdx]
      if (!canChiPengGang(player.groups.length)) return '已拥有2个牌组，不能吃'

      const rawHandUids = rawHandUidsStr?.trim() ?? ''
      const indexArg = parseCandidateIndexArg(rawHandUidsStr, sourceUid !== undefined)
      let handUids: number[]
      if (!rawHandUids) {
        const candidates = buildChiCandidates(player.hand, sourceCard)
        if (candidates.length === 0) return '当前没有可吃的普通牌组合（癞子/改色/机会牌不计入吃牌）'
        if (candidates.length > 1) return formatOperationCandidates('双龙吃', '吃牌', candidates, 2, sourceCard)
        handUids = candidates[0].uids
      } else if (indexArg !== null) {
        const candidates = buildChiCandidates(player.hand, sourceCard)
        const picked = pickCandidateByIndex('双龙吃', candidates, indexArg)
        if (picked.error) return picked.error
        handUids = picked.candidate!.uids
      } else {
        handUids = rawHandUids.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
      }
      if (handUids.length !== 2) return '需要恰好2张手牌uid'
      if (new Set(handUids).size !== 2) return '吃牌需要2张不同的手牌'
      const picked = handUids.map(id => player.hand.find(c => c.uid === id))
      if (picked.some(c => !c)) return '手牌中没有指定的牌，请先查看「双龙手牌」'
      if (picked.some(c => c!.func !== null)) return '吃牌只能使用普通牌（不含癞子/改色/机会牌）'
      if (!isShunziCards([picked[0]!, picked[1]!, sourceCard])) return '所选牌无法与打出的牌组成顺子'
      const param: ChiOperateParam = { sourceCardUid: sourceCard.uid, handCardUids: handUids }

      room.pendingChoices.set(session.userId, { playerUid: session.userId, op: 'chi', params: param })
      await broadcastRoomMessage(room, ctx, `玩家 ${session.userId} 选择吃牌`)
      if (allCandidatesResponded(room)) {
        await resolveAndExecute(room, ctx)
        return
      }
      return '您的选择已记录，等待其他玩家'
    })

  ctx.command('双龙碰 [手牌uids:string] [源牌uid:number]', '碰牌（私聊）：无参数自动选择，多选时按提示序号')
    .action(async ({ session }, rawHandUidsStr, sourceUid) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (!room.pendingCandidateUids || !room.pendingCandidateUids.includes(session.userId)) {
        return '当前不允许碰牌'
      }

      const sourceCard = game.lastDiscardedCard
      if (!sourceCard) return '打出的牌不存在或已失效'
      if (sourceCard.func !== null) return '碰牌只能响应普通牌'
      if (sourceUid !== undefined && sourceCard.uid !== sourceUid) return '打出的牌不存在或已失效'
      const player = game.players[playerIdx]
      if (!canChiPengGang(player.groups.length)) return '已拥有2个牌组，不能碰'

      const rawHandUids = rawHandUidsStr?.trim() ?? ''
      const indexArg = parseCandidateIndexArg(rawHandUidsStr, sourceUid !== undefined)
      let handUids: number[]
      if (!rawHandUids) {
        const candidates = buildPengCandidates(player.hand, sourceCard)
        if (candidates.length === 0) return '当前没有可碰的普通牌组合（癞子/改色/机会牌不计入碰牌）'
        if (candidates.length > 1) return formatOperationCandidates('双龙碰', '碰牌', candidates, 2, sourceCard)
        handUids = candidates[0].uids
      } else if (indexArg !== null) {
        const candidates = buildPengCandidates(player.hand, sourceCard)
        const picked = pickCandidateByIndex('双龙碰', candidates, indexArg)
        if (picked.error) return picked.error
        handUids = picked.candidate!.uids
      } else {
        handUids = rawHandUids.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
      }
      if (handUids.length !== 2) return '需要恰好2张手牌uid'
      if (new Set(handUids).size !== 2) return '碰牌需要2张不同的手牌'
      const picked = handUids.map(id => player.hand.find(c => c.uid === id))
      if (picked.some(c => !c)) return '手牌中没有指定的牌，请先查看「双龙手牌」'
      if (picked.some(c => c!.func !== null)) return '碰牌只能使用普通牌（不含癞子/改色/机会牌）'
      if (!isKeziCards([picked[0]!, picked[1]!, sourceCard])) return '所选牌无法与打出的牌组成刻子'
      const param: PengOperateParam = { sourceCardUid: sourceCard.uid, handCardUids: handUids }

      room.pendingChoices.set(session.userId, { playerUid: session.userId, op: 'peng', params: param })
      await broadcastRoomMessage(room, ctx, `玩家 ${session.userId} 选择碰牌`)
      if (allCandidatesResponded(room)) {
        await resolveAndExecute(room, ctx)
        return
      }
      return '您的选择已记录，等待其他玩家'
    })

  ctx.command('双龙明杠 [手牌uids:string] [源牌uid:number]', '明杠（私聊）：无参数自动选择，多选时按提示序号')
    .action(async ({ session }, rawHandUidsStr, sourceUid) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (!room.pendingCandidateUids || !room.pendingCandidateUids.includes(session.userId)) {
        return '当前不允许明杠'
      }

      const sourceCard = game.lastDiscardedCard
      if (!sourceCard) return '打出的牌不存在或已失效'
      if (sourceCard.func !== null) return '明杠只能响应普通牌'
      if (sourceUid !== undefined && sourceCard.uid !== sourceUid) return '打出的牌不存在或已失效'
      const player = game.players[playerIdx]
      if (!canChiPengGang(player.groups.length)) return '已拥有2个牌组，不能明杠'

      const rawHandUids = rawHandUidsStr?.trim() ?? ''
      const indexArg = parseCandidateIndexArg(rawHandUidsStr, sourceUid !== undefined)
      let handUids: number[]
      if (!rawHandUids) {
        const candidates = buildMingGangCandidates(player.hand, sourceCard)
        if (candidates.length === 0) {
          return '当前没有可明杠的普通牌组合（需3张普通牌与打出的牌组成刻子/顺子且非同花，不含癞子/改色/机会牌）'
        }
        if (candidates.length > 1) return formatOperationCandidates('双龙明杠', '明杠', candidates, 3, sourceCard)
        handUids = candidates[0].uids
      } else if (indexArg !== null) {
        const candidates = buildMingGangCandidates(player.hand, sourceCard)
        const picked = pickCandidateByIndex('双龙明杠', candidates, indexArg)
        if (picked.error) return picked.error
        handUids = picked.candidate!.uids
      } else {
        handUids = rawHandUids.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
      }
      if (handUids.length !== 3) return '明杠需要3张手牌uid'
      if (new Set(handUids).size !== 3) return '明杠需要3张不同的手牌'
      const picked = handUids.map(id => player.hand.find(c => c.uid === id))
      if (picked.some(c => !c)) return '手牌中没有指定的牌，请先查看「双龙手牌」'
      if (picked.some(c => c!.func === 'lai')) return '明杠不能使用癞子'
      if (picked.some(c => c!.func !== null)) return '明杠只能使用普通牌'
      const all = [picked[0]!, picked[1]!, picked[2]!, sourceCard]
      if (!(isKeziCards(all) || isShunziCards(all))) return '所选牌无法与打出的牌组成明杠（需为刻子或顺子）'
      if (isTonghuaCards(all)) return '明杠不能形成同花牌组'
      const param: GangOperateParam = {
        sourceCardUid: sourceCard.uid,
        handCardUids: handUids,
        groupType: 'kezi', // 引擎按实际牌面判定类型
        isAnGang: false,
      }

      room.pendingChoices.set(session.userId, { playerUid: session.userId, op: 'mingGang', params: param })
      await broadcastRoomMessage(room, ctx, `玩家 ${session.userId} 选择明杠`)
      if (allCandidatesResponded(room)) {
        await resolveAndExecute(room, ctx)
        return
      }
      return '您的选择已记录，等待其他玩家'
    })

  ctx.command('双龙胡', '胡牌（私聊）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'

      // 两种情况：1. 响应别人打出；2. 自摸确认
      if (room.pendingCandidateUids && room.pendingCandidateUids.includes(session.userId)) {
        // 响应打出
        if (!room.pendingCardUid || !game.huPendingCard) return '无待响应牌'
        const huRes = checkPlayerHu(game, playerIdx, game.huPendingCard.func === 'lai')
        if (!huRes.canHu) return '当前不满足胡牌条件'

        room.pendingChoices.set(session.userId, { playerUid: session.userId, op: 'hu' })
        await broadcastRoomMessage(room, ctx, `玩家 ${session.userId} 选择胡牌`)
        if (allCandidatesResponded(room)) {
          await resolveAndExecute(room, ctx)
          return
        }
        return '您的选择已记录，等待其他玩家'
      } else if (room.pendingHuConfirmUid === session.userId) {
        // 自摸确认：癞子也可胡（响应场景才禁止），trigger传false
        const huRes = checkPlayerHu(game, playerIdx, false)
        if (!huRes.canHu) return '不满足胡牌条件'

        // 执行胡牌
        const p = game.players[playerIdx]
        p.isHu = true
        p.pool = null                 // 弃置 pending 牌（保持 7-3*组数 的手牌张数口径）
        game.huPendingCard = null
        game.afterFirstHu = true
        game.isZiMo = true
        if (!game.firstHuOccurred) {
          game.firstHuOccurred = true
        }
        clearPendingState(room)

        await handleHuResult(room, ctx, huRes, playerIdx, true)
        if (isGameOver(game)) {
          await endGame(room, ctx)
        } else {
          game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT
          await executeCurrentTurn(room, ctx)
        }
        return
      } else {
        return '当前不允许胡牌'
      }
    })

  ctx.command('双龙过', '放弃当前操作（私聊）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'

      // 1. 响应打出时选择过（具体是谁过属于私密信息，不点名公开）
      if (room.pendingCandidateUids && room.pendingCandidateUids.includes(session.userId)) {
        room.pendingChoices.set(session.userId, { playerUid: session.userId, op: 'pass' })
        await broadcastRoomMessage(room, ctx, '有玩家选择过')
        if (allCandidatesResponded(room)) {
          await resolveAndExecute(room, ctx)
          return
        }
        return '您的选择已记录，等待其他玩家'
      }

      // 2. 自摸确认时选择过（放弃胡牌）：保留摸牌区牌，玩家可继续出牌/用功能牌
      // 自摸胡机会属于玩家私密信息，放弃时不向群里公开点名
      if (room.pendingHuConfirmUid === session.userId) {
        clearPendingState(room)
        game.huPendingCard = null
        const img = await renderTableViewImage(ctx, config, room, playerIdx, { showOps: true })
        if (img) {
          await safeSendPrivateMessage(session.userId, img, ctx, room.platform, room)
          return '已放弃胡牌，请使用「双龙出牌」打出一张牌'
        }
        const handView = getFullGameView(room, playerIdx)
        const opsView = getPlayerOperations(room, playerIdx)
        await safeSendPrivateMessage(session.userId, `${handView}\n\n${opsView}`, ctx, room.platform, room)
        return '已放弃胡牌，请使用「双龙出牌」打出一张牌'
      }

      return '当前无需操作'
    })

  ctx.command('双龙暗杠 [手牌uids:string]', '暗杠（私聊）：无参数自动选择，多选时按提示序号')
    .action(async ({ session }, rawHandUidsStr) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (game.currentPlayerIndex !== playerIdx) return '当前不是您的回合'
      if (game.waitingOperateUids !== null) return '当前正在等待操作响应'
      const p = game.players[playerIdx]
      if (p.isHu) return '您已胡牌，当前为自动摸打回合，不能暗杠'
      if (room.pendingHuConfirmUid === session.userId) return '当前有待确认的胡牌，请先使用「双龙胡」或「双龙过」'
      if (room.huPlayerPendingChoice && room.huPlayerPendingChoice.playerUid === session.userId) return '请先使用「双龙胡牌选择」完成当前选择'
      if (!canChiPengGang(p.groups.length)) return '已拥有2个牌组，不能暗杠'

      const rawHandUids = rawHandUidsStr?.trim() ?? ''
      const indexArg = parseCandidateIndexArg(rawHandUidsStr)
      let handUids: number[]
      if (!rawHandUids) {
        const candidates = buildAnGangCandidates(p)
        if (candidates.length === 0) {
          return '当前没有可暗杠的牌组（需4张普通牌组成刻子/顺子/同花，不含癞子/改色/机会牌）'
        }
        if (candidates.length > 1) return formatOperationCandidates('双龙暗杠', '暗杠', candidates, 4)
        handUids = candidates[0].uids
      } else if (indexArg !== null) {
        const candidates = buildAnGangCandidates(p)
        const picked = pickCandidateByIndex('双龙暗杠', candidates, indexArg)
        if (picked.error) return picked.error
        handUids = picked.candidate!.uids
      } else {
        handUids = rawHandUids.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
      }
      if (handUids.length !== 4) return '暗杠需要4张手牌uid'
      if (new Set(handUids).size !== 4) return '暗杠需要4张不同的手牌uid'
      const poolCards = p.pool ? [p.pool] : []
      const picked = handUids.map(id => [...p.hand, ...poolCards].find(c => c.uid === id))
      if (picked.some(c => !c)) return '手牌中没有指定的牌，请先查看「双龙手牌」'
      if (picked.some(c => c!.func === 'changeColor' || c!.func === 'chance')) return '暗杠不能使用改色或机会牌'
      if (picked.some(c => c!.func === 'lai')) return '暗杠不能使用癞子'
      const quad = picked as GameCard[]
      if (!(isKeziCards(quad) || isShunziCards(quad) || isTonghuaCards(quad))) {
        return '所选牌无法组成牌组（需为刻子、顺子或同花）'
      }
      const param: GangOperateParam = {
        handCardUids: handUids,
        groupType: 'kezi',
        isAnGang: true,
      }
      const result = playerDoAnGang(game, playerIdx, param)
      await handleGameResult(room, ctx, result)
      return
    })

  /**
   * 已胡自动回合：执行补杠（把本轮摸到的牌追加到可补杠牌组，再摸一张继续自动摸打）。
   * 供「双龙胡牌选择 补杠」与「双龙补杠」共用；成功返回 null，失败/取消返回提示文本。
   */
  async function executeHuPlayerGang(
    room: Room,
    ctx: Context,
    session: Session,
    choice: NonNullable<Room['huPlayerPendingChoice']>,
    overrideGroupId?: number
  ): Promise<string | null> {
    const game = room.game
    if (!game) return '对局未开始'
    const uid = session.userId || ''
    const playerIdx = getPlayerIdx(room, uid)
    if (playerIdx === -1) return '您不在房间中'
    const player = game.players[playerIdx]
    if (!player.isHu) {
      room.huPlayerPendingChoice = null
      return '您已不是胡牌玩家，操作取消'
    }
    if (choice.type !== 'huGang') return '当前待选不是补杠选择，请先使用「双龙胡牌选择」完成当前选择'
    if (!choice.canGang) return '当前摸到的牌不能补杠，请使用「双龙胡牌选择」选择胡或打出'
    const pendingCard = choice.pendingCard
    if (!pendingCard) {
      room.huPlayerPendingChoice = null
      return '补杠目标或待补杠牌缺失'
    }
    const canGangGroups = buildHuGangGroups(player, pendingCard)
    if (canGangGroups.length === 0) {
      room.huPlayerPendingChoice = null
      return '找不到可补杠的牌组'
    }
    let gangGroup: Group | undefined
    if (overrideGroupId !== undefined) {
      gangGroup = canGangGroups.find(g => g.groupId === overrideGroupId)
      if (!gangGroup) {
        return `牌组#${overrideGroupId} 不能用 ${formatCardShort(pendingCard)} 补杠；可补杠牌组：${canGangGroups.map(g => `#${g.groupId}`).join('、')}`
      }
    } else {
      gangGroup = (choice.gangGroupId !== undefined ? canGangGroups.find(g => g.groupId === choice.gangGroupId) : undefined) || canGangGroups[0]
    }
    // R3：同花刻/同花顺牌组补杠若会失去特殊类型（倍率可能变小），需玩家二次确认
    if (addGangLosesSpecialGroup(gangGroup.cards, pendingCard)) {
      const gLabel = GROUP_TYPE_MAP[gangGroup.type] || gangGroup.type
      await session.send(`⚠️ 牌组${gangGroup.groupId}（${gLabel}）当前为同花刻/同花顺（长度倍率×2），补杠 ${formatCardShort(pendingCard)} 后将失去该特殊类型，倍率可能变小。是否确认补杠？`)
      const ans = await promptChoice(session, uid, {
        title: '确认补杠？',
        items: [
          { label: '确认补杠', sub: `牌组#${gangGroup.groupId} 将失去${gLabel}特殊类型，倍率可能变小`, cmd: 'y' },
          { label: '取消补杠', sub: '保持牌组不变，可改选 胡 / 打出', cmd: 'n' },
        ],
      })
      if (!ans || ans.toLowerCase() !== 'y') {
        return `已取消补杠。牌组${gangGroup.groupId} 保持${gLabel}不变，可改选 胡/打出。`
      }
    }
    const success = doAddGangWithCard(player, pendingCard, gangGroup.groupId)
    if (!success) {
      room.huPlayerPendingChoice = null
      return '补杠失败'
    }
    player.pool = null
    room.huPlayerPendingChoice = null
    await broadcastRoomMessage(room, ctx, `玩家 ${uid} 补杠成功`)
    if (isGameOver(game)) {
      await endGame(room, ctx)
      return null
    }
    // 补杠后摸一张新牌（杠上开花候选），继续自动摸打
    const drawn = drawOne(game, { afterGang: true })
    if (!drawn) {
      await endGame(room, ctx)
      return null
    }
    const idx = player.hand.findIndex(c => c.uid === drawn.uid)
    if (idx !== -1) player.hand.splice(idx, 1)
    const newResult = runHuPlayerTurn(game, playerIdx, drawn)
    await handleGameResult(room, ctx, newResult)
    return null
  }

  ctx.command('双龙补杠 [组id或序号] [手牌uid]', '补杠（私聊）：无参数列出候选不自动执行，点选候选项或发送序号；已胡自动回合摸到可补杠牌时同样先列候选')
    .action(async ({ session }, targetRaw, handUidRaw) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (game.currentPlayerIndex !== playerIdx) return '当前不是您的回合'
      if (game.waitingOperateUids !== null) return '当前正在等待操作响应'
      const opPlayer = game.players[playerIdx]
      if (room.pendingHuConfirmUid === session.userId) return '当前有待确认的胡牌，请先使用「双龙胡」或「双龙过」'
      if (opPlayer.isHu) {
        // 已胡玩家：自动摸打回合摸到可补杠的牌时允许补杠（等同「双龙胡牌选择 补杠」，也可指定牌组序号/组id）
        const huChoice = room.huPlayerPendingChoice
        if (huChoice && huChoice.playerUid === session.userId) {
          if (huChoice.type !== 'huGang') return '当前有待处理的胡牌自动回合选择，请先使用「双龙胡牌选择」完成当前选择'
          if (!huChoice.canGang) return `当前摸到的 ${huChoice.pendingCard ? formatCardShort(huChoice.pendingCard) : '牌'} 不能补杠，请使用「双龙胡牌选择」选择胡或打出`
          const huPendingCard = huChoice.pendingCard
          const huGangGroups = buildHuGangGroups(opPlayer, huPendingCard)
          if (!huPendingCard || huGangGroups.length === 0) return '找不到可补杠的牌组'
          let overrideGroupId: number | undefined
          const argStr = targetRaw === undefined ? '' : String(targetRaw).trim()
          if (!argStr) {
            // 无参数只列出候选，不自动执行；由玩家点选候选项或发送序号
            return formatHuGangCandidates(huGangGroups, huPendingCard)
          }
          if (!/^\d+$/.test(argStr)) return '已胡补杠无需手牌uid：请点选候选项或发送「双龙补杠 <牌组序号>」选择牌组'
          if (handUidRaw !== undefined && String(handUidRaw).trim()) return '已胡补杠无需手牌uid：请点选候选项或发送「双龙补杠 <牌组序号>」选择牌组'
          const n = parseInt(argStr, 10)
          const byIdx = n >= 1 && n <= huGangGroups.length ? huGangGroups[n - 1] : undefined
          const byId = huGangGroups.find(g => g.groupId === n)
          const picked = byIdx || byId
          if (!picked) {
            return `序号 ${n} 无效；\n${formatHuGangCandidates(huGangGroups, huPendingCard)}`
          }
          overrideGroupId = picked.groupId
          const errMsg = await executeHuPlayerGang(room, ctx, session as Session, huChoice, overrideGroupId)
          if (errMsg) return errMsg
          return
        }
        return '已胡后仅在您的自动摸打回合摸到可补杠的牌时才能补杠；当前没有可补杠的牌（如有待选操作，请按「双龙胡牌选择」提示进行）'
      }
      if (room.huPlayerPendingChoice && room.huPlayerPendingChoice.playerUid === session.userId) return '请先使用「双龙胡牌选择」完成当前选择'

      const targetStr = targetRaw === undefined ? '' : String(targetRaw).trim()
      const handStr = handUidRaw === undefined ? '' : String(handUidRaw).trim()
      let groupId: number
      let handUid: number

      if (!targetStr) {
        const candidates = buildAddGangCandidates(opPlayer)
        if (candidates.length === 0) {
          return '当前没有可补杠的组合（需已有牌组，且摸牌区或手牌中有普通牌/癞子可追加成刻子、顺子或同花）'
        }
        // 无论候选数量（含唯一候选）都只列出候选，由玩家点选候选项或发送序号，不自动执行补杠
        return formatAddGangCandidates(candidates)
      } else if (!handStr && /^\d+$/.test(targetStr)) {
        const n = parseInt(targetStr, 10)
        const candidates = buildAddGangCandidates(opPlayer)
        const maxPickable = Math.min(candidates.length, MAX_OPERATION_CANDIDATES)
        if (n >= 1 && n <= maxPickable) {
          const picked = candidates[n - 1]
          groupId = picked.groupId
          handUid = picked.card.uid
        } else if (opPlayer.groups.some(g => g.groupId === n)) {
          // 兼容旧写法：单个数字视为组id，使用摸牌区牌
          if (!opPlayer.pool) {
            return '摸牌区没有牌，无法补杠；请发送「双龙补杠」查看候选，或发送「双龙补杠 <组id> <手牌uid>」指定手牌'
          }
          groupId = n
          handUid = opPlayer.pool.uid
        } else {
          const scope = candidates.length > maxPickable
            ? `已列出前 ${maxPickable} 种，共 ${candidates.length} 种`
            : (candidates.length > 0 ? `当前共 ${candidates.length} 种` : '当前没有可补杠的组合')
          return `序号 ${n} 超出范围（${scope}）；请发送「双龙补杠」查看候选`
        }
      } else if (/^\d+$/.test(targetStr) && /^\d+$/.test(handStr)) {
        groupId = parseInt(targetStr, 10)
        handUid = parseInt(handStr, 10)
      } else {
        return '参数格式错误：请发送「双龙补杠」（自动/列出候选）、「双龙补杠 <序号>」或「双龙补杠 <组id> <手牌uid>」'
      }

      const targetGroup = opPlayer.groups.find(g => g.groupId === groupId)
      if (!targetGroup) return '找不到该牌组'
      if (targetGroup.cards.length >= 10) return '牌组已达上限10张，不能补杠'
      const gangCard = opPlayer.pool && opPlayer.pool.uid === handUid
        ? opPlayer.pool
        : opPlayer.hand.find(c => c.uid === handUid) ?? null
      if (!gangCard) return '手牌或摸牌区中没有该牌'
      if (gangCard.func === 'changeColor' || gangCard.func === 'chance') return '改色牌/机会牌不能用于补杠'
      const testCards = [...targetGroup.cards, gangCard]
      if (!(isKeziCards(testCards) || isShunziCards(testCards) || isTonghuaCards(testCards))) {
        return '补杠后牌组不合法（须仍为刻子/顺子/同花）'
      }
      // R3：同花刻/同花顺牌组补杠若会失去特殊类型（倍率可能变小），需玩家二次确认
      if (addGangLosesSpecialGroup(targetGroup.cards, gangCard)) {
        const tLabel = GROUP_TYPE_MAP[targetGroup.type] || targetGroup.type
        await session.send(`⚠️ 牌组${targetGroup.groupId}（${tLabel}）当前为同花刻/同花顺（长度倍率×2），补杠 ${formatCardShort(gangCard)} 后将失去该特殊类型，倍率可能变小。是否确认补杠？`)
        const confirm = await promptChoice(session, session.userId, {
          title: '确认补杠？',
          items: [
            { label: '确认补杠', sub: `牌组#${targetGroup.groupId} 将失去${tLabel}特殊类型，倍率可能变小`, cmd: 'y' },
            { label: '取消补杠', sub: '保持牌组不变', cmd: 'n' },
          ],
        })
        if (!confirm || confirm.toLowerCase() !== 'y') {
          return `已取消补杠。牌组${targetGroup.groupId} 保持${tLabel}不变。`
        }
      }

      const param: AddGangParam = { targetGroupId: groupId, handCardUid: handUid }
      const result = playerDoAddGang(game, playerIdx, param)
      await handleGameResult(room, ctx, result)
      return
    })

  ctx.command('双龙推荐', '查看当前推演结果（私聊；图片模式下渲染为牌型推荐图）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      const img = await renderRecommendImage(ctx, config, room, playerIdx)
      if (img) return img
      return getPlayerFanDeduction(game, playerIdx)
    })

  ctx.command('双龙认输', '认输（需满足分数条件）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'

      const modeConfig = room.mode === 'withColor' ? config.withColor : config.withoutColor
      if (room.scores[playerIdx] <= modeConfig.surrenderThreshold) {
        if (game.currentPlayerIndex === playerIdx) {
          game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
          await broadcastRoomMessage(room, ctx, `玩家 ${session.userId} 认输，跳过回合`)
          await executeCurrentTurn(room, ctx)
        } else {
          await broadcastRoomMessage(room, ctx, `玩家 ${session.userId} 认输（但不在回合中）`)
        }
        return
      } else {
        return `当前累计得分 ${room.scores[playerIdx]}，未达到认输阈值 ${modeConfig.surrenderThreshold}`
      }
    })

  ctx.command('双龙操作', '查看当前可执行操作列表（私聊）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      if (!room.game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      return describeCurrentOperations(room, session.userId)
    })

  ctx.command('双龙记牌', '查看当前记牌器（私聊）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局尚未开始或已结束'
      const myIdx = getPlayerIdx(room, session.userId)
      if (myIdx === -1) return '您不在房间中'

      // 初始化统计
      const normalCount: Record<number, Record<number, number>> = {}
      for (let r = 5; r <= 14; r++) {
        normalCount[r] = { 0: 0, 1: 0, 2: 0, 3: 0 }
      }
      const funcCount: Record<string, number> = { lai: 0, changeColor: 0, chance: 0 }

      const countCard = (card: GameCard) => {
        if (card.func === null) {
          const suit = card.suit!
          const rank = card.rank
          if (normalCount[rank] && normalCount[rank][suit] !== undefined) {
            normalCount[rank][suit] += 1
          }
        } else if (card.func === 'lai') {
          funcCount.lai += 1
        } else if (card.func === 'changeColor') {
          funcCount.changeColor += 1
        } else if (card.func === 'chance') {
          funcCount.chance += 1
        }
      }

      // 统计牌堆
      for (const card of game.pool) countCard(card)

      // 统计其他玩家的手牌和摸牌区
      for (let i = 0; i < room.players.length; i++) {
        if (i === myIdx) continue
        const player = game.players[i]
        for (const card of player.hand) countCard(card)
        if (player.pool) countCard(player.pool)
      }

      // 计算总剩余可见牌数
      let total = 0
      for (let r = 5; r <= 14; r++) {
        for (const suit of [0, 1, 2, 3]) {
          total += normalCount[r][suit]
        }
      }
      total += funcCount.lai + funcCount.changeColor + funcCount.chance

      const rankToLabel: Record<number, string> = {
        5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
        10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A'
      }

      const lines: string[] = []
      lines.push('===== 记牌器 =====')
      lines.push(`当前剩余可见牌总数：${total} 张，牌堆 ${game.pool.length} 张`)
      lines.push('点数  黑桃 方块 红心 梅花')
      for (let r = 5; r <= 14; r++) {
        const label = rankToLabel[r].padStart(3)
        const s0 = normalCount[r][0].toString().padStart(3)
        const s1 = normalCount[r][1].toString().padStart(3)
        const s2 = normalCount[r][2].toString().padStart(3)
        const s3 = normalCount[r][3].toString().padStart(3)
        lines.push(`${label}  ${s0}  ${s1}  ${s2}  ${s3}`)
      }
      const funcParts: string[] = []
      if (funcCount.lai > 0) funcParts.push(`癞子:${funcCount.lai}`)
      if (funcCount.changeColor > 0) funcParts.push(`改色:${funcCount.changeColor}`)
      if (funcCount.chance > 0) funcParts.push(`机会:${funcCount.chance}`)
      lines.push(`功能牌：${funcParts.length ? funcParts.join(' ') : '无'}`)

      return lines.join('\n')
    })

  ctx.command('双龙胡牌选择 <选项:string>', '胡牌后自动回合选择（私聊）')
    .action(async ({ session }, option) => {
      if (!session) return '无法获取会话信息'
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息'
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'

      const choice = room.huPlayerPendingChoice
      if (!choice || choice.playerUid !== session.userId) {
        return '当前无需选择'
      }

      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      const player = game.players[playerIdx]
      if (!player.isHu) {
        room.huPlayerPendingChoice = null
        return '您已不是胡牌玩家，操作取消'
      }

      // ================================================================
      // 情况一：胡 / 补杠 / 打出
      // ================================================================
      if (choice.type === 'huGang') {
        if (option === '胡') {
          if (!choice.canHu) return '当前不能胡'
          const isSelfDraw = !choice.isResponse
          game.isZiMo = isSelfDraw
          const huRes = checkPlayerHu(game, playerIdx, false)
          if (!huRes.canHu) {
            room.huPlayerPendingChoice = null
            return '不满足胡牌条件'
          }
          // 弃置摸牌/待响应牌（保持 7-3*组数 的手牌张数口径）
          player.pool = null
          room.huPlayerPendingChoice = null
          game.huPendingCard = null
          await handleHuResult(room, ctx, huRes, playerIdx, isSelfDraw, isSelfDraw ? undefined : choice.discarderIdx)
          if (isGameOver(game)) {
            await endGame(room, ctx)
          } else {
            game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT
            await executeCurrentTurn(room, ctx)
          }
          return
        } else if (option === '补杠' || String(option ?? '').trim().startsWith('补杠')) {
          if (!choice.canGang) return '当前不能补杠'
          const pendingCard = choice.pendingCard
          const gangGroups = buildHuGangGroups(player, pendingCard)
          if (!pendingCard || gangGroups.length === 0) return '找不到可补杠的牌组'
          // 「双龙胡牌选择 补杠 <序号>」直接指定牌组；仅「补杠」只列出候选，由玩家点选候选项或发送「双龙补杠 <序号>」
          const pickM = String(option ?? '').trim().match(/^补杠\s*(\d+)$/)
          if (pickM) {
            const n = parseInt(pickM[1], 10)
            const picked = (n >= 1 && n <= gangGroups.length ? gangGroups[n - 1] : undefined) || gangGroups.find(g => g.groupId === n)
            if (!picked) return `序号 ${n} 无效；\n${formatHuGangCandidates(gangGroups, pendingCard)}`
            const errMsg = await executeHuPlayerGang(room, ctx, session as Session, choice, picked.groupId)
            if (errMsg) return errMsg
            return
          }
          return formatHuGangCandidates(gangGroups, pendingCard)
        } else if (option === '打出') {
          if (choice.canHu) return '当前可以胡，不能选择打出'
          const pendingCard = choice.pendingCard || player.pool
          if (!pendingCard) {
            room.huPlayerPendingChoice = null
            return '没有可打出的牌'
          }
          room.huPlayerPendingChoice = null
          if (pendingCard.func === 'lai') {
            // 癞子：直接打出并摸一张新牌（换一张）
            player.pool = null
            const drawn = drawOne(game)
            if (!drawn) {
              await endGame(room, ctx)
              return
            }
            const idx = player.hand.findIndex(c => c.uid === drawn.uid)
            if (idx !== -1) player.hand.splice(idx, 1)
            const newResult = runHuPlayerTurn(game, playerIdx, drawn)
            await handleGameResult(room, ctx, newResult)
            return
          }
          player.pool = null
          // 胡牌玩家自动打出的普通牌同样进入响应窗口（由 openDiscardResponse 统一广播出牌消息）
          const resp = openDiscardResponse(game, playerIdx, pendingCard, room.players[playerIdx])
          await handleGameResult(room, ctx, resp)
          return
        } else {
          return '选项错误，可选：胡、补杠、打出'
        }
      }

      // ================================================================
      // 情况二：改色牌（changeColor）——已胡后只可改牌组前4张普通牌花色（改后摸一张）；
      // 可改牌组时不允许换一张、无跳过；改牌组不可用时兜底「换一张」（弃置改色牌并摸一张）
      // 分步：双龙胡牌选择 改牌组 → 列出可改色的牌（字母）→ 回复字母选牌 → 回复序号/花色符号选新花色
      // 兼容旧写法：双龙胡牌选择 2,组id,第几张(0开始),花色序号(0-3)
      // ================================================================
      if (choice.type === 'changeColor') {
        const optionText = String(option ?? '').trim()
        const { choices, tonghuaGroupIds } = buildColorGroupChoices(player)
        /** 改牌组不可用 → 兜底「换一张」：弃置改色牌并摸一张，继续自动流程 */
        const doHuaYiZhang = async (reason: string): Promise<void> => {
          emitPrompt(session.userId, null)
          player.pool = null
          room.huPlayerPendingChoice = null
          game.huPendingCard = null
          const drawn = drawOne(game)
          if (!drawn) {
            await endGame(room, ctx)
            return
          }
          const idx = player.hand.findIndex(c => c.uid === drawn.uid)
          if (idx !== -1) player.hand.splice(idx, 1)
          await session.send(`改牌组不可用（${reason}），已按「换一张」兜底：打出改色牌并摸到 ${formatCardWithSpace(drawn)}`)
          const newResult = runHuPlayerTurn(game, playerIdx, drawn)
          await handleGameResult(room, ctx, newResult)
        }
        // 可改牌组时只允许改牌组；不可用时无论输入什么都按「换一张」兜底
        if (choices.length === 0) {
          await doHuaYiZhang(describeHuColorGroupUnavailable(player) || '没有可改色的牌组牌')
          return
        }

        /** 执行已胡后的牌组改色；成功返回 null，失败返回可读原因（保留当前待选状态） */
        const performGroupColorChange = async (groupId: number, cardIndex: number, newSuit: number): Promise<string | null> => {
          const group = player.groups.find(g => g.groupId === groupId)
          if (!group) return '找不到该牌组，请重新选择（发送「双龙胡牌选择 改牌组」重看列表）'
          if (cardIndex < 0 || cardIndex >= Math.min(4, group.cards.length)) {
            return '牌索引无效，只能修改牌组前4张，请重新选择（发送「双龙胡牌选择 改牌组」重看列表）'
          }
          const targetCard = group.cards[cardIndex]
          if (targetCard.func !== null && targetCard.func !== undefined) {
            return '改色目标只能是普通牌（癞子等功能牌不可改色），请重新选择'
          }
          if (targetCard.suit === undefined) return '该牌没有花色，无法改变，请重新选择'
          if (newSuit === targetCard.suit) return '改色必须换成与原来不同的花色，请重新选择'
          // 牌组全为同花：改色换花色会破坏同花牌组，不参与改色（存在可改牌组时不允许换一张）
          if (isTonghuaCards(group.cards)) {
            return `牌组${groupId}全为同花，改色换花色会破坏同花牌组，不参与改色；请重新选择其他牌组`
          }
          const oldSuit = targetCard.suit
          targetCard.suit = newSuit as Suit
          // C4：改色后牌组合法性校验（不合法则还原花色并提示重新选择花色）
          const groupValid = isKeziCards(group.cards) || isShunziCards(group.cards) || isTonghuaCards(group.cards)
          if (!groupValid) {
            targetCard.suit = oldSuit
            return `改色失败：改色后牌组 ${groupId} 不合法，请重新选择花色`
          }
          recomputeGroupType(group)
          emitPrompt(session.userId, null)
          player.pool = null
          room.huPlayerPendingChoice = null
          const newDrawn = drawOne(game)
          if (!newDrawn) {
            await endGame(room, ctx)
            return null
          }
          const idx = player.hand.findIndex(c => c.uid === newDrawn.uid)
          if (idx !== -1) player.hand.splice(idx, 1)
          const newResult = runHuPlayerTurn(game, playerIdx, newDrawn)
          await handleGameResult(room, ctx, newResult)
          return null
        }

        // 兼容旧写法：2,组id,第几张,花色序号（直接指定，无需先选牌）
        if (optionText.startsWith('2,') || optionText.startsWith('2，')) {
          const parts = optionText.substring(2).split(/[,，]/).map(x => parseInt(x.trim(), 10))
          if (parts.length !== 3 || parts.some(n => isNaN(n)) || parts[2] < 0 || parts[2] > 3) {
            return '格式错误：建议发送「双龙胡牌选择 改牌组」按提示一步步选择（无需一次输入多个参数）'
          }
          const [groupId, cardIndex, newSuit] = parts
          const err = await performGroupColorChange(groupId, cardIndex, newSuit)
          if (err) return err
          return
        }

        const tonghuaNote = tonghuaGroupIds.length
          ? `（牌组${tonghuaGroupIds.map(id => `#${id}`).join('、')}为同花，改色会破坏同花牌组，不参与）`
          : ''
        const formatSuitMenu = (ch: ColorGroupCardChoice): string => [
          `已选择：${formatColorGroupCardChoice(ch)}`,
          `请选择新花色（回复序号 1-${ch.suitOptions.length}，或回复花色符号 ♠/♦/♥/♣；★=提升牌组类型）：`,
          ...formatColorSuitOptionLines(ch.suitOptions),
        ].join('\n')

        // 第一步：列出可改色的牌（按字母选牌），选中后再选新花色
        if (/^(?:2|改牌组|牌组|列表|重看)$/i.test(optionText)) {
          choice.selectedColorCard = undefined
          if (choices.length === 1) {
            choice.selectedColorCard = { groupId: choices[0].groupId, index: choices[0].index }
            emitPrompt(session.userId, buildHuColorSuitPanel(choices[0]))
            return formatSuitMenu(choices[0])
          }
          emitPrompt(session.userId, buildHuColorPickPanel(choices))
          const listed = choices.slice(0, HUICOLOR_LETTERS.length)
          const lines = listed.map((ch, i) => `${HUICOLOR_LETTERS[i]}. ${formatColorGroupCardChoice(ch)}`)
          lines.push(`请发送「双龙胡牌选择 <字母>」选择要改色的牌（共 ${choices.length} 张）${tonghuaNote}`)
          lines.push('（可改牌组时须改牌组，不提供换一张/跳过）')
          return lines.join('\n')
        }

        // 选牌（字母 A~Z；未选牌时也接受序号 1~N；已选中后也可重新发字母换目标牌）
        const letterIdx = parseHuColorLetter(optionText)
        const maxPickable = Math.min(choices.length, HUICOLOR_LETTERS.length)
        if (letterIdx >= 0) {
          if (letterIdx >= maxPickable) {
            return `字母 ${optionText.toUpperCase()} 超出范围（当前可选择 ${maxPickable} 张）；请发送「双龙胡牌选择 改牌组」重看列表`
          }
          const ch = choices[letterIdx]
          choice.selectedColorCard = { groupId: ch.groupId, index: ch.index }
          emitPrompt(session.userId, buildHuColorSuitPanel(ch))
          return formatSuitMenu(ch)
        }
        if (!choice.selectedColorCard && /^\d+$/.test(optionText)) {
          const idx = parseInt(optionText, 10)
          if (idx >= 1 && idx <= maxPickable) {
            const ch = choices[idx - 1]
            choice.selectedColorCard = { groupId: ch.groupId, index: ch.index }
            emitPrompt(session.userId, buildHuColorSuitPanel(ch))
            return formatSuitMenu(ch)
          }
          return `序号 ${idx} 超出范围（当前可选择 1~${maxPickable} 张）；请发送「双龙胡牌选择 改牌组」重看列表`
        }

        // 第二步：已选中目标牌 → 解析新花色（选项序号或花色符号）
        if (choice.selectedColorCard) {
          const ch = choices.find(c => c.groupId === choice.selectedColorCard!.groupId && c.index === choice.selectedColorCard!.index)
          if (!ch) {
            choice.selectedColorCard = undefined
            return '已选中的牌发生变化，请发送「双龙胡牌选择 改牌组」重新选择'
          }
          let newSuit: number | null = null
          if (/^\d+$/.test(optionText)) {
            const idx = parseInt(optionText, 10)
            if (idx >= 1 && idx <= ch.suitOptions.length) newSuit = ch.suitOptions[idx - 1].suit
          } else {
            const sym = parseSuitSymbolInput(optionText)
            if (sym !== null && ch.suitOptions.some(o => o.suit === sym)) newSuit = sym
          }
          if (newSuit === null) {
            return `无效的花色选择。\n${formatSuitMenu(ch)}`
          }
          const err = await performGroupColorChange(ch.groupId, ch.index, newSuit)
          if (err) {
            emitPrompt(session.userId, buildHuColorSuitPanel(ch))
            return `${err}\n${formatSuitMenu(ch)}`
          }
          return
        }

        return '无效选项：发送「双龙胡牌选择 改牌组」列出可改色的牌并按字母选择（可改牌组时须改牌组；改牌组不可用时自动「换一张」兜底）'
      }

      // ================================================================
      // 情况三：机会牌（chance）
      // ================================================================
      if (choice.type === 'chance') {
        const candidates = choice.candidates || []
        const optionText = String(option ?? '').trim()
        const candidateLines = candidates.map((info, i) => {
          const cardStr = formatCardWithSpace(info.card)
          const huStr = info.canHu ? `可胡(×${info.huResult?.maxMulti})` : '不可胡'
          const gangStr = info.canGang ? '可补杠' : '不可补杠'
          return `${i + 1}. ${cardStr} ${huStr} ${gangStr}`
        }).join('\n')
        if (/^(?:列表|重看|候选)$/.test(optionText)) {
          return `当前可选候选牌（回复「双龙胡牌选择 <序号>」选择）：\n${candidateLines}`
        }
        const selIdx = parseChanceCandidateIndex(optionText, candidates)
        if (selIdx === -1) {
          return `无效的选择，请回复候选牌序号（1~${candidates.length}）。\n当前候选：\n${candidateLines}`
        }
        const selectedInfo = candidates[selIdx]
        const selectedCard = selectedInfo.card
        // 将未选中的放回牌堆尾部
        const unselected = candidates.filter(info => info.card.uid !== selectedCard.uid).map(info => info.card)
        game.pool.push(...unselected)
        room.huPlayerPendingChoice = null
        // 机会牌本身弃置，选中的牌作为本回合摸牌继续自动流程
        player.pool = null
        const newResult = runHuPlayerTurn(game, playerIdx, selectedCard)
        await handleGameResult(room, ctx, newResult)
        return
      }

      // 未知类型
      room.huPlayerPendingChoice = null
      return '未知选择状态，已取消'
    })

  // ===================== 通用指令 =====================

  /** 查询双龙账号表（表尚未创建或查询异常时返回空数组） */
  async function getShuanglongUsers(query: Record<string, any>): Promise<Array<{ qq: string; openid: string; platform: string; nickname: string | null }>> {
    try { return await ctx.database.get('shuanglong_user', query) } catch { return [] }
  }

  /**
   * 解析当前用户的统一身份：
   * - 纯数字 userId（OneBot / 已绑定的 QQ 号）：qq = userId，openid 为空
   * - 非数字 userId（QQ 官方适配器的 openid）：先查 shuanglong_user，再兼容旧 user_platform_map
   */
  async function resolveShuanglongIdentity(userId: string): Promise<{ qq: string; openid: string; nickname: string; bound: boolean }> {
    if (/^\d+$/.test(userId)) {
      const rows = await getShuanglongUsers({ qq: userId })
      const nickname = rows.map(r => r.nickname).find(n => !!n) || ''
      return { qq: userId, openid: '', nickname, bound: true }
    }
    const rows = await getShuanglongUsers({ openid: userId })
    if (rows.length) {
      const row = rows.find(r => r.qq) || rows[0]
      return { qq: String(row.qq || ''), openid: userId, nickname: row.nickname || '', bound: !!row.qq }
    }
    try {
      const maps: any[] = await (ctx.database as any).get('user_platform_map', { platform_user_id: userId })
      const hit = maps.find((m: any) => m.qq)
      if (hit) return { qq: String(hit.qq), openid: userId, nickname: '', bound: true }
    } catch { /* 旧映射表不可用时忽略 */ }
    return { qq: '', openid: userId, nickname: '', bound: false }
  }

  /** 按用户 ID 查找账号昵称：数字按 QQ 号查，非数字按 openid 查 */
  async function lookupShuanglongNickname(uid: string): Promise<string> {
    if (!uid) return ''
    const rows = await getShuanglongUsers(/^\d+$/.test(uid) ? { qq: uid } : { openid: uid })
    return rows.map(r => r.nickname).find(n => !!n) || ''
  }

  /** 写入昵称：同 QQ 号的所有账号记录昵称保持一致，并同步当前平台 ID 对应的排行榜昵称 */
  async function saveShuanglongNickname(userId: string, platform: string, identity: { qq: string; openid: string }, nickname: string): Promise<void> {
    const rows = await getShuanglongUsers({ qq: identity.qq })
    const openid = identity.openid || ''
    if (rows.some(r => r.openid === openid)) {
      await ctx.database.set('shuanglong_user', { qq: identity.qq, openid }, { nickname, platform })
    } else {
      await ctx.database.create('shuanglong_user', { qq: identity.qq, openid, platform, nickname })
    }
    if (rows.length) {
      await ctx.database.set('shuanglong_user', { qq: identity.qq }, { nickname })
    }
    const stats = await ctx.database.get('player_stats', { qq: userId })
    if (stats.length) {
      await ctx.database.set('player_stats', { qq: userId }, { nickname })
    } else {
      await ctx.database.create('player_stats', { qq: userId, nickname, score: 0 })
    }
  }

  ctx.command('双龙注册 <昵称:string>', '注册/修改双龙账号昵称（记录 QQ 号、openid 与昵称）')
    .action(async ({ session }, nickname) => {
      if (!session) return '无法获取会话信息'
      const userId = session.userId
      if (!userId) return '无法获取用户信息'
      const name = String(nickname ?? '').trim()
      if (!name) return '昵称不能为空'
      if (name.length > 30) return '昵称过长（最多 30 个字符）'

      try {
        const identity = await resolveShuanglongIdentity(userId)
        if (!identity.bound || !identity.qq) {
          return '检测到你尚未绑定 QQ 号，请先发送：双龙绑定QQ 你的QQ号\n绑定成功后再发送：双龙注册 昵称'
        }
        const hadNickname = (await getShuanglongUsers({ qq: identity.qq })).some(r => !!r.nickname)
          || (await ctx.database.get('player_stats', { qq: userId })).some(r => !!r.nickname)
        await saveShuanglongNickname(userId, session.platform, identity, name)
        return hadNickname
          ? `✅ 昵称已更新为：${name}（QQ号 ${identity.qq}）`
          : `✅ 注册成功：${name}（QQ号 ${identity.qq}）`
      } catch (e) {
        logger.error('双龙注册失败', e)
        return '注册失败，请稍后重试'
      }
    })

  ctx.command('双龙绑定QQ <QQ号:string>', '绑定你的 QQ 号（QQ 官方适配器 openid 账号使用）')
    .alias('双龙绑定qq')
    .action(async ({ session }, qqArg) => {
      if (!session) return '无法获取会话信息'
      const userId = session.userId
      if (!userId) return '无法获取用户信息'
      const qqText = String(qqArg ?? '').trim()
      if (!/^\d{5,12}$/.test(qqText)) return '请输入正确的 QQ 号（5~12 位纯数字）。例：双龙绑定QQ 123456789'

      try {
        if (/^\d+$/.test(userId)) {
          if (userId === qqText) {
            const rows = await getShuanglongUsers({ qq: userId })
            if (!rows.some(r => r.openid === '')) {
              const nick = rows.map(r => r.nickname).find(n => !!n) || ''
              await ctx.database.create('shuanglong_user', { qq: userId, openid: '', platform: session.platform, nickname: nick })
            }
            return `当前账号已是 QQ 号 ${qqText} 登录，无需绑定；账号信息已记录。`
          }
          return `当前账号已是 QQ 号 ${userId} 登录，无需绑定，且不能绑定到其他 QQ 号。`
        }

        // 非数字用户 ID（openid）：把当前 openid 绑定到指定 QQ 号，同 QQ 可保留多条历史 openid
        const mine = await getShuanglongUsers({ openid: userId })
        const oldQq = mine.length ? String(mine[0].qq || '') : ''
        if (oldQq && oldQq === qqText) {
          await ctx.database.set('shuanglong_user', { qq: qqText, openid: userId }, { platform: session.platform })
          return `当前账号已绑定 QQ 号 ${qqText}，无需重复绑定。`
        }
        const targetRows = await getShuanglongUsers({ qq: qqText })
        const targetNick = targetRows.map(r => r.nickname).find(n => !!n) || ''
        const oldNick = mine.map(r => r.nickname).find(n => !!n) || ''
        const nickname = targetNick || oldNick || ''
        for (const r of mine) {
          try { await ctx.database.remove('shuanglong_user', { qq: r.qq, openid: userId }) } catch { /* 清理旧绑定失败不影响新绑定 */ }
        }
        await ctx.database.upsert('shuanglong_user', [{ qq: qqText, openid: userId, platform: session.platform, nickname }])
        if (oldQq && oldQq !== qqText) return `✅ 已将当前账号从 QQ 号 ${oldQq} 换绑为 ${qqText}`
        return `✅ 绑定成功：QQ 号 ${qqText}\n可继续发送「双龙注册 昵称」设置昵称。`
      } catch (e) {
        logger.error('双龙绑定QQ失败', e)
        return '绑定失败，请稍后重试'
      }
    })

  ctx.command('双龙昵称 <昵称:string>', '设置自己的昵称（同时写入双龙账号表，用于排行榜显示）')
    .action(async ({ session }, nickname) => {
      if (!session) return '无法获取会话信息'
      const userId = session.userId
      if (!userId) return '无法获取用户信息'
      if (!nickname || nickname.trim() === '') return '昵称不能为空'
      const name = nickname.trim()

      try {
        const identity = await resolveShuanglongIdentity(userId)
        if (identity.bound && identity.qq) {
          const existing = await ctx.database.get('player_stats', { qq: userId })
          await saveShuanglongNickname(userId, session.platform, identity, name)
          return existing.length > 0
            ? `昵称已更新为：${name}`
            : `昵称已设置为：${name}，累计分数：0`
        }
        const existing = await ctx.database.get('player_stats', { qq: userId })
        if (existing.length > 0) {
          await ctx.database.set('player_stats', { qq: userId }, { nickname: name })
          return `昵称已更新为：${name}`
        } else {
          await ctx.database.create('player_stats', {
            qq: userId,
            nickname: name,
            score: 0,
          })
          return `昵称已设置为：${name}，累计分数：0`
        }
      } catch (e) {
        logger.error('昵称设置失败', e)
        return '昵称设置失败，请稍后重试'
      }
    })

  ctx.command('双龙排行', '查看所有玩家的累计分数排名')
    .action(async () => {
      try {
        const records = await ctx.database.get('player_stats', {}, { sort: { score: 'desc' } })
        if (records.length === 0) return '暂无玩家数据，请先进行对局。'

        const lines: string[] = []
        lines.push('===== 双龙牌排行榜 =====')
        for (let index = 0; index < records.length; index++) {
          const record = records[index]
          const rank = index + 1
          const displayName = record.nickname || (await lookupShuanglongNickname(record.qq)) || record.qq
          lines.push(`${rank}. ${displayName}  ${formatScore(record.score)}`)
        }
        return lines.join('\n')
      } catch (e) {
        logger.error('排行榜查询失败', e)
        return '排行榜查询失败，请稍后重试'
      }
    })

  // ===================== 对局流程函数 =====================

  type FuncHandleStatus = 'ok' | 'cancelled' | 'deckEmpty'

  /** 把刚摸到的牌从手牌移入摸牌区并设为胡判定 pending */
  function placeDrawnInPool(game: ShuangLongGame, playerIdx: number, drawn: GameCard): GameCard {
    const player = game.players[playerIdx]
    const idx = player.hand.findIndex(c => c.uid === drawn.uid)
    let moved = drawn
    if (idx !== -1) moved = player.hand.splice(idx, 1)[0]
    player.pool = moved
    game.huPendingCard = moved
    return moved
  }

  /** 按指定玩家摸一张牌并放入摸牌区（叠花/position 按该玩家计） */
  function drawAndPutInPool(game: ShuangLongGame, playerIdx: number, afterGang = false): GameCard | null {
    const prev = game.currentPlayerIndex
    game.currentPlayerIndex = playerIdx
    let drawn: GameCard | null
    try {
      drawn = drawOne(game, { afterGang })
    } finally {
      game.currentPlayerIndex = prev
    }
    if (!drawn) return null
    return placeDrawnInPool(game, playerIdx, drawn)
  }

  /** 机会牌交互：从候选牌中选择一张进入摸牌区（选中后作为 pending 重新判胡） */
  async function handleChance(
    room: Room,
    session: Session,
    game: ShuangLongGame,
    playerIdx: number,
    removedCard: GameCard,
    fromPool: boolean
  ): Promise<FuncHandleStatus> {
    const player = game.players[playerIdx]
    const restore = () => {
      if (fromPool) {
        player.pool = removedCard
        game.huPendingCard = removedCard
      } else {
        player.hand.push(removedCard)
      }
    }

    if (game.pool.length === 0) {
      restore()
      await session.send('牌堆已空，机会牌无效，已放回')
      return 'deckEmpty'
    }
    const candidates = execChanceCard(game, playerIdx)
    if (candidates.length === 0) {
      player.chanceUsedCount = Math.max(0, player.chanceUsedCount - 1)
      restore()
      await session.send('牌堆已空，机会牌无效，已放回')
      return 'deckEmpty'
    }
    // 功能牌使用页（真实对局「请选择你想要的牌」）：每张候选牌标注能否立即杠（暗杠/补杠）
    const uid = room.players[playerIdx]
    try {
      const chanceView: TableChanceView = {
        title: '请选择你想要的牌',
        tip: `本局第 ${player.chanceUsedCount || 1} 次使用随机选牌，可翻 ${candidates.length} 张`,
        pendingText: '使用机会牌选牌中…',
        cancelCmd: '0',
        candidates: candidates.map(c => {
          const canGang = canAnGangWith([...player.hand, c]) || canAddGangCard(player, c)
          return {
            card: cardToTableView(c),
            canGang,
            gangLabel: '杠',
            canHu: false,
          }
        }),
      }
      // 持久化视图：后续任何牌桌推送都带此选牌页
      emitChance(uid, chanceView)
      const img = await renderTableViewImage(ctx, config, room, playerIdx, { chanceView, showOps: false })
      if (img) await session.send(img)
    } catch { /* 图片渲染异常不影响文字交互 */ }
    const candidateMsg = candidates.map((c, i) => `${i + 1}. ${formatCardWithSpace(c)}`).join('\n')
    const cancelHint = '回复 0 或「取消」可取消并放回机会牌'
    await session.send(`使用机会牌！请回复序号 1~${candidates.length} 选择一张候选牌（${cancelHint}）：\n${candidateMsg}`)

    const cancel = async (reason: string): Promise<FuncHandleStatus> => {
      // 取消未实际使用：归还次数与候选牌，并还原机会牌
      player.chanceUsedCount = Math.max(0, player.chanceUsedCount - 1)
      game.pool.push(...candidates)
      restore()
      emitChance(uid, null)
      await session.send(reason)
      return 'cancelled'
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await session.send(`无效选择，请回复序号 1~${candidates.length}（${cancelHint}）`)
      const input = await session.prompt(60000)
      if (!input || !input.trim()) return cancel('选择超时，已取消，机会牌与候选牌已放回')
      const raw = input.trim()
      if (isFuncCancelInput(raw)) return cancel('已取消，机会牌已放回，候选牌已退回牌堆')
      const selIdx = parseChanceCandidateIndex(raw, candidates.map(card => ({ card })))
      if (selIdx === -1) continue
      const selected = candidates[selIdx]
      // finishChanceSelect：选中牌进摸牌区并设为 pending、计叠花；未选中牌回牌堆尾部
      finishChanceSelect(game, playerIdx, selected.uid, candidates)
      emitChance(uid, null)
      await session.send(`已选择 ${formatCardWithSpace(selected)} 进入摸牌区`)
      return 'ok'
    }
    return cancel('连续输入无效，已取消，机会牌与候选牌已放回')
  }

  /** 改色牌交互：换一张 / 修改手牌花色 / 修改牌组花色（改后摸一张，重新判胡） */
  async function handleChangeColor(
    room: Room,
    session: Session,
    game: ShuangLongGame,
    playerIdx: number,
    removedCard: GameCard,
    fromPool: boolean
  ): Promise<FuncHandleStatus> {
    const player = game.players[playerIdx]
    const restore = () => {
      if (fromPool) {
        player.pool = removedCard
        game.huPendingCard = removedCard
      } else {
        player.hand.push(removedCard)
      }
    }
    const fail = async (msg: string): Promise<FuncHandleStatus> => {
      restore()
      await session.send(msg)
      return 'cancelled'
    }
    const parseNums = (s: string) => s.split(/[,，]/).map(x => parseInt(x.trim(), 10))
    const uid = room.players[playerIdx]
    /** 面板选项文本仍由 session.prompt 消费 */
    const readInput = async (panel: TableChoicePanelView | null = null): Promise<string | null> =>
      promptChoice(session, uid, panel)
    const isCancelText = (s: string) => isFuncCancelInput(s)

    /** 执行手牌改色（指定手牌 uid 的花色改为 newSuit） */
    const applyHandChange = async (cardUid: number, newSuit: number): Promise<FuncHandleStatus> => {
      const targetIdx = player.hand.findIndex(c => c.uid === cardUid)
      if (targetIdx === -1) return fail('找不到该手牌，改色牌已放回')
      const targetCard = player.hand[targetIdx]
      if (targetCard.func !== null) return fail('改色目标只能是普通牌（癞子等功能牌不可改色），改色牌已放回')
      if (targetCard.suit === undefined) return fail('该牌没有花色，无法改变，改色牌已放回')
      if (newSuit === targetCard.suit) return fail('改色必须换成与原来不同的花色，改色牌已放回')
      const oldStr = formatCardWithSpace(targetCard)
      targetCard.suit = newSuit as Suit
      const newStr = formatCardWithSpace(targetCard)
      const moved = drawAndPutInPool(game, playerIdx)
      if (!moved) {
        await session.send('牌库已空，对局结束')
        return 'deckEmpty'
      }
      await session.send(`改色成功：${oldStr} → ${newStr}；摸到 ${formatCardWithSpace(moved)}`)
      return 'ok'
    }

    /** 执行牌组改色（组内第 cardIndex 张花色改为 newSuit；同花牌组按换一张兜底） */
    const applyGroupChange = async (groupId: number, cardIndex: number, newSuit: number): Promise<FuncHandleStatus> => {
      const group = player.groups.find(g => g.groupId === groupId)
      if (!group) return fail('找不到该牌组，改色牌已放回')
      if (cardIndex < 0 || cardIndex >= Math.min(4, group.cards.length)) {
        return fail('牌索引无效，只能修改牌组前4张，改色牌已放回')
      }
      const targetCard = group.cards[cardIndex]
      if (targetCard.func !== null && targetCard.func !== undefined) return fail('改色目标只能是普通牌（癞子等功能牌不可改色），改色牌已放回')
      if (targetCard.suit === undefined) return fail('该牌没有花色，无法改变，改色牌已放回')
      if (newSuit === targetCard.suit) return fail('改色必须换成与原来不同的花色，改色牌已放回')
      // 牌组全为同花：改色换花色会破坏同花牌组，规则兜底为「换一张」（弃置改色牌并摸一张）
      if (isTonghuaCards(group.cards)) {
        const moved = drawAndPutInPool(game, playerIdx)
        if (!moved) {
          await session.send('改色牌已打出，牌库已空，对局结束')
          return 'deckEmpty'
        }
        await session.send(`牌组${groupId}全为同花，改色换花色会破坏同花牌组，已按「换一张」兜底：打出改色牌并摸到 ${formatCardWithSpace(moved)}`)
        return 'ok'
      }
      const oldSuit = targetCard.suit
      const oldTypeLabel = GROUP_TYPE_MAP[group.type] || group.type
      const oldGroupStr = group.cards.map(c => formatCardShort(c)).join(' ')
      targetCard.suit = newSuit as Suit
      const groupValid = isKeziCards(group.cards) || isShunziCards(group.cards) || isTonghuaCards(group.cards)
      if (!groupValid) {
        targetCard.suit = oldSuit
        return fail(`改色失败：改色后牌组 ${groupId} 不合法（须仍为刻子/顺子/同花），已还原，改色牌已放回`)
      }
      recomputeGroupType(group)
      const newTypeLabel = GROUP_TYPE_MAP[group.type] || group.type
      const newGroupStr = group.cards.map(c => formatCardShort(c)).join(' ')
      const moved = drawAndPutInPool(game, playerIdx)
      if (!moved) {
        await session.send('牌库已空，对局结束')
        return 'deckEmpty'
      }
      await session.send(`改色成功！牌组${groupId}: ${oldGroupStr}（${oldTypeLabel}）→ ${newGroupStr}（${newTypeLabel}）；摸到 ${formatCardWithSpace(moved)}`)
      return 'ok'
    }

    /** 交互式改手牌：列出普通手牌 → 选择新花色 → 执行 */
    const flowHandChange = async (): Promise<FuncHandleStatus> => {
      const targets = buildColorHandTargets(player)
      if (targets.length === 0) return fail('手牌中没有可改色的普通牌（癞子等功能牌不可改色），改色牌已放回')
      let target: GameCard
      if (targets.length === 1) {
        target = targets[0]
      } else {
        const lines = targets.map((c, i) => `${i + 1}. ${formatCandidateCard(c)}`)
        await session.send([
          `请选择要改色的手牌（回复序号 1-${targets.length}；回复 0 或「取消」取消并放回改色牌）：`,
          ...lines,
        ].join('\n'))
        const pickPanel: TableChoicePanelView = {
          title: '改色牌 · 选择要改色的手牌',
          items: choiceItems(targets.map((c, i) => ({ label: `手牌 ${i + 1}`, sub: formatCandidateCard(c), cmd: String(i + 1) }))),
        }
        let picked: GameCard | null = null
        for (let attempt = 0; attempt < 3 && !picked; attempt++) {
          if (attempt > 0) await session.send(`无效选择，请回复序号 1-${targets.length}（回复 0 或「取消」取消并放回改色牌）`)
          const input = await readInput(pickPanel)
          if (input === null) return fail('操作超时，已取消，改色牌已放回')
          if (isCancelText(input)) return fail('已取消，改色牌已放回')
          if (/^2[,，]/.test(input)) {
            const parts = parseNums(input.slice(1).replace(/^[,，]/, ''))
            if (parts.length !== 2 || parts.some(n => isNaN(n)) || parts[1] < 0 || parts[1] > 3) {
              return fail('格式错误，应为：2,手牌uid,花色序号(0-3)。改色牌已放回，可重新使用')
            }
            return applyHandChange(parts[0], parts[1])
          }
          if (/^\d+$/.test(input)) {
            const idx = parseInt(input, 10)
            if (idx >= 1 && idx <= targets.length) { picked = targets[idx - 1]; break }
          }
        }
        if (!picked) return fail('连续输入无效，已取消，改色牌已放回')
        target = picked
      }
      // 新花色选择（仅列出与当前不同的3种；数字按选项序号，也支持花色符号）
      const altSuits = [0, 1, 2, 3].filter(s => s !== target.suit)
      const suitLines = altSuits.map((s, i) => `${i + 1}. 改为 ${formatSuitRank(target.rank, s)}`)
      await session.send([
        `将 ${formatCandidateCard(target)} 改为哪个花色（回复序号 1-${altSuits.length}，或回复花色符号 ♠/♦/♥/♣；回复 0 或「取消」取消并放回改色牌）：`,
        ...suitLines,
      ].join('\n'))
      const suitPanel: TableChoicePanelView = {
        title: `改色牌 · 将 ${formatCandidateCard(target)} 改为哪个花色`,
        items: choiceItems(altSuits.map((s, i) => ({ label: `改为 ${formatSuitRank(target.rank, s)}`, cmd: String(i + 1) }))),
      }
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt > 0) await session.send(`无效选择，请回复序号 1-${altSuits.length} 或花色符号 ♠/♦/♥/♣（回复 0 或「取消」取消并放回改色牌）`)
        const input = await readInput(suitPanel)
        if (input === null) return fail('操作超时，已取消，改色牌已放回')
        if (isCancelText(input)) return fail('已取消，改色牌已放回')
        let newSuit: number | null = null
        if (/^\d+$/.test(input)) {
          const idx = parseInt(input, 10)
          if (idx >= 1 && idx <= altSuits.length) newSuit = altSuits[idx - 1]
        } else {
          const sym = parseSuitSymbolInput(input)
          if (sym !== null && sym !== target.suit) newSuit = sym
        }
        if (newSuit !== null) return applyHandChange(target.uid, newSuit)
      }
      return fail('连续输入无效，已取消，改色牌已放回')
    }

    /** 交互式改牌组：列出可改色的牌组牌 → 列出新花色与改后牌型（★=提升）→ 执行 */
    const flowGroupChange = async (): Promise<FuncHandleStatus> => {
      const { choices, tonghuaGroupIds, totalGroups } = buildColorGroupChoices(player)
      if (totalGroups === 0) return fail('当前没有牌组，无法修改牌组花色，改色牌已放回')
      if (choices.length === 0) {
        // 所有牌组都是同花：改色会破坏同花，按「换一张」兜底
        if (tonghuaGroupIds.length === totalGroups) {
          const moved = drawAndPutInPool(game, playerIdx)
          if (!moved) {
            await session.send('改色牌已打出，牌库已空，对局结束')
            return 'deckEmpty'
          }
          await session.send(`牌组${tonghuaGroupIds.map(id => `#${id}`).join('、')}全为同花，改色换花色会破坏同花牌组，已按「换一张」兜底：打出改色牌并摸到 ${formatCardWithSpace(moved)}`)
          return 'ok'
        }
        return fail('当前没有可改色的牌组牌（癞子等功能牌不可改色），改色牌已放回')
      }
      const tonghuaNote = tonghuaGroupIds.length
        ? `\n（牌组${tonghuaGroupIds.map(id => `#${id}`).join('、')}为同花，改色会破坏同花牌组，不参与选择）`
        : ''
      let chosen: ColorGroupCardChoice
      if (choices.length === 1) {
        chosen = choices[0]
      } else {
        const lines = choices.map((ch, i) => `${i + 1}. ${formatColorGroupCardChoice(ch)}`)
        await session.send([
          `请选择要改色的牌组牌（回复序号 1-${choices.length}；回复 0 或「取消」取消并放回改色牌）：`,
          ...lines,
        ].join('\n') + tonghuaNote)
        const pickPanel: TableChoicePanelView = {
          title: '改色牌 · 选择要改色的牌组牌',
          items: choiceItems(choices.map((ch, i) => ({ label: `牌组牌 ${i + 1}`, sub: formatColorGroupCardChoice(ch), cmd: String(i + 1) }))),
        }
        let picked: ColorGroupCardChoice | null = null
        for (let attempt = 0; attempt < 3 && !picked; attempt++) {
          if (attempt > 0) await session.send(`无效选择，请回复序号 1-${choices.length}（回复 0 或「取消」取消并放回改色牌）`)
          const input = await readInput(pickPanel)
          if (input === null) return fail('操作超时，已取消，改色牌已放回')
          if (isCancelText(input)) return fail('已取消，改色牌已放回')
          if (/^3[,，]/.test(input)) {
            const parts = parseNums(input.slice(1).replace(/^[,，]/, ''))
            if (parts.length !== 3 || parts.some(n => isNaN(n)) || parts[2] < 0 || parts[2] > 3) {
              return fail('格式错误，应为：3,组id,第几张(0起始),花色序号(0-3)。改色牌已放回，可重新使用')
            }
            return applyGroupChange(parts[0], parts[1], parts[2])
          }
          if (/^\d+$/.test(input)) {
            const idx = parseInt(input, 10)
            if (idx >= 1 && idx <= choices.length) { picked = choices[idx - 1]; break }
          }
        }
        if (!picked) return fail('连续输入无效，已取消，改色牌已放回')
        chosen = picked
      }
      const suitOptions = chosen.suitOptions
      const suitLines = formatColorSuitOptionLines(suitOptions)
      await session.send([
        `将 ${formatColorGroupCardChoice(chosen)} 改为哪个花色（回复序号 1-${suitOptions.length}，或回复花色符号 ♠/♦/♥/♣；★=提升牌组类型；回复 0 或「取消」取消并放回改色牌）：`,
        ...suitLines,
      ].join('\n'))
      const suitPanel: TableChoicePanelView = {
        title: `改色牌 · 将 ${formatColorGroupCardChoice(chosen)} 改为哪个花色`,
        items: choiceItems(suitOptions.map((o, i) => ({
          label: suitLines[i] ? suitLines[i].replace(/^\d+\.\s*/, '') : `花色 ${i + 1}`,
          sub: '★ = 提升牌组类型',
          cmd: String(i + 1),
        }))),
      }
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt > 0) await session.send(`无效选择，请回复序号 1-${suitOptions.length} 或花色符号 ♠/♦/♥/♣（回复 0 或「取消」取消并放回改色牌）`)
        const input = await readInput(suitPanel)
        if (input === null) return fail('操作超时，已取消，改色牌已放回')
        if (isCancelText(input)) return fail('已取消，改色牌已放回')
        let newSuit: number | null = null
        if (/^\d+$/.test(input)) {
          const idx = parseInt(input, 10)
          if (idx >= 1 && idx <= suitOptions.length) newSuit = suitOptions[idx - 1].suit
        } else {
          const sym = parseSuitSymbolInput(input)
          if (sym !== null && suitOptions.some(o => o.suit === sym)) newSuit = sym
        }
        if (newSuit !== null) return applyGroupChange(chosen.groupId, chosen.index, newSuit)
      }
      return fail('连续输入无效，已取消，改色牌已放回')
    }

    await session.send('使用改色牌！请选择操作（回复序号）：\n1. 换一张（直接打出改色牌并摸一张）\n2. 改手牌花色（先列出可选牌，再选新花色）\n3. 改牌组花色（先列出牌组牌与改后牌型，再选新花色）\n0. 取消并放回改色牌')
    const menuPanel: TableChoicePanelView = {
      title: '使用改色牌 · 请选择操作',
      items: choiceItems([
        { label: '换一张', sub: '直接打出改色牌并摸一张', cmd: '1' },
        { label: '改手牌花色', sub: '先列出可选牌，再选新花色', cmd: '2' },
        { label: '改牌组花色', sub: '先列出牌组牌与改后牌型，再选新花色', cmd: '3' },
      ]),
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await session.send('无效选择，请回复序号 1/2/3，或 0 取消并放回改色牌')
      const rawInput = await readInput(menuPanel)
      if (rawInput === null) return fail('操作超时，已取消，改色牌已放回')
      const raw = rawInput

      // 0. 取消并放回
      if (isCancelText(raw)) return fail('已取消，改色牌已放回')

      // 1. 换一张：直接摸一张
      if (raw === '1' || raw === '换一张' || raw === '换') {
        const moved = drawAndPutInPool(game, playerIdx)
        if (!moved) {
          await session.send('牌库已空，对局结束')
          return 'deckEmpty'
        }
        await session.send(`已打出改色牌并摸到 ${formatCardWithSpace(moved)}`)
        return 'ok'
      }

      // 2. 修改手牌花色
      if (raw === '2' || raw === '改手牌' || raw === '手牌') {
        return flowHandChange()
      }
      if (raw.startsWith('2,') || raw.startsWith('2，')) {
        // 兼容旧写法：2,手牌uid,花色序号
        const parts = parseNums(raw.slice(1).replace(/^[,，]/, ''))
        if (parts.length !== 2 || parts.some(n => isNaN(n)) || parts[1] < 0 || parts[1] > 3) {
          return fail('格式错误：建议回复 2 后按列表序号一步步选择（无需一次输入多个参数）；改色牌已放回，可重新使用')
        }
        return applyHandChange(parts[0], parts[1])
      }

      // 3. 修改牌组前4张中的一张花色
      if (raw === '3' || raw === '改牌组' || raw === '牌组') {
        return flowGroupChange()
      }
      if (raw.startsWith('3,') || raw.startsWith('3，')) {
        // 兼容旧写法：3,组id,第几张,花色序号
        const parts = parseNums(raw.slice(1).replace(/^[,，]/, ''))
        if (parts.length !== 3 || parts.some(n => isNaN(n)) || parts[2] < 0 || parts[2] > 3) {
          return fail('格式错误：建议回复 3 后按列表序号一步步选择（无需一次输入多个参数）；改色牌已放回，可重新使用')
        }
        return applyGroupChange(parts[0], parts[1], parts[2])
      }
    }
    return fail('连续输入无效，已取消，改色牌已放回')
  }

  /** 癞子牌交互：换一张 / 复制手牌（不触发胡判） / 补杠（分步选择，可取消并放回） */
  async function handleLai(
    room: Room,
    session: Session,
    game: ShuangLongGame,
    playerIdx: number,
    removedCard: GameCard,
    fromPool: boolean
  ): Promise<FuncHandleStatus> {
    const player = game.players[playerIdx]
    const restore = () => {
      if (fromPool) {
        player.pool = removedCard
        game.huPendingCard = removedCard
      } else {
        player.hand.push(removedCard)
      }
    }
    const fail = async (msg: string): Promise<FuncHandleStatus> => {
      restore()
      await session.send(msg)
      return 'cancelled'
    }
    const uid = room.players[playerIdx]
    /** 面板选项文本仍由 session.prompt 消费 */
    const readInput = async (panel: TableChoicePanelView | null = null): Promise<string | null> =>
      promptChoice(session, uid, panel)
    const canCopy = !game.firstHuOccurred && !player.isHu

    /** 复制一张普通手牌进入摸牌区（不触发胡判定） */
    const doCopy = async (srcCard: GameCard): Promise<FuncHandleStatus> => {
      if (!canCopy) return fail('已经有人胡牌，禁止使用癞子复制手牌，癞子已放回')
      if (!isNormalGameCard(srcCard)) return fail('复制目标必须是非功能普通手牌，操作取消，癞子已放回')
      const copyCard = makeCopyCard(srcCard)
      player.pool = copyCard
      // 规则：癞子复制所得牌不标记 pending、不触发胡判定
      game.huPendingCard = null
      await session.send(`复制成功！${formatCardWithSpace(copyCard)} 已进入摸牌区（复制牌不触发胡判定）`)
      return 'ok'
    }

    /** 将癞子追加到指定牌组补杠（补后摸一张） */
    const doLaiGang = async (group: Group): Promise<FuncHandleStatus> => {
      const groupId = group.groupId
      if (group.cards.length >= 10) return fail('牌组已达上限10张，癞子已放回')
      const test = [...group.cards, removedCard]
      if (!(isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test))) {
        return fail('补杠后牌组不合法（须仍为刻子/顺子/同花），癞子已放回')
      }
      // 同花刻/同花顺补杠可能失去特殊类型（长度倍率双算），需二次确认
      if (addGangLosesSpecialGroup(group.cards, removedCard)) {
        const gLabel = GROUP_TYPE_MAP[group.type] || group.type
        await session.send(`⚠️ 牌组${groupId}（${gLabel}）当前为同花刻/同花顺（长度倍率×2），补杠癞子后将失去该特殊类型，倍率可能变小。是否确认补杠？`)
        const confirmInput = await promptChoice(session, uid, {
          title: '确认补杠？',
          items: [
            { label: '确认补杠', sub: `牌组#${groupId} 将失去${gLabel}特殊类型，倍率可能变小`, cmd: 'y' },
            { label: '取消补杠', sub: '癞子放回，保持牌组不变', cmd: 'n' },
          ],
        })
        if (!confirmInput || confirmInput.toLowerCase() !== 'y') return fail('已取消补杠，癞子已放回')
      }
      const ok = doAddGangWithCard(player, removedCard, groupId)
      if (!ok) return fail('补杠失败，癞子已放回')
      // 补杠后摸一张（杠上开花候选）
      const drawn = drawAndPutInPool(game, playerIdx, true)
      if (!drawn) {
        await session.send('补杠成功，但牌库已空，对局结束')
        return 'deckEmpty'
      }
      const typeLabel = GROUP_TYPE_MAP[group.type] || group.type
      const groupStr = group.cards.map(c => formatCardShort(c)).join(' ')
      await session.send(`补杠成功！牌组${groupId}: ${groupStr}（${group.cards.length}${typeLabel}）；杠后摸到 ${formatCardWithSpace(drawn)}`)
      return 'ok'
    }

    await session.send(`使用癞子！请选择操作（回复序号）：\n1. 换一张（直接打出癞子并摸一张）\n2. 复制手牌（复制一张普通手牌进入摸牌区，不触发胡判定）${canCopy ? '' : '（已有人胡牌，禁止复制）'}\n3. 补杠（将癞子追加到已有牌组，补后摸一张）\n0. 取消并放回癞子`)
    const menuPanel: TableChoicePanelView = {
      title: '使用癞子 · 请选择操作',
      items: choiceItems([
        { label: '换一张', sub: '直接打出癞子并摸一张', cmd: '1' },
        { label: '复制手牌', sub: canCopy ? '复制一张普通手牌进入摸牌区，不触发胡判定' : '已有人胡牌，禁止复制', cmd: '2' },
        { label: '补杠', sub: '将癞子追加到已有牌组，补后摸一张', cmd: '3' },
      ]),
    }

    let choice: number | null = null
    for (let attempt = 0; attempt < 3 && choice === null; attempt++) {
      if (attempt > 0) await session.send('无效选择，请回复序号 1/2/3，或 0 取消并放回癞子')
      const rawInput = await readInput(menuPanel)
      if (rawInput === null) return fail('操作超时，已取消，癞子已放回')
      if (isFuncCancelInput(rawInput)) return fail('已取消，癞子已放回')
      if (/^[123]$/.test(rawInput)) { choice = parseInt(rawInput, 10); break }
      if (rawInput === '换一张' || rawInput === '换') { choice = 1; break }
      if (rawInput === '复制手牌' || rawInput === '复制') { choice = 2; break }
      if (rawInput === '补杠') { choice = 3; break }
      // 兼容旧写法：2,手牌uid / 3,组id（直接指定，无需列表选择）
      if (rawInput.startsWith('2,') || rawInput.startsWith('2，')) {
        const uid = parseInt(rawInput.slice(1).replace(/^[,，]/, '').trim(), 10)
        if (isNaN(uid)) return fail('格式错误：建议回复 2 后按列表序号选择；癞子已放回')
        const srcCard = player.hand.find(c => c.uid === uid)
        if (!srcCard) return fail('手牌中没有该牌，癞子已放回')
        return doCopy(srcCard)
      }
      if (rawInput.startsWith('3,') || rawInput.startsWith('3，')) {
        const gid = parseInt(rawInput.slice(1).replace(/^[,，]/, '').trim(), 10)
        if (isNaN(gid)) return fail('格式错误：建议回复 3 后按列表序号选择；癞子已放回')
        const g = player.groups.find(gr => gr.groupId === gid)
        if (!g) return fail('找不到该牌组，癞子已放回')
        return doLaiGang(g)
      }
    }
    if (choice === null) return fail('连续输入无效，已取消，癞子已放回')

    // 1. 换一张
    if (choice === 1) {
      const moved = drawAndPutInPool(game, playerIdx)
      if (!moved) {
        await session.send('牌库已空，对局结束')
        return 'deckEmpty'
      }
      await session.send(`已打出癞子并摸到 ${formatCardWithSpace(moved)}`)
      return 'ok'
    }

    // 2. 复制一张普通手牌（列出候选 → 回复序号）
    if (choice === 2) {
      if (!canCopy) return fail('已经有人胡牌，禁止使用癞子复制手牌，癞子已放回')
      const targets = [...player.hand].filter(c => isNormalGameCard(c)).sort((a, b) => a.uid - b.uid)
      if (targets.length === 0) return fail('手牌中没有可复制的普通手牌（功能牌不可复制），癞子已放回')
      if (targets.length === 1) return doCopy(targets[0])
      const lines = targets.map((c, i) => `${i + 1}. ${formatCandidateCard(c)}`)
      await session.send([
        `请选择要复制的普通手牌（回复序号 1-${targets.length}；回复 0 或「取消」取消并放回癞子）：`,
        ...lines,
      ].join('\n'))
      const copyPanel: TableChoicePanelView = {
        title: '癞子 · 选择要复制的普通手牌',
        items: choiceItems(targets.map((c, i) => ({ label: `手牌 ${i + 1}`, sub: formatCandidateCard(c), cmd: String(i + 1) }))),
      }
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt > 0) await session.send(`无效选择，请回复序号 1-${targets.length}（回复 0 或「取消」取消并放回癞子）`)
        const input = await readInput(copyPanel)
        if (input === null) return fail('操作超时，已取消，癞子已放回')
        if (isFuncCancelInput(input)) return fail('已取消，癞子已放回')
        if (/^\d+$/.test(input)) {
          const n = parseInt(input, 10)
          if (n >= 1 && n <= targets.length) return doCopy(targets[n - 1])
          // 超出序号范围时兼容按 uid 匹配
          const byUid = targets.find(c => c.uid === n)
          if (byUid) return doCopy(byUid)
        }
      }
      return fail('连续输入无效，已取消，癞子已放回')
    }

    // 3. 癞子补杠：列出可补杠牌组 → 回复序号
    const validGroups = player.groups
      .filter(g => g.cards.length < 10 && (
        isKeziCards([...g.cards, removedCard]) || isShunziCards([...g.cards, removedCard]) || isTonghuaCards([...g.cards, removedCard])
      ))
      .sort((a, b) => a.groupId - b.groupId)
    if (validGroups.length === 0) return fail('没有可补杠的牌组（癞子追加后须仍为刻子/顺子/同花），癞子已放回')
    // 无论可补杠牌组数量（含仅一个）都列出候选，由玩家点选/回复序号确认，不自动执行补杠
    const gLines = validGroups.map((g, i) => `${i + 1}. 牌组#${g.groupId}（${GROUP_TYPE_MAP[g.type] || g.type}x${g.cards.length}）`)
    await session.send([
      `请选择要补杠的牌组（回复序号 1-${validGroups.length}；回复 0 或「取消」取消并放回癞子）：`,
      ...gLines,
    ].join('\n'))
    const gangPanel: TableChoicePanelView = {
      title: '癞子补杠 · 选择牌组',
      items: choiceItems(validGroups.map((g, i) => ({
        label: `牌组 #${g.groupId}`,
        sub: `${GROUP_TYPE_MAP[g.type] || g.type}x${g.cards.length}`,
        cmd: String(i + 1),
      }))),
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await session.send(`无效选择，请回复序号 1-${validGroups.length}（回复 0 或「取消」取消并放回癞子）`)
      const input = await readInput(gangPanel)
      if (input === null) return fail('操作超时，已取消，癞子已放回')
      if (isFuncCancelInput(input)) return fail('已取消，癞子已放回')
      if (/^\d+$/.test(input)) {
        const n = parseInt(input, 10)
        if (n >= 1 && n <= validGroups.length) return doLaiGang(validGroups[n - 1])
        const byId = validGroups.find(g => g.groupId === n)
        if (byId) return doLaiGang(byId)
      }
    }
    return fail('连续输入无效，已取消，癞子已放回')
  }

  /**
   * 单人高级 AI 吃/碰后的回合续行：不摸牌，直接打出一张（手牌多一张，需弃一张结束回合）
   */
  async function aiFollowupDiscard(room: Room, ctx: Context, playerIdx: number): Promise<void> {
    const game = room.game
    if (!game) return
    const player = game.players[playerIdx]
    let uid: number | null = null
    if (room.aiLevel === 'advanced') uid = pickBestDiscardUid(game, playerIdx)
    if (uid === null) {
      const normal = player.hand.find(c => c.func === null)
      if (normal) uid = normal.uid
    }
    if (uid !== null) {
      const res = playerDoDiscard(game, playerIdx, false, uid, undefined, room.players[playerIdx])
      await handleGameResult(room, ctx, res)
      return
    }
    // 兜底：手牌全是功能牌（极端情况）→ 弃置功能牌并摸一张后打出
    const funcCard = player.hand.find(c => c.func === 'lai') || player.hand.find(c => c.func === 'chance' || c.func === 'changeColor')
    if (funcCard) {
      const idx = player.hand.findIndex(c => c.uid === funcCard.uid)
      if (idx !== -1) player.hand.splice(idx, 1)
      const drawn = drawAndPutInPool(game, playerIdx)
      if (!drawn) {
        await endGame(room, ctx)
        return
      }
      const res = playerDoDiscard(game, playerIdx, true, undefined, undefined, room.players[playerIdx])
      await handleGameResult(room, ctx, res)
      return
    }
    if (isGameOver(game)) await endGame(room, ctx)
  }

  /**
   * 对局结果统一调度：
   * 分支一（无 type 字段）：来自 runPlayerTurn / playerDo* 的手动回合结果
   * 分支二（有 type 字段）：来自 runHuPlayerTurn 的胡牌玩家自动回合结果
   */
  async function handleGameResult(room: Room, ctx: Context, result: any) {
    // 结算中/已结束：丢弃并发的旧回合链，避免重复推进与覆盖结算画面
    if (room.ending) return
    if (result.done) {
      if (result.msg) await broadcastRoomMessage(room, ctx, result.msg)
      if (room.game && isGameOver(room.game)) {
        await endGame(room, ctx)
      }
      return
    }

    const game = room.game
    if (!game) return
    logger.info(`[handleGameResult] result.type=${result.type}, done=${result.done}, skipNextTurn=${result.skipNextTurn}, waiting=${game.waitingOperateUids}`)

    // =====================================================================
    // 分支一：手动回合结果
    // =====================================================================
    if (!result.type) {
      // ① 自摸胡牌确认（AI 直接结算；真人等待双龙胡/双龙过确认）
      if (result.huResult && result.huResult.canHu && game.isZiMo) {
        const playerIdx = game.currentPlayerIndex
        const playerUid = room.players[playerIdx]
        const isSelfAI = room.isSingleMode && playerIdx !== 0
        logger.info(`[handleGameResult] 玩家${playerUid} 自摸胡，倍率×${result.huResult.maxMulti}，isAI=${isSelfAI}`)
        if (isSelfAI) {
          const p = game.players[playerIdx]
          p.isHu = true
          p.pool = null
          game.huPendingCard = null
          if (!game.firstHuOccurred) game.firstHuOccurred = true
          await handleHuResult(room, ctx, result.huResult, playerIdx, true)
          if (isGameOver(game)) {
            await endGame(room, ctx)
          } else {
            game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
            await executeCurrentTurn(room, ctx)
          }
          return
        }
        room.pendingHuConfirmUid = playerUid
        const img = await renderTableViewImage(ctx, config, room, playerIdx, { showOps: true })
        if (img) {
          safeSendPrivateMessage(playerUid, img, ctx)
          return
        }
        const handView = getFullGameView(room, playerIdx)
        const opsView = getPlayerOperations(room, playerIdx)
        safeSendPrivateMessage(playerUid, `${handView}\n\n${opsView}`, ctx)
        return
      }

      // ② 等待响应（别人打出牌，玩家可吃碰杠胡）
      if (game.waitingOperateUids !== null) {
        if (result.msg) {
          const srcIdx = game.currentPlayerIndex
          let msg = result.msg
          if (msg.startsWith('打出 ') && room.players[srcIdx]) {
            msg = `玩家 ${room.players[srcIdx]} ${msg}`
          }
          logger.info(`[handleGameResult] 等待响应消息: ${msg}`)
          await broadcastRoomMessage(room, ctx, msg)
        }
        room.pendingCandidateUids = game.waitingOperateUids
          .map(idx => room.players[idx])
          .filter(uid => uid && uid !== '')
        logger.info(`[handleGameResult] 设置候选: ${room.pendingCandidateUids}`)
        room.pendingSourcePlayerUid = room.players[game.currentPlayerIndex] || null
        room.pendingSourcePlayerIdx = game.currentPlayerIndex
        room.pendingCardUid = game.huPendingCard?.uid ?? null
        room.pendingChoices.clear()

        // 已胡玩家点炮胡：规则「胡牌后只要胡牌判定成功，自动胡牌」，无需询问直接提交胡/过
        if (room.pendingCandidateUids && game.lastDiscardedCard) {
          const srcCard = game.lastDiscardedCard
          for (const uid of room.pendingCandidateUids) {
            const idx = getPlayerIdx(room, uid)
            if (idx === -1 || !game.players[idx].isHu) continue
            const canHu = checkPlayerHu(game, idx, srcCard.func === 'lai').canHu
            room.pendingChoices.set(uid, { playerUid: uid, op: canHu ? 'hu' : 'pass' })
          }
        }

        if (!room.pendingCandidateUids || room.pendingCandidateUids.length === 0) {
          setGameWaitingSelect(game, null)
          if (isGameOver(game)) {
            await endGame(room, ctx)
            return
          }
          game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
          await executeCurrentTurn(room, ctx)
          return
        }

        // 单人模式：AI 候选默认行为
        //   easy  → 全部自动过（保留原语义）
        //   advanced → 真正决策：按"胡>杠>碰>吃>过"评估每个 AI 的最优动作
        if (room.isSingleMode && room.pendingCandidateUids) {
          for (const uid of room.pendingCandidateUids) {
            const idx = getPlayerIdx(room, uid)
            if (idx !== -1 && idx !== 0 && !room.pendingChoices.has(uid)) {
              if (room.aiLevel === 'advanced') {
                const sourceCard = game.lastDiscardedCard
                if (!sourceCard) {
                  room.pendingChoices.set(uid, { playerUid: uid, op: 'pass' })
                } else {
                  const decision = aiEvaluateResponseAction(game, idx, sourceCard, room.pendingSourcePlayerIdx ?? idx)
                  room.pendingChoices.set(uid, { playerUid: uid, op: decision.op, params: decision.params })
                  if (decision.op !== 'pass') {
                    await broadcastRoomMessage(room, ctx, `玩家 ${uid} 选择 ${decision.op === 'mingGang' ? '明杠' : decision.op === 'hu' ? '胡牌' : decision.op === 'peng' ? '碰牌' : decision.op === 'chi' ? '吃牌' : '过'}`)
                  }
                }
              } else {
                room.pendingChoices.set(uid, { playerUid: uid, op: 'pass' })
              }
            }
          }
        }

        // 仅有"过"可用的玩家自动过，并从候选列表移除
        if (room.pendingCandidateUids) {
          for (const uid of room.pendingCandidateUids) {
            if (room.pendingChoices.has(uid)) continue // 已提交/已自动处理（如已胡自动胡）的不再覆盖
            const idx = getPlayerIdx(room, uid)
            if (idx === -1) continue
            const opsStr = getPlayerOperations(room, idx)
            const onlyPass = opsStr.includes('可用操作：') && opsStr.includes('过') && !opsStr.includes('胡') && !opsStr.includes('碰') && !opsStr.includes('吃') && !opsStr.includes('明杠')
            if (onlyPass || opsStr === '可用操作：\n无' || opsStr === '可用操作：\n过') {
              room.pendingChoices.set(uid, { playerUid: uid, op: 'pass' })
              room.pendingCandidateUids = room.pendingCandidateUids.filter(u => u !== uid)
            }
          }
        }

        if (allCandidatesResponded(room)) {
          await resolveAndExecute(room, ctx)
          return
        }

        // 候选名单（谁能吃/碰/杠/胡）由手牌推得，属于私密信息，群里只做匿名提示
        await broadcastRoomMessage(room, ctx, '等待玩家响应中（请相关玩家查看私聊操作）')
        for (const uid of room.pendingCandidateUids) {
          if (!room.pendingChoices.has(uid)) {
            const idx = getPlayerIdx(room, uid)
            if (idx !== -1) {
              const isRealPlayer = !room.isSingleMode || idx === 0
              if (isRealPlayer) {
                const prompt = '有操作待响应，请查看'
                const img = await renderTableViewImage(ctx, config, room, idx, { prompt, showOps: true })
                if (img) {
                  safeSendPrivateMessage(uid, img, ctx)
                } else {
                  const handView = getFullGameView(room, idx)
                  const opsView = getPlayerOperations(room, idx)
                  safeSendPrivateMessage(uid, `${prompt}：\n${handView}\n\n${opsView}`, ctx)
                }
              }
            }
          }
        }
        return
      }

      // ③ 游戏结束（先广播本次操作消息再结算）
      if (isGameOver(game)) {
        if (result.msg) {
          let msg = result.msg
          if (msg.startsWith('打出 ') && game.lastDiscardedCard) {
            const n = game.players.length
            const srcIdx = (game.currentPlayerIndex - 1 + n) % n
            if (room.players[srcIdx]) msg = `玩家 ${room.players[srcIdx]} ${msg}`
          }
          await broadcastRoomMessage(room, ctx, msg)
        }
        await endGame(room, ctx)
        return
      }

      // ④ 普通消息（如出牌成功、操作成功等）
      if (result.msg) {
        // 引擎里带「请出牌 / 请操作」的回执是发给行动者本人的私聊提示，群聊只保留匿名公开事件
        const privateActionNotices: Record<string, string> = {
          '吃牌成功，请出牌': '吃牌成功',
          '碰牌成功，请出牌': '碰牌成功',
          '明杠成功，摸牌区获得新牌，请打出一张': '明杠成功',
          '暗杠成功，摸牌区获得新牌，请操作': '暗杠成功',
          '补杠成功，摸牌区获得新牌，请操作': '补杠成功',
        }
        const notice = privateActionNotices[result.msg]
        if (notice) {
          await broadcastRoomMessage(room, ctx, notice)
        } else {
          let msg = result.msg
          if (msg.startsWith('打出 ') && game.lastDiscardedCard) {
            const n = game.players.length
            const srcIdx = (game.currentPlayerIndex - 1 + n) % n
            if (room.players[srcIdx]) msg = `玩家 ${room.players[srcIdx]} ${msg}`
          }
          await broadcastRoomMessage(room, ctx, msg)
        }
      }

      // ⑤ 操作后仍处于玩家回合：真人推送状态并等待操作；AI 自动续行
      if (result.skipNextTurn && !isGameOver(game) && game.waitingOperateUids === null && room.pendingHuConfirmUid === null && room.huPlayerPendingChoice === null) {
        const pIdx = game.currentPlayerIndex
        const playerUid = room.players[pIdx]
        const isAI = room.isSingleMode && pIdx !== 0
        if (isAI) {
          if (game.players[pIdx].pool) {
            // 明杠后已有杠后摸牌：继续 AI 回合（复用摸牌区牌，不再摸牌）
            await executeCurrentTurn(room, ctx)
          } else {
            // 吃/碰后手牌多一张且不摸牌：AI 直接弃一张结束回合
            await aiFollowupDiscard(room, ctx, pIdx)
          }
          return
        }
        if (playerUid) {
          const img = await renderTableViewImage(ctx, config, room, pIdx, { showOps: true })
          if (img) {
            safeSendPrivateMessage(playerUid, img, ctx)
          } else {
            const handView = getFullGameView(room, pIdx)
            const opsView = getPlayerOperations(room, pIdx)
            safeSendPrivateMessage(playerUid, `${handView}\n\n${opsView}`, ctx)
          }
        }
        return
      }

      // ⑥ 继续下一回合
      if (!result.skipNextTurn && !isGameOver(game) && game.waitingOperateUids === null && room.pendingHuConfirmUid === null && room.huPlayerPendingChoice === null) {
        await executeCurrentTurn(room, ctx)
      }
      return
    }

    // =====================================================================
    // 分支二：胡牌玩家自动回合结果
    // =====================================================================
    const resultType = result.type

    // ---------- 机会牌 ----------
    if (resultType === 'chance') {
      const playerIdx = game.currentPlayerIndex
      const playerUid = room.players[playerIdx]
      room.huPlayerPendingChoice = {
        playerUid,
        type: 'chance',
        candidates: result.candidates,
        changeCard: result.card,
      }
      const candidatesList = result.candidates as any[]
      const candidateMsg = candidatesList.map((info: any, idx: number) => {
        const card = info.card as GameCard
        const cardStr = formatCardWithSpace(card)
        const huStr = info.canHu ? `可胡(×${info.huResult?.maxMulti})` : '不可胡'
        const gangStr = info.canGang ? '可补杠' : '不可补杠'
        return `${idx + 1}. ${cardStr} ${huStr} ${gangStr}`
      }).join('\n')
      const prompt = `摸到机会牌，请回复序号 1~${candidatesList.length} 选择一张候选牌（发送「双龙胡牌选择 列表」可重看候选）：\n${candidateMsg}`
      const img = await renderTableViewImage(ctx, config, room, playerIdx, { prompt, showOps: true })
      if (img) {
        safeSendPrivateMessage(playerUid, img, ctx)
      } else {
        const handView = getFullGameView(room, playerIdx)
        safeSendPrivateMessage(playerUid, `${handView}\n\n${prompt}`, ctx)
      }
      if (!room.isSingleMode) {
        await broadcastRoomMessage(room, ctx, `玩家 ${playerUid} 摸到机会牌，请查看私聊选择。`)
      }
      return
    }

    // ---------- 改色牌（胡牌后自动回合：可改牌组时只能改牌组；不可用时兜底「换一张」） ----------
    if (resultType === 'changeColor') {
      const playerIdx = game.currentPlayerIndex
      const playerUid = room.players[playerIdx]
      const player = game.players[playerIdx]
      room.huPlayerPendingChoice = {
        playerUid,
        type: 'changeColor',
        changeCard: result.card,
      }
      const unavailableReason = describeHuColorGroupUnavailable(player)
      if (unavailableReason) {
        // 改牌组不可用：兜底「换一张」（弃置改色牌并摸一张，继续自动流程）
        player.pool = null
        room.huPlayerPendingChoice = null
        game.huPendingCard = null
        const drawn = drawOne(game)
        if (!drawn) {
          await endGame(room, ctx)
          return
        }
        const idx = player.hand.findIndex(c => c.uid === drawn.uid)
        if (idx !== -1) player.hand.splice(idx, 1)
        await safeSendPrivateMessage(playerUid, `摸到改色牌：${unavailableReason}，改牌组不可用，已按「换一张」兜底：打出改色牌并摸到 ${formatCardWithSpace(drawn)}`, ctx)
        const nextResult = runHuPlayerTurn(game, playerIdx, drawn)
        await handleGameResult(room, ctx, nextResult)
        return
      }
      // 把「改牌组 → 选字母 → 选花色」三级文字流程铺成可点击面板
      const { choices: huColorChoices } = buildColorGroupChoices(player)
      if (huColorChoices.length === 1) {
        room.huPlayerPendingChoice!.selectedColorCard = { groupId: huColorChoices[0].groupId, index: huColorChoices[0].index }
        emitPrompt(playerUid, buildHuColorSuitPanel(huColorChoices[0]))
      } else {
        emitPrompt(playerUid, buildHuColorPickPanel(huColorChoices))
      }
      const prompt = `使用改色牌！（已胡后只可改牌组，不可改手牌、不可换一张）\n· QQ 端发送「双龙胡牌选择 改牌组」列出可改色的牌，回复字母选牌后再按提示回复序号/花色符号选新花色（★=提升牌组类型，改后摸一张）\n（无可用改牌组时才会自动按「换一张」兜底）`
      const img = await renderTableViewImage(ctx, config, room, playerIdx, { prompt, showOps: true })
      if (img) {
        safeSendPrivateMessage(playerUid, img, ctx)
      } else {
        const handView = getFullGameView(room, playerIdx)
        safeSendPrivateMessage(playerUid, `${handView}\n\n${prompt}`, ctx)
      }
      if (!room.isSingleMode) {
        await broadcastRoomMessage(room, ctx, `玩家 ${playerUid} 摸到改色牌，请查看私聊选择。`)
      }
      return
    }

    // ---------- 需要玩家选择（胡 vs 补杠，或补杠 vs 打出） ----------
    if (resultType === 'needChoice' || resultType === 'needGangChoice') {
      const playerIdx = game.currentPlayerIndex
      const playerUid = room.players[playerIdx]
      // needGangChoice 返回值本身不带 canGang 字段：该分支语义即"可补杠、不可胡"
      const canHu = resultType === 'needChoice' ? true : !!result.canHu
      const canGang = resultType === 'needGangChoice' ? true : !!result.canGang
      const pendingCard = result.pendingCard as GameCard | undefined
      let gangGroupId: number | undefined
      if (canGang && pendingCard) {
        for (const g of game.players[playerIdx].groups) {
          if (g.cards.length >= 10) continue
          const test = [...g.cards, pendingCard]
          if (isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test)) {
            gangGroupId = g.groupId
            break
          }
        }
      }
      room.huPlayerPendingChoice = {
        playerUid,
        type: 'huGang',
        pendingCard,
        canHu,
        canGang,
        gangGroupId,
        isResponse: false,
      }
      const options: string[] = []
      if (canHu) options.push('胡')
      if (canGang) options.push('补杠')
      if (!canHu) options.push('打出')
      const optionText = options.join('、')
      const prompt = `请选择：${optionText}，使用"双龙胡牌选择 <选项>"${canGang ? '（补杠请点选候选项或发送「双龙补杠 <序号>」）' : ''}`
      const img = await renderTableViewImage(ctx, config, room, playerIdx, { prompt, showOps: true })
      if (img) {
        safeSendPrivateMessage(playerUid, img, ctx)
      } else {
        const handView = getFullGameView(room, playerIdx)
        safeSendPrivateMessage(playerUid, `${handView}\n\n${prompt}`, ctx)
      }
      if (!room.isSingleMode) {
        await broadcastRoomMessage(room, ctx, `玩家 ${playerUid} 需要做出选择，请查看私聊。`)
      }
      return
    }

    // ---------- 自动胡牌 ----------
    if (resultType === 'autoHu') {
      const playerIdx = game.currentPlayerIndex
      // D类：胡牌玩家自己摸牌后自动胡 → 自摸（其余三家支付）
      await handleHuResult(room, ctx, result.huResult, playerIdx, true)
      game.players[playerIdx].pool = null
      if (isGameOver(game)) {
        await endGame(room, ctx)
      } else {
        game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
        await executeCurrentTurn(room, ctx)
      }
      return
    }

    // ---------- 自动打出（弃置摸牌）→ 进入统一响应窗口 ----------
    if (resultType === 'autoDiscard') {
      const playerIdx = game.currentPlayerIndex
      const outCard = result.card
      game.players[playerIdx].pool = null
      if (outCard) {
        game.huPendingCard = null
        const resp = openDiscardResponse(game, playerIdx, outCard, room.players[playerIdx])
        await handleGameResult(room, ctx, resp)
      } else if (isGameOver(game)) {
        await endGame(room, ctx)
      } else {
        game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
        await executeCurrentTurn(room, ctx)
      }
      return
    }

    // ---------- 游戏结束 ----------
    if (resultType === 'gameOver') {
      await endGame(room, ctx)
      return
    }

    // ---------- 兜底 ----------
    if (result.msg) {
      await broadcastRoomMessage(room, ctx, result.msg)
    }
    if (result.skipNextTurn) {
      return
    }
    if (!isGameOver(game) && game.waitingOperateUids === null && room.pendingHuConfirmUid === null && room.huPlayerPendingChoice === null) {
      await executeCurrentTurn(room, ctx)
    } else {
      // 仍有挂起状态但无法继续：强制清理并切换到下家
      logger.warn('[handleGameResult] 检测到异常挂起状态，强制清理')
      setGameWaitingSelect(game, null)
      clearPendingState(room)
      game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
      await executeCurrentTurn(room, ctx)
    }
  }

  /** 番型明细展示：动态番（最小/最大叠花等）按当前玩家实时倍率显示，静态番用 rate；确保明细相乘与总倍率一致 */
  function describeFanItems(fans: FanItem[] | null | undefined, game: ShuangLongGame, player: ShuangLongPlayer): string {
    return (fans || []).map(f => {
      const rate = f.getDynamicRate ? f.getDynamicRate(game, player) : f.rate
      return `${f.name}×${rate}`
    }).join(' ')
  }

  /** 处理胡牌结果：计分与广播（D类口径，结算规则见 score.ts）；单人/高级模式同样计本局分数，但不入排行榜 */
  async function handleHuResult(room: Room, ctx: Context, huRes: HuDetectResult, huPlayerIdx: number, isZiMo: boolean, discarderIdx?: number) {
    const isAdvanced = room.aiLevel === 'advanced'
    const isUnranked = room.isSingleMode || isAdvanced
    // 构建番型展示（两种模式都展示）
    const gameRef = room.game
    const huPlayer = gameRef ? gameRef.players[huPlayerIdx] : undefined
    if (huPlayer) huPlayer.huCount = (huPlayer.huCount || 0) + 1
    // 记录最近一次胡牌（单局结束后渲染终局排行结算图片：胡牌者/总倍率/牌型标签/胡的牌）
    if (gameRef) {
      const huNames: string[] = []
      for (const f of (huRes.hitBig || [])) if (f && f.name) huNames.push(f.name)
      for (const f of (huRes.hitSmall || [])) if (f && f.name) huNames.push(f.name)
      for (const g of (huRes.groupHitSingles || [])) for (const f of (g.fans || [])) if (f && f.name) huNames.push(f.name)
      room.lastHuInfo = {
        playerIdx: huPlayerIdx,
        multi: huRes.maxMulti || 0,
        isZiMo,
        names: Array.from(new Set(huNames)),
        winCard: gameRef.huPendingCard || undefined,
      }
    }
    const bigNames = describeFanItems(huRes.hitBig, gameRef!, huPlayer as ShuangLongPlayer)
    const smallNames = describeFanItems(huRes.hitSmall, gameRef!, huPlayer as ShuangLongPlayer)
    const groupNames = (huRes.groupHitSingles || []).map(g => `组${g.groupId}:${describeFanItems(g.fans, gameRef!, huPlayer as ShuangLongPlayer)}`).join(' ')
    const fanCount = countHuFanItems(huRes)
    const huName = room.players[huPlayerIdx]
    let msg: string
    {
      const modeConfig = room.mode === 'withColor' ? config.withColor : config.withoutColor
      const baseScore = modeConfig.baseScore
      const multi = Math.min(huRes.maxMulti || 0, modeConfig.maxMultiCap)
      const score = baseScore * multi

      const settle = settleHuScore({
        scores: room.scores,
        huPlayerIdx,
        isZiMo,
        discarderIdx,
        score,
      })
      if (!settle.ok) {
        logger.warn(`[handleHuResult] 放炮但出牌方索引无效 discarderIdx=${discarderIdx}，退回均摊`)
      }
      const payerDesc = (!isZiMo && settle.ok && discarderIdx !== undefined)
        ? `${room.players[discarderIdx]} 支付 ${score}`
        : settle.payerDesc
      const scoreBoard = room.players.map((p, i) => `${p} ${room.scores[i]}`).join(' ｜ ')
      const unrankedTag = isUnranked
        ? `（${isAdvanced ? '高级模式' : '单人模式'} · 仅本局计分，不计入排行榜）`
        : ''
      msg = `胡牌！${huName} ${isZiMo ? '自摸胡' : '放炮胡'}${unrankedTag}（总胡分 ${score} = 底分 ${baseScore} × 倍率 ×${multi} · 番型数 ${fanCount}）\n${payerDesc}，${huName} +${settle.huGain}\n大番：${bigNames || '无'}\n小番：${smallNames || '无'}\n单组番：${groupNames || '无'}\n当前比分：${scoreBoard}`
    }
    // 大番特效卡（静态图片）：图片模式开启时，胡出大番先发特效卡（同时命中多个大番自动分屏，最多 5 屏），再发胡牌消息
    if (activeConfig && activeConfig.imageView) {
      const rawFans = (huRes.hitBigAll && huRes.hitBigAll.length ? huRes.hitBigAll : (huRes.hitBig || []))
        .filter(f => f && f.name)
      const seenNames = new Set<string>()
      const fxFans: BigFanEffectItem[] = []
      for (const f of rawFans) {
        if (seenNames.has(f.name)) continue
        seenNames.add(f.name)
        const rate = f.getDynamicRate && gameRef
          ? f.getDynamicRate(gameRef, huPlayer as ShuangLongPlayer)
          : f.rate
        fxFans.push({ name: f.name, rate })
      }
      if (fxFans.length) {
        const caster = `${room.players[huPlayerIdx] || `玩家${huPlayerIdx}`} · ${isZiMo ? '自摸' : '放炮'}`
        // 接口事件：把大番特效页交给外部接口投屏
        if (stageSink) {
          try {
            const players = room.players.filter(uid => !isAiUid(uid))
            emitStage({ type: 'bigFan', roomId: room.roomId, players, html: buildBigFanEffectHTML({ fans: fxFans, caster }) })
          } catch { /* 特效上报失败不影响 QQ 图片流程 */ }
        }
        let fxImg: string | null = null
        try {
          fxImg = await renderBigFanEffectImage(ctx, fxFans, caster)
        } catch { /* ignore */ }
        if (fxImg) await broadcastRoomMessage(room, ctx, fxImg)
      }
    }
    await broadcastRoomMessage(room, ctx, msg)
  }

  /** 单人模式下已胡 AI 的自动摸打回合（自动处理机会/改色/胡/补杠/打出，不产生人工交互） */
  async function runAIAutoTurn(room: Room, ctx: Context): Promise<void> {
    const game = room.game
    if (!game) return
    const playerIdx = game.currentPlayerIndex
    const player = game.players[playerIdx]
    let result = runHuPlayerTurn(game, playerIdx)
    let guard = 0
    while (guard++ < 200) {
      if (guard > 1) {
        // 补杠/机会牌/改色后同回合继续摸打：每次追加摸牌也留 1 秒间隔
        await sleep(HU_AUTO_DELAY_MS)
        if (room.ending || room.game !== game) return
        if (game.currentPlayerIndex !== playerIdx) return
      }
      if (result.type === 'gameOver') {
        await endGame(room, ctx)
        return
      }
      if (result.type === 'autoHu') {
        await handleHuResult(room, ctx, result.huResult, playerIdx, true)
        if (isGameOver(game)) {
          await endGame(room, ctx)
        } else {
          game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
          await executeCurrentTurn(room, ctx)
        }
        return
      }
      if (result.type === 'autoDiscard') {
        const card = result.card
        if (!card) {
          if (isGameOver(game)) {
            await endGame(room, ctx)
          } else {
            game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
            await executeCurrentTurn(room, ctx)
          }
          return
        }
        player.pool = null
        game.huPendingCard = null
        const resp = openDiscardResponse(game, playerIdx, card, room.players[playerIdx])
        await handleGameResult(room, ctx, resp)
        return
      }
      if (result.type === 'chance') {
        const candidates = result.candidates || []
        if (candidates.length === 0) {
          player.pool = null
          if (isGameOver(game)) {
            await endGame(room, ctx)
          } else {
            game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
            await executeCurrentTurn(room, ctx)
          }
          return
        }
        // 优先能胡（最高倍率），其次可补杠，否则取第一张
        const sorted = [...candidates].sort((a, b) => {
          if (a.canHu !== b.canHu) return a.canHu ? -1 : 1
          if (a.canHu && b.canHu) return (b.huResult?.maxMulti || 0) - (a.huResult?.maxMulti || 0)
          if (a.canGang !== b.canGang) return a.canGang ? -1 : 1
          return 0
        })
        const chosen = sorted[0]
        const others = candidates.filter(c => c.card.uid !== chosen.card.uid).map(c => c.card)
        game.pool.push(...others)
        // 机会牌本身弃置，选中牌作为本回合摸牌继续自动流程
        player.pool = null
        result = runHuPlayerTurn(game, playerIdx, chosen.card)
        continue
      }
      if (result.type === 'changeColor') {
        // 已胡后规则：可改牌组时只能改牌组（改后摸一张）；改牌组不可用时兜底「换一张」（弃置改色牌并摸一张）
        const { choices } = buildColorGroupChoices(player)
        player.pool = null
        game.huPendingCard = null
        if (choices.length > 0) {
          // 选改后牌型最优的一处改色（priority 越小档位越高），同档按牌组/牌序稳定取
          const sorted = [...choices].sort((a, b) =>
            a.suitOptions[0].priority - b.suitOptions[0].priority
            || a.groupId - b.groupId
            || a.index - b.index)
          const pick = sorted[0]
          const opt = pick.suitOptions[0]
          const grp = player.groups.find(g => g.groupId === pick.groupId)
          if (grp) {
            grp.cards[pick.index].suit = opt.suit as Suit
            recomputeGroupType(grp)
          }
        }
        const drawn = drawOne(game)
        if (!drawn) {
          await endGame(room, ctx)
          return
        }
        const hi = player.hand.findIndex(c => c.uid === drawn.uid)
        if (hi !== -1) player.hand.splice(hi, 1)
        result = runHuPlayerTurn(game, playerIdx, drawn)
        continue
      }
      if (result.type === 'needChoice' || result.type === 'needGangChoice') {
        const card = result.pendingCard
        if (!card) {
          player.pool = null
          if (isGameOver(game)) {
            await endGame(room, ctx)
          } else {
            game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
            await executeCurrentTurn(room, ctx)
          }
          return
        }
        // 能胡则自动胡（needChoice 表示可胡或可补杠）
        if (result.type === 'needChoice' && result.canHu) {
          const huRes = checkPlayerHu(game, playerIdx, false)
          if (huRes.canHu) {
            player.pool = null
            game.huPendingCard = null
            await handleHuResult(room, ctx, huRes, playerIdx, true)
            if (isGameOver(game)) {
              await endGame(room, ctx)
            } else {
              game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
              await executeCurrentTurn(room, ctx)
            }
            return
          }
        }
        // 可补杠时优先补杠（不失去同花特殊类型）
        let gangDone = false
        for (const g of player.groups) {
          if (g.cards.length >= 10) continue
          const test = [...g.cards, card]
          if (!(isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test))) continue
          if (addGangLosesSpecialGroup(g.cards, card)) continue
          if (doAddGangWithCard(player, card, g.groupId)) {
            player.pool = null
            game.huPendingCard = null
            const prevIdx = game.currentPlayerIndex
            game.currentPlayerIndex = playerIdx
            let drawn: GameCard | null
            try {
              drawn = drawOne(game, { afterGang: true })
            } finally {
              game.currentPlayerIndex = prevIdx
            }
            if (!drawn) {
              await endGame(room, ctx)
              return
            }
            // drawOne 已把牌加入手牌，移出后交给 runHuPlayerTurn 作为 pending 牌
            const hi = player.hand.findIndex(c => c.uid === drawn!.uid)
            if (hi !== -1) player.hand.splice(hi, 1)
            result = runHuPlayerTurn(game, playerIdx, drawn)
            gangDone = true
            break
          }
        }
        if (gangDone) continue
        // 不补杠则打出，进入响应窗口（由 openDiscardResponse 统一广播出牌消息）
        player.pool = null
        game.huPendingCard = null
        const resp = openDiscardResponse(game, playerIdx, card, room.players[playerIdx])
        await handleGameResult(room, ctx, resp)
        return
      }
      break
    }
    // 兜底：清理挂起状态并切换下家
    if (isGameOver(game)) {
      await endGame(room, ctx)
      return
    }
    clearPendingState(room)
    setGameWaitingSelect(game, null)
    game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
    await executeCurrentTurn(room, ctx)
  }

  /** 执行当前玩家回合：胡牌玩家自动摸打 / AI 回合 / 玩家手动回合 */
  async function executeCurrentTurn(room: Room, ctx: Context) {
    const game = room.game
    if (!game || room.ending) return
    const pIdx = game.currentPlayerIndex
    const player = game.players[pIdx]
    const isAI = room.isSingleMode && pIdx !== 0
    logger.info(`[executeCurrentTurn] 开始回合，玩家${pIdx} (${room.players[pIdx] || 'AI'}), isAI=${isAI}, isHu=${player.isHu}, 剩余牌=${game.pool.length}`)

    try {
      if (isAI) {
        // AI 回合留 1 秒间隔：等待期间若对局被重置/结束或轮次已变化则放弃执行
        await sleep(AI_TURN_DELAY_MS)
        if (room.ending || room.game !== game) return
        if (game.currentPlayerIndex !== pIdx) return
      } else if (player.isHu) {
        // 已胡真人自动摸打同样留 1 秒间隔：等待期间若对局被重置/结束或轮次已变化则放弃执行
        await sleep(HU_AUTO_DELAY_MS)
        if (room.ending || room.game !== game) return
        if (game.currentPlayerIndex !== pIdx) return
      }
      if (player.isHu) {
        // 已胡 AI：自动处理机会/改色/胡/补杠/打出，不弹人工交互
        if (isAI) {
          logger.info(`[executeCurrentTurn] 已胡 AI 玩家自动摸打`)
          await runAIAutoTurn(room, ctx)
          return
        }
        // 已胡真人玩家：自动摸打（遇到功能牌/选择时通过双龙胡牌选择交互）
        logger.info(`[executeCurrentTurn] 玩家已胡牌，执行胡牌自动摸打`)
        const result = runHuPlayerTurn(game, pIdx)
        logger.info(`[executeCurrentTurn] runHuPlayerTurn 返回: ${JSON.stringify(result)}`)
        await handleGameResult(room, ctx, result)
        return
      }
      if (isAI) {
        // AI 玩家回合：高级版走 runAdvancedAIPlayerTurn（会胡、会碰杠、用功能牌）
        logger.info(`[executeCurrentTurn] AI 玩家回合（aiLevel=${room.aiLevel || 'easy'}）`)
        const result = room.aiLevel === 'advanced'
          ? runAdvancedAIPlayerTurn(game, pIdx)
          : runAIPlayerTurn(game, pIdx)
        logger.info(`[executeCurrentTurn] AI 回合结果: msg=${result.msg}, done=${result.done}, skipNextTurn=${result.skipNextTurn}`)
        await handleGameResult(room, ctx, result)
        return
      }

      // 未胡牌玩家正常手动回合
      logger.info(`[executeCurrentTurn] 玩家手动回合`)
      const result = runPlayerTurn(game)
      logger.info(`[executeCurrentTurn] runPlayerTurn 返回: msg=${result.msg}, done=${result.done}, skipNextTurn=${result.skipNextTurn}`)
      if (result.done) {
        await handleGameResult(room, ctx, result)
        return
      }
      if (result.huResult && result.huResult.canHu && game.isZiMo) {
        // 自摸胡确认
        const playerIdx = game.currentPlayerIndex
        const playerUid = room.players[playerIdx]
        room.pendingHuConfirmUid = playerUid
        const img = await renderTableViewImage(ctx, config, room, playerIdx, { showOps: true })
        if (img) {
          safeSendPrivateMessage(playerUid, img, ctx)
          return
        }
        const handView = getFullGameView(room, playerIdx)
        const opsView = getPlayerOperations(room, playerIdx)
        safeSendPrivateMessage(playerUid, `${handView}\n\n${opsView}`, ctx)
        return
      }
      // 无胡，推送手牌和可执行操作
      const playerUid = room.players[pIdx]
      await broadcastRoomMessage(room, ctx, `轮到玩家 ${playerUid}，请查看私聊操作`)
      const img = await renderTableViewImage(ctx, config, room, pIdx, { showOps: true })
      if (img) {
        safeSendPrivateMessage(playerUid, img, ctx)
      } else {
        const handView = getFullGameView(room, pIdx)
        const opsView = getPlayerOperations(room, pIdx)
        safeSendPrivateMessage(playerUid, `${handView}\n\n${opsView}`, ctx)
      }
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e))
      logger.error(`[executeCurrentTurn] 执行异常: ${err.stack}`)
      // 异常恢复：清理状态并切到下家
      setGameWaitingSelect(game, null)
      clearPendingState(room)
      game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
      await executeCurrentTurn(room, ctx)
    }
    logger.info(`[executeCurrentTurn] 回合结束`)
  }

  /** 裁决并执行所有响应玩家的选择 */
  async function resolveAndExecute(room: Room, ctx: Context) {
    const game = room.game
    if (!game) return
    logger.info(`[resolveAndExecute] 候选: ${room.pendingCandidateUids}, 选择: ${[...room.pendingChoices.keys()]}`)

    // 单人模式：AI 候选默认过
    if (room.isSingleMode && room.pendingCandidateUids) {
      for (const uid of room.pendingCandidateUids) {
        const idx = getPlayerIdx(room, uid)
        if (idx !== -1 && idx !== 0 && !room.pendingChoices.has(uid)) {
          room.pendingChoices.set(uid, { playerUid: uid, op: 'pass' })
        }
      }
    }

    const sourceIdx = room.pendingSourcePlayerIdx
    if (sourceIdx === null || sourceIdx === undefined) {
      logger.warn(`[resolveAndExecute] 无出牌者索引，无法处理`)
      clearPendingState(room)
      setGameWaitingSelect(game, null)
      return
    }

    const winner = resolveWinner(room)

    if (!winner) {
      // 所有玩家选择过，切换下家
      logger.info(`[resolveAndExecute] 所有玩家选择过，准备切换下家。当前 currentPlayerIndex=${game.currentPlayerIndex}`)
      game.lastDiscardedCard = null
      game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
      logger.info(`[resolveAndExecute] 切换后 currentPlayerIndex=${game.currentPlayerIndex}`)
      clearPendingState(room)
      game.huPendingCard = null
      setGameWaitingSelect(game, null)
      const nextUid = room.players[game.currentPlayerIndex]
      await broadcastRoomMessage(room, ctx, `所有玩家选择过，轮到玩家 ${nextUid}`)
      logger.info(`[resolveAndExecute] 即将执行下一回合`)
      try {
        await executeCurrentTurn(room, ctx)
      } catch (e) {
        const err = e instanceof Error ? e : new Error(String(e))
        logger.error(`[resolveAndExecute] 执行下一回合异常: ${err.stack}`)
      }
      logger.info(`[resolveAndExecute] 下一回合执行完毕`)
      return
    }
    logger.info(`[resolveAndExecute] 胜出者: ${winner.winnerUid}, 操作: ${winner.op}`)

    const winnerIdx = getPlayerIdx(room, winner.winnerUid)
    if (winnerIdx === -1) {
      clearPendingState(room)
      setGameWaitingSelect(game, null)
      game.huPendingCard = null
      game.lastDiscardedCard = null
      if (isGameOver(game)) {
        await endGame(room, ctx)
      } else {
        game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
        await executeCurrentTurn(room, ctx)
      }
      return
    }

    let result: any
    switch (winner.op) {
      case 'hu': {
        const huPlayer = game.players[winnerIdx]
        if (huPlayer.isHu) {
          // 已胡玩家点炮胡：规则「胡牌后只要胡牌判定成功，自动胡牌」→ 不询问，直接按放炮结算（出牌者独付）
          const sourceCard = game.lastDiscardedCard
          if (!sourceCard) {
            clearPendingState(room)
            return
          }
          const response = handleHuPlayerResponse(game, winnerIdx, sourceCard)
          if (response.canHu) {
            const huStep = playerDoHu(game, winnerIdx)
            if (huStep && huStep.huResult) {
              const payerIdx = sourceIdx
              clearPendingState(room)
              await handleHuResult(room, ctx, huStep.huResult, winnerIdx, false, payerIdx)
              if (isGameOver(game)) {
                await endGame(room, ctx)
              } else {
                game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT
                await executeCurrentTurn(room, ctx)
              }
              return
            }
          }
          // 未能胡（理论上不应发生）：视为过，继续裁决其它响应
          room.pendingChoices.set(winner.winnerUid, { playerUid: winner.winnerUid, op: 'pass' })
          if (allCandidatesResponded(room)) {
            await resolveAndExecute(room, ctx)
          }
          return
        } else {
          // 未胡牌玩家正常胡（放炮：出牌者 sourceIdx 支付总胡分）
          result = playerDoHu(game, winnerIdx)
          if (result && result.huResult) {
            const payerIdx = sourceIdx
            clearPendingState(room)
            await handleHuResult(room, ctx, result.huResult, winnerIdx, false, payerIdx)
            if (isGameOver(game)) {
              await endGame(room, ctx)
            } else {
              game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT
              await executeCurrentTurn(room, ctx)
            }
            return
          }
          // 胡牌失败（理论上不应发生）：视为过并继续裁决其它响应
          room.pendingChoices.set(winner.winnerUid, { playerUid: winner.winnerUid, op: 'pass' })
          await resolveAndExecute(room, ctx)
          return
        }
        break
      }
      case 'peng':
        result = playerDoPeng(game, winnerIdx, sourceIdx, winner.params)
        break
      case 'chi':
        result = playerDoChi(game, winnerIdx, sourceIdx, winner.params)
        break
      case 'mingGang':
        result = playerDoMingGang(game, winnerIdx, sourceIdx, winner.params)
        break
      default:
        clearPendingState(room)
        setGameWaitingSelect(game, null)
        return
    }

    // 吃/碰/明杠失败（引擎保留 waiting 状态）：视为该玩家过，继续裁决其它响应
    if (!result || game.waitingOperateUids !== null) {
      logger.warn(`[resolveAndExecute] 操作 ${winner.op} 执行失败: ${result && result.msg}`)
      room.pendingChoices.set(winner.winnerUid, { playerUid: winner.winnerUid, op: 'pass' })
      await resolveAndExecute(room, ctx)
      return
    }

    clearPendingState(room)
    await handleGameResult(room, ctx, result)
  }
}

// ===================== 7. 结算 =====================

/** 对局结束：广播得分，多人普通模式更新数据库累计分数；单人/高级模式照常计本局分、不入排行榜 */
async function endGame(room: Room, ctx: Context) {
  const game = room.game
  if (!game) return
  if (room.ending) return   // 防止并发回合链重复进入结算
  room.ending = true

  const isAdvanced = room.aiLevel === 'advanced'
  const isSingle = room.isSingleMode
  const realPlayers = room.players.filter(uid => !isAiUid(uid))
  let msg: string
  if (isAdvanced || isSingle) {
    const modeTag = isAdvanced ? '高级模式 · 仅本局计分，不计入排行榜' : '单人模式 · 仅本局计分，不计入排行榜'
    const huStats = room.players.map((uid, i) => {
      const player = game.players[i]
      return `玩家${i}(${uid})：胡牌=${player.isHu ? '是' : '否'}`
    }).join('\n')
    msg = `牌库已空，对局结束！（${modeTag}）\n${huStats}\n最终得分：\n${room.players.map((uid, i) => `玩家${i}(${uid})：${room.scores[i]}分`).join('\n')}`
  } else {
    msg = `牌库已空，对局结束！\n最终得分：\n${room.players.map((uid, i) => `玩家${i}(${uid})：${room.scores[i]}分`).join('\n')}`
  }
  // 单局游戏结束后：优先发送终局排行结算图片（图片模式开启且渲染成功）；失败/关闭时回退文字结算
  // 接口事件：同时把结算画面 HTML 交给外部接口
  try {
    const endView = buildGameEndView(room)
    if (endView && stageSink) {
      const players = room.players.filter(uid => !isAiUid(uid))
      emitStage({ type: 'gameEnd', roomId: room.roomId, players, html: buildGameEndHTML(endView) })
    }
  } catch { /* 结算画面推送失败不影响结算 */ }
  let endImg: string | null = null
  try {
    endImg = await renderGameEndImage(ctx, room)
  } catch { /* ignore */ }
  if (endImg) {
    await broadcastRoomMessage(room, ctx, endImg)
  } else {
    await broadcastRoomMessage(room, ctx, msg)
  }

  if (!isSingle && !isAdvanced) {
    try {
      for (let i = 0; i < room.players.length; i++) {
        const qq = room.players[i]
        if (isAiUid(qq)) continue
        const deltaScore = room.scores[i]
        const existing = await ctx.database.get('player_stats', { qq })
        if (existing.length > 0) {
          const newScore = (existing[0].score || 0) + deltaScore
          await ctx.database.set('player_stats', { qq }, { score: newScore })
        } else {
          await ctx.database.create('player_stats', {
            qq,
            nickname: null,
            score: deltaScore,
          })
        }
      }
    } catch (e) {
      ctx.logger('shuanglong').error('更新玩家累计分数失败', e)
    }
  }

  // 清理房间状态，供下一局复用
  room.status = 'waiting'
  room.game = null
  room.scores = [0, 0, 0, 0]
  room.lastHuInfo = undefined
  room.isSingleMode = false
  room.aiLevel = 'easy'
  if (isSingle) {
    room.players = realPlayers.length > 0 ? realPlayers : [room.owner]
  }
  clearPendingState(room)
  notifyRoomChanged()
}
