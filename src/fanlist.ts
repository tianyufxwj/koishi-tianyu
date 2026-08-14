// fanlist.ts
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

// 判断是否顺子（点数连续，癞子万能）
export function isShunziCards(cards: Card[]): boolean {
  const real = cards.filter(c => c.func !== 'lai');
  if (real.length === 0) return true; // 全癞子视为顺子
  const ranks = real.map(c => c.rank).sort((a, b) => a - b);
  const min = ranks[0];
  const max = ranks[ranks.length - 1];
  const gapNeed = (max - min + 1) - real.length;
  const laiCount = cards.length - real.length;
  return gapNeed >= 0 && gapNeed <= laiCount;
}

// 判断是否刻子（点数相同，癞子万能）
export function isKeziCards(cards: Card[]): boolean {
  const real = cards.filter(c => c.func !== 'lai');
  if (real.length === 0) return true;
  const r0 = real[0].rank;
  return real.every(c => c.rank === r0);
}

// 判断是否同花（花色相同，癞子万能）
export function isTonghuaCards(cards: Card[]): boolean {
  const real = cards.filter(c => c.func !== 'lai');
  if (real.length === 0) return true;
  const s0 = real[0].suit!;
  return real.every(c => c.suit === s0);
}
/**
 * 杠只取起杠4张；普通牌组取全部；过滤癞子
 */
function getJudgeCards(group: Group): Card[] {
  const arr = group.cards.length >= 4 ? group.cards.slice(0, 4) : [...group.cards]
  return arr.filter(c => c.func !== "lai")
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
      const isDui = (c1.func === "lai" || c2.func === "lai") || (c1.rank === c2.rank)
      if (isDui) {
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
      const isDui = (c1.func === "lai" || c2.func === "lai") || (c1.rank === c2.rank)
      if (isDui) {
        return [c1, c2].filter(c => c.func !== "lai")
      }
    }
  }
  return null
}

// ---------------- 3张牌组校验：刻子 / 顺子 / 同花 ----------------
function canBeKeZi3(cards: Card[]): boolean {
  if (cards.length !== 3) return false
  const real = extractReal(cards)
  if (real.length === 0) return true
  const r0 = real[0].rank
  return real.every(c => c.rank === r0)
}

function canBeShunZi3(cards: Card[]): boolean {
  if (cards.length !== 3) return false
  const real = extractReal(cards)
  if (real.length === 0) return true
  const ranks = real.map(c => c.rank).sort((a, b) => a - b)
  const min = ranks[0]
  const max = ranks[ranks.length - 1]
  const gapNeed = (max - min + 1) - real.length
  const laiCount = 3 - real.length
  return gapNeed >= 0 && gapNeed <= laiCount
}

function canBeTongHua3(cards: Card[]): boolean {
  if (cards.length !== 3) return false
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
      const isDui = (c1.func === "lai" || c2.func === "lai") || (c1.rank === c2.rank)
      if (!isDui) continue

      const rest = hand.filter((_, idx) => idx !== i && idx !== j)
      let duiRank: number
      if (c1.func === "lai" || c2.func === "lai") {
        duiRank = LAI_DUI_RANK
      } else {
        duiRank = c1.rank
      }
      const key = rest.map(x => `${x.rank}_${x.func ?? "null"}`).join(",") + "|" + duiRank
      if (!seen.has(key)) {
        seen.add(key)
        result.push({ restHand: rest, duiRank })
      }
    }
  }
  return result
}

// ========== 大番型定义 ==========
export const bigFans: FanItem[] = [
  {
    name: "神威大天龙",
    rate: 48,
    type: "big",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const g = player.groups[0]
      if (!g) return false
      const jc = getJudgeCards(g as Group)
      if (jc.length < 4) return false
      const baseRanks = jc.map(c => getBaseRank(c))
      if (!baseRanks.every(r => r === baseRanks[0])) return false

      const sumGroups = player.groups.flatMap(gr => getJudgeCards(gr as Group))
        .reduce((s, c) => s + getBaseRank(c),0)
      const sumHand = getDuiRealCards(player.hand)!
        .reduce((s, c) => s + getBaseRank(c), 0)
      const total = sumGroups + sumHand
      return total > 120
    },
    checkWithoutDui(game, player) {
      const g = player.groups[0]
      if (!g) return false
      const jc = getJudgeCards(g as Group)
      if (jc.length < 4) return false
      const baseRanks = jc.map(c => getBaseRank(c))
      return baseRanks.every(r => r === baseRanks[0])
    }
  },
  {
    name: "龙腾天地",
    rate: 88,
    type: "big",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const r1List = j1.map(c => getBaseRank(c))
      const r2List = j2.map(c => getBaseRank(c))
      if (!(r1List.every(r => r === r1List[0]) && r2List.every(r => r === r2List[0]))) return false
      const r1 = r1List[0]
      const r2 = r2List[0]
      return (r1 === 5 && r2 === 14) || (r1 === 14 && r2 === 5)
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const r1List = j1.map(c => getBaseRank(c))
      const r2List = j2.map(c => getBaseRank(c))
      if (!(r1List.every(r => r === r1List[0]) && r2List.every(r => r === r2List[0]))) return false
      const r1 = r1List[0]
      const r2 = r2List[0]
      return (r1 === 5 && r2 === 14) || (r1 === 14 && r2 === 5)
    }
  },
  {
    name: "潜龙独步",
    rate: 40,
    type: "big",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const r1List = j1.map(c => getBaseRank(c))
      const r2List = j2.map(c => getBaseRank(c))
      if (!(r1List.every(r => r === r1List[0]) && r2List.every(r => r === r2List[0]))) return false
      const r1 = r1List[0]
      const r2 = r2List[0]
      const duiReal = getDuiRealCards(player.hand)
      if (!duiReal || duiReal.length === 0) return true
      const dr = getBaseRank(duiReal[0])
      return IS_ODD(r1) && IS_ODD(r2) && IS_ODD(dr)
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const r1List = j1.map(c => getBaseRank(c))
      const r2List = j2.map(c => getBaseRank(c))
      if (!(r1List.every(r => r === r1List[0]) && r2List.every(r => r === r2List[0]))) return false
      const r1 = r1List[0]
      const r2 = r2List[0]
      return IS_ODD(r1) && IS_ODD(r2)
    }
  },
  {
    name: "游龙成双",
    rate: 40,
    type: "big",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const r1List = j1.map(c => getBaseRank(c))
      const r2List = j2.map(c => getBaseRank(c))
      if (!(r1List.every(r => r === r1List[0]) && r2List.every(r => r === r2List[0]))) return false
      const r1 = r1List[0]
      const r2 = r2List[0]
      const duiReal = getDuiRealCards(player.hand)
      if (!duiReal || duiReal.length === 0) return true
      const dr = getBaseRank(duiReal[0])
      return IS_EVEN(r1) && IS_EVEN(r2) && IS_EVEN(dr)
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const r1List = j1.map(c => getBaseRank(c))
      const r2List = j2.map(c => getBaseRank(c))
      if (!(r1List.every(r => r === r1List[0]) && r2List.every(r => r === r2List[0]))) return false
      const r1 = r1List[0]
      const r2 = r2List[0]
      return IS_EVEN(r1) && IS_EVEN(r2)
    }
  },
  {
    name: "伏龙渺渺",
    rate: 32,
    type: "big",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const r1List = j1.map(c => getBaseRank(c))
      const r2List = j2.map(c => getBaseRank(c))
      if (!(r1List.every(r => r === r1List[0]) && r2List.every(r => r === r2List[0]))) return false
      const r1 = r1List[0]
      const r2 = r2List[0]
      const duiReal = getDuiRealCards(player.hand)
      if (!duiReal || duiReal.length === 0) return true
      const dr = getBaseRank(duiReal[0])
      return IS_SMALL_POINT(r1) && IS_SMALL_POINT(r2) && IS_SMALL_POINT(dr)
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const r1List = j1.map(c => getBaseRank(c))
      const r2List = j2.map(c => getBaseRank(c))
      if (!(r1List.every(r => r === r1List[0]) && r2List.every(r => r === r2List[0]))) return false
      const r1 = r1List[0]
      const r2 = r2List[0]
      return IS_SMALL_POINT(r1) && IS_SMALL_POINT(r2)
    }
  },
  {
    name: "巨龙无极",
    rate: 32,
    type: "big",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const r1List = j1.map(c => getBaseRank(c))
      const r2List = j2.map(c => getBaseRank(c))
      if (!(r1List.every(r => r === r1List[0]) && r2List.every(r => r === r2List[0]))) return false
      const r1 = r1List[0]
      const r2 = r2List[0]
      const duiReal = getDuiRealCards(player.hand)
      if (!duiReal || duiReal.length === 0) return true
      const dr = getBaseRank(duiReal[0])
      return IS_BIG_POINT(r1) && IS_BIG_POINT(r2) && IS_BIG_POINT(dr)
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const r1List = j1.map(c => getBaseRank(c))
      const r2List = j2.map(c => getBaseRank(c))
      if (!(r1List.every(r => r === r1List[0]) && r2List.every(r => r === r2List[0]))) return false
      const r1 = r1List[0]
      const r2 = r2List[0]
      return IS_BIG_POINT(r1) && IS_BIG_POINT(r2)
    }
  },
  {
  name: "神龙摆尾",
  rate: 40,
  type: "big",
  check(game, player) {
    const duiRank = getDuiZiRank(player.hand)
    if (duiRank === null) return false
    const [g1, g2] = player.groups
    if (!g1 || !g2) return false
    const j1 = getJudgeCards(g1 as Group)
    const j2 = getJudgeCards(g2 as Group)
    if (!isShunziCards(j1) || !isShunziCards(j2)) return false
    const s1 = j1.map(c => getBaseRank(c)).sort((a, b) => a - b)
    const s2 = j2.map(c => getBaseRank(c)).sort((a, b) => a - b)
    const min1 = s1[0], max1 = s1[s1.length - 1]
    const min2 = s2[0], max2 = s2[s2.length - 1]
    const connect = (max1 + 1 === min2) || (max2 + 1 === min1)
    if (!connect) return false
    const duiReal = getDuiRealCards(player.hand)
    if (!duiReal || duiReal.length === 0) return true
    return IS_ODD(getBaseRank(duiReal[0]))
  },
  checkWithoutDui(game, player) {
    const [g1, g2] = player.groups
    if (!g1 || !g2) return false
    const j1 = getJudgeCards(g1 as Group)
    const j2 = getJudgeCards(g2 as Group)
    if (!isShunziCards(j1) || !isShunziCards(j2)) return false
    const s1 = j1.map(c => getBaseRank(c)).sort((a, b) => a - b)
    const s2 = j2.map(c => getBaseRank(c)).sort((a, b) => a - b)
    const min1 = s1[0], max1 = s1[s1.length - 1]
    const min2 = s2[0], max2 = s2[s2.length - 1]
    return (max1 + 1 === min2) || (max2 + 1 === min1)
  }
},
  {
  name: "双龙戏珠",
  rate: 32,
  type: "big",
  check(game, player) {
    const duiRank = getDuiZiRank(player.hand)
    if (duiRank === null) return false
    const [g1, g2] = player.groups
    if (!g1 || !g2) return false
    const j1 = getJudgeCards(g1 as Group)
    const j2 = getJudgeCards(g2 as Group)
    if (!isShunziCards(j1) || !isShunziCards(j2)) return false
    const s1 = j1.map(c => getBaseRank(c)).sort((a, b) => a - b)
    const s2 = j2.map(c => getBaseRank(c)).sort((a, b) => a - b)
    const min1 = s1[0], max1 = s1[s1.length - 1]
    const min2 = s2[0], max2 = s2[s2.length - 1]
    if (!(min1 === min2 && max1 === max2)) return false
    const duiReal = getDuiRealCards(player.hand)
    if (!duiReal || duiReal.length === 0) return true
    return IS_EVEN(getBaseRank(duiReal[0]))
  },
  checkWithoutDui(game, player) {
    const [g1, g2] = player.groups
    if (!g1 || !g2) return false
    const j1 = getJudgeCards(g1 as Group)
    const j2 = getJudgeCards(g2 as Group)
    if (!isShunziCards(j1) || !isShunziCards(j2)) return false
    const s1 = j1.map(c => getBaseRank(c)).sort((a, b) => a - b)
    const s2 = j2.map(c => getBaseRank(c)).sort((a, b) => a - b)
    const min1 = s1[0], max1 = s1[s1.length - 1]
    const min2 = s2[0], max2 = s2[s2.length - 1]
    return min1 === min2 && max1 === max2
  }
},
  {
    name: "黑龙降世",
    rate: 28,
    type: "big",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const isSpadeAll = j1.every(c => c.suit === 0) || j2.every(c => c.suit === 0)
      if (!isSpadeAll) return false
      const ke = (j1.every(c => getBaseRank(c) === getBaseRank(j1[0]))) ? j1 : j2
      if (!ke.every(c => getBaseRank(c) === getBaseRank(ke[0]))) return false
      if (!IS_BIG_POINT(getBaseRank(ke[0]))) return false
      const duiReal = getDuiRealCards(player.hand)
      if (!duiReal || duiReal.length === 0) return true
      return IS_BIG_POINT(getBaseRank(duiReal[0]))
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const isSpadeAll = j1.every(c => c.suit === 0) || j2.every(c => c.suit === 0)
      if (!isSpadeAll) return false
      const ke = (j1.every(c => getBaseRank(c) === getBaseRank(j1[0]))) ? j1 : j2
      return ke.every(c => getBaseRank(c) === getBaseRank(ke[0])) && IS_BIG_POINT(getBaseRank(ke[0]))
    }
  },
  {
    name: "绯龙舞云",
    rate: 28,
    type: "big",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const isDiamondAll = j1.every(c => c.suit === 1) || j2.every(c => c.suit === 1)
      if (!isDiamondAll) return false
      const ke = (j1.every(c => getBaseRank(c) === getBaseRank(j1[0]))) ? j1 : j2
      if (!ke.every(c => getBaseRank(c) === getBaseRank(ke[0]))) return false
      if (!IS_SMALL_POINT(getBaseRank(ke[0]))) return false
      const duiReal = getDuiRealCards(player.hand)
      if (!duiReal || duiReal.length === 0) return true
      return IS_SMALL_POINT(getBaseRank(duiReal[0]))
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const isDiamondAll = j1.every(c => c.suit === 1) || j2.every(c => c.suit === 1)
      if (!isDiamondAll) return false
      const ke = (j1.every(c => getBaseRank(c) === getBaseRank(j1[0]))) ? j1 : j2
      return ke.every(c => getBaseRank(c) === getBaseRank(ke[0])) && IS_SMALL_POINT(getBaseRank(ke[0]))
    }
  },
  {
  name: "赤龙生焰",
  rate: 36,
  type: "big",
  check(game, player) {
    const duiRank = getDuiZiRank(player.hand)
    if (duiRank === null) return false
    const [g1, g2] = player.groups
    if (!g1 || !g2) return false
    const j1 = getJudgeCards(g1 as Group)
    const j2 = getJudgeCards(g2 as Group)
    const isHeart1 = j1.every(c => c.suit === 2)
    const isHeart2 = j2.every(c => c.suit === 2)
    if (!(isHeart1 || isHeart2)) return false
    const shunGroup = isHeart1 ? j2 : j1
    if (!isShunziCards(shunGroup)) return false
    const shunRanks = shunGroup.map(c => getBaseRank(c)).sort((a,b)=>a-b)
    const smax = shunRanks[shunRanks.length-1]
    if (!IS_BIG_POINT(smax)) return false
    const duiReal = getDuiRealCards(player.hand)
    if (!duiReal || duiReal.length === 0) return true
    return IS_BIG_POINT(getBaseRank(duiReal[0]))
  },
  checkWithoutDui(game, player) {
    const [g1, g2] = player.groups
    if (!g1 || !g2) return false
    const j1 = getJudgeCards(g1 as Group)
    const j2 = getJudgeCards(g2 as Group)
    const isHeart1 = j1.every(c => c.suit === 2)
    const isHeart2 = j2.every(c => c.suit === 2)
    if (!(isHeart1 || isHeart2)) return false
    const shunGroup = isHeart1 ? j2 : j1
    if (!isShunziCards(shunGroup)) return false
    const shunRanks = shunGroup.map(c => getBaseRank(c)).sort((a,b)=>a-b)
    const smax = shunRanks[shunRanks.length-1]
    return IS_BIG_POINT(smax)
  }
},
  {
    name: "青龙御风",
    rate: 36,
    type: "big",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false

      const isClubG1 = canAllBeSuit(g1.cards,3)
      const isClubG2 = canAllBeSuit(g2.cards,3)
      const isClubAll = isClubG1 || isClubG2
      if (!isClubAll) return false

      const shunGroup = isClubG1 ? g2 : g1
      const sj = getJudgeCards(shunGroup as Group)
      const sr = sj.map(c => getBaseRank(c)).sort((a,b)=>a-b)
      const smin = sr[0], smax = sr[sr.length-1]
      if((smax - smin +1) !== sj.length) return false
      if(!IS_SMALL_POINT(smin)) return false

      const duiReal = getDuiRealCards(player.hand)
      if (!duiReal || duiReal.length === 0) return true
      return IS_SMALL_POINT(getBaseRank(duiReal[0]))
    },
    checkWithoutDui(game, player) {
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const isClubG1 = canAllBeSuit(g1.cards,3)
      const isClubG2 = canAllBeSuit(g2.cards,3)
      const isClubAll = isClubG1 || isClubG2
      if (!isClubAll) return false

      const shunGroup = isClubG1 ? g2 : g1
      const sj = getJudgeCards(shunGroup as Group)
      const sr = sj.map(c => getBaseRank(c)).sort((a,b)=>a-b)
      const smin = sr[0], smax = sr[sr.length-1]
      return ((smax - smin +1) === sj.length) && IS_SMALL_POINT(smin)
    }
  }
]

export const smallFans: FanItem[] = [
  {
    name: "一箭三连",
    rate: 6,
    type: "small",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const r1List = j1.map(c=>getBaseRank(c))
      const r2List = j2.map(c=>getBaseRank(c))
      if (!(r1List.every(r=>r===r1List[0]) && r2List.every(r=>r===r2List[0]))) return false
      const r1 = r1List[0]
      const r2 = r2List[0]
      const duiReal = getDuiRealCards(player.hand)
      if (!duiReal || duiReal.length === 0) return false
      const dr = getBaseRank(duiReal[0])
      const s = new Set([r1, r2, dr])
      const arr = Array.from(s).sort((a, b) => a - b)
      return arr[2] - arr[0] === 2
    }
  },
  {
    name: "只手遮天",
    rate: 5,
    type: "small",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const duiReal = getDuiRealCards(player.hand)
      const all = [...j1, ...j2, ...(duiReal ?? [])]
      return all.every(c => IS_BIG_POINT(getBaseRank(c)))
    }
  },
  {
    name: "风起于末",
    rate: 5,
    type: "small",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const duiReal = getDuiRealCards(player.hand)
      const all = [...j1, ...j2, ...(duiReal ?? [])]
      return all.every(c => IS_SMALL_POINT(getBaseRank(c)))
    }
  },
  {
    name: "独步单影",
    rate: 5,
    type: "small",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const duiReal = getDuiRealCards(player.hand)
      const all = [...j1, ...j2, ...(duiReal ?? [])]
      return all.every(c => IS_ODD(getBaseRank(c)))
    }
  },
  {
    name: "对翼双形",
    rate: 5,
    type: "small",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const duiReal = getDuiRealCards(player.hand)
      const all = [...j1, ...j2, ...(duiReal ?? [])]
      return all.every(c => IS_EVEN(getBaseRank(c)))
    }
  },
  {
    name: "四季同花",
    rate: 4,
    type: "small",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const duiReal = getDuiRealCards(player.hand)
      const all = [...j1, ...j2, ...(duiReal ?? [])]
      const suit0 = all[0].suit
      return all.every(c => c.suit === suit0)
    }
  },
  {
    name: "乾清一色",
    rate: 2,
    type: "small",
    check(game, player) {
      const duiRank = getDuiZiRank(player.hand)
      if (duiRank === null) return false
      const [g1, g2] = player.groups
      if (!g1 || !g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const duiReal = getDuiRealCards(player.hand)
      const all = [...j1, ...j2, ...(duiReal ?? [])]
      const isBlack = (s:number)=> s===0 || s===3
      const firstBlack = isBlack(all[0].suit!)
      return all.every(c => isBlack(c.suit!) === firstBlack)
    }
  },
  {
    name: "同花双龙",
    rate: 6,
    type: "small",
    check(game, player) {
      const [g1,g2] = player.groups
      if(!g1||!g2) return false
      if(g1.cards.length <4 || g2.cards.length <4) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const s0 = j1[0].suit
      return j1.every(c=>c.suit === s0) && j2.every(c=>c.suit === s0)
    }
  },
  {
    name: "同色双龙",
    rate: 2,
    type: "small",
    check(game, player) {
      const [g1,g2] = player.groups
      if(!g1||!g2) return false
      if(g1.cards.length <4 || g2.cards.length <4) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const isBlack = (s:number)=> s===0 || s===3
      const b0 = isBlack(j1[0].suit!)
      return j1.every(c=>isBlack(c.suit!)===b0) && j2.every(c=>isBlack(c.suit!)===b0)
    }
  },
  {
    name: "双暗龙",
    rate: 3,
    type: "small",
    check(game, player) {
      const [g1,g2] = player.groups
      if(!g1||!g2) return false
      return g1.isAnGang && g2.isAnGang
    }
  },
  {
    name: "双龙游",
    rate: 5,
    type: "small",
    check(game, player) {
      const [g1,g2] = player.groups
      if(!g1||!g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const s1 = new Set(j1.map(c=>getBaseRank(c)))
      const s2 = new Set(j2.map(c=>getBaseRank(c)))
      let cnt =0
      for(const r of s1){
        if(s2.has(r)) cnt++
      }
      return cnt >=3
    }
  },
  {
    name: "龙衔尾",
    rate: 4,
    type: "small",
    check(game, player) {
      const [g1,g2] = player.groups
      if(!g1||!g2) return false
      const j1 = getJudgeCards(g1 as Group)
      const j2 = getJudgeCards(g2 as Group)
      const s1 = new Set(j1.map(c=>getBaseRank(c)))
      const s2 = new Set(j2.map(c=>getBaseRank(c)))
      let cnt =0
      for(const r of s1){
        if(s2.has(r)) cnt++
      }
      return cnt <=1
    }
  },
  {
    name: "双顺子",
    rate: 3,
    type: "small",
    check(game, player) {
      const [g1,g2] = player.groups
      if(!g1||!g2) return false
    return isShunziCards(g1.cards) && isShunziCards(g2.cards);
    }
  },
  {
  name: "双连刻",
  rate: 2,
  type: "small",
  check(game, player) {
    const [g1, g2] = player.groups;
    if (!g1 || !g2) return false;
    // 两个牌组都必须为刻子（整个牌组）
    if (!isKeziCards(g1.cards) || !isKeziCards(g2.cards)) return false;
    // 获取真实点数（癞子不算）
    const getRealRank = (cards: Card[]): number | null => {
      const real = cards.filter(c => c.func !== 'lai');
      return real.length > 0 ? real[0].rank : null;
    };
    const r1 = getRealRank(g1.cards);
    const r2 = getRealRank(g2.cards);
    if (r1 === null || r2 === null) return false;
    return Math.abs(r1 - r2) === 1;
  }
},
  {
    name: "双刻子",
    rate: 3,
    type: "small",
    check(game, player) {
      const [g1,g2] = player.groups
      if(!g1||!g2) return false
      return isShunziCards(g1.cards) && isShunziCards(g2.cards);
    }
  },
  {
    name: "双暗组",
    rate: 2,
    type: "small",
    check(game, player) {
      const [g1,g2] = player.groups
      if(!g1||!g2) return false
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
    name:"最小叠花",
    rate:1,
    type:"small",
    check(game,player){
      const fl = player.flowerLevel ?? [0,0,0,0]
      const minLv = Math.min(fl[0],fl[1],fl[2],fl[3])
      return minLv > 0
    },
    getDynamicRate(game,player){
      const fl = player.flowerLevel ?? [0,0,0,0]
      const minLv = Math.min(fl[0],fl[1],fl[2],fl[3])
      return minLv <= 0 ? 1 : (2 ** minLv)
    }
  },
  {
    name:"最大叠花",
    rate:1,
    type:"small",
    check(game,player){
      const fl = player.flowerLevel ?? [0,0,0,0]
      return fl[0]>=6 || fl[1]>=6 || fl[2]>=6 || fl[3]>=6
    },
    getDynamicRate(game,player){
      const fl = player.flowerLevel ?? [0,0,0,0]
      let mul = 1
      if(fl[0]>=6) mul *=2
      if(fl[1]>=6) mul *=2
      if(fl[2]>=6) mul *=2
      if(fl[3]>=6) mul *=2
      return mul
    }
  }
]

export function calcSingleGroupFans(group: Group): { fans: FanItem[], product: number } {
  const fans: FanItem[] = [];
  let product = 1;
  const len = group.cards.length;
  const jc = getJudgeCards(group);          // 用于同花龙/同色龙（起杠4张）
  const fullCards = group.cards;            // 整个牌组（用于刻子/顺子判定）

  // ----- 刻子长度番型（四炸~八炸）：看整个牌组 -----
  if (isKeziCards(fullCards)) {
    if (len >= 8) { fans.push({ name: "八炸", rate: 64, type: "small", check: () => true }); product *= 64; }
    else if (len >= 7) { fans.push({ name: "七炸", rate: 32, type: "small", check: () => true }); product *= 32; }
    else if (len >= 6) { fans.push({ name: "六炸", rate: 16, type: "small", check: () => true }); product *= 16; }
    else if (len >= 5) { fans.push({ name: "五炸", rate: 8, type: "small", check: () => true }); product *= 8; }
    else if (len >= 4) { fans.push({ name: "四炸", rate: 4, type: "small", check: () => true }); product *= 4; }
  }

  // ----- 同花龙 / 同色龙（仅当牌组长度>=4且为同花）：只看起杠4张 -----
  if (len >= 4 && isTonghuaCards(jc)) {
    fans.push({ name: "同花龙", rate: 2, type: "small", check: () => true });
    product *= 2;
    const isBlack = (s: number) => s === 0 || s === 3;
    const b0 = isBlack(jc[0].suit!);
    if (jc.every(c => isBlack(c.suit!) === b0)) {
      fans.push({ name: "同色龙", rate: 2, type: "small", check: () => true });
      product *= 2;
    }
  }

  // ----- 顺子番型（探天穹、临地渊）：看整个牌组 -----
  if (isShunziCards(fullCards)) {
    // 探天穹：顺子最大是A（从整个牌组获取点数）
    const fullRanks = fullCards.map(c => getBaseRank(c)).sort((a, b) => a - b);
    const realRanks = fullRanks.filter(r => r !== LAI_DUI_RANK);
    if (realRanks.length > 0) {
      const maxReal = realRanks[realRanks.length - 1];
      if (maxReal === 14) {
        fans.push({ name: "探天穹", rate: 2, type: "small", check: () => true });
        product *= 2;
      }
    }
    // 临地渊：顺子最小是5
    if (realRanks.length > 0) {
      const minReal = realRanks[0];
      if (minReal === 5) {
        fans.push({ name: "临地渊", rate: 2, type: "small", check: () => true });
        product *= 2;
      }
    }
  }

  // ----- 单暗龙（只看是否暗杠）-----
  if (group.isAnGang) {
    fans.push({ name: "单暗龙", rate: 2, type: "small", check: () => true });
    product *= 2;
  }

  // ----- 牌组长度番型（三元~十全之极）-----
  const lenNameMap: Record<number, string> = {
    3: "三元", 4: "四海", 5: "五行", 6: "六合", 7: "七星", 8: "八音", 9: "九重天", 10: "十全之极"
  };
  if (len >= 3 && len <= 10) {
    const name = lenNameMap[len];
    fans.push({
      name,
      rate: len,
      type: "small",
      check: () => true,
      checkWithoutDui: undefined
    });
  }

  // ----- 同花刻或同花顺：长度倍率计算两次（基于整个牌组）-----
  const baseLenMul = len;
  let lenMul = baseLenMul;
  const isTongHuaKe = isKeziCards(fullCards) && isTonghuaCards(fullCards);
  const isTongHuaShun = isShunziCards(fullCards) && isTonghuaCards(fullCards);
  if (isTongHuaKe || isTongHuaShun) {
    lenMul *= baseLenMul;
  }
  product *= lenMul;

  return { fans, product };
}

type CalcHuRateResult = {
  totalMulti: number
  hitBig: FanItem[]
  hitSmall: FanItem[]
  groupHitSingles: Array<{ groupId: number; fans: FanItem[]; product: number }>
  isPingHu: boolean
}

/**
 * 计算番型倍率；大番求和，小番相乘，组内番相乘；叠花在外部处理
 */
export function calcHuRate(game: GameContext, player: IPlayer): CalcHuRateResult {
  const hitBig: FanItem[] = []
  const hitSmall: FanItem[] = []
  const groupHitSingles: CalcHuRateResult["groupHitSingles"] = []

  for (const f of bigFans) {
    if (f.check(game, player)) hitBig.push(f)
  }
  for (const f of smallFans) {
    if (f.check(game, player)) hitSmall.push(f)
  }

  let bigSum = hitBig.reduce((s, f) => s + f.rate, 0)

  // ✅修复：支持getDynamicRate动态倍率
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
    hitSmall,
    groupHitSingles,
    isPingHu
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
      hitSmall: [],
      groupHitSingles: [],
      futureAvailableBigFans: []
    }
  }

  const groundGroupCount = player.groups.length
  if (groundGroupCount === 0) {
    return {
      canHu: false,
      maxMulti: null,
      hitBig: null,
      hitSmall: null,
      groupHitSingles: null,
      futureAvailableBigFans: null
    }
  }

  let bestMulti: number | null = null
  let bestHitBig: FanItem[] = []
  let bestHitSmall: FanItem[] = []
  let bestGroupSingles: Array<{ groupId: number; fans: FanItem[]; product: number }> = [] // ✅修复类型推导

  if (groundGroupCount === 1) {
    // 1 group：手牌固定5张，枚举全部对子拆法，剩余3张校验牌组
    const duiList = enumerateDuiCandidates(player.hand)
    for (const cand of duiList) {
      const rest = cand.restHand
      if (rest.length !== 3) continue
      if (!isValidThreeGroup(rest)) continue

      // ✅修复：复制tempPlayer带上flowerLevel，不要丢失
      const tempPlayer: IPlayer = {
        groups: [...player.groups],
        hand: [...rest],
        flowerLevel: player.flowerLevel
      }
      const huCalc = calcHuRate(game, tempPlayer)
      const curMulti = huCalc.totalMulti
      if (bestMulti === null || curMulti > bestMulti) {
        bestMulti = curMulti
        bestHitBig = huCalc.hitBig
        bestHitSmall = huCalc.hitSmall
        bestGroupSingles = huCalc.groupHitSingles
      }
    }
  } else if (groundGroupCount === 2) {
    // 2 group：手牌固定2张，仅判断是否对子
    const hand = player.hand
    if (hand.length === 2) {
      const [c1, c2] = hand
      const isDui = (c1.func === "lai" || c2.func === "lai") || (c1.rank === c2.rank)
      if (isDui) {
        const huCalc = calcHuRate(game, player)
        bestMulti = huCalc.totalMulti
        bestHitBig = huCalc.hitBig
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
    hitSmall: null,
    groupHitSingles: null,
    futureAvailableBigFans
  }
}

// ===================== 追加到 fanlist.ts 文件最末尾 =====================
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