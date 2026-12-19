/**
 * fanlist.ts —— 双龙牌番型定义与胡牌检测
 * 包含：大小番型、单牌组番型、倍率计算、胡牌判定、大番推演
 */
export type FlowerLevel = {
    0: number
    1: number
    2: number
    3: number
}

export interface GameContext {
  isZiMo: boolean
  isGangShangKaiHua: boolean
  isHaiDiLaoYue: boolean
}

export type FanType = "big" | "small"

export interface Card {
  rank: number
  suit?: number // 0:黑桃 1:方块 2:红心 3:梅花
  func?: "lai" | "changeColor" | "chance" | null
}

export interface Group {
  groupId: number
  cards: Card[]
  isAnGang: boolean      // 是否暗杠
  isSelfMake: boolean    // 是否自摸形成（无吃碰明杠）
  type: "kezi" | "shunzi" | "tonghua" // 牌组类型
  /**
   * 是否为胡牌时由手牌临时拆出的牌组（非对局中已成型/亮出的牌组）。
   * 视频口径：牌组长度番型（三元/四海…）只对已成型牌组生效，
   * 胡牌时才从手牌拼出的牌组不计牌组长度番。
   */
  isHandGroup?: boolean
  /** 算番方案枚举时锁定的牌组角色（同花刻既可当同花组也可当刻子组，按方案分别判定） */
  forceRole?: "kezi" | "shunzi" | "tonghua"
}

// 番型检测只读视图，只需要读取用到的字段，同时兼容正式Group / TempGroup
interface IPlayerReadView {
  hand: Card[]
  groups: Array<{
    groupId: number
    type: string
    cards: Card[]
    isAnGang: boolean
    isSelfMake: boolean
    isHandGroup?: boolean
    forceRole?: "kezi" | "shunzi" | "tonghua"
  }>
  flowerLevel?:FlowerLevel
}

/** 胡牌推演模块内部临时模拟牌组，仅用于算番，不参与真实对局 */
interface TempGroup {
    groupId: number;
    type: "temp" | "kezi" | "shunzi" | "tonghua";
    cards: Card[];
    isAnGang: boolean;
    isSelfMake: boolean;
}

export interface AdvancedDeduceFanItem {
  name: string
  rate: number
  remark: string
  needCards: string[]
  /** 是否依赖癞子才能达成 */
  requireLai: boolean
  /** 还需要摸到的牌rank集合；空=不需要摸牌，只需要凑对子 */
  needDrawRanks: number[]
  /** 对子要求：null无约束；-1允许癞子对子；数字代表必须该点数真实对子 */
  requireDuiRank: number | null
}

export interface FanItem {
  name: string
  rate: number
  type: "big" | "small"
  check(game: GameContext, player: IPlayerReadView): boolean
  /** 动态倍率函数，不设置则使用rate字段 */
  getDynamicRate?: (game: GameContext, player: IPlayerReadView) => number
  checkWithoutDui?(game: GameContext, player: IPlayerReadView): boolean
}

export interface IPlayer {
  groups:Group[]
  hand:Card[]
  flowerLevel?:FlowerLevel
}

interface IPlayerSim {
    hand: Card[];
    groups: TempGroup[];
}

export interface FanConfig {
  minHuMulti: number
  enableChangeColor: boolean
}

export type HuDetectResult = {
  canHu: boolean
  maxMulti: number | null
  hitBig: FanItem[] | null
  /** 同一手牌同时命中的全部大番（跨解释方案并集，按大番优先级排序；用于大番特效卡分屏展示） */
  hitBigAll?: FanItem[]
  hitSmall: FanItem[] | null
  groupHitSingles: Array<{ groupId: number; fans: FanItem[]; product: number }> | null
  futureAvailableBigFans: FanItem[] | null
}

export const LAI_DUI_RANK = -1

// ========== 业务常量 ==========
const IS_SMALL_POINT = (r: number) => r <= 9
const IS_BIG_POINT = (r: number) => r > 9
const IS_ODD = (r: number) => r % 2 === 1
const IS_EVEN = (r: number) => r % 2 === 0

/**
 * 能否参与牌组/对子组合（有无"牌面点数"）：
 * 普通牌与癞子（万能牌）可以；改色/机会在规则中**没有点数**，既不能作真实牌、
 * 也不能当万能牌，一律不可参与任何对子或牌组。
 */
export function isCombinableCard(c: Card): boolean {
  return c.func !== 'chance' && c.func !== 'changeColor'
}

/**
 * 两张牌能否构成对子（改色/机会无点数不可成对；癞子万能可补任意对）
 */
function isDuiPair(c1: Card, c2: Card): boolean {
  if (!isCombinableCard(c1) || !isCombinableCard(c2)) return false
  return (c1.func === 'lai' || c2.func === 'lai') || (c1.rank === c2.rank)
}

// 判断是否顺子（点数连续，癞子万能）
export function isShunziCards(cards: Card[]): boolean {
  // 改色/机会无点数，出现即不可能成顺
  if (cards.some(c => !isCombinableCard(c))) return false;
  const real = cards.filter(c => c.func !== 'lai');
  const laiCount = cards.length - real.length;
  // 全癞子视为顺子
  if (real.length === 0) return true;

  const ranks = real.map(c => c.rank);
  // 检查是否有重复点数（顺子不允许重复）
  const uniqueRanks = new Set(ranks);
  if (uniqueRanks.size !== ranks.length) return false;

  const sorted = [...uniqueRanks].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const needLen = max - min + 1;          // 理论需要的连续点数个数
  const needLai = needLen - sorted.length; // 缺少的点数个数（需要用癞子补）

  // 所需癞子数必须在可用范围内，并且总牌数必须等于实际点数个数 + 癞子数（因为每个点数只能用一次）
  return needLai >= 0 && needLai <= laiCount && cards.length === sorted.length + laiCount;
}

// 判断是否刻子（点数相同，癞子万能）
export function isKeziCards(cards: Card[]): boolean {
  // 改色/机会无点数，出现即不可能成刻
  if (cards.some(c => !isCombinableCard(c))) return false;
  const real = cards.filter(c => c.func !== 'lai');
  if (real.length === 0) return true;
  const r0 = real[0].rank;
  return real.every(c => c.rank === r0);
}

// 判断是否同花（花色相同，癞子万能）
export function isTonghuaCards(cards: Card[]): boolean {
  // 改色/机会无点数（机会花色为 undefined），出现即不可能成同花
  if (cards.some(c => !isCombinableCard(c))) return false;
  const real = cards.filter(c => c.func !== 'lai');
  if (real.length === 0) return true;
  const s0 = real[0].suit!;
  return real.every(c => c.suit === s0);
}
/**
 * 起杠判定牌：牌组长度>=4时只判定起杠的4张，否则整组；保留癞子（万能牌）信息
 */
export function getJudgeRawCards(group: { cards: Card[] }): Card[] {
  return group.cards.length >= 4 ? group.cards.slice(0, 4) : [...group.cards]
}

/**
 * 杠只取起杠4张；普通牌组取全部；过滤癞子
 */
function getJudgeCards(group: Group): Card[] {
  return getJudgeRawCards(group).filter(c => c.func !== "lai")
}

function hasNonCombinable(cards: Card[]): boolean {
  return cards.some(c => !isCombinableCard(c))
}

/**
 * 牌组角色判定（视频口径）：
 * - 同花刻（同花色且同点数，如 9999♦）在算番时有两种解释：当「同花牌组」或当「刻子牌组」，
 *   由 calcHuRate 分别枚举方案（forceRole 锁定角色）。
 * - 未锁定角色时（大番推演等）按牌面本身允许全部成立角色。
 */
function isKeziRole(group: { cards: Card[]; forceRole?: string }): boolean {
  if (group.forceRole) return group.forceRole === 'kezi' && isKeziCards(group.cards)
  return isKeziCards(group.cards)
}
function isTonghuaRole(group: { cards: Card[]; forceRole?: string }): boolean {
  if (group.forceRole) return group.forceRole === 'tonghua' && isTonghuaCards(group.cards)
  return isTonghuaCards(group.cards)
}

/**
 * 判定牌组（起杠判定牌）在癞子万能下是否为刻子；
 * rank=null 表示起杠判定牌全为癞子（可任取点数）
 */
function judgeKezi(group: { cards: Card[]; forceRole?: string }): { ok: boolean; rank: number | null } {
  if (!isKeziRole(group)) return { ok: false, rank: null }
  const raw = getJudgeRawCards(group)
  if (raw.length === 0 || hasNonCombinable(raw)) return { ok: false, rank: null }
  if (!isKeziCards(raw)) return { ok: false, rank: null }
  const real = raw.filter(c => c.func !== 'lai')
  return { ok: true, rank: real.length > 0 ? real[0].rank : null }
}

/**
 * 判定牌可构成的所有顺子点数窗口（窗口长度=牌数，点数范围5~14，癞子补缺）
 */
function shunziWindows(cards: Card[]): number[][] {
  if (cards.length === 0 || hasNonCombinable(cards)) return []
  if (!isShunziCards(cards)) return []
  const real = cards.filter(c => c.func !== 'lai').map(c => c.rank)
  const len = cards.length
  const res: number[][] = []
  for (let start = 5; start + len - 1 <= 14; start++) {
    const end = start + len - 1
    if (real.every(r => r >= start && r <= end)) {
      const win: number[] = []
      for (let v = start; v <= end; v++) win.push(v)
      res.push(win)
    }
  }
  return res
}

/** 获取对子原型牌（含癞子）；无对子返回 null */
export function getDuiPairCards(hand: Card[]): Card[] | null {
  const len = hand.length
  for (let i = 0; i < len; i++) {
    for (let j = i + 1; j < len; j++) {
      if (isDuiPair(hand[i], hand[j])) return [hand[i], hand[j]]
    }
  }
  return null
}

/**
 * 过滤取出非癞子真实牌
 */
function extractReal(cards: Card[]): Card[] {
  return cards.filter(c => c.func !== "lai")
}

/**
 * 获取单张牌的点数；癞子返回 LAI_DUI_RANK (-1)
 */
function getBaseRank(card: Card): number {
  if (card.func === "lai") return LAI_DUI_RANK;
  return card.rank;
}

/** 牌组是否可以全部视为指定花色（癞子万能） */
function canAllBeSuit(cards:Card[], targetSuit:number):boolean{
  for(const c of cards){
    if(c.func === "lai") continue
    if(c.suit !== targetSuit) return false
  }
  return true
}

/**
 * 从手牌获取对子rank；-1代表癞子构成对子，无对子返回null
 */
function getDuiZiRank(hand: Card[]): number | null {
  const len = hand.length
  for (let i = 0; i < len; i++) {
    for (let j = i + 1; j < len; j++) {
      const c1 = hand[i]
      const c2 = hand[j]
      if (isDuiPair(c1, c2)) {
        if (c1.func === "lai" || c2.func === "lai") return LAI_DUI_RANK
        return c1.rank
      }
    }
  }
  return null
}

/**
 * 获取对子真实牌（2张），排除癞子；用于点数/花色校验
 */
function getDuiRealCards(hand: Card[]): Card[] | null  {
  const len = hand.length
  for (let i = 0; i < len; i++) {
    for (let j = i + 1; j < len; j++) {
      const c1 = hand[i]
      const c2 = hand[j]
      if (isDuiPair(c1, c2)) {
        return [c1, c2].filter(c => c.func !== "lai")
      }
    }
  }
  return null
}

// ---------------- 3张牌组校验：刻子 / 顺子 / 同花 ----------------
function canBeKeZi3(cards: Card[]): boolean {
  if (cards.length !== 3) return false
  // 改色/机会无点数，出现即不可能成刻
  if (cards.some(c => !isCombinableCard(c))) return false
  const real = extractReal(cards)
  if (real.length === 0) return true
  const r0 = real[0].rank
  return real.every(c => c.rank === r0)
}

function canBeShunZi3(cards: Card[]): boolean {
  return isShunziCards(cards);
}

function canBeTongHua3(cards: Card[]): boolean {
  if (cards.length !== 3) return false
  // 改色/机会无点数（机会花色 undefined），出现即不可能成同花
  if (cards.some(c => !isCombinableCard(c))) return false
  const real = extractReal(cards)
  if (real.length === 0) return true
  const s0 = real[0].suit
  return real.every(c => c.suit === s0)
}

function isValidThreeGroup(cards: Card[]): boolean {
  return canBeKeZi3(cards) || canBeShunZi3(cards) || canBeTongHua3(cards)
}

// ---------------- 对子枚举 ----------------
type DuiCandidate = {
  restHand: Card[]
  /** 组成对子的2张牌（可能含癞子） */
  pairCards: Card[]
  duiRank: number
}

function enumerateDuiCandidates(hand: Card[]): DuiCandidate[] {
  const result: DuiCandidate[] = []
  const seen = new Set<string>()
  const len = hand.length
  for (let i = 0; i < len; i++) {
    for (let j = i + 1; j < len; j++) {
      const c1 = hand[i]
      const c2 = hand[j]
      if (!isDuiPair(c1, c2)) continue

      const pair = [c1, c2]
      const rest = hand.filter((_, idx) => idx !== i && idx !== j)
      let duiRank: number
      if (c1.func === "lai" || c2.func === "lai") {
        duiRank = LAI_DUI_RANK
      } else {
        duiRank = c1.rank
      }
      const pairKey = pair.map(x => `${x.rank}_${x.suit ?? "x"}_${x.func ?? "null"}`).join(",")
      const restKey = rest.map(x => `${x.rank}_${x.suit ?? "x"}_${x.func ?? "null"}`).join(",")
      const key = `${pairKey}|${restKey}|${duiRank}`
      if (!seen.has(key)) {
        seen.add(key)
        result.push({ restHand: rest, pairCards: pair, duiRank })
      }
    }
  }
  return result
}

// ========== 大番型定义 ==========
const ALL_RANKS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]

/** 取牌组全部牌判定是否为刻子（癞子万能）；用于未注明"只判定起杠4张"的小番型 */
function fullKeziRank(group: { cards: Card[]; forceRole?: string }): { ok: boolean; rank: number | null } {
  if (!isKeziRole(group)) return { ok: false, rank: null }
  const cards = group.cards
  if (cards.length === 0 || hasNonCombinable(cards)) return { ok: false, rank: null }
  if (!isKeziCards(cards)) return { ok: false, rank: null }
  const real = cards.filter(c => c.func !== 'lai')
  return { ok: true, rank: real.length > 0 ? real[0].rank : null }
}

/** 刻子点数是否满足条件（全癞子可任取点数视为满足） */
function rankSatisfies(rank: number | null, cond: (r: number) => boolean): boolean {
  return rank === null || cond(rank)
}

/** 对子点数是否满足条件（无对子返回 false；癞子对子可任取点数视为满足） */
function duiSatisfies(hand: Card[], cond: (r: number) => boolean): boolean {
  const pair = getDuiPairCards(hand)
  if (!pair) return false
  const real = pair.filter(c => c.func !== 'lai')
  if (real.length === 0) return true
  return cond(real[0].rank)
}

/**
 * 花色龙大番（黑龙/绯龙/赤龙/青龙）的对子条件：
 * 视频有改色第47手：手牌 癞888 + 摸 K♦，对子 K♦+癞（点数大）仍计 绯龙舞云28（对子含癞视为万能满足点数条件）。
 */
function duiSatisfiesLaiWildcard(hand: Card[], cond: (r: number) => boolean): boolean {
  const pair = getDuiPairCards(hand)
  if (!pair) return false
  if (pair.some(c => c.func === 'lai')) return true
  return cond(pair[0].rank)
}

/** 两个刻子牌组+对子（hand=null 时跳过对子校验）是否都满足点数条件 */
function bothKeziPointCheck(groups: IPlayerReadView['groups'], cond: (r: number) => boolean, hand: Card[] | null): boolean {
  const [g1, g2] = groups
  if (!g1 || !g2) return false
  const k1 = judgeKezi(g1)
  const k2 = judgeKezi(g2)
  if (!k1.ok || !k2.ok) return false
  if (!rankSatisfies(k1.rank, cond) || !rankSatisfies(k2.rank, cond)) return false
  if (hand === null) return true
  return duiSatisfies(hand, cond)
}

/** 两个顺子牌组（起杠4张）的合法窗口是否存在满足 relation 的组合 */
function shunziPairExists(g1: { cards: Card[] }, g2: { cards: Card[] }, relation: (w1: number[], w2: number[]) => boolean): boolean {
  const w1 = shunziWindows(getJudgeRawCards(g1))
  if (w1.length === 0) return false
  const w2 = shunziWindows(getJudgeRawCards(g2))
  if (w2.length === 0) return false
  for (const a of w1) for (const b of w2) if (relation(a, b)) return true
  return false
}

/** 同花牌组（起杠4张）是否可全为指定花色（癞子万能） */
function groupSuitAll(group: { cards: Card[] }, suit: number): boolean {
  const raw = getJudgeRawCards(group)
  if (raw.length === 0 || hasNonCombinable(raw)) return false
  return raw.every(c => c.func === 'lai' || c.suit === suit)
}

/**
 * 大番型（黑龙降世/绯龙舞云/赤龙生焰/青龙御风）中的「某花色的同花牌组」。
 * 视频口径：刻子/同花刻牌组不能借“花色相同”兼任同花牌组（如 KKK+癞 不计黑龙降世），
 * 同花牌组须为同花（或同花顺）而非刻子组。
 */
function groupTonghuaSuit(group: { cards: Card[]; type?: string; isHandGroup?: boolean; forceRole?: string }, suit: number): boolean {
  // 有改色第47手视频：已成型「同花刻x4 9999♦」作为「方块同花牌组」时计 绯龙舞云；
  // 但胡牌时才从手牌临时拼出的牌组不能充当大番的“同花牌组”（无改色终局 KKK+癞 不计黑龙降世）。
  // 同花刻当刻子组解释时（forceRole=kezi）不能同时充当同花牌组。
  if (group.isHandGroup) return false
  if (!isTonghuaRole(group)) return false
  return groupSuitAll(group, suit)
}

/** 顺子牌组（起杠4张）是否存在"全为大点/全为小点"的顺子解释 */
function shunziWithPointCond(group: { cards: Card[] }, cond: (r: number) => boolean): boolean {
  return shunziWindows(getJudgeRawCards(group)).some(w => w.every(cond))
}

export const bigFans: FanItem[] = [
  {
    name: "神威大天龙",
    rate: 48,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      // AAA刻子牌组（至少4张，即杠；起杠4张判定，癞子万能）+ 全牌点数总和>120
      const hasAKeziGang = player.groups.some(g => {
        if (g.cards.length < 4) return false
        const k = judgeKezi(g)
        return k.ok && rankSatisfies(k.rank, r => r === 14)
      })
      if (!hasAKeziGang) return false
      let total = 0
      for (const g of player.groups) {
        for (const c of getJudgeRawCards(g)) total += c.func === 'lai' ? 14 : c.rank
      }
      const pair = getDuiPairCards(player.hand)
      if (!pair) return false
      for (const c of pair) total += c.func === 'lai' ? 14 : c.rank
      return total > 120
    },
    checkWithoutDui(game, player) {
      return player.groups.some(g => {
        if (g.cards.length < 4) return false
        const k = judgeKezi(g)
        return k.ok && rankSatisfies(k.rank, r => r === 14)
      })
    }
  },
  {
    name: "龙腾天地",
    rate: 88,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const k1 = judgeKezi(g1), k2 = judgeKezi(g2)
      if (!k1.ok || !k2.ok) return false
      const vals = (r: number | null) => r === null ? [5, 14] : [r]
      return vals(k1.rank).some(a => vals(k2.rank).some(b => (a === 5 && b === 14) || (a === 14 && b === 5)))
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const k1 = judgeKezi(g1), k2 = judgeKezi(g2)
      if (!k1.ok || !k2.ok) return false
      const vals = (r: number | null) => r === null ? [5, 14] : [r]
      return vals(k1.rank).some(a => vals(k2.rank).some(b => (a === 5 && b === 14) || (a === 14 && b === 5)))
    }
  },
  {
    name: "潜龙独步",
    rate: 40,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      return bothKeziPointCheck(player.groups, IS_ODD, player.hand)
    },
    checkWithoutDui(game, player) {
      return bothKeziPointCheck(player.groups, IS_ODD, null)
    }
  },
  {
    name: "游龙成双",
    rate: 40,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      return bothKeziPointCheck(player.groups, IS_EVEN, player.hand)
    },
    checkWithoutDui(game, player) {
      return bothKeziPointCheck(player.groups, IS_EVEN, null)
    }
  },
  {
    name: "伏龙渺渺",
    rate: 32,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      return bothKeziPointCheck(player.groups, IS_SMALL_POINT, player.hand)
    },
    checkWithoutDui(game, player) {
      return bothKeziPointCheck(player.groups, IS_SMALL_POINT, null)
    }
  },
  {
    name: "巨龙无极",
    rate: 32,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      return bothKeziPointCheck(player.groups, IS_BIG_POINT, player.hand)
    },
    checkWithoutDui(game, player) {
      return bothKeziPointCheck(player.groups, IS_BIG_POINT, null)
    }
  },
  {
    name: "神龙摆尾",
    rate: 40,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2 || g1.type !== 'shunzi' || g2.type !== 'shunzi') return false
      const connect = shunziPairExists(g1, g2, (a, b) =>
        a[a.length - 1] + 1 === b[0] || b[b.length - 1] + 1 === a[0])
      if (!connect) return false
      return duiSatisfies(player.hand, IS_ODD)
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2 || g1.type !== 'shunzi' || g2.type !== 'shunzi') return false
      return shunziPairExists(g1, g2, (a, b) =>
        a[a.length - 1] + 1 === b[0] || b[b.length - 1] + 1 === a[0])
    }
  },
  {
    name: "双龙戏珠",
    rate: 32,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2 || g1.type !== 'shunzi' || g2.type !== 'shunzi') return false
      const same = shunziPairExists(g1, g2, (a, b) => a.length === b.length && a[0] === b[0])
      if (!same) return false
      return duiSatisfies(player.hand, IS_EVEN)
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2 || g1.type !== 'shunzi' || g2.type !== 'shunzi') return false
      return shunziPairExists(g1, g2, (a, b) => a.length === b.length && a[0] === b[0])
    }
  },
  {
    name: "黑龙降世",
    rate: 28,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const gs = [g1, g2]
      for (let i = 0; i < 2; i++) {
        const spadeGroup = gs[i], keGroup = gs[1 - i]
        if (!groupTonghuaSuit(spadeGroup, 0)) continue
        const k = judgeKezi(keGroup)
        if (!k.ok || !rankSatisfies(k.rank, IS_BIG_POINT)) continue
        if (duiSatisfiesLaiWildcard(player.hand, IS_BIG_POINT)) return true
      }
      return false
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const gs = [g1, g2]
      for (let i = 0; i < 2; i++) {
        if (!groupTonghuaSuit(gs[i], 0)) continue
        const k = judgeKezi(gs[1 - i])
        if (k.ok && rankSatisfies(k.rank, IS_BIG_POINT)) return true
      }
      return false
    }
  },
  {
    name: "绯龙舞云",
    rate: 28,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const gs = [g1, g2]
      for (let i = 0; i < 2; i++) {
        const diamondGroup = gs[i], keGroup = gs[1 - i]
        if (!groupTonghuaSuit(diamondGroup, 1)) continue
        const k = judgeKezi(keGroup)
        if (!k.ok || !rankSatisfies(k.rank, IS_SMALL_POINT)) continue
        if (duiSatisfiesLaiWildcard(player.hand, IS_SMALL_POINT)) return true
      }
      return false
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const gs = [g1, g2]
      for (let i = 0; i < 2; i++) {
        if (!groupTonghuaSuit(gs[i], 1)) continue
        const k = judgeKezi(gs[1 - i])
        if (k.ok && rankSatisfies(k.rank, IS_SMALL_POINT)) return true
      }
      return false
    }
  },
  {
    name: "赤龙生焰",
    rate: 36,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const gs = [g1, g2]
      for (let i = 0; i < 2; i++) {
        const heartGroup = gs[i], shunGroup = gs[1 - i]
        if (!groupTonghuaSuit(heartGroup, 2)) continue
        if (shunGroup.type !== 'shunzi') continue
        if (!shunziWithPointCond(shunGroup, IS_BIG_POINT)) continue
        if (duiSatisfiesLaiWildcard(player.hand, IS_BIG_POINT)) return true
      }
      return false
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const gs = [g1, g2]
      for (let i = 0; i < 2; i++) {
        if (!groupTonghuaSuit(gs[i], 2)) continue
        if (gs[1 - i].type !== 'shunzi') continue
        if (shunziWithPointCond(gs[1 - i], IS_BIG_POINT)) return true
      }
      return false
    }
  },
  {
    name: "青龙御风",
    rate: 36,
    type: "big",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const gs = [g1, g2]
      for (let i = 0; i < 2; i++) {
        const clubGroup = gs[i], shunGroup = gs[1 - i]
        if (!groupTonghuaSuit(clubGroup, 3)) continue
        if (shunGroup.type !== 'shunzi') continue
        if (!shunziWithPointCond(shunGroup, IS_SMALL_POINT)) continue
        if (duiSatisfiesLaiWildcard(player.hand, IS_SMALL_POINT)) return true
      }
      return false
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const gs = [g1, g2]
      for (let i = 0; i < 2; i++) {
        if (!groupTonghuaSuit(gs[i], 3)) continue
        if (gs[1 - i].type !== 'shunzi') continue
        if (shunziWithPointCond(gs[1 - i], IS_SMALL_POINT)) return true
      }
      return false
    }
  }
]

/** 统计两牌组+对子（均按起杠4张，癞子忽略）的真实牌 */
function allJudgedRealCards(groups: IPlayerReadView['groups'], hand: Card[]): Card[] | null {
  const [g1, g2] = groups
  if (!g1 || !g2) return null
  const pair = getDuiPairCards(hand)
  if (!pair) return null
  return [...getJudgeRawCards(g1), ...getJudgeRawCards(g2), ...pair].filter(c => c.func !== 'lai')
}

export const smallFans: FanItem[] = [
  {
    name: "一箭三连",
    rate: 6,
    type: "small",
    check(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      if (getDuiZiRank(player.hand) === null) return false
      const k1 = judgeKezi(g1), k2 = judgeKezi(g2)
      if (!k1.ok || !k2.ok) return false
      const pair = getDuiPairCards(player.hand)
      if (!pair) return false
      const pairReal = pair.filter(c => c.func !== 'lai')
      const pairVals = pairReal.length > 0 ? [pairReal[0].rank] : ALL_RANKS
      const v1 = k1.rank === null ? ALL_RANKS : [k1.rank]
      const v2 = k2.rank === null ? ALL_RANKS : [k2.rank]
      return v1.some(a => v2.some(b => pairVals.some(c => {
        const arr = [a, b, c]
        return new Set(arr).size === 3 && Math.max(...arr) - Math.min(...arr) === 2
      })))
    }
  },
  {
    name: "只手遮天",
    rate: 5,
    type: "small",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const reals = allJudgedRealCards(player.groups, player.hand)
      if (!reals) return false
      return reals.every(c => IS_BIG_POINT(c.rank))
    }
  },
  {
    name: "风起于末",
    rate: 5,
    type: "small",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const reals = allJudgedRealCards(player.groups, player.hand)
      if (!reals) return false
      return reals.every(c => IS_SMALL_POINT(c.rank))
    }
  },
  {
    name: "独步单影",
    rate: 5,
    type: "small",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const reals = allJudgedRealCards(player.groups, player.hand)
      if (!reals) return false
      return reals.every(c => IS_ODD(c.rank))
    }
  },
  {
    name: "对翼双形",
    rate: 5,
    type: "small",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const reals = allJudgedRealCards(player.groups, player.hand)
      if (!reals) return false
      return reals.every(c => IS_EVEN(c.rank))
    }
  },
  {
    name: "四季同花",
    rate: 4,
    type: "small",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const reals = allJudgedRealCards(player.groups, player.hand)
      if (!reals) return false
      if (reals.length === 0) return true
      const s0 = reals[0].suit
      return reals.every(c => c.suit === s0)
    }
  },
  {
    name: "乾清一色",
    rate: 2,
    type: "small",
    check(game, player) {
      if (getDuiZiRank(player.hand) === null) return false
      const reals = allJudgedRealCards(player.groups, player.hand)
      if (!reals) return false
      if (reals.length === 0) return true
      const isBlack = (s: number | undefined) => s === 0 || s === 3
      const b0 = isBlack(reals[0].suit)
      return reals.every(c => isBlack(c.suit) === b0)
    }
  },
  {
    name: "同花双龙",
    rate: 6,
    type: "small",
    check(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      if (g1.cards.length < 4 || g2.cards.length < 4) return false
      const reals = [...getJudgeRawCards(g1), ...getJudgeRawCards(g2)].filter(c => c.func !== 'lai')
      if (reals.length === 0) return true
      const s0 = reals[0].suit
      return reals.every(c => c.suit === s0)
    }
  },
  {
    name: "同色双龙",
    rate: 2,
    type: "small",
    check(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      if (g1.cards.length < 4 || g2.cards.length < 4) return false
      const reals = [...getJudgeRawCards(g1), ...getJudgeRawCards(g2)].filter(c => c.func !== 'lai')
      if (reals.length === 0) return true
      const isBlack = (s: number | undefined) => s === 0 || s === 3
      const b0 = isBlack(reals[0].suit)
      return reals.every(c => isBlack(c.suit) === b0)
    }
  },
  {
    name: "双暗龙",
    rate: 3,
    type: "small",
    check(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      return g1.isAnGang && g2.isAnGang
    }
  },
  {
    name: "双龙游",
    rate: 5,
    type: "small",
    check(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      if (g1.type !== 'shunzi' || g2.type !== 'shunzi') return false
      const w1 = shunziWindows(getJudgeRawCards(g1))
      const w2 = shunziWindows(getJudgeRawCards(g2))
      if (w1.length === 0 || w2.length === 0) return false
      let maxInter = 0
      for (const a of w1) for (const b of w2) {
        let inter = 0
        for (const r of a) if (b.includes(r)) inter++
        if (inter > maxInter) maxInter = inter
      }
      return maxInter >= 3
    }
  },
  {
    name: "龙衔尾",
    rate: 4,
    type: "small",
    check(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      if (g1.type !== 'shunzi' || g2.type !== 'shunzi') return false
      const w1 = shunziWindows(getJudgeRawCards(g1))
      const w2 = shunziWindows(getJudgeRawCards(g2))
      if (w1.length === 0 || w2.length === 0) return false
      let minInter = Infinity
      for (const a of w1) for (const b of w2) {
        let inter = 0
        for (const r of a) if (b.includes(r)) inter++
        if (inter < minInter) minInter = inter
      }
      return minInter <= 1
    }
  },
  {
    name: "双顺子",
    rate: 3,
    type: "small",
    check(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      if (g1.type !== 'shunzi' || g2.type !== 'shunzi') return false
      return isShunziCards(g1.cards) && isShunziCards(g2.cards)
    }
  },
  {
    name: "双连刻",
    rate: 2,
    type: "small",
    check(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const k1 = fullKeziRank(g1), k2 = fullKeziRank(g2)
      if (!k1.ok || !k2.ok) return false
      if (k1.rank === null || k2.rank === null) return true
      return Math.abs(k1.rank - k2.rank) === 1
    }
  },
  {
    name: "双刻子",
    rate: 3,
    type: "small",
    check(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      // 视频口径（无改色终局、有改色第34手番型列表）：4张刻子牌组（杠/四炸）+ 3张刻子牌组同样计「双刻子」。
      // 例如 癞JJJ 刻子组 + KKK 刻子组 + JJ 对子 同时命中 四炸与双刻子。
      // 同花刻当同花组解释时（同花方案）不按刻子组计（有改色第56手：同花方案无 双刻子/双连刻，刻子方案才有）。
      return isKeziRole(g1) && isKeziRole(g2)
    }
  },
  {
    name: "双暗组",
    rate: 2,
    type: "small",
    check(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      return g1.isSelfMake && g2.isSelfMake
    }
  },
  {
    name: "自摸",
    rate: 2,
    type: "small",
    check(game) {
      return game.isZiMo === true
    }
  },
  {
    name: "杠上开花",
    rate: 2,
    type: "small",
    check(game) {
      return game.isGangShangKaiHua === true
    }
  },
  {
    name: "海底捞月",
    rate: 2,
    type: "small",
    check(game) {
      return game.isHaiDiLaoYue === true
    }
  },
  {
    name: "最小叠花",
    rate: 1,
    type: "small",
    check(game, player) {
      const fl = player.flowerLevel ?? [0, 0, 0, 0] as any
      const minLv = Math.min(fl[0], fl[1], fl[2], fl[3])
      return minLv > 0
    },
    getDynamicRate(game, player) {
      const fl = player.flowerLevel ?? [0, 0, 0, 0] as any
      const minLv = Math.min(fl[0], fl[1], fl[2], fl[3])
      return minLv <= 0 ? 1 : (2 ** minLv)
    }
  },
  {
    name: "最大叠花",
    rate: 1,
    type: "small",
    check(game, player) {
      const fl = player.flowerLevel ?? [0, 0, 0, 0] as any
      return fl[0] >= 6 || fl[1] >= 6 || fl[2] >= 6 || fl[3] >= 6
    },
    getDynamicRate(game, player) {
      const fl = player.flowerLevel ?? [0, 0, 0, 0] as any
      let mul = 1
      if (fl[0] >= 6) mul *= 2
      if (fl[1] >= 6) mul *= 2
      if (fl[2] >= 6) mul *= 2
      if (fl[3] >= 6) mul *= 2
      return mul
    }
  }
]

export function calcSingleGroupFans(group: Group): { fans: FanItem[], product: number } {
  const fans: FanItem[] = []
  let product = 1
  const len = group.cards.length
  const fullCards = group.cards
  const rawJudge = getJudgeRawCards(group)

  // ----- 刻子长度番型（四炸~八炸）：看整个牌组 -----
  if (isKeziCards(fullCards)) {
    if (len >= 8) { fans.push({ name: "八炸", rate: 64, type: "small", check: () => true }); product *= 64 }
    else if (len >= 7) { fans.push({ name: "七炸", rate: 32, type: "small", check: () => true }); product *= 32 }
    else if (len >= 6) { fans.push({ name: "六炸", rate: 16, type: "small", check: () => true }); product *= 16 }
    else if (len >= 5) { fans.push({ name: "五炸", rate: 8, type: "small", check: () => true }); product *= 8 }
    else if (len >= 4) { fans.push({ name: "四炸", rate: 4, type: "small", check: () => true }); product *= 4 }
  }

  // ----- 同花龙 / 同色龙（仅当牌组长度>=4且为杠牌组，只判定起杠4张；癞子万能）-----
  if (len >= 4 && !hasNonCombinable(rawJudge)) {
    const realSuits = rawJudge.filter(c => c.func !== 'lai').map(c => c.suit!)
    const sameSuit = realSuits.length === 0 || realSuits.every(s => s === realSuits[0])
    if (sameSuit) {
      fans.push({ name: "同花龙", rate: 2, type: "small", check: () => true })
      product *= 2
    }
    // 视频口径（有改色第34手番型列表）：同色龙只看全黑/全红，不要求同花色，可与同花龙独立命中
    const isBlack = (s: number) => s === 0 || s === 3
    const sameColor = realSuits.length === 0 || realSuits.every(s => isBlack(s) === isBlack(realSuits[0]))
    if (sameColor) {
      fans.push({ name: "同色龙", rate: 2, type: "small", check: () => true })
      product *= 2
    }
  }

  // ----- 顺子番型（探天穹、临地渊）：仅顺子牌组判定（刻子/同花刻含癞子时可能也能解释成顺子，不能误算）-----
  if (group.type === 'shunzi' && isShunziCards(fullCards)) {
    const windows = shunziWindows(fullCards)
    if (windows.some(w => w[w.length - 1] === 14)) {
      fans.push({ name: "探天穹", rate: 2, type: "small", check: () => true })
      product *= 2
    }
    if (windows.some(w => w[0] === 5)) {
      fans.push({ name: "临地渊", rate: 2, type: "small", check: () => true })
      product *= 2
    }
  }

  // ----- 单暗龙（只看是否暗杠）-----
  if (group.isAnGang) {
    fans.push({ name: "单暗龙", rate: 2, type: "small", check: () => true })
    product *= 2
  }

  // ----- 牌组长度番型（三元~十全之极）-----
  const lenNameMap: Record<number, string> = {
    3: "三元", 4: "四海", 5: "五行", 6: "六合", 7: "七星", 8: "八音", 9: "九重天", 10: "十全之极"
  }
  // 同花刻或同花顺：长度倍率计算两次（基于整个牌组），明细中的长度番也按双计倍率展示
  // 视频口径：牌组长度番（三元/四海…）只对局中已成型牌组生效；胡牌时从手牌临时拆出的牌组不计。
  if (!group.isHandGroup) {
    const isTongHuaKe = isKeziCards(fullCards) && isTonghuaCards(fullCards)
    const isTongHuaShun = isShunziCards(fullCards) && isTonghuaCards(fullCards)
    const doubleLen = isTongHuaKe || isTongHuaShun
    if (len >= 3 && len <= 10) {
      const name = lenNameMap[len]
      // 视频第47手番型列表：同花刻的牌组长度番按两条展示（如两条「四海 4倍」），倍率合为 4×4
      fans.push({
        name,
        rate: len,
        type: "small",
        check: () => true,
        checkWithoutDui: undefined
      })
      if (doubleLen) {
        fans.push({
          name,
          rate: len,
          type: "small",
          check: () => true,
          checkWithoutDui: undefined
        })
      }
    }
    product *= doubleLen ? len * len : len
  }

  return { fans, product }
}

type CalcHuRateResult = {
  totalMulti: number
  hitBig: FanItem[]
  /** 本方案实际命中的全部大番（未按「只计一个大番」截断，按优先级排序） */
  hitBigAll: FanItem[]
  hitSmall: FanItem[]
  groupHitSingles: Array<{ groupId: number; fans: FanItem[]; product: number }>
  isPingHu: boolean
}

/** 大番优先级：特殊组合(神威/龙腾) > 花色龙番 > 刻子点数番(单数>双数>小点>大点) > 顺子番 */
const BIG_PRIORITY = [
  "神威大天龙", "龙腾天地",
  "黑龙降世", "绯龙舞云", "赤龙生焰", "青龙御风",
  "潜龙独步", "游龙成双", "伏龙渺渺", "巨龙无极",
  "神龙摆尾", "双龙戏珠",
]

/**
 * 单一牌组角色方案下的倍率计算；大番求和，小番相乘，组内番相乘；叠花在外部处理
 */
function calcHuRateSingle(game: GameContext, player: IPlayer): CalcHuRateResult {
  const hitBig: FanItem[] = []
  const hitSmall: FanItem[] = []
  const groupHitSingles: CalcHuRateResult["groupHitSingles"] = []

  for (const f of bigFans) {
    if (f.check(game, player)) hitBig.push(f)
  }
  // 视频口径：同一手牌只计一个大番（无改色终局 潜龙独步40 与 巨龙无极32 同时满足只取潜龙；
  // 有改色第47手 绯龙舞云28 与 伏龙渺渺32 同时满足只取绯龙；分屏双龙动画为两名玩家各自胡牌）。
  // 优先级：特殊组合(神威/龙腾) > 花色龙番 > 刻子点数番(单数>双数>小点>大点) > 顺子番。
  hitBig.sort((a, b) => BIG_PRIORITY.indexOf(a.name) - BIG_PRIORITY.indexOf(b.name))
  const hitBigAll = [...hitBig]
  if (hitBig.length > 1) hitBig.splice(1)
  for (const f of smallFans) {
    if (f.check(game, player)) hitSmall.push(f)
  }

  let bigSum = hitBig.reduce((s, f) => s + f.rate, 0)

  // 小番支持 getDynamicRate 动态倍率
  let smallMul = 1
  for (const f of hitSmall) {
    if(f.getDynamicRate){
      smallMul *= f.getDynamicRate(game, player)
    }else{
      smallMul *= f.rate
    }
  }

  for (const g of player.groups) {
    const sg = calcSingleGroupFans(g)
    groupHitSingles.push({ groupId: g.groupId, fans: sg.fans, product: sg.product })
  }

  const groupProduct = groupHitSingles.reduce((acc, item) => acc * item.product, 1)
  let totalMulti = (bigSum === 0 ? 1 : bigSum) * smallMul * groupProduct

  const isPingHu = hitBig.length === 0 && hitSmall.length === 0

  return {
    totalMulti,
    hitBig,
    hitBigAll,
    hitSmall,
    groupHitSingles,
    isPingHu
  }
}

/** 牌组在所有可成立的解释中可扮演的角色（同花刻=刻子/同花；同花顺=顺子/同花） */
function getGroupRoles(g: { cards: Card[]; type: string }): Array<"kezi" | "shunzi" | "tonghua"> {
  const cards = g.cards
  const roles: Array<"kezi" | "shunzi" | "tonghua"> = []
  if (isKeziCards(cards)) roles.push("kezi")
  if (isShunziCards(cards)) roles.push("shunzi")
  if (isTonghuaCards(cards)) roles.push("tonghua")
  if (roles.length === 0) return [g.type as "kezi" | "shunzi" | "tonghua"]
  return roles
}

/**
 * 计算番型倍率。
 * 视频口径（有改色第47/56手）：同花刻（如 9999♦）既可按同花牌组也可按刻子牌组解释，
 * 分别枚举方案计算；总倍率取最高方案，番型明细列出所有命中大番的方案（多个方案同时命中时按方案累加展示）。
 */
export function calcHuRate(game: GameContext, player: IPlayer): CalcHuRateResult {
  const groups = player.groups
  const roleLists = groups.map(g => getGroupRoles(g))
  const combos: Array<Array<"kezi" | "shunzi" | "tonghua">> = []
  const build = (idx: number, acc: Array<"kezi" | "shunzi" | "tonghua">) => {
    if (idx === groups.length) { combos.push([...acc]); return }
    for (const r of roleLists[idx]) {
      acc.push(r)
      build(idx + 1, acc)
      acc.pop()
    }
  }
  build(0, [])
  const plans: CalcHuRateResult[] = []
  for (const combo of combos) {
    const cloned: IPlayer = {
      ...player,
      groups: groups.map((g, i) => ({ ...g, type: combo[i], forceRole: combo[i] }))
    }
    plans.push(calcHuRateSingle(game, cloned))
  }
  if (plans.length === 1) return plans[0]
  let best = plans[0]
  for (const p of plans) if (p.totalMulti > best.totalMulti) best = p
  const bigPlans = plans.filter(p => p.hitBig && p.hitBig.length > 0)
  const showPlans = bigPlans.length > 0 ? bigPlans : [best]
  // 同时命中的全部大番：跨解释方案取并集（去重），按大番优先级排序
  const allBigMap = new Map<string, FanItem>()
  for (const p of showPlans) {
    for (const f of (p.hitBigAll || [])) {
      if (f && f.name && !allBigMap.has(f.name)) allBigMap.set(f.name, f)
    }
  }
  const hitBigAll = [...allBigMap.values()].sort((a, b) => BIG_PRIORITY.indexOf(a.name) - BIG_PRIORITY.indexOf(b.name))
  return {
    totalMulti: best.totalMulti,
    hitBig: showPlans.flatMap(p => p.hitBig || []),
    hitBigAll,
    hitSmall: showPlans.flatMap(p => p.hitSmall || []),
    groupHitSingles: showPlans.flatMap(p => p.groupHitSingles || []),
    isPingHu: best.isPingHu
  }
}

/**
 * 胡牌检测入口
 * @param triggerCardIsLai 本次触发的打出牌是否癞子，true直接跳过判定
 * @param game
 * @param player
 * @param config
 * @returns HuDetectResult
 */
export function detectHu(
  triggerCardIsLai: boolean,
  game: GameContext,
  player: IPlayer,
  config: FanConfig
): HuDetectResult {
  if (triggerCardIsLai) {
    return {
      canHu: false,
      maxMulti: null,
      hitBig: [],
      hitBigAll: [],
      hitSmall: [],
      groupHitSingles: [],
      futureAvailableBigFans: []
    }
  }

  const groundGroupCount = player.groups.length

  let bestMulti: number | null = null
  let bestHitBig: FanItem[] = []
  let bestHitBigAll: FanItem[] = []
  let bestHitSmall: FanItem[] = []
  let bestGroupSingles: Array<{ groupId: number; fans: FanItem[]; product: number }> = []

  /** 根据三张牌判定牌组类型（推演用临时牌组） */
  const detectThreeType = (cards: Card[]): "kezi" | "shunzi" | "tonghua" =>
    canBeKeZi3(cards) ? "kezi" : canBeShunZi3(cards) ? "shunzi" : "tonghua"

  /** 记录最优胡牌方案 */
  const trackBest = (huCalc: CalcHuRateResult) => {
    const curMulti = huCalc.totalMulti
    if (bestMulti === null || curMulti > bestMulti) {
      bestMulti = curMulti
      bestHitBig = huCalc.hitBig
      bestHitBigAll = huCalc.hitBigAll || []
      bestHitSmall = huCalc.hitSmall
      bestGroupSingles = huCalc.groupHitSingles
    }
  }

  if (groundGroupCount === 0) {
    // 0 group（门前清）：8张手牌 = 两个3张牌组 + 一对，枚举全部拆法
    const duiList = enumerateDuiCandidates(player.hand)
    const seenCombo = new Set<string>()
    for (const cand of duiList) {
      const rest = cand.restHand
      if (rest.length !== 6) continue
      // 将剩余6张拆成两个3张组（C(6,3)枚举，两组互换视为同一拆法）
      for (let i = 0; i < rest.length; i++) {
        for (let j = i + 1; j < rest.length; j++) {
          for (let k = j + 1; k < rest.length; k++) {
            const g1Cards = [rest[i], rest[j], rest[k]]
            if (!isValidThreeGroup(g1Cards)) continue
            const g2Cards = rest.filter((_, idx) => idx !== i && idx !== j && idx !== k)
            if (!isValidThreeGroup(g2Cards)) continue

            const key1 = g1Cards.map(x => `${x.rank}_${x.suit ?? "x"}_${x.func ?? "null"}`).join(",")
            const key2 = g2Cards.map(x => `${x.rank}_${x.suit ?? "x"}_${x.func ?? "null"}`).join(",")
            const comboKey = [key1, key2].sort().join("#")
            if (seenCombo.has(comboKey)) continue
            seenCombo.add(comboKey)

            const mkTemp = (cards: Card[], gid: number): Group => ({
              groupId: gid,
              type: detectThreeType(cards),
              cards,
              isAnGang: false,
              isSelfMake: true,
              isHandGroup: true
            })
            // 推演用临时玩家：手牌只保留对子，两个牌组进入groups
            const tempPlayer: IPlayer = {
              groups: [mkTemp(g1Cards, -1), mkTemp(g2Cards, -2)],
              hand: [...cand.pairCards],
              flowerLevel: player.flowerLevel
            }
            trackBest(calcHuRate(game, tempPlayer))
          }
        }
      }
    }
  } else if (groundGroupCount === 1) {
    // 1 group：5张手牌 = 1个3张牌组 + 一对，枚举全部对子拆法，剩余3张校验牌组
    const duiList = enumerateDuiCandidates(player.hand)
    for (const cand of duiList) {
      const rest = cand.restHand
      if (rest.length !== 3) continue
      if (!isValidThreeGroup(rest)) continue

      const tempGroup: Group = {
        groupId: -1,
        type: detectThreeType(rest),
        cards: rest,
        isAnGang: false,
        isSelfMake: true,
        isHandGroup: true
      }
      // 推演用临时玩家：手牌只保留对子，手牌成组 + 外部牌组 进入groups
      const tempPlayer: IPlayer = {
        groups: [...player.groups, tempGroup],
        hand: [...cand.pairCards],
        flowerLevel: player.flowerLevel
      }
      trackBest(calcHuRate(game, tempPlayer))
    }
  } else if (groundGroupCount === 2) {
    // 2 group：手牌固定2张，仅判断是否对子
    const hand = player.hand
    if (hand.length === 2) {
      const [c1, c2] = hand
      if (isDuiPair(c1, c2)) {
        const huCalc = calcHuRate(game, player)
        bestMulti = huCalc.totalMulti
        bestHitBig = huCalc.hitBig
        bestHitBigAll = huCalc.hitBigAll || []
        bestHitSmall = huCalc.hitSmall
        bestGroupSingles = huCalc.groupHitSingles
      }
    }
  }

  if (bestMulti !== null) {
    if (bestMulti >= config.minHuMulti) {
      return {
        canHu: true,
        maxMulti: bestMulti,
        hitBig: bestHitBig,
        hitBigAll: bestHitBigAll,
        hitSmall: bestHitSmall,
        groupHitSingles: bestGroupSingles,
        futureAvailableBigFans: null
      }
    }
  }

  // 不可胡：计算未来可达成大番
  const futureAvailableBigFans: FanItem[] = []
  for (const f of bigFans) {
    if (f.checkWithoutDui && f.checkWithoutDui(game, player)) {
      futureAvailableBigFans.push(f)
    }
  }
  return {
    canHu: false,
    maxMulti: null,
    hitBig: null,
    hitBigAll: [],
    hitSmall: null,
    groupHitSingles: null,
    futureAvailableBigFans
  }
}

// ===================== 番表输出与大番推演 =====================
export interface DeduceFanItem {
    name: string
    rate: number
    remark: string
    needCards: string[]
}

/**
 * 打印全部番列表（给指令 #番表 使用）
 */
export function printAllFanList(): string {
    const lines: string[] = []
    lines.push("===== 双龙牌全部番型列表 =====")
    lines.push("【大番】")
    for(const f of bigFans) {
        lines.push(`·${f.name} ×${f.rate}`)
    }
    lines.push("【小番】")
    for(const f of smallFans) {
        lines.push(`·${f.name} ×${f.rate}`)
    }
    lines.push("【单牌组小番】三元~十全之极、各类炸、同花龙、同色龙等")
    return lines.join("\n")
}

/**
 * 推演：当前玩家手牌+已成型groups，所有有机会达成的大番（不修改原始对象）
 * 依赖每个大番的 checkWithoutDui 函数
 * @param player 当前玩家快照
 */

export type SimGroup = {
    cards: Card[]
}

export interface UltimateFanHint extends AdvancedDeduceFanItem {
    simGroupsDesc: string[]
    /** 模拟牌组的实际牌面（含花色/癞子，供「牌型推荐」图片渲染；与 simGroupsDesc 一一对应） */
    simGroupsCards?: Card[][]
    simGroupReady: boolean
    requireLai: boolean
    needDrawRanks: number[]
    requireDuiRank: number | null
}

// 推演内部构造模拟Group，只用于算番推演
function createMockGroup(cards: Card[], groupId: number): TempGroup {
    return {
        groupId,
        type: "temp", // 推演标记类型
        cards,
        isAnGang: false,
        isSelfMake: false
    };
}

function getSubsets<T>(arr: T[], minLen: number, maxLen: number): T[][] {
    const res: T[][] = []
    const len = arr.length
    for (let mask = 1; mask < (1 << len); mask++) {
        const s: T[] = []
        for (let i = 0; i < len; i++) {
            if (mask & (1 << i)) s.push(arr[i])
        }
        if (s.length >= minLen && s.length <= maxLen) {
            res.push(s)
        }
    }
    return res
}

function stringifyCardGroup(cards: Card[]): string {
    return cards.map(c => {
        if(c.func === "lai") return "癞子"
        return `${c.rank}`
    }).join("|")
}

/**
 * 终极推演（修正版）
 * ✅ 严格遵守：对局中已经成型的groups不可拆散、不可修改
 * - 已有N个group，则只允许再生成 (2‑N) 个模拟group，全部从player.hand取子集
 * - 总牌组上限2个；模拟结束后剩余手牌必须≥2张用作对子
 */
export function deduceUltimateBigFan(player: IPlayer): UltimateFanHint[] {
    const result: UltimateFanHint[] = []
    const hand = [...player.hand]
    const existGroups = [...player.groups] // 已成型，固定不变
    const existCount = existGroups.length
    const canCreateCount = Math.max(0, 2 - existCount) // 还能模拟造几个group
    const dummyCtx: GameContext = {
        isZiMo: false,
        isGangShangKaiHua: false,
        isHaiDiLaoYue: false
    }

    const fanMetaMap: Record<string, {
        needCards: string[]
        requireDuiRank: number | null
        needExtraTotalPoint?: number
    }> = {
        "神威大天龙": { needCards: ["有效对子", "总点数＞120"], requireDuiRank: null, needExtraTotalPoint: 120 },
        "龙腾天地": { needCards: ["有效对子"], requireDuiRank: null },
        "潜龙独步": { needCards: ["奇数点数有效对子"], requireDuiRank: -2 },
        "游龙成双": { needCards: ["偶数点数有效对子"], requireDuiRank: -3 },
        "伏龙渺渺": { needCards: ["小点(5‑7)有效对子"], requireDuiRank: -4 },
        "巨龙无极": { needCards: ["大点(8‑A)有效对子"], requireDuiRank: -5 },
        "神龙摆尾": { needCards: ["奇数点数有效对子"], requireDuiRank: -2 },
        "双龙戏珠": { needCards: ["偶数点数有效对子"], requireDuiRank: -3 },
        "黑龙降世": { needCards: ["大点有效对子"], requireDuiRank: -5 },
        "绯龙舞云": { needCards: ["小点有效对子"], requireDuiRank: -4 },
        "赤龙生焰": { needCards: ["大点有效对子"], requireDuiRank: -5 },
        "青龙御风": { needCards: ["小点有效对子"], requireDuiRank: -4 }
    }

    // ------------------------------
    // case1：不能再创建任何group（已有2组），仅校验手牌凑对子
    // ------------------------------
    if (canCreateCount === 0) {
        const mockPlayer: IPlayer = {
            ...player,
            groups: [...existGroups],
            hand: [...hand]
        }
        for (const fan of bigFans) {
            if (!fan.checkWithoutDui) continue
            const ok = fan.checkWithoutDui(dummyCtx, mockPlayer)
            if (!ok) continue
            const meta = fanMetaMap[fan.name]
            if (!meta) continue

            const sumGroups = mockPlayer.groups.flatMap(g=>getJudgeCards(g as Group)).reduce((s,c)=>s+c.rank,0)
            const sumHandReal = extractReal(mockPlayer.hand).reduce((s,c)=>s+c.rank,0)
            let totalOk = true
            if(meta.needExtraTotalPoint !== undefined){
                if((sumGroups+sumHandReal) <= meta.needExtraTotalPoint) totalOk = false
            }

            const laiCnt = hand.filter(c=>c.func==="lai").length
            const hasLai = laiCnt>0
            const currDui = getDuiZiRank(mockPlayer.hand)
            let requireLai = false
            const needDrawRanks:number[] = []
            if(currDui === null) {
                if(hasLai) requireLai = true
                else needDrawRanks.push(5,6,7,8,9,10,11,12,13,14)
            }
            const needCards = [...meta.needCards]
            if(!totalOk) needCards.push("总点数条件不满足")

            const existDesc = existGroups.map(g=>stringifyCardGroup(getJudgeCards(g as Group)))
            result.push({
                name: fan.name,
                rate: fan.rate,
                remark: totalOk ? "牌组已满，仅需补齐对子" : "牌组已满，但总点数不足",
                needCards,
                requireLai,
                needDrawRanks,
                requireDuiRank: meta.requireDuiRank ?? null,
                simGroupsDesc: existDesc,
                simGroupsCards: existGroups.map(g=>getJudgeCards(g as Group)),
                simGroupReady: true
            })
        }
    }

    // ------------------------------
    // case2：还可以创建1个group（已有1组）：从hand选1个子集作为新增group，剩余留≥2张做对子
    // ------------------------------
    if (canCreateCount === 1) {
        const subsetsG = getSubsets(hand,3,4)
        for(const gCards of subsetsG) {
            const remainHand = hand.filter(c=>!gCards.includes(c))
            if(remainHand.length < 2) continue

            let tempGid = existGroups.length;
            const mockGroups: TempGroup[] = [
               ...existGroups,
               createMockGroup(gCards, tempGid++)
            ];

            const mockPlayer: IPlayerSim = {
              ...player,
              groups: mockGroups,
              hand: remainHand
          }
            for(const fan of bigFans) {
                if(!fan.checkWithoutDui) continue
                const ok = fan.checkWithoutDui(dummyCtx, mockPlayer)
                if(!ok) continue
                const meta = fanMetaMap[fan.name]
                if(!meta) continue

                const sumGroups = mockPlayer.groups.flatMap(g=>getJudgeCards(g as Group)).reduce((s,c)=>s+c.rank,0)
                const sumHandReal = extractReal(mockPlayer.hand).reduce((s,c)=>s+c.rank,0)
                let totalOk = true
                if(meta.needExtraTotalPoint !== undefined){
                    if((sumGroups+sumHandReal) <= meta.needExtraTotalPoint) totalOk = false
                }

                const allSimCards = [...gCards,...remainHand]
                const laiCnt = allSimCards.filter(c=>c.func==="lai").length
                const hasLai = laiCnt>0
                const currDui = getDuiZiRank(mockPlayer.hand)
                let requireLai = false
                const needDrawRanks:number[] = []
                if(currDui === null) {
                    if(hasLai) requireLai = true
                    else needDrawRanks.push(5,6,7,8,9,10,11,12,13,14)
                }
                const needCards = [...meta.needCards]
                if(!totalOk) needCards.push("总点数条件不满足")

                const descArr = [
                    ...existGroups.map(g=>stringifyCardGroup(getJudgeCards(g as Group))),
                    stringifyCardGroup(gCards)
                ]
                result.push({
                    name: fan.name,
                    rate: fan.rate,
                    remark: totalOk ? "已有固定牌组，模拟新增一组，待补对子" : "已有固定牌组，模拟新增一组，总点数不足",
                    needCards,
                    requireLai,
                    needDrawRanks,
                    requireDuiRank: meta.requireDuiRank ?? null,
                    simGroupsDesc: descArr,
                    simGroupsCards: [...existGroups.map(g=>getJudgeCards(g as Group)), gCards],
                    simGroupReady: true
                })
            }
        }
    }

    // ------------------------------
    // case3：还可以创建2个group（0个已有group），原版逻辑：g1+g2，剩余≥2张对子
    // ------------------------------
    if (canCreateCount === 2) {
        const allSubSets = getSubsets(hand, 3, 4)
        for(const g1Cards of allSubSets) {
            const remainAfterG1 = hand.filter(c => !g1Cards.includes(c))
            // 方案A：只造1个group
            if(remainAfterG1.length >= 2) {
                const mockPlayer: IPlayerSim = {
                    ...player,
                    groups: [{
                      cards: g1Cards,
                      groupId: 0,
                      isAnGang: false,
                      isSelfMake: false,
                      type: "temp"
                    }],
                    hand: remainAfterG1
                }
                for(const fan of bigFans) {
                    if(!fan.checkWithoutDui) continue
                    const ok = fan.checkWithoutDui(dummyCtx, mockPlayer)
                    if(!ok) continue
                    const meta = fanMetaMap[fan.name]
                    if(!meta) continue

                    const sumGroups = mockPlayer.groups.flatMap(g=>getJudgeCards(g as Group)).reduce((s,c)=>s+c.rank,0)
                    const sumHandReal = extractReal(mockPlayer.hand).reduce((s,c)=>s+c.rank,0)
                    let totalOk = true
                    if(meta.needExtraTotalPoint !== undefined){
                        if((sumGroups+sumHandReal) <= meta.needExtraTotalPoint) totalOk = false
                    }
                    const laiCnt = [...g1Cards,...remainAfterG1].filter(c=>c.func==="lai").length
                    const hasLai = laiCnt>0
                    const currDui = getDuiZiRank(mockPlayer.hand)
                    let requireLai = false
                    const needDrawRanks:number[] = []
                    if(currDui === null) {
                        if(hasLai) requireLai = true
                        else needDrawRanks.push(5,6,7,8,9,10,11,12,13,14)
                    }
                    const needCards = [...meta.needCards]
                    if(!totalOk) needCards.push("总点数条件不满足")

                    result.push({
                        name: fan.name,
                        rate: fan.rate,
                        remark: totalOk ? "模拟单组牌组条件成立，待补齐对子" : "模拟单组条件成立，但总点数不足",
                        needCards,
                        requireLai,
                        needDrawRanks,
                        requireDuiRank: meta.requireDuiRank ?? null,
                        simGroupsDesc: [stringifyCardGroup(g1Cards)],
                        simGroupsCards: [g1Cards],
                        simGroupReady: true
                    })
                }
            }
            // 方案B：造2个group
            const subsetsG2 = getSubsets(remainAfterG1,3,10)
            for(const g2Cards of subsetsG2) {
                const remainFinal = remainAfterG1.filter(c=>!g2Cards.includes(c))
                if(remainFinal.length < 2) continue
                const mockPlayer: IPlayer = {
                    ...player,
                    groups: [{
                      cards: g1Cards,
                      groupId: 0,
                      isAnGang: false,
                      isSelfMake: false,
                      type: "kezi"
                    },{
                      cards: g2Cards,
                      groupId: 0,
                      isAnGang: false,
                      isSelfMake: false,
                      type: "kezi"
                    }],
                    hand: remainFinal
                }
                for(const fan of bigFans) {
                    if(!fan.checkWithoutDui) continue
                    const ok = fan.checkWithoutDui(dummyCtx, mockPlayer)
                    if(!ok) continue
                    const meta = fanMetaMap[fan.name]
                    if(!meta) continue

                    const sumGroups = mockPlayer.groups.flatMap(g=>getJudgeCards(g as Group)).reduce((s,c)=>s+c.rank,0)
                    const sumHandReal = extractReal(mockPlayer.hand).reduce((s,c)=>s+c.rank,0)
                    let totalOk = true
                    if(meta.needExtraTotalPoint !== undefined){
                        if((sumGroups+sumHandReal) <= meta.needExtraTotalPoint) totalOk = false
                    }
                    const allSimCards = [...g1Cards,...g2Cards,...remainFinal]
                    const laiCnt = allSimCards.filter(c=>c.func==="lai").length
                    const hasLai = laiCnt>0
                    const currDui = getDuiZiRank(mockPlayer.hand)
                    let requireLai = false
                    const needDrawRanks:number[] = []
                    if(currDui === null) {
                        if(hasLai) requireLai = true
                        else needDrawRanks.push(5,6,7,8,9,10,11,12,13,14)
                    }
                    const needCards = [...meta.needCards]
                    if(!totalOk) needCards.push("总点数条件不满足")

                    result.push({
                        name: fan.name,
                        rate: fan.rate,
                        remark: totalOk ? "模拟双牌组条件成立，待补齐对子" : "模拟双牌组条件成立，但总点数不足",
                        needCards,
                        requireLai,
                        needDrawRanks,
                        requireDuiRank: meta.requireDuiRank ?? null,
                        simGroupsDesc: [stringifyCardGroup(g1Cards), stringifyCardGroup(g2Cards)],
                        simGroupsCards: [g1Cards, g2Cards],
                        simGroupReady: true
                    })
                }
            }
        }
    }

    // 去重：同一个番+同一套牌组描述视为同一条，不同牌组方案允许多条输出
    const seen = new Set<string>()
    const finalList:UltimateFanHint[] = []
    for(const item of result) {
        const key = `${item.name}||${item.simGroupsDesc.join("#")}`
        if(seen.has(key)) continue
        seen.add(key)
        finalList.push(item)
    }
    return finalList
}