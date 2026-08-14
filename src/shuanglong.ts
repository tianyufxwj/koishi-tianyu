// shuanglong.ts
/**
 * 双龙牌对局核心逻辑
 * 配套 fanlist.ts，4玩家，总牌库100张，双幅牌5‑A + 癞子10张 + 改色6张 + 机会4张
 */

import type { Card, Group, IPlayer, HuDetectResult, FanConfig } from "./fanlist"
import { detectHu, isKeziCards, isShunziCards, isTonghuaCards } from "./fanlist"
import { UltimateFanHint } from "./fanlist"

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
  lastDiscardedCard: GameCard | null; 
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
  // 剩余癞子放回牌池
  game.pool = [...restPool, ...allLaiCards]

  // 2. 每个玩家先发6张
  for (const p of game.players) {
    for (let i = 0; i < 6; i++) {
      const c = game.pool.shift()
      if (!c) break
      p.hand.push(c)
      applyFlowerLevel(p.flowerLevel, c)
    }
  }

  // 3. 每位玩家强制补一张预先取出的癞子
  for(let idx = 0; idx < game.players.length; idx++){
    const p = game.players[idx]
    const laiCard = assignLai[idx]
    p.hand.push(laiCard)
    // 癞子不增加叠花，applyFlowerLevel内部会自动跳过，调用无害
    applyFlowerLevel(p.flowerLevel, laiCard)
  }
}

/**
 * 从牌堆摸一张牌，更新叠花；返回null代表牌堆空
 */
export function drawOne(game: ShuangLongGame): GameCard | null {
  const c = game.pool.shift()
  if (!c) return null
  const player = game.players[game.currentPlayerIndex]
  player.hand.push(c)
  applyFlowerLevel(player.flowerLevel, c)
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
 * 检测玩家是否可以胡牌，对接 fanlist.ts detectHu
 */
export function checkPlayerHu(
  game: ShuangLongGame,
  playerIdx: number,
  triggerCardIsLai: boolean
): HuDetectResult {
  const p = game.players[playerIdx]
  return detectHu(triggerCardIsLai, game, wrapForFanDetect(p), game.fanConfig)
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
    applyFlowerLevel(p.flowerLevel, selected);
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
 */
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
    lastDiscardedCard: null
  }
  dealInitCards(game)
  return game
}

/**
 * 计算叠花总倍率
 * 业务层使用：胡牌总倍率 = calcHuRate.totalMulti × flowerMul
 */
/**
 * 最小叠花倍率：minLv 每级 ×2；minLv=0 返回1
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
  // 叠花处理
  applyFlowerLevel(player.flowerLevel, card);
  if (card.func === 'lai') {
    applyLaiGangFlowerBonus(player.flowerLevel);
  }
  return true;
}

/** 回合结束：把摸牌区合并入手牌，清空pool */
export function mergePoolToHand(player: ShuangLongPlayer): void {
  if(player.pool) {
    player.hand.push(player.pool)
    applyFlowerLevel(player.flowerLevel, player.pool)
    player.pool = null
  }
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
    if(!handCardUid) return null
    // 先把pool合并进手牌
    mergePoolToHand(player)
    const idx = player.hand.findIndex(c => c.uid === handCardUid)
    if(idx === -1) return null
    return player.hand.splice(idx,1)[0]
  }
}

/** 设置对局等待选择状态，多人同时可操作；null清除 */
export function setGameWaitingSelect(game: ShuangLongGame, uids: number[]|null) {
  game.waitingOperateUids = uids
}

// ===================== 上层回合调度 & 玩家操作入口【新增追加】 =====================
import { deduceUltimateBigFan, printAllFanList } from "./fanlist";

export type GameStepResult = {
  done: boolean;
  msg: string;
  huResult?: HuDetectResult;
  score?: number;
  skipNextTurn?: boolean;   // 新增：是否跳过执行下一个回合
};

/**
 * 执行当前玩家回合
 * 未firstHuOccurred：玩家手动操作；已触发：直接跑全自动流程
 */
// shuanglong.ts - runPlayerTurn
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
  const huCheck = checkPlayerHu(game, pIdx, drawn.func === "lai");
  if (huCheck.canHu) {
    player.isHu = true;
    // 触发第一次胡牌标记（但第一次胡牌全局标记只用于记录，不再用于禁止操作）
    if (!game.firstHuOccurred) {
      game.firstHuOccurred = true;
    }
    const totalMul = huCheck.maxMulti!;
    return {
      done: false,
      msg: `自摸胡牌！总倍率 ×${totalMul}`,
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
  handCardUid?: number
): GameStepResult {
  const player = game.players[playerIdx];
  if (game.waitingOperateUids !== null) {
    return { done: false, msg: "正在等待其他玩家响应，不可出牌" };
  }
  if (player.isHu) {
    return { done: false, msg: "您已经胡牌，不能再出牌" };
  }

  const outCard = resolvePlayCard(player, playPool, handCardUid);
  if (!outCard) {
    return { done: false, msg: "出牌失败，非法牌源" };
  }
  if (!isNormalGameCard(outCard)) {
    return { done: false, msg: "功能牌不能直接打出，请使用功能牌指令" };
  }

  // 设置胡触发牌
  game.huPendingCard = outCard;
  game.isZiMo = false;
  game.lastDiscardedCard = outCard;

  // 生成候选响应玩家列表（仅包括有操作的玩家）
  const candidateIdxList = buildCandidateOrder(playerIdx);
  const candidateUids: number[] = [];

  for (const idx of candidateIdxList) {
    const tar = game.players[idx];
    if (tar.isHu) continue; // 已胡牌玩家不参与

    let hasAction = false;

    // ----- 检查胡 -----
    const huRes = checkPlayerHu(game, idx, false); // 打出的是普通牌，非癞子
    if (huRes.canHu) {
      hasAction = true;
    }

    // ----- 检查碰（需满足：手牌中至少两张普通牌与打出牌点数相同，且已有牌组数<2）-----
    if (!hasAction && canChiPengGang(tar.groups.length)) {
      const sameRank = tar.hand.filter(c => c.func === null && c.rank === outCard.rank);
      if (sameRank.length >= 2) {
        hasAction = true;
      }
    }

    // ----- 检查吃（仅当该玩家是出牌者的上家，且手牌有两张普通牌能与打出牌组成顺子）-----
    if (!hasAction && canChiPengGang(tar.groups.length) && idx === (playerIdx + 3) % PLAYER_COUNT) {
      const normalHand = tar.hand.filter(c => c.func === null);
      for (let i = 0; i < normalHand.length; i++) {
        for (let j = i + 1; j < normalHand.length; j++) {
          if (isShunziCards([normalHand[i], normalHand[j], outCard])) {
            hasAction = true;
            break;
          }
        }
        if (hasAction) break;
      }
    }

    // ----- 检查明杠（需满足：手牌中三张普通牌与打出牌能组成刻子或顺子，且不是同花）-----
    if (!hasAction && canChiPengGang(tar.groups.length)) {
      const normalHand = tar.hand.filter(c => c.func === null);
      for (let i = 0; i < normalHand.length; i++) {
        for (let j = i + 1; j < normalHand.length; j++) {
          for (let k = j + 1; k < normalHand.length; k++) {
            const cards = [normalHand[i], normalHand[j], normalHand[k], outCard];
            const isKezi = isKeziCards(cards);
            const isShunzi = isShunziCards(cards);
            const isTonghua = isTonghuaCards(cards);
            if ((isKezi || isShunzi) && !isTonghua) {
              hasAction = true;
              break;
            }
          }
          if (hasAction) break;
        }
        if (hasAction) break;
      }
    }

    // 只要有任何操作，就加入等待列表
    if (hasAction) {
      candidateUids.push(tar.uid);
    }
  }

  // 根据候选玩家列表决定下一步
  if (candidateUids.length > 0) {
    setGameWaitingSelect(game, candidateUids);
    return {
      done: false,
      msg: `打出 ${formatCard(outCard)}，等待玩家响应...`
    };
  } else {
    // 无人有操作，直接流转下家
    setGameWaitingSelect(game, null);
    game.huPendingCard = null;
    game.currentPlayerIndex = (playerIdx + 1) % PLAYER_COUNT;
    return { done: false, msg: `打出 ${formatCard(outCard)}，无人响应，切换下家` };
  }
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
  if (operatorIdx !== (sourcePlayerIdx + 3) % PLAYER_COUNT) {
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

  // 检查牌组是否构成顺子
  const tempGroupCards = [...handCards, sourceCard];
  if (hasFuncCard(tempGroupCards)) {
  return { done: false, msg: '吃牌不能使用癞子、改色或机会牌' };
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

  const handCopy = [...opPlayer.hand];
  const handCards: GameCard[] = [];
  for (const uid of param.handCardUids) {
    const idx = handCopy.findIndex(c => c.uid === uid);
    if (idx === -1) {
      return { done: false, msg: '手牌缺少碰牌需要的牌' };
    }
    handCards.push(handCopy.splice(idx, 1)[0]);
  }

  const tempGroupCards = [...handCards, sourceCard];
  if (hasFuncCard(tempGroupCards)) {
  return { done: false, msg: '碰牌不能使用癞子、改色或机会牌' };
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

  const sourceCard = game.lastDiscardedCard;
  if (!sourceCard || sourceCard.uid !== param.sourceCardUid) {
    return { done: false, msg: '源打出牌不存在或已失效', skipNextTurn: false };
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

  const allCards = [...handCards, sourceCard];
  if (hasFuncCard(allCards)) {
    return { done: false, msg: '明杠不能使用癞子、改色或机会牌', skipNextTurn: false };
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

  // 明杠后摸一张牌
  const drawn = drawOne(game);
  if (drawn) {
    const popIdx = opPlayer.hand.findIndex(c => c.uid === drawn.uid);
    if (popIdx !== -1) opPlayer.hand.splice(popIdx, 1);
    opPlayer.pool = drawn;
    game.huPendingCard = drawn;
  }
  return { done: false, msg: "明杠成功，摸牌区获得新牌，请出牌", skipNextTurn: true };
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

  // ✅ 先将摸牌区牌合并入手牌
  mergePoolToHand(opPlayer);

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
  if (hasFuncCard(handCards)) {
    return { done: false, msg: '暗杠不能使用癞子、改色或机会牌', skipNextTurn: false };
  }
  // 检查是否构成至少一种类型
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

  // 暗杠后摸一张放入摸牌区
  const drawn = drawOne(game);
  if (drawn) {
    const popIdx = opPlayer.hand.findIndex(c => c.uid === drawn.uid);
    if (popIdx !== -1) opPlayer.hand.splice(popIdx, 1);
    opPlayer.pool = drawn;
    game.huPendingCard = drawn;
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
  const targetGroup = opPlayer.groups.find(g => g.groupId === param.targetGroupId);
  if (!targetGroup || !checkAddGangLimit(targetGroup)) {
    return { done: false, msg: "目标牌组不存在或已达长度上限10", skipNextTurn: false };
  }

  // 从手牌移除补杠牌
  const cardIdx = opPlayer.hand.findIndex(c => c.uid === param.handCardUid);
  if (cardIdx === -1) {
    return { done: false, msg: "手牌中没有该牌", skipNextTurn: false };
  }
  const card = opPlayer.hand.splice(cardIdx, 1)[0];

  const oldCards = [...targetGroup.cards];
  targetGroup.cards.push(card);

  const isLegal = isKeziCards(targetGroup.cards) ||
                  isShunziCards(targetGroup.cards) ||
                  isTonghuaCards(targetGroup.cards);
  if (!isLegal) {
    targetGroup.cards.pop();
    opPlayer.hand.push(card);
    return { done: false, msg: "补杠后牌组不合法，操作取消", skipNextTurn: false };
  }

  let newType: 'kezi' | 'shunzi' | 'tonghua' = 'kezi';
  if (isKeziCards(targetGroup.cards)) newType = 'kezi';
  else if (isShunziCards(targetGroup.cards)) newType = 'shunzi';
  else if (isTonghuaCards(targetGroup.cards)) newType = 'tonghua';
  targetGroup.type = newType;

  applyFlowerLevel(opPlayer.flowerLevel, card);
  if (card.func === 'lai') {
    applyLaiGangFlowerBonus(opPlayer.flowerLevel);
  }

  const drawn = drawOne(game);
  if (drawn) {
    const popIdx = opPlayer.hand.findIndex(c => c.uid === drawn.uid);
    if (popIdx !== -1) opPlayer.hand.splice(popIdx, 1);
    opPlayer.pool = drawn;
    game.huPendingCard = drawn;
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
    // 复制一张副本，uid临时
    const copyCard: GameCard = { ...srcCard, uid: 90000 + Math.floor(Math.random() * 10000) };
    opPlayer.pool = copyCard;
    return { done: false, msg: "癞子复制完成，复制牌进入摸牌区" };
  }

  return { done: false, msg: `癞子操作[${mode}]执行完成` };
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
  const huRes = checkPlayerHu(game, operatorIdx, p.pool.func === 'lai');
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
  // 检查改色牌是否存在并移除
  const changeIdx = player.hand.findIndex(c => c.func === 'changeColor');
  if (changeIdx === -1) return { done: false, msg: '手牌中没有改色牌' };
  player.hand.splice(changeIdx, 1);

  // 胡牌后限制
  if (game.afterFirstHu && targetType !== 'groupFirstFour') {
    return { done: false, msg: '胡牌后只能修改牌组花色，不能改变手牌或直接摸牌' };
  }

  let drawn: GameCard | null = null;
  if (targetType === 'directDraw') {
    drawn = drawOne(game);
    if (!drawn) return { done: true, msg: '牌库已空' };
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
    if (targetUid === undefined) return { done: false, msg: '需要指定手牌uid' };
    const targetIdx = player.hand.findIndex(c => c.uid === targetUid);
    if (targetIdx === -1) return { done: false, msg: '手牌中找不到该牌' };
    const targetCard = player.hand[targetIdx];
    if (targetCard.suit === undefined) return { done: false, msg: '该牌没有花色，无法改变' };
    const suits: Suit[] = [0, 1, 2, 3];
    const otherSuits = suits.filter(s => s !== targetCard.suit);
    const newSuit = otherSuits[Math.floor(Math.random() * otherSuits.length)];
    targetCard.suit = newSuit;
    // 摸牌
    drawn = drawOne(game);
    if (!drawn) return { done: true, msg: '牌库已空' };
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
    if (targetUid === undefined || cardIndex === undefined) return { done: false, msg: '需要指定组id和牌索引' };
    const group = player.groups.find(g => g.groupId === targetUid);
    if (!group) return { done: false, msg: '找不到该组' };
    if (cardIndex < 0 || cardIndex >= Math.min(4, group.cards.length)) {
      return { done: false, msg: '牌索引无效，只能修改前4张' };
    }
    const targetCard = group.cards[cardIndex];
    if (targetCard.suit === undefined) return { done: false, msg: '该牌没有花色，无法改变' };
    const suits: Suit[] = [0, 1, 2, 3];
    const otherSuits = suits.filter(s => s !== targetCard.suit);
    const newSuit = otherSuits[Math.floor(Math.random() * otherSuits.length)];
    targetCard.suit = newSuit;
    // 摸牌（胡牌后也允许摸牌）
    drawn = drawOne(game);
    if (!drawn) return { done: true, msg: '牌库已空' };
    const idx = player.hand.findIndex(c => c.uid === drawn!.uid);
    if (idx !== -1) {
      const moved = player.hand.splice(idx, 1)[0];
      player.pool = moved;
      game.huPendingCard = moved;
      game.isZiMo = true;
    }
    return { done: false, msg: `改色牌打出，将组${group.groupId}第${cardIndex+1}张牌改为花色${newSuit}，摸到 ${formatCard(drawn)}` };
  }

  return { done: false, msg: '未知的目标类型' };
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
 * 处理胡牌玩家的自动回合（摸一张牌并进行判定）
 */
// shuanglong.ts - 新增或修改函数签名
export function runHuPlayerTurn(
  game: ShuangLongGame,
  playerIdx: number,
  existingCard?: GameCard
): HuPlayerTurnResult {
  const player = game.players[playerIdx];
  if (!player.isHu) {
    return { type: 'autoDiscard', card: null as any, msg: '玩家未胡牌，不能自动摸打' };
  }

  let drawn: GameCard;
  if (existingCard) {
    drawn = existingCard;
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
  player.pool = drawn;

  // 检查功能牌
  if (drawn.func === 'chance') {
  // 执行机会牌：从牌堆取候选
  const candidates = execChanceCard(game, playerIdx);
  if (candidates.length === 0) {
    // 牌堆空，但 execChanceCard 已从牌堆移除，若为空可能 gameOver
    // 但 candidates 为空说明牌堆已空，直接结束
    return { type: 'gameOver' };
  }
  // 对每个候选牌评估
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
    msg: `摸到机会牌，请选择一张候选牌`
  };
} else if (drawn.func === 'changeColor') {
  // 改色牌：需要玩家选择改色或放弃
  return {
    type: 'changeColor',
    card: drawn,
    msg: `摸到改色牌，可选择改变一个牌组前4张牌的花色，或放弃（直接摸牌）`
  };
}

  // 普通牌：检查胡和补杠
  const huRes = checkPlayerHu(game, playerIdx, false);
  const canHu = huRes.canHu;
  const canGang = canAddGangWithCard(player, drawn);

  if (canHu && !canGang) {
    player.pool = null;
    return { type: 'autoHu', huResult: huRes, msg: `自动胡！倍率 ×${huRes.maxMulti}` };
  } else if (canHu && canGang) {
    return { type: 'needChoice', pendingCard: drawn, canHu: true, canGang: true, msg: `摸到 ${formatCard(drawn)}，可胡或补杠，请选择` };
  } else if (!canHu && canGang) {
    return { type: 'needGangChoice', pendingCard: drawn, msg: `摸到 ${formatCard(drawn)}，可补杠或打出，请选择` };
  } else {
    player.pool = null;
    return { type: 'autoDiscard', card: drawn, msg: `打出 ${formatCard(drawn)}（无法胡或补杠）` };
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

  // 检查胡（用当前手牌+sourceCard）
  game.huPendingCard = sourceCard;
  const huRes = checkPlayerHu(game, huPlayerIdx, sourceCard.func === 'lai');
  game.huPendingCard = null;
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
  const huRes = detectHu(false, game, tempPlayer, game.fanConfig);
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

  // 处理功能牌（机会牌或改色牌），使用循环
  while (drawn && (drawn.func === 'chance' || drawn.func === 'changeColor')) {
    if (drawn.func === 'chance') {
      // 自动执行机会牌：取候选，选第一张
      const candidates = execChanceCard(game, playerIdx);
      if (candidates.length === 0) {
        return { done: true, msg: '牌库已空' };
      }
      const selected = candidates[0];
      game.pool.push(...candidates.slice(1)); // 未选中的放回牌堆
      // 将选中的牌作为新摸牌
      player.pool = selected;
      game.huPendingCard = selected;
      // 移除手牌中的 selected
      const idxSel = player.hand.findIndex(c => c.uid === selected.uid);
      if (idxSel !== -1) player.hand.splice(idxSel, 1);
      drawn = selected;
      continue;
    }

    if (drawn.func === 'changeColor') {
      // 改色牌：自动放弃（不改变花色），直接摸一张新牌继续
      player.pool = null;
      const newDrawn = drawOne(game);
      if (!newDrawn) return { done: true, msg: '牌库已空' };
      const idx = player.hand.findIndex(c => c.uid === newDrawn.uid);
      if (idx !== -1) player.hand.splice(idx, 1);
      player.pool = newDrawn;
      game.huPendingCard = newDrawn;
      drawn = newDrawn;
      continue;
    }
  }

  // 若经过循环后 drawn 为 null（不应发生，但安全起见）
  if (!drawn) {
    return { done: true, msg: '牌库已空' };
  }

  // 普通牌：AI不胡、不补杠，直接打出
  const outCard = player.pool;
  player.pool = null;
  game.huPendingCard = outCard;
  game.isZiMo = false;
  game.lastDiscardedCard = outCard;

  const candidateIdxList = buildCandidateOrder(playerIdx);
  const candidateUids: number[] = [];
  for (const idx of candidateIdxList) {
    const tar = game.players[idx];
    if (!tar.isHu) candidateUids.push(tar.uid);
  }

  if (candidateUids.length > 0) {
    setGameWaitingSelect(game, candidateUids);
    return {
      done: false,
      msg: `AI打出 ${formatCard(outCard!)}，等待玩家响应...`,
      skipNextTurn: true
    };
  } else {
    setGameWaitingSelect(game, null);
    game.huPendingCard = null;
    game.currentPlayerIndex = (playerIdx + 1) % PLAYER_COUNT;
    return { done: false, msg: `AI打出 ${formatCard(outCard!)}，无人响应，切换下家`, skipNextTurn: false };
  }
}