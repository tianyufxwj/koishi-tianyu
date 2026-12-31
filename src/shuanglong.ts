/**
 * shuanglong.ts —— 双龙牌对局核心逻辑
 * 配套 fanlist.ts，4玩家，总牌库100张，双幅牌5‑A + 癞子10张 + 改色6张 + 机会4张
 */
import type { Card, Group, IPlayer, HuDetectResult, FanConfig } from "./fanlist"
import { detectHu, isKeziCards, isShunziCards, isTonghuaCards, deduceUltimateBigFan, printAllFanList } from "./fanlist"

// ===================== 常量定义 =====================
export const PLAYER_COUNT = 4
export const INIT_HAND_COUNT = 7
export const HU_HAND_COUNT = 8
export const TOTAL_POOL_SIZE = 100

// 点数：5~A，A=14
export const RANK_5 = 5
export const RANK_A = 14

// 花色 0黑桃 1方块 2红心 3梅花
export type Suit = 0 | 1 | 2 | 3

// 功能牌type
export type FuncCardType = "lai" | "changeColor" | "chance" | null

export interface GameCard extends Card {
  func: FuncCardType
  uid: number // 全局唯一id，区分同数值牌
  /** C3：叠花是否已计入（每张牌只计一次，去重标记） */
  flowerCounted?: boolean
}

/**
 * 叠花等级：4种花色分别计数
 */
export interface FlowerLevel {
  0: number
  1: number
  2: number
  3: number
}

/**
 * 玩家状态
 */
export interface ShuangLongPlayer {
  uid: number
  hand: GameCard[]
  groups: Group[]
  flowerLevel: FlowerLevel
  chanceUsedCount: number // 本局已打出机会牌数量
  isHu: boolean
  /** 本局已胡次数（倍率徽章 ×N 展示用） */
  huCount?: number
  pool: GameCard | null
}

/**
 * 对局全局状态
 */
export interface ShuangLongGame {
  players: ShuangLongPlayer[]
  pool: GameCard[] // 摸牌堆，剩余牌
  currentPlayerIndex: number
  dealerIndex: number
  // 胡牌标记：第一次胡后进入自动流程
  firstHuOccurred: boolean
  // 番型配置
  fanConfig: FanConfig
  // 用于番型检测的标记
  isZiMo: boolean
  isGangShangKaiHua: boolean
  isHaiDiLaoYue: boolean
  /** 胡判定用pending；仅在满足触发条件才赋值，其余null */
  huPendingCard: GameCard | null
  /** 多人同时可操作，等待玩家选择 */
  waitingOperateUids: number[] | null
  /** 胡牌后：禁止暗杠，只允许补杠 */
  afterFirstHu: boolean
  lastDiscardedCard: GameCard | null
  /** 最近出牌历史（真实对局中央出牌区展示；含被响应/被弃置的打出牌） */
  discardHistory?: GameCard[]
}

/**
 * 打出牌动作上下文：处理吃碰杠胡优先级
 */
export interface PlayCardContext {
  sourcePlayerIdx: number
  card: GameCard
  // 候选玩家：从下家开始顺序
  candidatePlayerIdxList: number[]
}

/**
 * 操作类型优先级：杠 > 碰 > 吃 > 胡
 */
export type OperateType = "gang" | "peng" | "chi" | "hu" | null

// ===================== 工具函数 =====================

/**
 * 初始化叠花等级，全部0
 */
export function createEmptyFlowerLevel(): FlowerLevel {
  return { 0: 0, 1: 0, 2: 0, 3: 0 }
}

/**
 * 根据一张牌更新叠花等级
 * 癞子、机会牌不增加；改色牌本身无花色，不增加
 */
export function applyFlowerLevel(flower: FlowerLevel, card: GameCard): void {
  if (card.func === "lai" || card.func === "chance" || card.func === "changeColor") {
    return
  }
  const s = card.suit
  if (s === 0 || s === 1 || s === 2 || s === 3) {
    flower[s] += 1
  }
}

/**
 * C3 叠花去重计数：同一张牌无论在手牌 / 摸牌区 / 牌组间如何转移，只计一次。
 * 首次经手（发牌、摸牌、机会牌选牌、响应补杠入组等）时计数并打标，
 * 后续转移（合并入牌、补杠、暗杠入组等）不再重复计。
 */
export function countFlowerOnce(player: ShuangLongPlayer, card: GameCard): void {
  if (card.flowerCounted) return
  card.flowerCounted = true
  applyFlowerLevel(player.flowerLevel, card)
}

/**
 * 癞子补杠后：叠花最小等级+1
 */
export function applyLaiGangFlowerBonus(flower: FlowerLevel): void {
  const arr: { suit: Suit; val: number }[] = [
    { suit: 0, val: flower[0] },
    { suit: 1, val: flower[1] },
    { suit: 2, val: flower[2] },
    { suit: 3, val: flower[3] },
  ]
  arr.sort((a, b) => a.val - b.val)
  const minSuit = arr[0].suit
  flower[minSuit] += 1
}

/** 检查牌组中是否含有功能牌（癞子、改色、机会） */
function hasFuncCard(cards: Card[]): boolean {
  return cards.some(c => c.func !== null);
}

/**
 * 生成完整100张牌库
 * 两幅普通牌：5‑A，无2,3,4，无大小王；加上癞子10，【改色6张受控于enableChangeColor】，机会4张
 */
export function buildFullCardPool(config: FanConfig): GameCard[] {
  const pool: GameCard[] = []
  let uid = 0
  const suits: Suit[] = [0, 1, 2, 3]
  // 两幅普通牌 5~A(14)
  for (let loop = 0; loop < 2; loop++) {
    for (const s of suits) {
      for (let r = RANK_5; r <= RANK_A; r++) {
        pool.push({ uid, rank: r, suit: s, func: null })
        uid++
      }
    }
  }
  // 癞子 10张 始终存在
  for (let i = 0; i < 10; i++) {
    pool.push({ uid, rank: -1, suit: undefined, func: "lai" })
    uid++
  }

  // =========模式开关：enableChangeColor=false 纯净模式，不生成改色牌=========
  if(config.enableChangeColor) {
    // 改色牌 6张
    for (let i = 0; i < 6; i++) {
      pool.push({ uid, rank: -2, suit: undefined, func: "changeColor" })
      uid++
    }
  }

  // 机会牌 4张 始终存在
  for (let i = 0; i < 4; i++) {
    pool.push({ uid, rank: -3, suit: undefined, func: "chance" })
    uid++
  }
  return pool
}

/**
 * Fisher‑Yates洗牌
 */
export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/**
 * 创建空玩家
 */
export function createPlayer(uid: number): ShuangLongPlayer {
  return {
    uid,
    hand: [],
    groups: [],
    flowerLevel: createEmptyFlowerLevel(),
    chanceUsedCount: 0,
    isHu: false,
    huCount: 0,
    pool: null
  }
}

/**
 * 开局发牌：每人7张；规则修改：先每人发6张，再强制补1张癞子，保证开局人手必有癞子
 * 牌库总癞子10张：取出4张分配给玩家，剩余6张留在摸牌池
 */
export function dealInitCards(game: ShuangLongGame): void {
  // 1. 从pool分离出全部癞子牌
  const allLaiCards: GameCard[] = []
  const restPool: GameCard[] = []
  for(const c of game.pool) {
    if(c.func === "lai") {
      allLaiCards.push(c)
    } else {
      restPool.push(c)
    }
  }
  // 取4张癞子用于开局强制分配
  const assignLai = allLaiCards.splice(0,4)

  // 2. 每个玩家先发6张（从非癞子池发，不提前动用到摸牌池的癞子）
  const dealPool = restPool
  for (const p of game.players) {
    for (let i = 0; i < 6; i++) {
      const c = dealPool.shift()
      if (!c) break
      p.hand.push(c)
      countFlowerOnce(p, c)
    }
  }

  // 3. 每位玩家强制补一张预先取出的癞子
  for(let idx = 0; idx < game.players.length; idx++){
    const p = game.players[idx]
    const laiCard = assignLai[idx]
    p.hand.push(laiCard)
    // 癞子不增加叠花，countFlowerOnce 内部自动跳过，调用无害
    countFlowerOnce(p, laiCard)
  }

  // 4. 剩余牌与剩余癞子混匀后再作为摸牌池
  // （此前直接 [...restPool, ...allLaiCards] 会把剩余6张癞子全堆在牌堆最底部，
  //  摸到牌堆末尾时必然连续摸到多张癞子，属于发牌顺序 bug）
  game.pool = shuffle([...dealPool, ...allLaiCards])
}

let nextCopyUid = 90000
/** 生成癞子复制牌（唯一副本 uid，不带叠花计数标记） */
export function makeCopyCard(src: GameCard): GameCard {
  return { ...src, uid: nextCopyUid++, flowerCounted: false }
}

/**
 * 从牌堆摸一张牌，更新叠花；返回null代表牌堆空
 * opts.afterGang：暗杠/补杠后的摸牌，标记杠上开花
 * 附带维护两个胡牌场景标记：
 * - 海底捞月：本次摸走了牌库最后一张牌
 * - 杠上开花：本次为杠后摸牌
 * 两个标记在每次摸牌时重算，出牌时清空（胡判定只在自摸确认时读取）
 */
export function drawOne(
  game: ShuangLongGame,
  opts?: { afterGang?: boolean }
): GameCard | null {
  const c = game.pool.shift()
  if (!c) return null
  const player = game.players[game.currentPlayerIndex]
  player.hand.push(c)
  // B2修复：胡牌后不再累计叠花（规则：叠花等级胡牌后不再增加）
  if (!player.isHu) {
    countFlowerOnce(player, c)
  }
  // B1修复：维护海底捞月 / 杠上开花标记
  game.isHaiDiLaoYue = game.pool.length === 0
  game.isGangShangKaiHua = opts?.afterGang === true
  return c
}

/**
 * 计算机会牌可选数量
 * 第一次4张，每多一张‑1，下限为 Math.min(2, 剩余牌数)
 */
export function calcChanceSelectCount(used: number, poolRemain: number): number {
  const base = 4 - used
  const lower = Math.min(2, poolRemain)
  return Math.max(base, lower)
}

/**
 * 构建打出牌的候选玩家列表：从下家开始顺序
 * @param sourceIdx 出牌者
 */
export function buildCandidateOrder(sourceIdx: number): number[] {
  const res: number[] = []
  for (let i = 1; i < PLAYER_COUNT; i++) {
    const idx = (sourceIdx + i) % PLAYER_COUNT
    res.push(idx)
  }
  return res
}

/**
 * 判断是否对局结束：牌池耗尽100张全部摸完
 */
export function isGameOver(game: ShuangLongGame): boolean {
  return game.pool.length <= 0
}

/**
 * 包装 IPlayer 用于 fanlist.ts 的检测
 */
export function wrapForFanDetect(p: ShuangLongPlayer): IPlayer {
  return {
    groups: p.groups.map(g => ({
      groupId: g.groupId,
      cards: g.cards,
      isAnGang: g.isAnGang,
      isSelfMake: g.isSelfMake,
      type: g.type
    })),
    hand: [...p.hand],
    flowerLevel: p.flowerLevel
  }
}

/**
 * 起胡倍率门槛（场次胡牌倍数）只对全局首次胡牌生效：
 * 整局一旦有玩家首次胡牌（firstHuOccurred = true），后续任何胡牌都不再校验门槛。
 */
export function effectiveFanConfig(game: ShuangLongGame): FanConfig {
  if (!game.firstHuOccurred) return game.fanConfig
  return { ...game.fanConfig, minHuMulti: 0 }
}

/**
 * 检测玩家是否可以胡牌，对接 fanlist.ts detectHu
 */
export function checkPlayerHu(
  game: ShuangLongGame,
  playerIdx: number,
  triggerCardIsLai: boolean
): HuDetectResult {
  const p = game.players[playerIdx]
  const wrap = wrapForFanDetect(p)
  // 胡判定：将触发牌（摸牌区牌 / 别人打出的牌）与手牌拼接后再判定
  // 若牌已在手牌中（如 firstHu 后自动流程摸牌直接入手牌），则不重复拼接
  const pending = game.huPendingCard
  if (pending && !wrap.hand.some(c => c === (pending as unknown as Card))) {
    wrap.hand = [...wrap.hand, pending]
  }
  return detectHu(triggerCardIsLai, game, wrap, effectiveFanConfig(game))
}

// ===================== 功能牌执行逻辑 =====================
/**
 * 癞子牌打出处理逻辑（胡牌前）
 * 模式A：补杠；模式B：复制一张非功能手牌；模式C：直接打出，摸一张
 * 胡牌后禁止复制
 */
export type LaiOperateMode = "addGang" | "copyCard" | "discardDraw"

/**
 * 改色牌打出操作
 */
export type ChangeColorTargetType = "handCard" | "groupFirstFour" | "directDraw"

/**
 * 执行机会牌：从牌堆选N张选一张入手牌
 */
export function execChanceCard(game: ShuangLongGame, playerIdx: number): GameCard[] {
  const p = game.players[playerIdx]
  const remain = game.pool.length
  const selectCnt = calcChanceSelectCount(p.chanceUsedCount, remain)
  p.chanceUsedCount += 1
  // 截取候选
  const candidates = game.pool.splice(0, selectCnt)
  return candidates
}

/**
 * 机会牌选择完成后，把未选中的放回牌堆尾部；选中的加入手牌并更新叠花
 */
export function finishChanceSelect(
  game: ShuangLongGame,
  playerIdx: number,
  selectedUid: number,
  candidates: GameCard[]
): void {
  const p = game.players[playerIdx];
  let selected: GameCard | null = null;
  const unselected: GameCard[] = [];
  for (const c of candidates) {
    if (c.uid === selectedUid) {
      selected = c;
    } else {
      unselected.push(c);
    }
  }
  if (selected) {
    // 选中的牌放入摸牌区，应用叠花，设置 pending
    // B2修复：已胡牌玩家不再累计叠花；C3去重：选牌只计一次
    if (!p.isHu) {
      countFlowerOnce(p, selected)
    }
    p.pool = selected;
    game.huPendingCard = selected;
  }
  game.pool.push(...unselected);
}

// ===================== 牌组操作定义 吃碰杠补杠 =====================

/**
 * 吃：只能吃上家，手牌2张 + 别家打出1张组成顺子牌组
 */
export interface ChiOperateParam {
  sourceCardUid: number
  handCardUids: number[]
}

/**
 * 碰：手牌2张 + 别家打出1张组成刻子
 */
export interface PengOperateParam {
  sourceCardUid: number
  handCardUids: number[]
}

/**
 * 明杠 / 暗杠；同花禁止明杠
 */
export interface GangOperateParam {
  sourceCardUid?: number // 明杠有；暗杠无
  handCardUids: number[]
  groupType: "kezi" | "shunzi" | "tonghua"
  isAnGang: boolean
}

/**
 * 补杠：使用一张手牌延长已有牌组，支持癞子；上限10张
 */
export interface AddGangParam {
  targetGroupId: number
  handCardUid: number
}

/**
 * 校验补杠长度上限
 */
export function checkAddGangLimit(group: Group): boolean {
  return group.cards.length < 10
}

function generateGroupId(player: ShuangLongPlayer): number {
  return player.groups.length === 0 ? 1 : Math.max(...player.groups.map(g => g.groupId)) + 1;
}

// ===================== 对局主循环：第一次胡后自动流程 =====================

/**
 * 第一次胡牌触发，标记，后续进入全自动摸牌胡牌直到牌库耗尽
 */
export function triggerFirstHu(game: ShuangLongGame): void {
  game.firstHuOccurred = true
}

/**
 * 自动对局步骤：第一次胡之后，系统自动摸牌、检测胡牌，直到牌池空
 * 返回最后一次胡牌的 HuDetectResult（如果有）
 */
export function autoLoopAfterFirstHu(game: ShuangLongGame): HuDetectResult | null {
  if (!game.firstHuOccurred) return null;
  
  let lastHuResult: HuDetectResult | null = null;
  
  while (!isGameOver(game)) {
    const pIdx = game.currentPlayerIndex;
    const player = game.players[pIdx];
    if (player.isHu) {
      game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT;
      continue;
    }
    // 自动摸牌
    const drawn = drawOne(game);
    if (!drawn) break;
    // 摸牌已直接加入手牌，清空 pending 避免陈旧牌干扰判定
    game.huPendingCard = null;
    // 自动检测胡
    const huRes = checkPlayerHu(game, pIdx, drawn.func === "lai");
    if (huRes.canHu) {
      player.isHu = true;
      lastHuResult = huRes;
      // 继续下一家
    }
    game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT;
  }
  return lastHuResult;
}

/**
 * 创建全新对局
 * config.enableChangeColor = true → 普通模式(带改色牌)
 * config.enableChangeColor = false → 纯净模式(剔除全部改色牌)
 */
export function createShuangLongGame(fanConfig: FanConfig): ShuangLongGame {
  // 将配置传入 buildFullCardPool
  const pool = shuffle(buildFullCardPool(fanConfig))
  const players: ShuangLongPlayer[] = []
  for (let i = 0; i < PLAYER_COUNT; i++) {
    players.push(createPlayer(i))
  }
  const game: ShuangLongGame = {
    players,
    pool,
    currentPlayerIndex: 0,
    dealerIndex: 0,
    firstHuOccurred: false,
    fanConfig,
    isZiMo: false,
    isGangShangKaiHua: false,
    isHaiDiLaoYue: false,
    huPendingCard: null,
    waitingOperateUids: null,
    afterFirstHu: false,
    lastDiscardedCard: null,
    discardHistory: []
  }
  dealInitCards(game)
  return game
}

/**
 * 最小叠花倍率：minLv 每级 ×2；minLv=0 返回1
 * 业务层使用：胡牌总倍率 = calcHuRate.totalMulti × flowerMul
 */
export function calcMinFlowerMul(flower: FlowerLevel): number {
  const minLv = Math.min(flower[0], flower[1], flower[2], flower[3])
  if(minLv <= 0) return 1
  return 2 ** minLv
}

/**
 * 最大叠花倍率：每个花色>=6则×2，多花色相乘；全部<6返回1
 */
export function calcMaxFlowerMul(flower: FlowerLevel): number {
  let mul = 1
  if(flower[0] >= 6) mul *= 2
  if(flower[1] >= 6) mul *= 2
  if(flower[2] >= 6) mul *= 2
  if(flower[3] >= 6) mul *= 2
  return mul
}

/** 目标常驻手牌数量：0group=7，1group=4，2group=1 */
export function getTargetHandCount(groupCount: number): number {
  return 7 - 3 * groupCount
}

/** 是否允许吃碰杠：已有2个group直接禁止 */
export function canChiPengGang(groupCount: number): boolean {
  return groupCount < 2
}

/** 判断是否普通牌：排除癞子、改色、机会 */
export function isNormalGameCard(card: GameCard): boolean {
  return card.func === null
}

/**
 * 检查玩家能否用指定牌进行补杠（不消耗手牌）
 * @param player 玩家
 * @param card 外部牌（摸到的牌或别人打出的牌）
 */
export function canAddGangWithCard(player: ShuangLongPlayer, card: GameCard): boolean {
  for (const g of player.groups) {
    if (g.cards.length >= 10) continue;
    const test = [...g.cards, card];
    if (isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test)) {
      return true;
    }
  }
  return false;
}

/**
 * 执行补杠（使用外部牌，不消耗手牌）
 */
export function doAddGangWithCard(player: ShuangLongPlayer, card: GameCard, groupId: number): boolean {
  const group = player.groups.find(g => g.groupId === groupId);
  if (!group) return false;
  if (group.cards.length >= 10) return false;
  const test = [...group.cards, card];
  if (!(isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test))) return false;
  group.cards.push(card);
  // 更新牌组类型
  if (isKeziCards(group.cards)) group.type = 'kezi';
  else if (isShunziCards(group.cards)) group.type = 'shunzi';
  else if (isTonghuaCards(group.cards)) group.type = 'tonghua';
  // 叠花处理（B2：已胡玩家不再累计；C3：牌不重复计花）
  if (!player.isHu) {
    countFlowerOnce(player, card);
    if (card.func === 'lai') {
      applyLaiGangFlowerBonus(player.flowerLevel);
    }
  }
  return true;
}

/** 回合结束：把摸牌区合并入手牌，清空pool；合并不重复计花（C3） */
export function mergePoolToHand(player: ShuangLongPlayer): void {
  if(player.pool) {
    player.hand.push(player.pool)
    // B2 + C3：已胡玩家不再累计；已在摸牌时计过花的牌不重复计
    if (!player.isHu) {
      countFlowerOnce(player, player.pool)
    }
    player.pool = null
  }
}

/**
 * 特殊同花牌组判定：同花刻（刻子+同花）或同花顺（顺子+同花）。
 * 这类牌组在 fanlist.calcSingleGroupFans 中"长度倍率计算两次"（len×len），
 * 倍率远高于普通牌组；一旦失去该特殊类型，倍率可能显著变小。
 */
export function isTongHuaSpecialGroup(cards: Card[]): boolean {
  return (isKeziCards(cards) || isShunziCards(cards)) && isTonghuaCards(cards)
}

/**
 * 补杠（往牌组追加一张）是否会令同花刻/同花顺牌组失去其特殊类型。
 * 仅当牌组当前是特殊同花牌组、且追加后不再满足时才返回 true —— 此时倍率可能变小，
 * 交互层需要向玩家二次确认。
 */
export function addGangLosesSpecialGroup(cards: Card[], adding: Card): boolean {
  if (!isTongHuaSpecialGroup(cards)) return false
  return !isTongHuaSpecialGroup([...cards, adding])
}

/**
 * 按当前实际牌面刷新牌组类型（刻子优先 → 顺子 → 同花），返回新类型。
 * 与补杠/改色后类型重算的口径保持一致。
 */
export function recomputeGroupType(group: { type: string; cards: Card[] }): 'kezi' | 'shunzi' | 'tonghua' {
  let t: 'kezi' | 'shunzi' | 'tonghua'
  if (isKeziCards(group.cards)) t = 'kezi'
  else if (isShunziCards(group.cards)) t = 'shunzi'
  else t = 'tonghua'
  group.type = t
  return t
}

/**
 * 出牌选择逻辑：
 * playPool=true →打出摸牌区的牌；playPool=false打出指定uid手牌
 * 当打出手牌时，如果pool有牌，pool并入hand再打出目标手牌
 * 返回打出的牌；返回null代表非法
 */
export function resolvePlayCard(player: ShuangLongPlayer, playPool: boolean, handCardUid?: number): GameCard | null {
  if(playPool) {
    if(!player.pool) return null
    const out = player.pool
    player.pool = null
    return out
  } else {
    // uid 从 0 开始编号，0 是合法牌 uid；只有 undefined/null 视为未指定
    if (handCardUid === undefined || handCardUid === null) return null
    // 先把pool合并进手牌
    mergePoolToHand(player)
    const idx = player.hand.findIndex(c => c.uid === handCardUid)
    if(idx === -1) return null
    return player.hand.splice(idx,1)[0]
  }
}

// ===================== 响应别人打出的牌：候选判定与开启响应窗口 =====================

/** 手牌中可作为吃/碰素材的普通牌（癞子、改色、机会均不计入吃/碰） */
function combinableHandCards(hand: GameCard[]): GameCard[] {
  return hand.filter(c => c.func === null)
}

/** 手牌中能否取出 2 张普通牌与打出的普通牌碰成刻子（不含癞子） */
export function canPengResponse(hand: GameCard[], outCard: GameCard): boolean {
  if (outCard.func !== null) return false
  let same = 0
  for (const c of combinableHandCards(hand)) {
    if (c.rank === outCard.rank) same++
  }
  return same >= 2
}

/** 手牌中能否取出 2 张普通牌与打出的普通牌吃成顺子（不含癞子） */
export function canChiResponse(hand: GameCard[], outCard: GameCard): boolean {
  if (outCard.func !== null) return false
  const cards = combinableHandCards(hand)
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      if (isShunziCards([cards[i], cards[j], outCard])) return true
    }
  }
  return false
}

/** 手牌中能否取出 3 张普通牌与打出的普通牌明杠（刻子或顺子，且非同花；不含癞子/功能牌） */
export function canMingGangResponse(hand: GameCard[], outCard: GameCard): boolean {
  if (outCard.func !== null) return false
  const cards = hand.filter(c => c.func === null)
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      for (let k = j + 1; k < cards.length; k++) {
        const all = [cards[i], cards[j], cards[k], outCard]
        if ((isKeziCards(all) || isShunziCards(all)) && !isTonghuaCards(all)) return true
      }
    }
  }
  return false
}

/**
 * 某玩家当前对打出牌 outCard 是否存在任一可执行响应（胡/碰/吃/明杠）
 * 已胡玩家：按规则「胡牌后只要胡牌判定成功，自动胡牌」——别人打出普通牌时仍可点炮胡，
 *   但不能再吃/碰/明杠，所以只判胡。
 * 对照视频：已胡本家对下家/对家放炮牌分别 +80万/+30万（放炮者独付、胡家 +1×），
 *   其余两家分数不变，说明已胡玩家确实可以点炮胡。
 */
function playerCanRespondToDiscard(game: ShuangLongGame, playerIdx: number, outCard: GameCard, sourceIdx: number): boolean {
  const tar = game.players[playerIdx]
  if (tar.isHu) {
    return checkPlayerHu(game, playerIdx, outCard.func === 'lai').canHu
  }
  if (checkPlayerHu(game, playerIdx, outCard.func === 'lai').canHu) return true
  if (!canChiPengGang(tar.groups.length)) return false
  if (canPengResponse(tar.hand, outCard)) return true
  if (canMingGangResponse(tar.hand, outCard)) return true
  // 吃：仅出牌者的下家（该玩家的上家为出牌者）可吃
  if (playerIdx === (sourceIdx + 1) % PLAYER_COUNT && canChiResponse(tar.hand, outCard)) return true
  return false
}

/**
 * 开启「打出普通牌后的响应窗口」：
 * 设置触发牌/清空自摸标记，找出有操作的其他未胡玩家；无人响应则直接切到下家。
 * 供手动出牌、胡牌自动打出、AI 打出等所有出牌路径共用。
 * sourceLabel：出牌者显示名（QQ/AI 标识），用于消息文案中指明是谁打出。
 */
export function openDiscardResponse(game: ShuangLongGame, sourceIdx: number, outCard: GameCard, sourceLabel?: string): GameStepResult {
  game.huPendingCard = outCard
  game.isZiMo = false
  game.lastDiscardedCard = outCard
  game.discardHistory = game.discardHistory || []
  game.discardHistory.push(outCard)
  if (game.discardHistory.length > 16) game.discardHistory.shift()
  // 清空自摸场景标记：响应者不继承出牌者的杠上开花/海底捞月
  game.isGangShangKaiHua = false
  game.isHaiDiLaoYue = false

  const actorPrefix = sourceLabel ? `玩家 ${sourceLabel} ` : ''
  const candidateIdxList = buildCandidateOrder(sourceIdx)
  const candidateUids: number[] = []
  for (const idx of candidateIdxList) {
    if (playerCanRespondToDiscard(game, idx, outCard, sourceIdx)) candidateUids.push(game.players[idx].uid)
  }

  if (candidateUids.length > 0) {
    setGameWaitingSelect(game, candidateUids)
    return {
      done: false,
      msg: `${actorPrefix}打出 ${formatCard(outCard)}，等待玩家响应...`,
      skipNextTurn: true
    }
  }
  setGameWaitingSelect(game, null)
  game.huPendingCard = null
  game.currentPlayerIndex = (sourceIdx + 1) % PLAYER_COUNT
  return { done: false, msg: `${actorPrefix}打出 ${formatCard(outCard)}，无人响应，切换下家` }
}

/** 设置对局等待选择状态，多人同时可操作；null清除 */
export function setGameWaitingSelect(game: ShuangLongGame, uids: number[]|null) {
  game.waitingOperateUids = uids
}

// ===================== 上层回合调度 & 玩家操作入口 =====================

export type GameStepResult = {
  done: boolean;
  msg: string;
  huResult?: HuDetectResult;
  score?: number;
  skipNextTurn?: boolean;   // 是否跳过执行下一个回合
};

/**
 * 执行当前玩家回合
 * 未firstHuOccurred：玩家手动操作；已触发：直接跑全自动流程
 */
export function runPlayerTurn(game: ShuangLongGame): GameStepResult {
  if (isGameOver(game)) {
    return { done: true, msg: "牌库已耗尽，对局结束" };
  }

  const pIdx = game.currentPlayerIndex;
  const player = game.players[pIdx];

  // 未胡牌玩家正常手动回合（与之前逻辑相同）
  // 1.摸一张进pool
  const drawn = drawOne(game);
  if (!drawn) {
    return { done: true, msg: "牌库耗尽，对局结束" };
  }
  // 移除手牌中刚摸的牌移到pool
  const popIdx = player.hand.findIndex(c => c.uid === drawn.uid);
  if (popIdx !== -1) player.hand.splice(popIdx, 1);
  player.pool = drawn;
  game.huPendingCard = drawn;
  game.isZiMo = true;

  // 检测自摸胡
  const huCheck = checkPlayerHu(game, pIdx, false);
  if (huCheck.canHu) {
    // A2修复：不在此处置位 isHu / firstHuOccurred，
    // 等玩家「双龙胡」确认后由上层提交；玩家选择「过」则继续正常出牌
    const totalMul = huCheck.maxMulti!;
    return {
      done: false,
      msg: `检测到自摸胡牌机会！总倍率 ×${totalMul}，等待确认`,
      huResult: huCheck,
      score: totalMul
    };
  }
  // 未胡牌，等待玩家出牌
  return {
    done: false,
    msg: `玩家${player.uid}回合，摸牌区已有牌，请出牌 / 使用功能牌`,
    skipNextTurn: true   // 新增：阻止自动继续
  };
}

/**
 * 玩家执行出牌
 * playPool:true 打出摸牌区；false打出指定handCardUid
 */
export function playerDoDiscard(
  game: ShuangLongGame,
  playerIdx: number,
  playPool: boolean,
  handCardUid?: number,
  preRemovedCard?: GameCard,  // 预先取出的牌（可选）
  sourceLabel?: string        // 出牌者显示名（用于响应提示文案）
): GameStepResult {
  const player = game.players[playerIdx];
  if (game.waitingOperateUids !== null) {
    return { done: false, msg: "正在等待其他玩家响应，不可出牌" };
  }
  if (player.isHu) {
    return { done: false, msg: "您已经胡牌，不能再出牌" };
  }

  // 如果传入了 preRemovedCard，直接使用，否则调用 resolvePlayCard
  const outCard = preRemovedCard ?? resolvePlayCard(player, playPool, handCardUid);
  if (!outCard) {
    return { done: false, msg: "出牌失败，非法牌源" };
  }
  if (!isNormalGameCard(outCard)) {
    return { done: false, msg: "功能牌不能直接打出，请使用功能牌指令" };
  }

  return openDiscardResponse(game, playerIdx, outCard, sourceLabel)
}

/**
 * 吃牌
 */
export function playerDoChi(
  game: ShuangLongGame,
  operatorIdx: number,
  sourcePlayerIdx: number,
  param: ChiOperateParam
): GameStepResult {
  const opPlayer = game.players[operatorIdx];
  if (!game.waitingOperateUids || !game.waitingOperateUids.includes(opPlayer.uid)) {
    return { done: false, msg: "当前不允许执行吃" };
  }
  if (!canChiPengGang(opPlayer.groups.length)) {
    return { done: false, msg: "已拥有2个牌组，不能吃" };
  }
  if (operatorIdx !== (sourcePlayerIdx + 1) % PLAYER_COUNT) {
    return { done: false, msg: '只能吃上家的牌' };
  }
  if (opPlayer.isHu) {
    return { done: false, msg: "您已经胡牌，不能吃" };
  }

  // 获取源牌
  const sourceCard = game.lastDiscardedCard;
  if (!sourceCard || sourceCard.uid !== param.sourceCardUid) {
    return { done: false, msg: '源打出牌不存在或已失效' };
  }
  if (sourceCard.func !== null) {
    return { done: false, msg: '吃牌只能响应普通牌' };
  }

  // 提取手牌（先校验，不修改原手牌）
  const handCopy = [...opPlayer.hand];
  const handCards: GameCard[] = [];
  for (const uid of param.handCardUids) {
    const idx = handCopy.findIndex(c => c.uid === uid);
    if (idx === -1) {
      return { done: false, msg: '手牌缺少吃牌需要的牌' };
    }
    handCards.push(handCopy.splice(idx, 1)[0]);
  }
  if (handCards.length !== 2) {
    return { done: false, msg: '吃牌需要恰好2张手牌' };
  }
  // 检查牌组是否构成顺子（吃牌不计入癞子/改色/机会牌，仅普通牌）
  const tempGroupCards = [...handCards, sourceCard];
  if (tempGroupCards.some(c => c.func !== null)) {
    return { done: false, msg: '吃牌只能使用普通牌（不含癞子/改色/机会牌）' };
  }
  if (!isShunziCards(tempGroupCards)) {
    return { done: false, msg: '吃牌无法组成顺子' };
  }

  // 校验通过，正式修改手牌
  opPlayer.hand = handCopy;
  const newGroup: Group = {
    groupId: generateGroupId(opPlayer),
    type: 'shunzi',
    cards: tempGroupCards,
    isAnGang: false,
    isSelfMake: false
  };
  opPlayer.groups.push(newGroup);

  // 清理状态
  game.lastDiscardedCard = null;
  setGameWaitingSelect(game, null);
  game.huPendingCard = null;
  game.currentPlayerIndex = operatorIdx;
  return { done: false, msg: "吃牌成功，请出牌", skipNextTurn: true };
}

/**
 * 碰牌
 */
export function playerDoPeng(
  game: ShuangLongGame,
  operatorIdx: number,
  sourcePlayerIdx: number,
  param: PengOperateParam
): GameStepResult {
  const opPlayer = game.players[operatorIdx];
  if (!game.waitingOperateUids || !game.waitingOperateUids.includes(opPlayer.uid)) {
    return { done: false, msg: "当前不允许执行碰" };
  }
  if (!canChiPengGang(opPlayer.groups.length)) {
    return { done: false, msg: "已拥有2个牌组，不能碰" };
  }
  if (opPlayer.isHu) {
    return { done: false, msg: "您已经胡牌，不能碰" };
  }

  const sourceCard = game.lastDiscardedCard;
  if (!sourceCard || sourceCard.uid !== param.sourceCardUid) {
    return { done: false, msg: '源打出牌不存在或已失效' };
  }
  if (sourceCard.func !== null) {
    return { done: false, msg: '碰牌只能响应普通牌' };
  }

  const handCopy = [...opPlayer.hand];
  const handCards: GameCard[] = [];
  for (const uid of param.handCardUids) {
    const idx = handCopy.findIndex(c => c.uid === uid);
    if (idx === -1) {
      return { done: false, msg: '手牌缺少碰牌需要的牌' };
    }
    handCards.push(handCopy.splice(idx, 1)[0]);
  }
  if (handCards.length !== 2) {
    return { done: false, msg: '碰牌需要恰好2张手牌' };
  }
  const tempGroupCards = [...handCards, sourceCard];
  if (tempGroupCards.some(c => c.func !== null)) {
    return { done: false, msg: '碰牌只能使用普通牌（不含癞子/改色/机会牌）' };
  }
  if (!isKeziCards(tempGroupCards)) {
    return { done: false, msg: '碰牌无法组成刻子' };
  }

  opPlayer.hand = handCopy;
  const newGroup: Group = {
    groupId: generateGroupId(opPlayer),
    type: 'kezi',
    cards: tempGroupCards,
    isAnGang: false,
    isSelfMake: false
  };
  opPlayer.groups.push(newGroup);

  setGameWaitingSelect(game, null);
  game.huPendingCard = null;
  game.lastDiscardedCard = null;
  game.currentPlayerIndex = operatorIdx;
  return { done: false, msg: "碰牌成功，请出牌", skipNextTurn: true };
}

/**
 * 明杠（响应别人打出）
 * 最终类型由实际牌面决定（刻子或顺子），忽略 param.groupType
 */
export function playerDoMingGang(
  game: ShuangLongGame,
  operatorIdx: number,
  sourcePlayerIdx: number,
  param: GangOperateParam
): GameStepResult {
  const opPlayer = game.players[operatorIdx];
  if (!game.waitingOperateUids || !game.waitingOperateUids.includes(opPlayer.uid)) {
    return { done: false, msg: "当前不允许执行明杠", skipNextTurn: false };
  }
  if (!canChiPengGang(opPlayer.groups.length)) {
    return { done: false, msg: "已拥有2个牌组，不能杠", skipNextTurn: false };
  }
  if (opPlayer.isHu) {
    return { done: false, msg: "您已经胡牌，不能明杠", skipNextTurn: false };
  }

  const sourceCard = game.lastDiscardedCard;
  if (!sourceCard || sourceCard.uid !== param.sourceCardUid) {
    return { done: false, msg: '源打出牌不存在或已失效', skipNextTurn: false };
  }
  if (sourceCard.func !== null) {
    return { done: false, msg: '明杠只能响应普通牌', skipNextTurn: false };
  }

  const handCopy = [...opPlayer.hand];
  const handCards: GameCard[] = [];
  for (const uid of param.handCardUids) {
    const idx = handCopy.findIndex(c => c.uid === uid);
    if (idx === -1) {
      return { done: false, msg: '手牌缺少明杠需要的牌', skipNextTurn: false };
    }
    handCards.push(handCopy.splice(idx, 1)[0]);
  }
  if (handCards.length !== 3) {
    return { done: false, msg: '明杠需要恰好3张手牌', skipNextTurn: false };
  }
  const allCards = [...handCards, sourceCard];
  if (allCards.some(c => c.func === 'changeColor' || c.func === 'chance')) {
    return { done: false, msg: '明杠不能使用改色或机会牌', skipNextTurn: false };
  }
  if (handCards.some(c => c.func === 'lai')) {
    return { done: false, msg: '明杠不能使用癞子', skipNextTurn: false };
  }

  if (isTonghuaCards(allCards)) {
    return { done: false, msg: '明杠不能形成同花牌组', skipNextTurn: false };
  }

  const isKezi = isKeziCards(allCards);
  const isShunzi = isShunziCards(allCards);
  if (!(isKezi || isShunzi)) {
    return { done: false, msg: '明杠需形成刻子或顺子', skipNextTurn: false };
  }

  let actualType: 'kezi' | 'shunzi' = isKezi ? 'kezi' : 'shunzi';

  opPlayer.hand = handCopy;
  const newGroup: Group = {
    groupId: generateGroupId(opPlayer),
    type: actualType,
    cards: allCards,
    isAnGang: false,
    isSelfMake: false
  };
  opPlayer.groups.push(newGroup);

  game.lastDiscardedCard = null;
  setGameWaitingSelect(game, null);
  game.huPendingCard = null;
  game.currentPlayerIndex = operatorIdx;

  // 明杠后摸一张牌（杠后摸牌 → 可触发杠上开花）
  const drawn = drawOne(game, { afterGang: true });
  if (drawn) {
    const popIdx = opPlayer.hand.findIndex(c => c.uid === drawn.uid);
    if (popIdx !== -1) opPlayer.hand.splice(popIdx, 1);
    opPlayer.pool = drawn;
    game.huPendingCard = drawn;
  }
  // C1：杠后摸牌视为自摸，触发胡判定；若可胡交玩家确认，否则必须打出一张牌保持手牌数合法
  if (drawn) {
    game.isZiMo = true;
    const huCheck = checkPlayerHu(game, operatorIdx, false);
    if (huCheck.canHu) {
      return {
        done: false,
        msg: `明杠成功，杠后摸到 ${formatCard(drawn)}，可胡牌！总倍率 ×${huCheck.maxMulti}，等待确认`,
        huResult: huCheck,
        score: huCheck.maxMulti!,
        skipNextTurn: true
      };
    }
  }
  return { done: false, msg: "明杠成功，摸牌区获得新牌，请打出一张", skipNextTurn: true };
}

/**
 * 暗杠（自己回合内）
 */
export function playerDoAnGang(
  game: ShuangLongGame,
  operatorIdx: number,
  param: GangOperateParam
): GameStepResult {
  const opPlayer = game.players[operatorIdx];
  if (game.waitingOperateUids !== null) {
    return { done: false, msg: "等待其他玩家响应，不能暗杠", skipNextTurn: false };
  }
  if (opPlayer.isHu) {
    return { done: false, msg: "您已经胡牌，不能暗杠", skipNextTurn: false };
  }
  if (!canChiPengGang(opPlayer.groups.length)) {
    return { done: false, msg: "已拥有2个牌组，不能杠", skipNextTurn: false };
  }

  // 先将摸牌区牌合并入手牌
  mergePoolToHand(opPlayer)

  // 提取手牌（先校验，不修改原手牌）
  const handCopy = [...opPlayer.hand];
  const handCards: GameCard[] = [];
  for (const uid of param.handCardUids) {
    const idx = handCopy.findIndex(c => c.uid === uid);
    if (idx === -1) {
      return { done: false, msg: '手牌缺少暗杠需要的牌', skipNextTurn: false };
    }
    handCards.push(handCopy.splice(idx, 1)[0]);
  }
  if (handCards.length !== 4) {
    return { done: false, msg: '暗杠需要恰好4张手牌', skipNextTurn: false };
  }
  if (handCards.some(c => c.func === 'changeColor' || c.func === 'chance')) {
    return { done: false, msg: '暗杠不能使用改色或机会牌', skipNextTurn: false };
  }
  if (handCards.some(c => c.func === 'lai')) {
    return { done: false, msg: '暗杠不能使用癞子', skipNextTurn: false };
  }
  // 检查是否构成至少一种类型（4 张必须为普通牌，癞子不计入暗杠）
  const isKezi = isKeziCards(handCards);
  const isShunzi = isShunziCards(handCards);
  const isTonghua = isTonghuaCards(handCards);
  if (!(isKezi || isShunzi || isTonghua)) {
    return { done: false, msg: '暗杠牌组不合法（需为刻子、顺子或同花）', skipNextTurn: false };
  }
  // 确定实际类型
  let actualType: 'kezi' | 'shunzi' | 'tonghua' = 'kezi';
  if (isKezi) actualType = 'kezi';
  else if (isShunzi) actualType = 'shunzi';
  else if (isTonghua) actualType = 'tonghua';

  // 正式修改手牌
  opPlayer.hand = handCopy;
  const newGroup: Group = {
    groupId: generateGroupId(opPlayer),
    type: actualType,
    cards: handCards,
    isAnGang: true,
    isSelfMake: true
  };
  opPlayer.groups.push(newGroup);

  // 暗杠后摸一张放入摸牌区（杠后摸牌 → 杠上开花候选）
  const drawn = drawOne(game, { afterGang: true });
  if (!drawn) {
    return { done: true, msg: "暗杠成功，但牌库已空，对局结束" };
  }
  const popIdx = opPlayer.hand.findIndex(c => c.uid === drawn.uid);
  if (popIdx !== -1) opPlayer.hand.splice(popIdx, 1);
  opPlayer.pool = drawn;
  game.huPendingCard = drawn;
  // 暗杠后摸到的牌视为自摸，需进行自摸判胡（可杠上开花）
  game.isZiMo = true;
  const huCheck = checkPlayerHu(game, operatorIdx, false);
  if (huCheck.canHu) {
    return {
      done: false,
      msg: `暗杠成功，杠后摸到 ${formatCard(drawn)}，可胡牌！总倍率 ×${huCheck.maxMulti}，等待确认`,
      huResult: huCheck,
      score: huCheck.maxMulti!,
      skipNextTurn: true
    };
  }
  return { done: false, msg: "暗杠成功，摸牌区获得新牌，请操作", skipNextTurn: true };
}

/**
 * 补杠
 */
export function playerDoAddGang(
  game: ShuangLongGame,
  operatorIdx: number,
  param: AddGangParam
): GameStepResult {
  const opPlayer = game.players[operatorIdx];
  if (game.waitingOperateUids !== null) {
    return { done: false, msg: "等待其他玩家响应，不能补杠", skipNextTurn: false };
  }
  if (opPlayer.isHu) {
    return { done: false, msg: "您已经胡牌，不能通过此入口补杠", skipNextTurn: false };
  }
  const targetGroup = opPlayer.groups.find(g => g.groupId === param.targetGroupId);
  if (!targetGroup || !checkAddGangLimit(targetGroup)) {
    return { done: false, msg: "目标牌组不存在或已达长度上限10", skipNextTurn: false };
  }

  // 定位补杠牌（手牌或摸牌区）
  const located = opPlayer.hand.find(c => c.uid === param.handCardUid)
    ?? (opPlayer.pool && opPlayer.pool.uid === param.handCardUid ? opPlayer.pool : null);
  if (!located) {
    return { done: false, msg: "手牌或摸牌区中没有该牌", skipNextTurn: false };
  }
  if (located.func === 'changeColor' || located.func === 'chance') {
    return { done: false, msg: "改色牌/机会牌不能用于补杠", skipNextTurn: false };
  }
  const testCards = [...targetGroup.cards, located];
  if (!(isKeziCards(testCards) || isShunziCards(testCards) || isTonghuaCards(testCards))) {
    return { done: false, msg: "补杠后牌组不合法，操作取消", skipNextTurn: false };
  }

  // 先把摸牌区牌合入手牌（与暗杠一致）：保证手牌数 = 7 − 3×组数 守恒，
  // 并避免"用手牌补杠时摸牌区原有的牌被新摸的牌覆盖丢失"
  mergePoolToHand(opPlayer);
  const handIdx = opPlayer.hand.findIndex(c => c.uid === param.handCardUid);
  if (handIdx === -1) {
    return { done: false, msg: "内部错误：补杠牌缺失", skipNextTurn: false };
  }
  const card = opPlayer.hand.splice(handIdx, 1)[0];
  targetGroup.cards.push(card);

  let newType: 'kezi' | 'shunzi' | 'tonghua' = 'kezi';
  if (isKeziCards(targetGroup.cards)) newType = 'kezi';
  else if (isShunziCards(targetGroup.cards)) newType = 'shunzi';
  else if (isTonghuaCards(targetGroup.cards)) newType = 'tonghua';
  targetGroup.type = newType;

  // B2修复：已胡牌玩家不再累计叠花（补杠计入的牌）；C3去重：补杠牌不重复计花
  if (!opPlayer.isHu) {
    countFlowerOnce(opPlayer, card);
    if (card.func === 'lai') {
      applyLaiGangFlowerBonus(opPlayer.flowerLevel);
    }
  }

  // 补杠后摸一张（杠后摸牌 → 杠上开花候选）
  const drawn = drawOne(game, { afterGang: true });
  if (!drawn) {
    return { done: true, msg: "补杠成功，但牌库已空，对局结束" };
  }
  const popIdx = opPlayer.hand.findIndex(c => c.uid === drawn.uid);
  if (popIdx !== -1) opPlayer.hand.splice(popIdx, 1);
  opPlayer.pool = drawn;
  game.huPendingCard = drawn;
  // 补杠后摸到的牌视为自摸，需进行自摸判胡（可杠上开花）
  game.isZiMo = true;
  const huCheck = checkPlayerHu(game, operatorIdx, false);
  if (huCheck.canHu) {
    return {
      done: false,
      msg: `补杠成功，杠后摸到 ${formatCard(drawn)}，可胡牌！总倍率 ×${huCheck.maxMulti}，等待确认`,
      huResult: huCheck,
      score: huCheck.maxMulti!,
      skipNextTurn: true
    };
  }
  return { done: false, msg: "补杠成功，摸牌区获得新牌，请操作", skipNextTurn: true };
}

/**
 * 癞子操作入口
 */
export function playerDoLai(
  game: ShuangLongGame,
  operatorIdx: number,
  mode: LaiOperateMode,
  copyTargetUid?: number
): GameStepResult {
  const opPlayer = game.players[operatorIdx];
  if (game.waitingOperateUids !== null) {
    return { done: false, msg: "等待响应中，不可使用癞子" };
  }
  if (game.firstHuOccurred && mode === "copyCard") {
    return { done: false, msg: "已经有人胡牌，禁止癞子复制" };
  }

  // copyCard模式：复制产物放入pool，**不设置huPendingCard**
  if (mode === "copyCard" && copyTargetUid !== undefined) {
    const srcCard = opPlayer.hand.find(c => c.uid === copyTargetUid);
    if (!srcCard || !isNormalGameCard(srcCard)) {
      return { done: false, msg: "复制目标必须是非功能普通手牌" };
    }
    // 复制一张副本（唯一 uid）
    const copyCard: GameCard = makeCopyCard(srcCard);
    opPlayer.pool = copyCard;
    // 规则：癞子复制的牌不触发胡判定，清空pending避免陈旧癞子牌干扰后续判定
    game.huPendingCard = null;
    return { done: false, msg: "癞子复制完成，复制牌进入摸牌区" };
  }

  // addGang / discardDraw 已并入「双龙出牌」的功能牌交互（index.ts handleLai），
  // 引擎层不再单独支持；此前此分支为空壳假成功，现明确报错防呆
  return { done: false, msg: `癞子操作[${mode}]不支持，请通过「双龙出牌」的功能牌交互使用` };
}

/**
 * 启动机会牌
 */
export function playerDoStartChance(game: ShuangLongGame, operatorIdx: number): { ok: boolean; msg: string; candidates?: GameCard[] } {
  const opPlayer = game.players[operatorIdx];
  if (game.waitingOperateUids !== null) {
    return { ok: false, msg: "等待响应中，不能使用机会牌" };
  }
  const candidates = execChanceCard(game, operatorIdx);
  return { ok: true, msg: "机会牌，请选择一张候选牌uid", candidates };
}

/**
 * 机会牌选择完成
 */
export function playerDoSelectChance(
  game: ShuangLongGame,
  operatorIdx: number,
  selectedUid: number,
  candidates: GameCard[]
): GameStepResult {
  finishChanceSelect(game, operatorIdx, selectedUid, candidates);
  const p = game.players[operatorIdx];
  if (!p.pool) return { done: false, msg: '选择失败' };
  // 视为摸牌，设置 isZiMo 为 true
  game.isZiMo = true;
  const huRes = checkPlayerHu(game, operatorIdx, false);
  if (huRes.canHu) {
    return {
      done: false,
      msg: `机会牌摸到 ${formatCard(p.pool)}，可以胡牌！`,
      huResult: huRes,
      score: huRes.maxMulti!
    };
  }
  return { done: false, msg: `机会牌选择完成，摸牌区获得 ${formatCard(p.pool)}，请出牌或使用功能牌` };
}

/**
 * 别人打出牌，玩家放炮胡
 */
export function playerDoHu(game: ShuangLongGame, huPlayerIdx: number): GameStepResult {
  const huPlayer = game.players[huPlayerIdx];
  if (!game.waitingOperateUids || !game.waitingOperateUids.includes(huPlayer.uid)) {
    return { done: false, msg: "当前不允许胡牌" };
  }
  if (!game.huPendingCard) {
    return { done: false, msg: "无胡触发牌" };
  }

  game.isZiMo = false;
  const huRes = checkPlayerHu(game, huPlayerIdx, game.huPendingCard.func === "lai");
  if (!huRes.canHu) {
    return { done: false, msg: "不满足胡牌条件" };
  }

  huPlayer.isHu = true;
  triggerFirstHu(game);
  setGameWaitingSelect(game, null);
  game.huPendingCard = null;
  game.lastDiscardedCard = null;
  const mul = huRes.maxMulti!;
  return {
    done: false,
    msg: `放炮胡！总倍率 ×${mul}`,
    huResult: huRes,
    score: mul
  };
}

/**
 * 格式化单张牌文本输出
 */
/**
 * 格式化单张牌文本输出，兼容基础Card与GameCard
 */
// shuanglong.ts
export function formatCard(c: Card | GameCard): string {
  const uidText = "uid" in c ? `[${c.uid}]` : "";
  if ("func" in c) {
    if (c.func === "lai") return `${uidText}癞子`;
    if (c.func === "changeColor") return `${uidText}改色`;
    if (c.func === "chance") return `${uidText}机会`;
  }
  const rankMap: Record<number, string> = {5:'5',6:'6',7:'7',8:'8',9:'9',10:'10',11:'J',12:'Q',13:'K',14:'A'};
  const suitMap: Record<number, string> = {0:'♠',1:'♦',2:'❤',3:'♣'};
  const rankStr = rankMap[c.rank] || String(c.rank);
  const suitStr = c.suit !== undefined ? suitMap[c.suit] : '';
  return `${uidText}${suitStr}${rankStr}`;
}

/**
 * 获取玩家完整视图：手牌+摸牌区+成型牌组 + 推演大番
 */
export function getPlayerGameView(game: ShuangLongGame, playerIdx: number): string {
  const p = game.players[playerIdx];
  const lines: string[] = [];
  lines.push(`==== 玩家${p.uid}状态 ====`);
  lines.push(`手牌：${p.hand.map(formatCard).join(" ")}`);
  lines.push(`摸牌区：${p.pool ? formatCard(p.pool) : "空"}`);
  lines.push(`成型牌组数量：${p.groups.length}`);
  for (const g of p.groups) {
    lines.push(`  牌组${g.groupId}: ${g.cards.map(formatCard).join(",")}`);
  }
  return lines.join("\n");
}
/**
 * 获取玩家的大番推演结果（仅推荐大番，不含手牌信息）
 */
export function getPlayerFanDeduction(game: ShuangLongGame, playerIdx: number): string {
  const p = game.players[playerIdx];
  const ultList = deduceUltimateBigFan(p);
  const lines: string[] = [];
  lines.push('===== 推荐大番 =====');
  if (ultList.length === 0) {
    lines.push('  无可达成的大番');
  } else {
    for (const item of ultList) {
      const groupText = item.simGroupsDesc.map(s => `[${s}]`).join(' + ');
      const laiTip = item.requireLai ? '【依赖癞子】' : '';
      const drawTip = item.needDrawRanks.length > 0 ? ` |需摸:${item.needDrawRanks.join(',')}` : '';
      const cond = item.needCards.join('；');
      lines.push(`▪ ${item.name} ×${item.rate} ${laiTip}`);
      lines.push(`    模拟牌组:${groupText} |条件:${cond}${drawTip}`);
    }
  }
  return lines.join('\n');
}
/**
 * 获取全部番列表文本，供指令「双龙番列表」调用
 */
export function getAllFanListOutput(): string {
  return printAllFanList();
}

// ===================== 改色牌执行 =====================

/**
 * 执行改色牌操作
 * @param game 对局实例
 * @param playerIdx 操作玩家索引
 * @param targetType 目标类型：'handCard' | 'groupFirstFour' | 'directDraw'
 * @param targetUid 当 targetType=handCard 时为手牌uid，当 groupFirstFour 时为组id
 * @param cardIndex 当 groupFirstFour 时，指定组内牌索引（0~3）
 * @returns GameStepResult
 */
export function executeChangeColor(
  game: ShuangLongGame,
  playerIdx: number,
  targetType: ChangeColorTargetType,
  targetUid?: number,
  cardIndex?: number
): GameStepResult {
  const player = game.players[playerIdx];
  // 检查改色牌是否存在并暂移除（操作失败/驳回时放回手牌）
  const changeIdx = player.hand.findIndex(c => c.func === 'changeColor');
  if (changeIdx === -1) return { done: false, msg: '手牌中没有改色牌' };
  const changeCard = player.hand.splice(changeIdx, 1)[0];
  // 统一失败路径：改色牌放回手牌
  const restoreChangeCard = (msg: string, done = false): GameStepResult => {
    player.hand.push(changeCard);
    return { done, msg };
  };

  let drawn: GameCard | null = null;
  if (targetType === 'directDraw') {
    drawn = drawOne(game);
    if (!drawn) return restoreChangeCard('牌库已空', true);
    // 将摸到的牌从手牌移到摸牌区
    const idx = player.hand.findIndex(c => c.uid === drawn!.uid);
    if (idx !== -1) {
      const moved = player.hand.splice(idx, 1)[0];
      player.pool = moved;
      game.huPendingCard = moved;
      game.isZiMo = true;
    }
    return { done: false, msg: `改色牌打出，直接摸牌，摸到 ${formatCard(drawn)}，进入摸牌区` };
  }

  if (targetType === 'handCard') {
    if (targetUid === undefined) return restoreChangeCard('需要指定手牌uid');
    const targetIdx = player.hand.findIndex(c => c.uid === targetUid);
    if (targetIdx === -1) return restoreChangeCard('手牌中找不到该牌');
    const targetCard = player.hand[targetIdx];
    if (targetCard.suit === undefined) return restoreChangeCard('该牌没有花色，无法改变');
    const suits: Suit[] = [0, 1, 2, 3];
    const otherSuits = suits.filter(s => s !== targetCard.suit);
    const newSuit = otherSuits[Math.floor(Math.random() * otherSuits.length)];
    targetCard.suit = newSuit;
    // 摸牌
    drawn = drawOne(game);
    if (!drawn) return restoreChangeCard('牌库已空', true);
    const idx = player.hand.findIndex(c => c.uid === drawn!.uid);
    if (idx !== -1) {
      const moved = player.hand.splice(idx, 1)[0];
      player.pool = moved;
      game.huPendingCard = moved;
      game.isZiMo = true;
    }
    return { done: false, msg: `改色牌打出，将手牌 ${formatCard(targetCard)} 改为花色 ${newSuit}，摸到 ${formatCard(drawn)}` };
  }

  if (targetType === 'groupFirstFour') {
    if (targetUid === undefined || cardIndex === undefined) return restoreChangeCard('需要指定组id和牌索引');
    const group = player.groups.find(g => g.groupId === targetUid);
    if (!group) return restoreChangeCard('找不到该组');
    if (cardIndex < 0 || cardIndex >= Math.min(4, group.cards.length)) {
      return restoreChangeCard('牌索引无效，只能修改前4张');
    }
    const targetCard = group.cards[cardIndex];
    if (targetCard.suit === undefined) return restoreChangeCard('该牌没有花色，无法改变');
    const suits: Suit[] = [0, 1, 2, 3];
    const otherSuits = suits.filter(s => s !== targetCard.suit);
    const newSuit = otherSuits[Math.floor(Math.random() * otherSuits.length)];
    const oldSuit = targetCard.suit;
    targetCard.suit = newSuit;
    // C4：组内改色后校验牌组合法性，不合法则驳回（还原花色、改色牌放回手牌）
    const groupValid = isKeziCards(group.cards) || isShunziCards(group.cards) || isTonghuaCards(group.cards);
    if (!groupValid) {
      targetCard.suit = oldSuit;
      return restoreChangeCard(`改色失败：改色后牌组 ${group.groupId} 不合法，操作已驳回`);
    }
    // 按实际牌面刷新牌组类型
    if (isKeziCards(group.cards)) group.type = 'kezi';
    else if (isShunziCards(group.cards)) group.type = 'shunzi';
    else group.type = 'tonghua';
    // 摸牌
    drawn = drawOne(game);
    if (!drawn) return restoreChangeCard('牌库已空', true);
    const idx = player.hand.findIndex(c => c.uid === drawn!.uid);
    if (idx !== -1) {
      const moved = player.hand.splice(idx, 1)[0];
      player.pool = moved;
      game.huPendingCard = moved;
      game.isZiMo = true;
    }
    return { done: false, msg: `改色牌打出，将组${group.groupId}第${cardIndex+1}张牌改为花色${newSuit}，摸到 ${formatCard(drawn)}` };
  }

  return restoreChangeCard('未知的目标类型');
}

export type HuPlayerTurnResult = 
  | { type: 'autoHu'; huResult: HuDetectResult; msg: string }
  | { type: 'needChoice'; pendingCard: GameCard; canHu: boolean; canGang: boolean; msg: string }
  | { type: 'needGangChoice'; pendingCard: GameCard; msg: string }
  | { type: 'autoDiscard'; card: GameCard; msg: string }
  | { type: 'funcCard'; card: GameCard; msg: string } // 保留，但不再使用
  | { type: 'changeColor'; card: GameCard; msg: string } // 改色牌
  | { type: 'chance'; card: GameCard; candidates: Array<{ card: GameCard; canHu: boolean; huResult?: HuDetectResult; canGang: boolean; gangGroupId?: number }>; msg: string }
  | { type: 'gameOver' };

/**
 * 胡牌玩家自动摸打流程：摸牌 → 功能牌处理 → 胡牌/补杠判定或自动打出
 * existingCard：外部传入的牌（如改色/机会选择结果），本轮直接使用不再摸牌
 */
export function runHuPlayerTurn(
  game: ShuangLongGame,
  playerIdx: number,
  existingCard?: GameCard
): HuPlayerTurnResult {
  const player = game.players[playerIdx];
  if (!player.isHu) {
    return { type: 'autoDiscard', card: null as any, msg: '玩家未胡牌，不能自动摸打' };
  }

  // 循环处理，直到遇到非功能牌（机会牌除外）或需要玩家选择
  while (true) {
    let drawn: GameCard;
    if (existingCard) {
      drawn = existingCard;
      existingCard = undefined; // 仅使用一次
    } else {
      const card = drawOne(game);
      if (!card) {
        return { type: 'gameOver' };
      }
      // 从手牌中移除（因为 drawOne 已加入手牌）
      const idxInHand = player.hand.findIndex(c => c.uid === card.uid);
      if (idxInHand !== -1) player.hand.splice(idxInHand, 1);
      drawn = card;
    }

    // 放入摸牌区；先清 pending，避免上一张牌的陈旧触发干扰本轮
    player.pool = drawn;
    game.huPendingCard = null;
    // 摸牌后的胡牌判定属于自摸口径（癞子自摸可万能补牌）
    game.isZiMo = true;

    // 处理机会牌（需要玩家选择）
    if (drawn.func === 'chance') {
      const candidates = execChanceCard(game, playerIdx);
      if (candidates.length === 0) {
        player.pool = null;
        return { type: 'gameOver' };
      }
      const candidateInfos = candidates.map(card => {
        const evalResult = evaluateCardForHuPlayer(game, player, card);
        return {
          card,
          canHu: evalResult.canHu,
          huResult: evalResult.huResult,
          canGang: evalResult.canGang,
          gangGroupId: evalResult.gangGroupId,
        };
      });
      return {
        type: 'chance',
        card: drawn,
        candidates: candidateInfos,
        msg: '摸到机会牌，请选择一张候选牌'
      };
    }

    // 处理改色牌：留给上层交互（胡牌玩家只能改牌组或跳过/换一张）
    if (drawn.func === 'changeColor') {
      return { type: 'changeColor', card: drawn, msg: `摸到改色牌，请选择操作` };
    }

    // 处理癞子或普通牌：把本轮摸到的牌设为胡触发牌再检查胡和补杠
    game.huPendingCard = drawn;
    const huRes = checkPlayerHu(game, playerIdx, false);
    const canHu = huRes.canHu;
    const canGang = canAddGangWithCard(player, drawn);

    if (canHu && !canGang) {
      player.pool = null;
      game.huPendingCard = null;
      return { type: 'autoHu', huResult: huRes, msg: `自动胡！倍率 ×${huRes.maxMulti}` };
    } else if (canHu && canGang) {
      return { type: 'needChoice', pendingCard: drawn, canHu: true, canGang: true, msg: `摸到 ${formatCard(drawn)}，可胡或补杠，请选择` };
    } else if (!canHu && canGang) {
      return { type: 'needGangChoice', pendingCard: drawn, msg: `摸到 ${formatCard(drawn)}，可补杠或打出，请选择` };
    } else {
      if (drawn.func === 'lai') {
        // 癞子既不能胡也不能补杠：按规则直接打出癞子并摸一张新牌继续判定
        player.pool = null;
        const next = drawOne(game);
        if (!next) {
          return { type: 'gameOver' };
        }
        const idxInHand = player.hand.findIndex(c => c.uid === next.uid);
        if (idxInHand !== -1) player.hand.splice(idxInHand, 1);
        existingCard = next;
        continue;
      }
      // 既不能胡也不能补杠，打出（弃置摸牌，清触发牌）
      player.pool = null;
      game.huPendingCard = null;
      return { type: 'autoDiscard', card: drawn, msg: `打出 ${formatCard(drawn)}（无法胡或补杠）` };
    }
  }
}

/**
 * 处理胡牌玩家对别人打出牌的响应
 */
export function handleHuPlayerResponse(
  game: ShuangLongGame,
  huPlayerIdx: number,
  sourceCard: GameCard
): { canHu: boolean; huResult?: HuDetectResult; canGang: boolean; gangGroupId?: number } {
  const player = game.players[huPlayerIdx];
  if (!player.isHu) return { canHu: false, canGang: false };

  // 检查胡（用当前手牌+sourceCard）；临时替换 pending，结束后恢复原值
  const prevPending = game.huPendingCard;
  game.huPendingCard = sourceCard;
  const huRes = checkPlayerHu(game, huPlayerIdx, sourceCard.func === 'lai');
  game.huPendingCard = prevPending;
  const canHu = huRes.canHu;

  // 检查补杠（用sourceCard补杠）
  let canGang = false;
  let gangGroupId: number | undefined;
  for (const g of player.groups) {
    if (g.cards.length >= 10) continue;
    const test = [...g.cards, sourceCard];
    if (isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test)) {
      canGang = true;
      gangGroupId = g.groupId;
      break;
    }
  }

  return { canHu, huResult: canHu ? huRes : undefined, canGang, gangGroupId };
}

/**
 * 胡牌玩家执行补杠（使用外部牌）
 */
export function huPlayerDoAddGang(
  game: ShuangLongGame,
  playerIdx: number,
  groupId: number,
  card: GameCard
): GameStepResult {
  const player = game.players[playerIdx];
  if (!player.isHu) {
    return { done: false, msg: '只有胡牌玩家可以执行此补杠' };
  }
  const success = doAddGangWithCard(player, card, groupId);
  if (!success) {
    return { done: false, msg: '补杠失败' };
  }
  // 补杠后，摸一张新牌，继续自动流程（由上层调用）
  return { done: false, msg: '补杠成功，请继续' };
}

/**
 * 评估一张牌加入胡牌玩家手牌后的胡牌和补杠情况（不修改玩家状态）
 */
export function evaluateCardForHuPlayer(
  game: ShuangLongGame,
  player: ShuangLongPlayer,
  card: GameCard
): { canHu: boolean; huResult?: HuDetectResult; canGang: boolean; gangGroupId?: number } {
  // 复制手牌并加入卡牌
  const handCopy = [...player.hand, card];
  // 构造临时玩家
  const tempPlayer: IPlayer = {
    groups: player.groups.map(g => ({ ...g, cards: [...g.cards] })), // 牌组不变
    hand: handCopy,
    flowerLevel: player.flowerLevel,
  };
  // 检测胡
  const huRes = detectHu(false, game, tempPlayer, effectiveFanConfig(game));
  const canHu = huRes.canHu;

  // 检测补杠（用这张牌补杠）
  let canGang = false;
  let gangGroupId: number | undefined;
  for (const g of player.groups) {
    if (g.cards.length >= 10) continue;
    const test = [...g.cards, card];
    if (isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test)) {
      canGang = true;
      gangGroupId = g.groupId;
      break;
    }
  }

  return { canHu, huResult: canHu ? huRes : undefined, canGang, gangGroupId };
}

/**
 * AI玩家自动回合（不胡牌、不补杠）
 * 摸牌 → 如果是功能牌则自动处理 → 否则打出摸到的牌
 */
export function runAIPlayerTurn(game: ShuangLongGame, playerIdx: number): GameStepResult {
  const player = game.players[playerIdx];
  if (player.isHu) {
    return { done: false, msg: 'AI玩家已胡牌，跳过', skipNextTurn: true };
  }

  // 摸牌
  let drawn = drawOne(game);
  if (!drawn) {
    return { done: true, msg: '牌库耗尽，对局结束' };
  }
  // 从手牌移到pool（drawOne 已加入手牌）
  const popIdx = player.hand.findIndex(c => c.uid === drawn!.uid);
  if (popIdx !== -1) player.hand.splice(popIdx, 1);
  player.pool = drawn;
  game.huPendingCard = drawn;

  // 处理功能牌（机会牌/改色牌/癞子均为摸到即使用，不保留）：使用后继续判定新摸到的牌
  let guard = 0
  while (drawn && (drawn.func === 'chance' || drawn.func === 'changeColor' || drawn.func === 'lai')) {
    if (++guard > 200) break
    if (drawn.func === 'chance') {
      // 自动执行机会牌：取候选，选第一张（选中的计入叠花）
      const candidates = execChanceCard(game, playerIdx);
      if (candidates.length === 0) {
        player.pool = null;
        return { done: true, msg: '牌库已空' };
      }
      const selected = candidates[0];
      game.pool.push(...candidates.slice(1)); // 未选中的放回牌堆
      if (!player.isHu) countFlowerOnce(player, selected);
      player.pool = selected;
      game.huPendingCard = selected;
      drawn = selected;
      // 选中的牌若为机会/改色/癞子，继续循环处理
      continue;
    }
    // 改色牌 / 癞子：直接弃置并摸一张新牌（不改变牌面、不补杠）
    player.pool = null;
    const newDrawn = drawOne(game);
    if (!newDrawn) return { done: true, msg: '牌库已空' };
    const idx = player.hand.findIndex(c => c.uid === newDrawn.uid);
    if (idx !== -1) player.hand.splice(idx, 1);
    player.pool = newDrawn;
    game.huPendingCard = newDrawn;
    drawn = newDrawn;
  }

  if (!drawn) {
    return { done: true, msg: '牌库已空' };
  }

  // 普通牌：AI不胡、不补杠，直接打出（走统一响应窗口，其它未胡玩家可响应）
  const outCard = player.pool;
  player.pool = null;
  return openDiscardResponse(game, playerIdx, outCard!);
}

// ===================== 高级 AI =====================
//
// 策略概述（功能牌一律"结果真正保留"，不因使用而白丢/重摸）：
//   1) 回合循环内先检测自摸胡 → 可胡直接自摸
//   2) 机会牌：用「手牌 + 该候选」的总价值（能胡/进张数/倍率/结构）选最优候选，
//      若候选恰好补全已有的对子/搭子（成组关键张：对→刻、搭→顺）则额外加权，
//      选中即成为本回合摸牌并进入后续胡/杠/出牌流程
//   3) 改色牌：枚举「直接换一张 / 改某手牌花色 / 改某牌组前 4 张之一花色」，按改后
//      手牌+牌组总价值择优（同花刻/同花顺、手牌同花面子收益最大），目标花色由 AI 选定
//   4) 摸到癞子：优先安全补杠；否则按「复制后手牌总价值最高 + 成组关键张优先」选目标复制；
//      否则弃置重摸
//   5) 暗杠：手牌+摸牌区有 4 张同点数且<2组
//   6) 补杠：摸到的牌能让某牌组扩展且不失去同花特殊类型
//   7) 出牌：枚举可弃牌，对每个候选计算真实留下的 7 张手（弃手牌时并入摸牌区），
//      按三级比较选最优：摸到即胡的进张数 usefulCount → 最大番型倍率 bestMulti
//      → 结构价值 handStructureScore（面子/对子/搭子/同花素材/癞子，离听远时弃孤张不弃结构）
//   8) 响应别人打出：胡>杠>碰>吃，杠/碰/吃只在「动作后向听/可用牌数变好」时执行
//
// 实现注：所有动作只跑在引擎纯函数内，不依赖 UI/koishi；上层（index.ts）按 aiLevel 选择调用

/** 枚举牌库中可作为「完成牌」的不重复类型（suit_rank 字符串、癞子） */
export function getAvailableCompletionTypes(game: ShuangLongGame): Set<string> {
  const types = new Set<string>()
  for (const c of game.pool) {
    if (c.func === null && c.suit !== undefined) {
      types.add(`${c.suit}_${c.rank}`)
    } else if (c.func === 'lai') {
      types.add('lai')
    }
  }
  return types
}

/**
 * 把「类型 key」转回一张用于推演的牌。
 * key === 'lai' → 癞子；否则 `${suit}_${rank}` → 普通牌。
 */
function completionCardFromKey(key: string): GameCard {
  if (key === 'lai') {
    return { rank: 5, suit: 0, func: 'lai', uid: -1 } as GameCard
  }
  const [s, r] = key.split('_').map(Number)
  return { rank: r, suit: s, func: null, uid: -1 } as GameCard
}

/**
 * 给定一组 7 张手 + 现存 groups，遍历所有可作「完成牌」的类型，
 * 返回「能使 detectHu 返回 canHu 的完成类型数」与其中的最大倍率。
 * 这两个数用作向听/牌效的近似度量：可用牌数越大、向听越低。
 */
export function evaluateHandValue(
  game: ShuangLongGame,
  handAfter: GameCard[],
  groupsAfter: Group[],
  playerIdx = 0
): { usefulCount: number; bestMulti: number; canHuNow: boolean } {
  const completionTypes = getAvailableCompletionTypes(game)
  const player = game.players[playerIdx] ?? game.players[0] // flowerLevel 不参与牌型计算
  const baseFlower = player.flowerLevel
  let usefulCount = 0
  let bestMulti = 0
  // 当前手牌是否已直接成胡
  let canHuNow = false
  if (handAfter.length === 8 || (handAfter.length === 7 && groupsAfter.length < 2)) {
    const tempPlayer: IPlayer = {
      groups: groupsAfter.map(g => ({ ...g, cards: [...g.cards] })),
      hand: [...handAfter],
      flowerLevel: baseFlower,
    }
    const directHu = detectHu(false, game, tempPlayer, effectiveFanConfig(game))
    if (directHu.canHu) {
      canHuNow = true
      if (directHu.maxMulti && directHu.maxMulti > bestMulti) bestMulti = directHu.maxMulti
    }
  }
  for (const key of completionTypes) {
    const completion = completionCardFromKey(key)
    const tempPlayer: IPlayer = {
      groups: groupsAfter.map(g => ({ ...g, cards: [...g.cards] })),
      hand: [...handAfter, completion],
      flowerLevel: baseFlower,
    }
    const huRes = detectHu(false, game, tempPlayer, effectiveFanConfig(game))
    if (huRes.canHu) {
      usefulCount++
      if (huRes.maxMulti && huRes.maxMulti > bestMulti) bestMulti = huRes.maxMulti
    }
  }
  return { usefulCount, bestMulti, canHuNow }
}

/** 统计命中番型条目数（大番 + 小番 + 各组单组番），用于「番型数」显示 */
export function countHuFanItems(huRes: HuDetectResult): number {
  const bigCount = huRes.hitBig?.length || 0
  // 视频番型面板（第34手 11 项、无改色终局 19.2万倍/第11手 番型数10）均不把
  // 「最小叠花/最大叠花」列为番型条目：叠花只参与倍率，不计入番型数。
  const DIEHUA_NAMES = ["最小叠花", "最大叠花"]
  const smallCount = (huRes.hitSmall || []).filter(f => !DIEHUA_NAMES.includes(f.name)).length
  const groupCount = (huRes.groupHitSingles || []).reduce(
    (sum, g) => sum + (g.fans || []).filter(f => !DIEHUA_NAMES.includes(f.name)).length,
    0
  )
  return bigCount + smallCount + groupCount
}

export interface FanItemLite {
  name: string
  rate: number
}

export interface TingPaiWinCard {
  key: string
  card: GameCard
  /** 牌池中该牌型的剩余张数 */
  remaining: number
  maxMulti: number
  fanCount: number
  /** 该完成牌的番型条目签名（用于同番型去重统计番型数） */
  fanSig?: string
  /** 该完成牌的番型条目明细（名称 + 倍率） */
  fanItems?: FanItemLite[]
}

export interface TingPaiInfo {
  ting: boolean
  /** 胡牌种数（不同牌型数，对应听牌提示「胡牌 X张」） */
  winCount: number
  /** 牌池中所有可胡牌型的物理剩余张数之和（对应真实对局弹窗标题「胡 X张」） */
  remainingCount: number
  /** 听牌总计倍率 = Σ(牌池剩余张数 × 该完成牌最高倍率)（对应真实对局弹窗标题「总计 Y倍」） */
  totalMulti: number
  bestMulti: number
  fanCount: number
  winCards: TingPaiWinCard[]
  /** 全部可胡完成牌类型（含牌池剩余 0 张的类型，对应真实对局番型明细弹窗灰显格） */
  allWinCards?: TingPaiWinCard[]
  /** 去重后的当前听牌番型明细（按完成牌最高倍率顺序；与 fanCount 项数一致） */
  fanItems?: FanItemLite[]
}

/**
 * 计算玩家当前手牌的听牌信息：枚举牌池中仍有剩余的完成牌类型（普通牌 / 癞子），
 * 逐一与手牌拼接判定胡牌，统计可胡牌型数、剩余张数与最高倍率/番型数。
 * 不改动任何对局状态；已胡玩家返回未听牌空结果。
 */
export function getTingPaiInfo(game: ShuangLongGame, playerIdx: number): TingPaiInfo {
  const empty: TingPaiInfo = { ting: false, winCount: 0, remainingCount: 0, totalMulti: 0, bestMulti: 0, fanCount: 0, winCards: [] }
  const p = game.players[playerIdx]
  if (!p) return empty

  // 牌池中可作为完成牌的类型与剩余张数（改色/机会牌不能直接胡）
  const remainingMap = new Map<string, number>()
  for (const c of game.pool) {
    let key: string | null = null
    if (c.func === null && c.suit !== undefined) key = `${c.suit}_${c.rank}`
    else if (c.func === 'lai') key = 'lai'
    if (!key) continue
    remainingMap.set(key, (remainingMap.get(key) || 0) + 1)
  }

  const wins: TingPaiWinCard[] = []
  const allWins: TingPaiWinCard[] = []
  // 固定遍历全部 41 种完成牌类型（癞子 + 4 花色×5~A），剩余 0 张的类型仅进入 allWinCards 供弹窗灰显
  const allKeys: string[] = ['lai']
  for (let suit = 0; suit <= 3; suit++) {
    for (let rank = 5; rank <= 14; rank++) allKeys.push(`${suit}_${rank}`)
  }
  for (const key of allKeys) {
    const remaining = remainingMap.get(key) || 0
    const card = completionCardFromKey(key)
    const tempPlayer: IPlayer = {
      groups: p.groups.map(g => ({ ...g, cards: [...g.cards] })),
      hand: [...p.hand, card],
      flowerLevel: p.flowerLevel,
    }
    const huRes = detectHu(false, game, tempPlayer, effectiveFanConfig(game))
    if (huRes.canHu) {
      const DIEHUA_NAMES = ['最小叠花', '最大叠花']
      const fanItems: FanItemLite[] = [
        ...(huRes.hitBig || []).map(f => ({ name: f.name, rate: f.rate })),
        ...(huRes.hitSmall || []).filter(f => !DIEHUA_NAMES.includes(f.name)).map(f => ({ name: f.name, rate: f.rate })),
        ...(huRes.groupHitSingles || []).flatMap(g => (g.fans || []).filter(f => !DIEHUA_NAMES.includes(f.name)).map(f => ({ name: f.name, rate: f.rate }))),
      ]
      const sig = [
        ...(huRes.hitBig || []).map(f => `B:${f.name}`),
        ...(huRes.hitSmall || []).map(f => `S:${f.name}`),
        ...(huRes.groupHitSingles || []).flatMap(g => (g.fans || []).map(f => `G:${f.name}`)),
      ].join('|')
      const winItem: TingPaiWinCard = {
        key,
        card,
        remaining,
        maxMulti: huRes.maxMulti || 0,
        fanCount: countHuFanItems(huRes),
        fanSig: sig,
        fanItems,
      }
      allWins.push(winItem)
      if (remaining > 0) wins.push(winItem)
    }
  }
  wins.sort((a, b) => b.maxMulti - a.maxMulti || b.remaining - a.remaining || a.key.localeCompare(b.key))
  // allWinCards 保持「癞子 → ♠5~A → ♦5~A → ♥5~A → ♣5~A」顺序，与真实对局番型明细弹窗网格一致
  if (wins.length === 0) return empty
  const seenSigs = new Set<string>()
  const fanItems: FanItemLite[] = []
  let fanCount = 0
  for (const w of wins) {
    const sig = w.fanSig || w.key
    if (seenSigs.has(sig)) continue
    seenSigs.add(sig)
    fanCount += w.fanCount
    for (const it of w.fanItems || []) fanItems.push({ ...it })
  }
  const remainingCount = wins.reduce((s, w) => s + w.remaining, 0)
  // 真实对局「番型数」弹窗标题口径：胡X张 = 牌池剩余可胡张数，总计Y倍 = 各可胡张 × 对应完成牌倍率之和
  const totalMulti = wins.reduce((s, w) => s + w.remaining * w.maxMulti, 0)
  return {
    ting: true,
    winCount: wins.length,
    remainingCount,
    totalMulti,
    bestMulti: wins[0].maxMulti,
    // 视频口径：番型数 = 所有可胡完成牌展示的番型条目数（不同番型组合分别累加；
    // 如第47手 6♥/6♦ 两种完成牌番型完全相同只计一次，无改色终局 J/A 两种不同番型组合则相加）
    fanCount,
    winCards: wins,
    allWinCards: allWins,
    fanItems,
  }
}

/**
 * 结构价值分：评估「弃牌后留下的手牌 + 已成型 groups」的成番/成胡潜力。
 * 用作弃牌候选在 usefulCount / bestMulti 打平时的决胜项——避免"离听较远时
 * 所有候选并列 0、直接弃手牌第一张"的随意行为，改成保留面子、对子、搭子、
 * 同花素材与癞子，打出对当前结构最无用的一张（即最不容易凑成番型的一张）。
 *
 * 思路：在 2 - groundGroups 组配额内，枚举手牌可提取的互斥三张组（刻/顺/同花），
 * 取「已提组数 × 组权重 + 剩余牌素材分（对子/连张搭子/同花素材/癞子）」最大者。
 * 纯推演，不修改任何状态。
 */
export function handStructureScore(hand: GameCard[], groundGroups: Group[]): number {
  const maxGroups = Math.max(0, 2 - groundGroups.length)
  const combinable = hand.filter(c => c.func === null || c.func === 'lai')
  const GROUP_VAL = 200000

  /** 剩余牌素材分：对子 / 顺子搭子 / 同花素材 / 癞子 */
  const scoreRemainder = (cards: GameCard[]): number => {
    const normal = cards.filter(c => c.func === null)
    const laiCount = cards.length - normal.length
    let s = laiCount * 3000

    // 对子（同点数 ≥2）
    const rankCount = new Map<number, number>()
    for (const c of normal) rankCount.set(c.rank, (rankCount.get(c.rank) || 0) + 1)
    for (const n of rankCount.values()) {
      if (n >= 2) s += 5000
      if (n >= 3) s += 30000 // 同点数三张（配额不足未提组时仍视为强素材）
    }

    // 顺子搭子：互异点数，差 1（两面）或差 2（嵌张）
    const ranks = [...rankCount.keys()]
    for (let i = 0; i < ranks.length; i++) {
      for (let j = i + 1; j < ranks.length; j++) {
        const d = Math.abs(ranks[i] - ranks[j])
        if (d === 1) s += 900
        else if (d === 2) s += 600
      }
    }

    // 同花素材：同花色 ≥2 张
    const suitCount = new Map<number, number>()
    for (const c of normal) {
      if (c.suit === undefined) continue
      suitCount.set(c.suit, (suitCount.get(c.suit) || 0) + 1)
    }
    for (const n of suitCount.values()) {
      if (n >= 3) s += 30000 + (n - 3) * 3000
      else if (n === 2) s += 400
    }
    return s
  }

  // 枚举互斥三张组提取，取 max(组数×组权重 + 剩余素材分)
  let best = -Infinity
  const dfs = (cards: GameCard[], extracted: number) => {
    const total = extracted * GROUP_VAL + scoreRemainder(cards)
    if (total > best) best = total
    if (extracted >= maxGroups) return
    const n = cards.length
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        for (let k = j + 1; k < n; k++) {
          const triple = [cards[i], cards[j], cards[k]]
          if (isKeziCards(triple) || isShunziCards(triple) || isTonghuaCards(triple)) {
            const rest = cards.filter((_, idx) => idx !== i && idx !== j && idx !== k)
            dfs(rest, extracted + 1)
          }
        }
      }
    }
  }
  dfs(combinable, 0)
  return best === -Infinity ? 0 : best
}

/**
 * 在玩家手牌+摸牌区里选一张弃牌：弃牌后留下的手牌应保持最高的胡牌潜力。
 * 三级比较（每级都是越大越好）：
 *   1) usefulCount —— 弃后手牌还能"摸到即胡"的进张种类数（胡牌概率的直接代理）
 *   2) bestMulti   —— 其中能达到的最大番型倍率（同为听牌时优先保留大番潜力）
 *   3) handStructureScore —— 面子/对子/搭子/同花素材/癞子的结构价值
 *      （离听较远、usefulCount 全为 0 时由它主导：弃孤张、留结构）
 * 关键修正：打出"手牌"时，摸牌区的牌会并入再打出，评估必须包含这张摸牌，
 * 否则会系统性低估"弃手牌"而总是弃刚摸的牌。
 * 不改原状：纯推演，返回要弃的 uid（摸牌区或手牌），没有可用候选时返回 null。
 */
export function pickBestDiscardUid(
  game: ShuangLongGame,
  playerIdx: number
): number | null {
  const player = game.players[playerIdx]
  const candidates: GameCard[] = [...player.hand]
  if (player.pool) candidates.push(player.pool)
  if (candidates.length === 0) return null

  let bestUid: number | null = null
  let bestU = -1
  let bestM = -1
  let bestS = -Infinity
  for (const c of candidates) {
    if (c.func !== null) continue // 功能牌不能直接打出（真实玩家路径会拦截；癞子另有处理）
    const inPool = !!player.pool && player.pool.uid === c.uid
    // 打出 c 后真正留下的手牌（统一 7 张口径）
    let handAfter: GameCard[]
    if (inPool) {
      handAfter = [...player.hand] // 打出刚摸的：手牌原样
    } else {
      handAfter = player.hand.filter(x => x.uid !== c.uid)
      if (player.pool) handAfter.push(player.pool) // 摸牌并入后再打出手牌
    }
    const { usefulCount, bestMulti } = evaluateHandValue(game, handAfter, player.groups, playerIdx)
    const structure = handStructureScore(handAfter, player.groups)
    const better =
      usefulCount > bestU ||
      (usefulCount === bestU && (bestMulti > bestM || (bestMulti === bestM && structure > bestS)))
    if (better) {
      bestUid = c.uid
      bestU = usefulCount
      bestM = bestMulti
      bestS = structure
    }
  }
  return bestUid
}

/**
 * 「成组关键张」奖励：added 是否补全了手中已有的 2 张结构 —— 同点对→刻、差1/差2 搭子→顺。
 * 只有「需要特定点数」的刻/顺完成才算功能牌的高价值用法：这类完成张稀缺（同点数整副牌就几张），
 * 能把手中现成的对子/搭子一步推进为确定成组。相反的「松散同花」（任意同花色第三张都能凑出）
 * 几乎人人可及，不该浪费功能牌去凑 —— 否则会出现"手牌明明有 9♠9♥对子，却把癞子/机会拿去
 * 复制 J 凑了个无关同花"这类反直觉选择。刻完成奖励高于顺完成；无补全则 0。
 */
function keystoneCompletionBonus(hand: GameCard[], added: GameCard): number {
  if (added.func !== null || added.suit === undefined) return 0
  const normal = hand.filter(c => c.func === null)
  const sameRank = normal.filter(c => c.rank === added.rank).length
  if (sameRank >= 2) return 60000 // 对子 → 刻（含 3+1 补杠潜力）
  const ranks = new Set(normal.map(c => c.rank))
  const r = added.rank
  if (
    (ranks.has(r - 2) && ranks.has(r - 1)) ||
    (ranks.has(r - 1) && ranks.has(r + 1)) ||
    (ranks.has(r + 1) && ranks.has(r + 2))
  ) {
    return 40000 // 搭子 → 顺
  }
  return 0
}

/**
 * 在一组候选牌（机会牌的候选）中选最佳的一张：候选选中后会成为本回合真正的摸牌并保留，
 * 因此以「手牌 + 候选」的总价值评估 —— 能立即胡最高优先，其次看摸到即胡的进张数与番型倍率，
 * 再以结构价值决胜；若该候选恰好补全手中已有的对子/搭子（成组关键张）则额外加权，避免
 * "凑对子为刻"被"随手凑同花"这类表面结构分压过。
 * 改色/机会这类候选选中后仍需二次解析，价值按当前保留手牌结构计（近似重摸），
 * 除非没有更优的普通/癞子候选否则不会选到它们。
 */
export function pickBestChanceCandidate(
  game: ShuangLongGame,
  playerIdx: number,
  candidates: GameCard[]
): GameCard {
  if (candidates.length === 0) {
    throw new Error('pickBestChanceCandidate: 空候选')
  }
  if (candidates.length === 1) return candidates[0]
  const player = game.players[playerIdx]
  let bestCard = candidates[0]
  let bestScore = -Infinity
  for (const cand of candidates) {
    // 改色/机会候选：选中后会被当作功能牌继续解析（改色重摸 / 机会连锁），
    // 价值约等于「保留当前手牌、多摸一次」——按现有手牌结构计分，作为最后兜底。
    if (cand.func === 'changeColor' || cand.func === 'chance') {
      const sc = handStructureScore(player.hand, player.groups)
      if (sc > bestScore) {
        bestScore = sc
        bestCard = cand
      }
      continue
    }
    // 普通/癞子候选：作为本回合摸牌并入，选让总价值最高者
    const handAfter = [...player.hand, cand]
    const { usefulCount, bestMulti, canHuNow } = evaluateHandValue(game, handAfter, player.groups, playerIdx)
    const score =
      (canHuNow ? 1e24 : 0) +
      usefulCount * 1e15 +
      bestMulti * 1e4 +
      handStructureScore(handAfter, player.groups) +
      keystoneCompletionBonus(player.hand, cand)
    if (score > bestScore) {
      bestScore = score
      bestCard = cand
    }
  }
  return bestCard
}

/**
 * 在手牌中找 4 张可暗杠的（必须同点数且非功能牌）
 * 返回 4 个 uid；找不到返回 null
 */
function findAnGangOption(player: ShuangLongPlayer): number[] | null {
  const allCards = [...player.hand]
  if (player.pool) allCards.push(player.pool)
  const normalCards = allCards.filter(c => c.func === null)
  if (normalCards.length < 4) return null
  const byRank: Record<number, GameCard[]> = {}
  for (const c of normalCards) {
    if (!byRank[c.rank]) byRank[c.rank] = []
    byRank[c.rank].push(c)
  }
  for (const r in byRank) {
    if (byRank[r].length >= 4) {
      return byRank[r].slice(0, 4).map(c => c.uid)
    }
  }
  return null
}

/**
 * 在现有 groups 中找可用「补杠」的：手牌或 pool 里有一张牌加入后能成刻/顺/同花（且不超 10 张）
 * 返回目标 groupId + 待加入牌 uid；不损失同花特殊类型优先
 */
function findAddGangOption(
  player: ShuangLongPlayer,
  candidateCard: GameCard
): { groupId: number; cardUid: number } | null {
  if (player.groups.length === 0) return null
  if (candidateCard.func !== null && candidateCard.func !== 'lai') return null
  let bestSafe: { groupId: number; cardUid: number } | null = null
  let bestAny: { groupId: number; cardUid: number } | null = null
  for (const g of player.groups) {
    if (g.cards.length >= 10) continue
    const test = [...g.cards, candidateCard]
    if (isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test)) {
      const any = { groupId: g.groupId, cardUid: candidateCard.uid }
      bestAny = any
      if (!addGangLosesSpecialGroup(g.cards, candidateCard)) {
        bestSafe = any
        break
      }
    }
  }
  return bestSafe ?? bestAny
}

/**
 * 对癞子：在已有 groups 里挑一组可「补进癞子」且不失去同花特殊类型的，返回该 groupId
 * 找不到返回 null。复用 playerDoAddGang 即可。
 */
function findLaiAddGangGroup(player: ShuangLongPlayer, lai: GameCard): number | null {
  for (const g of player.groups) {
    if (g.cards.length >= 10) continue
    const test = [...g.cards, lai]
    if (isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test)) {
      if (!addGangLosesSpecialGroup(g.cards, lai)) {
        return g.groupId
      }
    }
  }
  return null
}

/**
 * 对癞子：挑一张最适合"复制"的目标普通手牌。
 * 逐张枚举：模拟"复制该牌进摸牌区"后手牌（原手牌 + 副本）的胡牌/结构总价值，
 * 选让手牌价值最高的一张；若副本恰好把手中的对子/搭子补全成刻/顺（成组关键张）
 * 则额外加权，使"复制 9 凑 9♥9♦9♠"这类真正推进结构的用法优于"复制孤张凑松散同花"。
 * 返回目标 uid；找不到返回 null。
 */
function findLaiCopyTarget(game: ShuangLongGame, playerIdx: number): number | null {
  const player = game.players[playerIdx]
  const normal = player.hand.filter(c => c.func === null)
  if (normal.length === 0) return null
  let bestUid: number | null = null
  let bestScore = -Infinity
  for (const c of normal) {
    // 副本 uid 用负值：不参与真实 uid 匹配，仅作手牌去重标记
    const dup: GameCard = { ...c, uid: -(c.uid + 100000) }
    const handAfter = [...player.hand, dup]
    const { usefulCount, bestMulti } = evaluateHandValue(game, handAfter, player.groups, playerIdx)
    const sc =
      usefulCount * 1e18 +
      bestMulti * 1e6 +
      handStructureScore(handAfter, player.groups) +
      keystoneCompletionBonus(player.hand, c)
    if (sc > bestScore) {
      bestScore = sc
      bestUid = c.uid
    }
  }
  return bestUid
}

/** 摸一张新牌并放入摸牌区；返回 null 表示牌库已空 */
function drawToPool(game: ShuangLongGame, playerIdx: number): GameCard | null {
  const player = game.players[playerIdx]
  const drawn = drawOne(game)
  if (!drawn) return null
  const i = player.hand.findIndex(c => c.uid === drawn.uid)
  if (i !== -1) player.hand.splice(i, 1)
  player.pool = drawn
  return drawn
}

/**
 * 已成型牌组价值：同花刻/同花顺（倍率双算）最高，纯同花次之，普通组再次；
 * 长度超过 3（杠/补杠延伸）按张数加成。供改色/复制等"保留一手"决策打分。
 */
function completedGroupScore(groups: Group[]): number {
  let s = 0
  for (const g of groups) {
    if (g.cards.length < 3) continue
    if (isTongHuaSpecialGroup(g.cards)) s += 900000
    else if (isTonghuaCards(g.cards)) s += 500000
    s += (g.cards.length - 3) * 60000
  }
  return s
}

/**
 * 一手牌（无摸牌区）的总价值分：
 *   摸到即胡进张数 usefulCount → 最大番型倍率 bestMulti → 结构价值 → 已成型牌组价值。
 * 用于机会候选 / 改色目标 / 癞子复制目标等需要"比较保留哪一手更好"的决策。
 */
function stateScore(game: ShuangLongGame, hand: GameCard[], groups: Group[], playerIdx = 0): number {
  const { usefulCount, bestMulti } = evaluateHandValue(game, hand, groups, playerIdx)
  return usefulCount * 1e18 + bestMulti * 1e6 + handStructureScore(hand, groups) + completedGroupScore(groups)
}

/** 改色牌可执行动作：直接换一张 / 改某手牌花色 / 改某牌组前 4 张花色 */
type ChangeColorChoice =
  | { kind: 'directDraw' }
  | { kind: 'hand'; uid: number; suit: Suit }
  | { kind: 'group'; groupId: number; cardIndex: number; suit: Suit }

/**
 * 改色牌最优用法：枚举「直接换一张 / 改某张手牌花色 / 改某牌组前 4 张之一花色」，
 * 对每个（目标牌 × 0-3 目标花色）推演改后状态（牌组改色需仍为合法刻/顺/同花），
 * 取 stateScore 最大者。找不到比"直接换一张"更好的目标时返回 null。
 */
function pickChangeColorAction(game: ShuangLongGame, playerIdx: number): ChangeColorChoice | null {
  const player = game.players[playerIdx]
  const suits: Suit[] = [0, 1, 2, 3]
  let bestScore = stateScore(game, player.hand, player.groups, playerIdx)
  let best: ChangeColorChoice = { kind: 'directDraw' }

  // 手牌目标：把某张普通牌改成更利于凑组/番型的花色
  for (const c of player.hand) {
    if (c.func !== null || c.suit === undefined) continue
    for (const suit of suits) {
      if (suit === c.suit) continue
      const handAfter = player.hand.map(x => (x.uid === c.uid ? { ...x, suit } : x))
      const sc = stateScore(game, handAfter, player.groups, playerIdx)
      if (sc > bestScore) {
        bestScore = sc
        best = { kind: 'hand', uid: c.uid, suit }
      }
    }
  }

  // 牌组目标：把某组前 4 张之一改成更优花色（同花刻/同花顺收益大），改后须仍合法
  // 牌组全为同花时改色必须换花色会破坏同花（规则兜底为换一张），AI 不选此类牌组改色
  for (const g of player.groups) {
    if (isTonghuaCards(g.cards)) continue
    const limit = Math.min(4, g.cards.length)
    for (let ci = 0; ci < limit; ci++) {
      const c = g.cards[ci] as GameCard
      if (c.func !== null || c.suit === undefined) continue
      for (const suit of suits) {
        if (suit === c.suit) continue
        const cardsAfter = g.cards.map(x => ((x as GameCard).uid === c.uid ? { ...x, suit } : x))
        if (!(isKeziCards(cardsAfter) || isShunziCards(cardsAfter) || isTonghuaCards(cardsAfter))) continue
        const groupsAfter = player.groups.map(x =>
          x.groupId === g.groupId ? { ...x, cards: cardsAfter } as Group : x)
        const sc = stateScore(game, player.hand, groupsAfter, playerIdx)
        if (sc > bestScore) {
          bestScore = sc
          best = { kind: 'group', groupId: g.groupId, cardIndex: ci, suit }
        }
      }
    }
  }
  return best.kind === 'directDraw' ? null : best
}

/**
 * 改色牌解析（本回合摸到改色牌时）：消费改色牌 → 按最优选择改目标牌花色（或直接换一张）→
 * 摸一张新牌进摸牌区。真正的目标花色由 AI 选定（与玩家交互可指定花色一致），而非引擎随机。
 */
function resolveChangeColorForAI(game: ShuangLongGame, playerIdx: number): void {
  const player = game.players[playerIdx]
  // 改色牌在摸牌区：打出即从摸牌区移除（等价玩家从摸牌区使用改色牌）
  player.pool = null
  game.huPendingCard = null
  const choice = pickChangeColorAction(game, playerIdx)
  if (choice && choice.kind === 'hand') {
    const target = player.hand.find(c => c.uid === choice.uid)
    if (target && target.suit !== undefined) target.suit = choice.suit
  } else if (choice && choice.kind === 'group') {
    const group = player.groups.find(g => g.groupId === choice.groupId)
    if (group) {
      const target = group.cards[choice.cardIndex]
      if (target && target.suit !== undefined) {
        target.suit = choice.suit
        recomputeGroupType(group)
      }
    }
  }
  // 改色成功后摸一张新牌（改色牌被消耗，手牌数守恒）
  if (!drawToPool(game, playerIdx)) game.huPendingCard = null
}

/**
 * 机会牌解析：从候选里选最优的一张成为本回合摸牌 —— 选中的牌真正保留并进入后续
 * 胡/杠/出牌流程（未选中的放回牌堆尾部）。若候选为空（牌库恰好耗尽）则清空摸牌区收尾。
 */
function resolveChanceCardForAI(game: ShuangLongGame, playerIdx: number): void {
  const player = game.players[playerIdx]
  const candidates = execChanceCard(game, playerIdx)
  if (candidates.length === 0) {
    player.pool = null
    game.huPendingCard = null
    return
  }
  const selected = pickBestChanceCandidate(game, playerIdx, candidates)
  // finishChanceSelect 会把 selected 写入摸牌区、未选中的放回牌堆尾部
  finishChanceSelect(game, playerIdx, selected.uid, candidates)
}

/** 癞子处理结果：安全补杠 / 复制 / 弃置重摸 */
type LaiOutcome = 'addGang' | 'copy' | 'redraw'

/**
 * 癞子解析：a) 能安全补杠则补杠（组延伸 + 补一张）；b) 否则复制一张让手牌价值最高的普通牌
 * （复制牌进摸牌区，之后继续正常流程，且不可触发胡）；c) 兜底弃置重摸。
 */
function resolveLaiForAI(game: ShuangLongGame, playerIdx: number): LaiOutcome {
  const player = game.players[playerIdx]
  const lai = player.pool!
  // a) 安全补杠
  const addGangGid = findLaiAddGangGroup(player, lai)
  if (addGangGid !== null) {
    const param: AddGangParam = { targetGroupId: addGangGid, handCardUid: lai.uid }
    const r = playerDoAddGang(game, playerIdx, param)
    if (!r.done) return 'addGang'
  }
  // b) 复制（胡牌后引擎会拒绝复制，自动落入 c 兜底）
  const copyUid = findLaiCopyTarget(game, playerIdx)
  if (copyUid !== null) {
    const lr = playerDoLai(game, playerIdx, 'copyCard', copyUid)
    if (!lr.done) return 'copy'
  }
  // c) 兜底：弃置重摸
  player.pool = null
  game.huPendingCard = null
  drawToPool(game, playerIdx)
  return 'redraw'
}

/**
 * 高级 AI 玩家回合：
 *   取牌（摸一张；摸牌区已有牌则沿用，避免杠后补牌被重复摸取）→ 循环：
 *   自摸胡 → 功能牌逐张最优解析（机会=选中即保留为本回合摸牌；改色=目标牌+花色择优；
 *   癞子=安全补杠>最优复制>重摸）→ 普通牌暗杠/安全补杠 → 选最优弃牌出牌。
 * 设计原则：优先胡；功能牌结果真正保留并进入后续流程（不再"用完就再摸一张"白丢结果）；
 * 失败兜底：弃摸牌区牌打出一张。
 */
export function runAdvancedAIPlayerTurn(game: ShuangLongGame, playerIdx: number): GameStepResult {
  const player = game.players[playerIdx]
  if (player.isHu) {
    return { done: false, msg: '高级 AI 玩家已胡牌，跳过', skipNextTurn: true }
  }

  // 1) 取牌：摸牌区已有牌（杠后补牌/上层重入）则直接沿用，否则摸一张
  if (!player.pool) {
    if (!drawToPool(game, playerIdx)) {
      return { done: true, msg: '牌库耗尽，对局结束' }
    }
  }
  game.isZiMo = true

  let huCheckDisabled = false // 癞子复制所得牌不触发胡判定
  let guard = 0
  while (player.pool) {
    if (++guard > 200) {
      // 防御：极端功能牌连锁不应发生（每次解析都会消耗牌库）；超限直接进入出牌
      break
    }
    const drawn = player.pool

    // 2) 自摸胡判定（癞子/癞子复制所得牌当触发牌不可胡）
    if (!huCheckDisabled) {
      game.huPendingCard = drawn
      game.isZiMo = true
      const huRes = checkPlayerHu(game, playerIdx, false)
      if (huRes.canHu) {
        player.pool = null
        game.huPendingCard = null
        player.isHu = true
        triggerFirstHu(game)
        return {
          done: false,
          msg: `高级 AI 自摸胡！倍率 ×${huRes.maxMulti}`,
          huResult: huRes,
          skipNextTurn: true,
        }
      }
    }
    huCheckDisabled = false

    // 3) 功能牌解析
    if (drawn.func === 'chance') {
      resolveChanceCardForAI(game, playerIdx)
      continue
    }
    if (drawn.func === 'changeColor') {
      resolveChangeColorForAI(game, playerIdx)
      continue
    }
    if (drawn.func === 'lai') {
      const outcome = resolveLaiForAI(game, playerIdx)
      if (outcome === 'copy') huCheckDisabled = true
      continue
    }

    // 4) 普通牌：暗杠（手+池 4 张同点数普通牌，且组数 < 2）
    if (canChiPengGang(player.groups.length)) {
      const angang = findAnGangOption(player)
      if (angang) {
        const param: GangOperateParam = { handCardUids: angang, groupType: 'kezi', isAnGang: true }
        const r = playerDoAnGang(game, playerIdx, param)
        if (!r.done) continue // 杠后补牌进摸牌区，循环继续（可杠上开花）
      }
    }

    // 5) 普通牌：用摸到的这张牌安全补杠（不损失同花特殊类型）
    if (canAddGangWithCard(player, drawn)) {
      const addGang = findAddGangOption(player, drawn)
      if (addGang) {
        const targetGroup = player.groups.find(g => g.groupId === addGang.groupId)
        if (targetGroup && !addGangLosesSpecialGroup(targetGroup.cards, drawn)) {
          const param: AddGangParam = { targetGroupId: addGang.groupId, handCardUid: addGang.cardUid }
          const r = playerDoAddGang(game, playerIdx, param)
          if (!r.done) continue
        }
      }
    }

    // 6) 出牌：选最优弃牌
    const bestUid = pickBestDiscardUid(game, playerIdx)
    if (bestUid !== null) {
      const inPool = player.pool && player.pool.uid === bestUid
      return playerDoDiscard(game, playerIdx, inPool, inPool ? undefined : bestUid)
    }
    // 没有可弃的普通牌（极端），进入兜底出口
    break
  }

  // 7) 兜底出口：牌库空则结束；否则直接打出摸牌区的牌（走统一响应窗口）
  if (isGameOver(game)) {
    return { done: true, msg: '牌库耗尽，对局结束' }
  }
  let outCard = player.pool
  if (!outCard) {
    if (!drawToPool(game, playerIdx)) return { done: true, msg: '牌库耗尽，对局结束' }
    outCard = player.pool
  }
  player.pool = null
  return openDiscardResponse(game, playerIdx, outCard!)
}

/**
 * 响应动作（碰/吃/明杠）后的手牌状态评估：
 * - 碰/吃后手牌比「待摸牌态」多一张（需再弃一张结束回合），枚举弃一张后的最优状态；
 * - 明杠后直接丢弃 3 张并由杠后补牌进入摸牌区，按剩余 4 张 + 新组评估（与摸到补牌后弃一张等价）；
 * 统一按 evaluateHandValue 的「7 - 3×组数」张手牌口径评估，避免用 7/8 张口径去评 4/5 张手牌得到 0 分。
 */
function evaluateResponseAfterAction(
  game: ShuangLongGame,
  playerIdx: number,
  handRemaining: GameCard[],
  groupsAfter: Group[],
  needsDiscard: boolean
): { usefulCount: number; bestMulti: number } {
  const targetSize = 7 - 3 * groupsAfter.length
  let best = { usefulCount: -1, bestMulti: -1 }
  const consider = (hand: GameCard[]) => {
    const ev = evaluateHandValue(game, hand, groupsAfter, playerIdx)
    if (ev.usefulCount > best.usefulCount || (ev.usefulCount === best.usefulCount && ev.bestMulti > best.bestMulti)) {
      best = { usefulCount: ev.usefulCount, bestMulti: ev.bestMulti }
    }
  }
  if (!needsDiscard || handRemaining.length === targetSize) {
    consider(handRemaining)
    return best
  }
  for (let i = 0; i < handRemaining.length; i++) {
    const handAfter = handRemaining.filter((_, j) => j !== i)
    if (handAfter.length !== targetSize) continue
    consider(handAfter)
  }
  if (best.usefulCount < 0) consider(handRemaining.slice(0, Math.max(0, targetSize)))
  return best
}

/**
 * 高级 AI 响应阶段决策（有人打出 sourceCard 时）：
 *   1) 胡：直接选 hu（无脑）
 *   2) 杠：明杠 → 评估"杠后手牌+组"的牌效是否显著优于"放过+手牌"的牌效
 *   3) 碰：明杠不可用或评估为负时，再评估碰
 *   4) 吃：仅当自己是出牌者的下家（出牌者是自己的上家）、且吃后牌效显著变好时
 *   5) 过：兜底
 * 返回 { op, params }，op 取 'hu' | 'mingGang' | 'peng' | 'chi' | 'pass'
 */
export function aiEvaluateResponseAction(
  game: ShuangLongGame,
  playerIdx: number,
  sourceCard: GameCard,
  sourcePlayerIdx: number
): { op: 'hu' | 'mingGang' | 'peng' | 'chi' | 'pass'; params?: any } {
  const player = game.players[playerIdx]
  if (player.isHu) return { op: 'pass' }

  // 1) 胡（临时替换 pending，结束后恢复，避免破坏真实响应窗口）
  const prevPending = game.huPendingCard
  game.huPendingCard = sourceCard
  const huRes = checkPlayerHu(game, playerIdx, sourceCard.func === 'lai')
  game.huPendingCard = prevPending
  if (huRes.canHu) {
    return { op: 'hu' }
  }

  if (player.groups.length >= 2) return { op: 'pass' }

  // 当前牌效基线（不动）：手牌为待摸牌态（7 - 3×组数 张）
  const baseEval = evaluateHandValue(game, player.hand, player.groups, playerIdx)
  const better = (ev: { usefulCount: number; bestMulti: number }) =>
    ev.usefulCount > baseEval.usefulCount || ev.bestMulti > baseEval.bestMulti

  // 2) 明杠候选
  if (sourceCard.func === null) {
    const normalHand = player.hand.filter(c => c.func === null)
    for (let i = 0; i < normalHand.length; i++) {
      for (let j = i + 1; j < normalHand.length; j++) {
        for (let k = j + 1; k < normalHand.length; k++) {
          const cards = [normalHand[i], normalHand[j], normalHand[k], sourceCard]
          if ((isKeziCards(cards) || isShunziCards(cards)) && !isTonghuaCards(cards)) {
            // 模拟：手牌去掉 3 张，groups 新增一张 4 张组（之后摸补牌并弃一张，按剩余手牌评估）
            const remainingHand = player.hand.filter(c =>
              c.uid !== normalHand[i].uid && c.uid !== normalHand[j].uid && c.uid !== normalHand[k].uid)
            const newGroup: Group = {
              groupId: -1,
              type: isKeziCards(cards) ? 'kezi' : 'shunzi',
              cards,
              isAnGang: false,
              isSelfMake: false,
            }
            const afterEval = evaluateResponseAfterAction(game, playerIdx, remainingHand, [...player.groups, newGroup], false)
            // 显著变好：可用牌数变多 或 最大倍率变高
            if (better(afterEval)) {
              const params: GangOperateParam = {
                sourceCardUid: sourceCard.uid,
                handCardUids: [normalHand[i].uid, normalHand[j].uid, normalHand[k].uid],
                groupType: 'kezi',
                isAnGang: false,
              }
              return { op: 'mingGang', params }
            }
          }
        }
      }
    }
  }

  // 3) 碰候选（碰后手牌 5 张，需弃一张 → 枚举弃牌后的最优状态）
  if (sourceCard.func === null) {
    const sameRank = player.hand.filter(c => c.func === null && c.rank === sourceCard.rank)
    if (sameRank.length >= 2) {
      const remainingHand = player.hand.filter(c => c.uid !== sameRank[0].uid && c.uid !== sameRank[1].uid)
      const newGroup: Group = {
        groupId: -1,
        type: 'kezi',
        cards: [sameRank[0], sameRank[1], sourceCard],
        isAnGang: false,
        isSelfMake: false,
      }
      const afterEval = evaluateResponseAfterAction(game, playerIdx, remainingHand, [...player.groups, newGroup], true)
      if (better(afterEval)) {
        const params: PengOperateParam = {
          sourceCardUid: sourceCard.uid,
          handCardUids: [sameRank[0].uid, sameRank[1].uid],
        }
        return { op: 'peng', params }
      }
    }
  }

  // 4) 吃候选（仅当自己是出牌者的下家，即出牌者是自己的上家）
  if (sourceCard.func === null && playerIdx === (sourcePlayerIdx + 1) % PLAYER_COUNT) {
    const normalHand = player.hand.filter(c => c.func === null)
    for (let i = 0; i < normalHand.length; i++) {
      for (let j = i + 1; j < normalHand.length; j++) {
        if (isShunziCards([normalHand[i], normalHand[j], sourceCard])) {
          const remainingHand = player.hand.filter(c => c.uid !== normalHand[i].uid && c.uid !== normalHand[j].uid)
          const newGroup: Group = {
            groupId: -1,
            type: 'shunzi',
            cards: [normalHand[i], normalHand[j], sourceCard],
            isAnGang: false,
            isSelfMake: false,
          }
          const afterEval = evaluateResponseAfterAction(game, playerIdx, remainingHand, [...player.groups, newGroup], true)
          if (better(afterEval)) {
            const params: ChiOperateParam = {
              sourceCardUid: sourceCard.uid,
              handCardUids: [normalHand[i].uid, normalHand[j].uid],
            }
            return { op: 'chi', params }
          }
        }
      }
    }
  }

  return { op: 'pass' }
}