/**
 * core.ts —— 双龙牌备用核心 API 层
 * 提供一套基于 CoreOpResult 判别联合的操作接口（coreDraw/coreDiscard/coreChi 等），
 * 与 shuanglong.ts 中的 playerDo* 系列功能重叠；当前 index.ts 未引用此文件，作为备用实现保留。
 */
import type {
  ShuangLongGame, ShuangLongPlayer,
  PlayCardContext,
  ChiOperateParam, PengOperateParam, GangOperateParam, AddGangParam,
  LaiOperateMode, ChangeColorTargetType
} from "./shuanglong";
import {
  buildCandidateOrder, drawOne,
  execChanceCard, finishChanceSelect,
  applyFlowerLevel, triggerFirstHu, autoLoopAfterFirstHu,
  wrapForFanDetect, checkAddGangLimit,
  canChiPengGang,
  applyLaiGangFlowerBonus,
  PLAYER_COUNT
} from "./shuanglong";
import type { HuDetectResult, IPlayer, Group } from "./fanlist";
import { detectHu, isKeziCards, isShunziCards, isTonghuaCards } from "./fanlist";

// ===================== 对外返回的操作结果类型 =====================

/**
 * 操作执行结果
 */
export type CoreOpResult =
  | CoreOp_Discard
  | CoreOp_ChiPengGang
  | CoreOp_AddGang
  | CoreOp_LaiOp
  | CoreOp_ChangeColorOp
  | CoreOp_ChanceStart
  | CoreOp_ChanceEnd
  | CoreOp_Hu
  | CoreOp_Skip
  | CoreOp_GameOver;

/**
 * 打出普通牌完成，轮到其他玩家响应
 */
export interface CoreOp_Discard {
  type: "discard";
  sourcePlayerIdx: number;
  discardCardUid: number;
  context: PlayCardContext;
}

/**
 * 吃/碰/明杠 执行完成，切换到操作者回合，操作者需要出牌
 */
export interface CoreOp_ChiPengGang {
  type: "chi" | "peng" | "gang";
  operatorIdx: number;
  sourcePlayerIdx: number;
  newGroup: Group;
}

/**
 * 补杠（addGang）执行完成，补杠后摸一张牌
 */
export interface CoreOp_AddGang {
  type: "addGang";
  operatorIdx: number;
  targetGroupId: number;
  newCardUid: number;
}

/**
 * 癞子操作结果
 */
export interface CoreOp_LaiOp {
  type: "laiOp";
  operatorIdx: number;
  mode: LaiOperateMode;
  /** copyCard模式下复制出来的牌uid；addGang补杠目标组id；discardDraw无 */
  payload?: { copyCardUid?: number; targetGroupId?: number };
}

/**
 * 改色牌操作
 */
export interface CoreOp_ChangeColorOp {
  type: "changeColorOp";
  operatorIdx: number;
  targetType: ChangeColorTargetType;
}

/**
 * 机会牌开始，返回候选牌列表，等待玩家选择
 */
export interface CoreOp_ChanceStart {
  type: "chanceStart";
  operatorIdx: number;
  candidateCards: number[];
}

/**
 * 机会牌选择结束
 */
export interface CoreOp_ChanceEnd {
  type: "chanceEnd";
  operatorIdx: number;
  selectedUid: number;
}

/**
 * 胡牌结果
 */
export interface CoreOp_Hu {
  type: "hu";
  huPlayerIdx: number;
  huResult: HuDetectResult;
  isZiMo: boolean;
}

/**
 * 跳过操作，轮到下家
 */
export interface CoreOp_Skip {
  type: "skip";
  nextPlayerIdx: number;
}

/**
 * 对局结束
 */
export interface CoreOp_GameOver {
  type: "gameOver";
}

// ===================== 内部工具 =====================

/**
 * 在玩家手牌通过uid找到牌，同时移除；找不到返回null
 */
function extractCardByUid(player: ShuangLongPlayer, uid: number) {
  const idx = player.hand.findIndex(c => c.uid === uid);
  if (idx === -1) return null;
  return player.hand.splice(idx, 1)[0];
}

/**
 * 从手牌批量提取多张uid的牌，全部找到才返回数组，否则null（不修改原数组）
 */
function extractMultiCards(player: ShuangLongPlayer, uids: number[]) {
  const copy = [...player.hand];
  const out: typeof copy = [];
  for (const uid of uids) {
    const i = copy.findIndex(c => c.uid === uid);
    if (i === -1) return null;
    out.push(copy.splice(i, 1)[0]);
  }
  player.hand = copy;
  return out;
}

// ===================== 核心对外API =====================

/**
 * 玩家摸牌：当前玩家执行摸牌，返回摸牌后状态；牌池空返回GameOver
 */
export function coreDraw(game: ShuangLongGame): CoreOpResult {
  const drawn = drawOne(game);
  if (!drawn) {
    return { type: "gameOver" };
  }
  const pIdx = game.currentPlayerIndex;
  const player = game.players[pIdx];
  // 普通回合摸牌放入摸牌区pool
  player.pool = drawn;

  // 来源：普通回合摸牌，触发huPending
  game.huPendingCard = drawn;

  const huRes = checkPlayerHuInner(game, pIdx, drawn.func === "lai");
  if (huRes.canHu) {
    game.isZiMo = true;
    // 胡成功，清空标记
    game.huPendingCard = null;
    player.pool = null;
    return {
      type: "hu",
      huPlayerIdx: pIdx,
      huResult: huRes,
      isZiMo: true
    };
  }
  // 不能胡，huPending保留，交给上层回合流程处理出牌
  return { type: "skip", nextPlayerIdx: pIdx };
}

/**
 * 打出一张普通手牌（非功能牌）
 */
export function coreDiscard(game: ShuangLongGame, playerIdx: number, cardUid: number): CoreOpResult {
  const player = game.players[playerIdx];
  const card = extractCardByUid(player, cardUid);
  if (!card) throw new Error("手牌找不到该牌");
  if (card.func !== null) throw new Error("功能牌不能直接用discard打出，请调用对应功能牌接口");

  const candidatePlayerIdxList = buildCandidateOrder(playerIdx);
  const ctx: PlayCardContext = {
    sourcePlayerIdx: playerIdx,
    card,
    candidatePlayerIdxList
  };
  // huPending由上层调度根据card是否普通牌来设置，core不处理
  return {
    type: "discard",
    sourcePlayerIdx: playerIdx,
    discardCardUid: card.uid,
    context: ctx
  };
}

/**
 * 吃牌
 */
export function coreChi(
  game: ShuangLongGame,
  operatorIdx: number,
  param: ChiOperateParam,
  sourcePlayerIdx: number
): CoreOpResult {
  const opPlayer = game.players[operatorIdx];
  // 已有2组禁止吃
  if (operatorIdx !== (sourcePlayerIdx + 3) % PLAYER_COUNT) {
    throw new Error('只能吃上家的牌');
  }
  if(!canChiPengGang(opPlayer.groups.length)) {
    throw new Error("已有2个牌组，禁止吃");
  }
  const sourceCard = findCardInDiscardContext(game, param.sourceCardUid);
  if (!sourceCard) throw new Error("源打出牌不存在");

  const handCards = extractMultiCards(opPlayer, param.handCardUids);
  if (!handCards) throw new Error("手牌缺少吃牌需要的牌");

  const newGroup: Group = {
    groupId: generateGroupId(opPlayer),
    type: "shunzi",
    cards: [...handCards, sourceCard],
    isAnGang: false,
    isSelfMake: false
  };
  opPlayer.groups.push(newGroup);

  // 吃之后：跳到操作者回合，**回合不摸牌**；不设置huPending
  game.huPendingCard = null;
  game.lastDiscardedCard = null
  return {
    type: "chi",
    operatorIdx,
    sourcePlayerIdx: -1,
    newGroup
  };
}

/**
 * 碰牌
 */
export function corePeng(game: ShuangLongGame, operatorIdx: number, param: PengOperateParam): CoreOpResult {
  const opPlayer = game.players[operatorIdx];
  if(!canChiPengGang(opPlayer.groups.length)) {
    throw new Error("已有2个牌组，禁止碰");
  }
  const sourceCard = findCardInDiscardContext(game, param.sourceCardUid);
  if (!sourceCard) throw new Error("源打出牌不存在");

  const handCards = extractMultiCards(opPlayer, param.handCardUids);
  if (!handCards) throw new Error("手牌缺少碰牌需要的牌");

  const newGroup: Group = {
    groupId: generateGroupId(opPlayer),
    type: "kezi",
    cards: [...handCards, sourceCard],
    isAnGang: false,
    isSelfMake: false
  };
  opPlayer.groups.push(newGroup);

  game.huPendingCard = null;
  game.lastDiscardedCard = null
  return {
    type: "peng",
    operatorIdx,
    sourcePlayerIdx: -1,
    newGroup
  };
}

/**
 * 明杠 / 暗杠
 */
export function coreGang(game: ShuangLongGame, operatorIdx: number, param: GangOperateParam): CoreOpResult {
  const opPlayer = game.players[operatorIdx];
  if(!canChiPengGang(opPlayer.groups.length)) {
    throw new Error("已有2个牌组，禁止杠");
  }
  // 胡牌之后禁止暗杠
  if(param.isAnGang && game.afterFirstHu) {
    throw new Error("已经有人胡牌，不允许暗杠");
  }
  if (!param.isAnGang && param.groupType === 'tonghua') {
    throw new Error('同花不能明杠');
  }
  let sourceCard: ReturnType<typeof findCardInDiscardContext> = null;
  if (param.sourceCardUid !== undefined) {
    sourceCard = findCardInDiscardContext(game, param.sourceCardUid);
    if (!sourceCard) throw new Error("明杠源牌不存在");
  }

  const handCards = extractMultiCards(opPlayer, param.handCardUids);
  if (!handCards) throw new Error("杠牌手牌不足");

  const cards = param.isAnGang ? [...handCards] : [...handCards, sourceCard!];
  const newGroup: Group = {
    groupId: generateGroupId(opPlayer),
    type: param.groupType,
    cards,
    isAnGang: param.isAnGang,
    isSelfMake: param.isAnGang
  };
  opPlayer.groups.push(newGroup);

  game.huPendingCard = null;
  game.lastDiscardedCard = null
  return {
    type: "gang",
    operatorIdx,
    sourcePlayerIdx: -1,
    newGroup
  };
}

/**
 * 补杠
 */
export function coreAddGang(game: ShuangLongGame, operatorIdx: number, param: AddGangParam): CoreOpResult {
  const opPlayer = game.players[operatorIdx];
  const group = opPlayer.groups.find(g => g.groupId === param.targetGroupId);
  if (!group) throw new Error("找不到目标牌组");
  if (!checkAddGangLimit(group)) throw new Error("牌组长度到达上限，不能补杠");

  const card = extractCardByUid(opPlayer, param.handCardUid);
  if (!card) throw new Error("补杠手牌不存在");

  // 备份原牌组（用于回滚）
  const oldCards = [...group.cards];

  // 尝试添加牌
  group.cards.push(card);

  // 检查补杠后的牌组是否合法（至少满足一种类型）
  const isLegal = isKeziCards(group.cards) ||
                  isShunziCards(group.cards) ||
                  isTonghuaCards(group.cards);
  if (!isLegal) {
    // 回滚：还原牌组，并将牌放回手牌
    group.cards = oldCards;
    opPlayer.hand.push(card); // 将刚移除的牌放回手牌（注意 extractCardByUid 已从手牌移除，故需归还）
    throw new Error("补杠后牌组不合法，操作取消");
  }

  // 更新牌组类型为实际牌面类型
  let newType: 'kezi' | 'shunzi' | 'tonghua' = 'kezi';
  if (isKeziCards(group.cards)) newType = 'kezi';
  else if (isShunziCards(group.cards)) newType = 'shunzi';
  else if (isTonghuaCards(group.cards)) newType = 'tonghua';
  group.type = newType;

  // 应用叠花（包括癞子奖励）
  applyFlowerLevel(opPlayer.flowerLevel, card);
  if (card.func === 'lai') {
    applyLaiGangFlowerBonus(opPlayer.flowerLevel);
  }

  // 补杠本身不摸牌，上层调用方执行 drawOne 放入玩家 pool 并设置 huPendingCard
  game.huPendingCard = null;

  return {
    type: "addGang",
    operatorIdx,
    targetGroupId: group.groupId,
    newCardUid: -1
  };
}

/**
 * 癞子牌执行
 */
export function coreLaiOperate(game: ShuangLongGame, operatorIdx: number, mode: LaiOperateMode): CoreOpResult {
  const opPlayer = game.players[operatorIdx];
  const laiIdx = opPlayer.hand.findIndex(c => c.func === "lai");
  if (laiIdx === -1) throw new Error("手牌没有癞子");
  const laiCard = opPlayer.hand.splice(laiIdx,1)[0];

  game.huPendingCard = null;

  if(mode === "addGang"){
    return {
      type:"laiOp",
      operatorIdx,
      mode:"addGang",
      payload:{ targetGroupId:-1 }
    };
  }else if(mode === "copyCard"){
    // 复制产物上层放入pool，但**不设置huPendingCard**（规则：癞子复制手牌不做胡判定触发）
    return {
      type:"laiOp",
      operatorIdx,
      mode:"copyCard",
      payload:{ copyCardUid:-1 }
    };
  }else{
    // discardDraw：打出癞子，摸一张放入pool；该牌触发huPending
    const drawn = drawOne(game);
    if (!drawn) return { type: "gameOver" };
    opPlayer.pool = drawn;
    game.huPendingCard = drawn;
    return { type:"laiOp", operatorIdx, mode:"discardDraw" };
  }
}

/**
 * 机会牌触发：开始机会流程
 */
export function coreStartChance(game: ShuangLongGame, operatorIdx: number): CoreOpResult {
  const opPlayer = game.players[operatorIdx];
  // 消耗手牌中的机会牌
  const idx = opPlayer.hand.findIndex(c=>c.func==="chance");
  if(idx === -1) throw new Error("无机会牌");
  opPlayer.hand.splice(idx,1);

  const candidates = execChanceCard(game, operatorIdx);
  return {
    type:"chanceStart",
    operatorIdx,
    candidateCards: candidates.map(c=>c.uid)
  };
}

/**
 * 机会牌选择完成
 */
export function coreFinishChance(game: ShuangLongGame, operatorIdx: number, selectedUid: number, candidateUids: number[]): CoreOpResult {
  const fakeCandidates = candidateUids.map(u=>{
    const found = game.pool.find(x=>x.uid===u);
    if(!found) throw new Error("候选牌丢失");
    return found;
  });
  finishChanceSelect(game, operatorIdx, selectedUid, fakeCandidates);
  const selectedCard = fakeCandidates.find(c=>c.uid === selectedUid)!;
  const opPlayer = game.players[operatorIdx];
  opPlayer.pool = selectedCard;
  // 机会牌选出来的牌触发huPending
  game.huPendingCard = selectedCard;

  return {
    type:"chanceEnd",
    operatorIdx,
    selectedUid
  };
}

/**
 * 胡牌调用（吃碰杠后别人打出牌胡，非自摸）
 */
export function coreHu(game: ShuangLongGame, huPlayerIdx: number, triggerCardIsLai: boolean): CoreOpResult {
  const huRes = checkPlayerHuInner(game, huPlayerIdx, triggerCardIsLai);
  if (!huRes.canHu) throw new Error("不满足胡牌条件");

  const p = game.players[huPlayerIdx];
  p.isHu = true;
  p.pool = null;
  game.huPendingCard = null;
  game.afterFirstHu = true;

  triggerFirstHu(game);
  autoLoopAfterFirstHu(game);

  return {
    type:"hu",
    huPlayerIdx,
    huResult: huRes,
    isZiMo: false
  };
}

// ===================== 内部辅助函数 =====================

/**
 * 内部胡检测，包装IPlayer
 */
function checkPlayerHuInner(game: ShuangLongGame, playerIdx: number, triggerIsLai: boolean): HuDetectResult {
  const p = game.players[playerIdx];
  const wrap = wrapForFanDetect(p);
  const huCheckHand = [...wrap.hand];
  if(game.huPendingCard) {
    huCheckHand.push(game.huPendingCard);
  }
  wrap.hand = huCheckHand;
  return detectHu(triggerIsLai, game, wrap, game.fanConfig);
}

/**
 * 生成groupId，简单自增
 */
function generateGroupId(player: ShuangLongPlayer): number {
  return player.groups.length === 0 ? 1 : Math.max(...player.groups.map(g=>g.groupId)) + 1;
}

/**
 * 从打出牌上下文拿源牌（简易占位，上层实际要维护当前打出牌的缓存）
 */
function findCardInDiscardContext(game: ShuangLongGame, uid: number) {
  if (game.lastDiscardedCard && game.lastDiscardedCard.uid === uid) {
    return game.lastDiscardedCard;
  }
  return null;
}