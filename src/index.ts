// index.ts
import { Context, Schema, Session } from 'koishi'
import {
  createShuangLongGame,
  runPlayerTurn,
  playerDoDiscard,
  playerDoChi,
  playerDoPeng,
  playerDoMingGang,
  playerDoAnGang,
  playerDoAddGang,
  playerDoHu,
  playerDoStartChance,
  playerDoSelectChance,
  playerDoLai,
  getPlayerGameView,
  getAllFanListOutput,
  isGameOver,
  formatCard,
  ChiOperateParam,
  PengOperateParam,
  GangOperateParam,
  AddGangParam,
  LaiOperateMode,
  checkPlayerHu,
  PLAYER_COUNT,
  ShuangLongGame,
  executeChangeColor,
  GameCard,
  getPlayerFanDeduction,
  canChiPengGang,
  execChanceCard,
  drawOne,
  runHuPlayerTurn,
  doAddGangWithCard,
  handleHuPlayerResponse,
  Suit,
  runAIPlayerTurn,
} from './shuanglong'
import { Card, isKeziCards, isShunziCards, isTonghuaCards, type FanConfig, type HuDetectResult } from './fanlist'

// ===================== 配置 =====================
export interface Config {
  adminUsers: string[]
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
  }
}
// ===================== 房间与待处理状态 =====================
interface PendingChoice {
  playerUid: string
  op: 'hu' | 'peng' | 'chi' | 'mingGang' | 'anGang' | 'addGang' | 'pass'
  params?: any  // 具体参数，如手牌uid列表、源牌uid、组id等
}

interface Room {
  roomId: number
  guildId: string
  platform: string;
  owner: string
  mode: 'withColor' | 'noColor'
  players: string[]
  game: ShuangLongGame | null
  status: 'waiting' | 'playing'
  scores: number[]
  // 等待响应状态
  pendingChoices: Map<string, PendingChoice>  // uid -> 选择
  pendingSourcePlayerUid: string | null      // 出牌者
  pendingCardUid: number | null              // 打出牌的uid
  pendingCandidateUids: string[] | null      // 需要响应的玩家
  pendingHuConfirmUid: string | null         // 正在等待胡确认的玩家
  _chanceCandidates?: GameCard[]  // 用于暂存机会牌候选列表
  isResponse: boolean; // 是否为响应别人打出牌
  huPlayerPendingChoice: {
    playerUid: string;
    type: 'huGang' | 'changeColor' | 'chance';
    // huGang 相关
    pendingCard?: GameCard;
    canHu?: boolean;
    canGang?: boolean;
    isResponse?: boolean;
    sourceCard?: GameCard;
    gangGroupId?: number;
    // changeColor 相关
    changeCard?: GameCard;
    // chance 相关
    candidates?: Array<{
      card: GameCard;
      canHu: boolean;
      huResult?: HuDetectResult;
      canGang: boolean;
      gangGroupId?: number;
    }>;
  } | null;
  isSingleMode: boolean;  // 是否为单人模式
}

const rooms = new Map<number, Room>()
const guildToRoom = new Map<string, Room>()
const userToRoom = new Map<string, Room>()
let nextRoomId = 1000

// ===================== 工具函数 =====================

function getRoomBySession(session: Session): Room |null{
  const guildId = session.guildId;
  if (!guildId) return null;
  const room = guildToRoom.get(guildId);
  if (!room) return null;
  return room || null;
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

// index.ts
async function broadcastToGuild(guildId: string, platform: string, ctx: Context, content: string) {
  await ctx.broadcast([`${platform}:${guildId}`], content)
}

/** 单人模式下私聊房主，否则群聊广播 */
async function broadcastRoomMessage(room: Room, ctx: Context, content: string) {
  if (room.isSingleMode) {
    const bot = ctx.bots.values().next().value;
    if (bot) {
      await bot.sendPrivateMessage(room.owner, content);
    }
  } else {
    await broadcastRoomMessage(room, ctx, content);
  }
}

/** 判断是否所有候选玩家都已响应 */
function allCandidatesResponded(room: Room): boolean {
  if (!room.pendingCandidateUids) return false
  for (const uid of room.pendingCandidateUids) {
    if (!room.pendingChoices.has(uid)) return false
  }
  return true
}

function resolveWinner(room: Room): { winnerUid: string; op: string; params?: any } | null {
  const candidateUids = room.pendingCandidateUids;
  if (!candidateUids || candidateUids.length === 0) return null;

  const choices = candidateUids
    .map(uid => ({ uid, choice: room.pendingChoices.get(uid) }))
    .filter(item => item.choice && item.choice.op !== 'pass')

  if (choices.length === 0) return null

  const priorityOrder = ['mingGang', 'peng', 'chi', 'hu']
  for (const op of priorityOrder) {
    const matched = choices.filter(item => item.choice!.op === op)
    if (matched.length > 0) {
      // 按座位顺序排序（从出牌者下家开始）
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

/** 清理等待状态 */
function clearPendingState(room: Room) {
  room.pendingChoices.clear()
  room.pendingSourcePlayerUid = null
  room.pendingCardUid = null
  room.pendingCandidateUids = null
  room.pendingHuConfirmUid = null
}

/** 获取玩家在房间中的索引 */
function getPlayerIdx(room: Room, uid: string): number {
  return room.players.indexOf(uid)
}

/** 获取当前回合玩家索引 */
function getCurrentPlayerIdx(room: Room): number {
  if (!room.game) return -1
  return room.game.currentPlayerIndex
}

/** 获取当前回合玩家uid */
function getCurrentPlayerUid(room: Room): string | null {
  const idx = getCurrentPlayerIdx(room)
  if (idx === -1) return null
  return room.players[idx]
}

// ===================== 插件主入口 =====================
export const name = 'shuanglong'
export const using = ['database'] as const

export function apply(ctx: Context, config: Config) {
  // ---------- 群聊指令 ----------
  ctx.model.extend('player_stats', {
  qq: { type: 'string', length: 20 },
  nickname: { type: 'string', nullable: true, length: 50 },
  score: { type: 'integer', initial: 0 },
  }, {
  primary: 'qq',        // 将 qq 设为主键
  unique: ['qq'],       // qq 值唯一
  })
  
  ctx.command('双龙开房 [模式:boolean]', '创建本群房间，模式true=改色，false=无改色')
    .action(async ({ session }, mode = true) => {
      if (!session) return '无法获取会话信息';
      const guildId = session.guildId
      if (!guildId) return '请在群聊中使用此指令'
      const userId = session.userId
      if (!userId) return '无法获取用户信息';
      if (guildToRoom.has(guildId)) return '本群已有房间，请先解散或退出'
      if (isUserInRoom(userId)) return '您已在其他房间中，不能重复创建'

      const roomId = nextRoomId++
      const room: Room = {
        roomId,
        guildId,
        platform: session.platform,
        owner: userId,
        mode: mode ? 'withColor' : 'noColor',
        players: [userId],
        game: null,
        status: 'waiting',
        scores: [],
        pendingChoices: new Map(),
        pendingSourcePlayerUid: null,
        pendingCardUid: null,
        pendingCandidateUids: null,
        pendingHuConfirmUid: null,
        huPlayerPendingChoice: null,
        isResponse: false,
        isSingleMode: false
      }
      rooms.set(roomId, room)
      guildToRoom.set(guildId, room)
      userToRoom.set(userId, room)

      return `房间已创建，房间号 ${roomId}，模式 ${mode ? '改色' : '无改色'}，房主 ${userId}\n当前人数 1/4，等待其他玩家加入。`
    })

  ctx.command('双龙加入 <房间号:number>', '加入指定房间')
    .action(async ({ session }, roomId) => {
      if (!session) return '无法获取会话信息';
      const room = rooms.get(roomId)
      if (!room) return '房间不存在'
      if (room.status === 'playing') return '对局进行中，无法加入'
      if (room.players.length >= 4) return '房间已满'
      const userId = session.userId
      if (!userId) return '无法获取用户信息';
      if (isUserInRoom(userId)) return '您已在其他房间中，不能重复加入'
      room.players.push(userId)
      userToRoom.set(userId, room)
      const msg = `玩家 ${userId} 加入房间 ${roomId}，当前人数 ${room.players.length}/4`
      if (room.players.length === 4) {
        await broadcastRoomMessage(room,  ctx, msg + '，房间已满，可以开始对局！')
      } else {
        await broadcastRoomMessage(room,  ctx, msg)
      }
      return 
    })

  ctx.command('双龙房间', '查看本群房间信息')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息';
      const room = getRoomBySession(session)
      if (!room) return '本群没有房间'
      return `房间号 ${room.roomId}，房主 ${room.owner}，模式 ${room.mode === 'withColor' ? '改色' : '无改色'}，状态 ${room.status === 'waiting' ? '等待中' : '对局中'}，人数 ${room.players.length}/4\n玩家列表：${room.players.join(' ')}`
    })

  ctx.command('双龙解散 <房间号:number>', '解散房间（仅房主）')
    .action(async ({ session }, roomId) => {
      if (!session) return '无法获取会话信息';
      const room = rooms.get(roomId)
      if (!room) return '房间不存在'
      const userId = session.userId
      if (!userId) return '无法获取用户信息';
      if (!isOwner(userId, room)) return '只有房主可以解散'
      if (room.status === 'playing') return '对局进行中，不能解散'
      for (const uid of room.players) userToRoom.delete(uid)
      guildToRoom.delete(room.guildId)
      rooms.delete(roomId)
      await broadcastRoomMessage(room,  ctx, `房间 ${roomId} 已解散`)
      return 
    })

  ctx.command('双龙退出 <房间号:number>', '退出房间')
    .action(async ({ session }, roomId) => {
      if (!session) return '无法获取会话信息';
      const room = rooms.get(roomId)
      if (!room) return '房间不存在'
      const userId = session.userId
      if (!userId) return '无法获取用户信息';
      if (!isUserInThisRoom(userId, room)) return '您不在此房间中'
      if (room.status === 'playing') return '对局进行中，不能退出'
      if (room.players.length === 1) {
        guildToRoom.delete(room.guildId)
        rooms.delete(roomId)
        userToRoom.delete(userId)
        await broadcastRoomMessage(room,  ctx, `房间 ${roomId} 已解散（最后一人退出）`)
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
      return 
    })

  ctx.command('双龙开始 [模式:string]', '开始本群对局（需房间满4人；若为"单人"则只需1人）')
  .action(async ({ session }, mode) => {
    if (!session) return '无法获取会话信息';
    const room = getRoomBySession(session);
    if (!room) return '本群没有房间';
    if (room.status === 'playing') return '对局已在进行中';

    const isSingleMode = (mode === '单人' || mode === 'single');
    const requiredPlayers = isSingleMode ? 1 : 4;
    if (room.players.length !== requiredPlayers) {
      return `房间人数不足，当前 ${room.players.length}/${requiredPlayers}`;
    }
    const userId = session.userId;
    if (!userId) return '无法获取用户信息';
    if (!isUserInThisRoom(userId, room)) return '您不是此房间的成员';
    if (isSingleMode && !isOwner(userId, room)) return '单人模式只能由房主开始';

    // ... 创建游戏逻辑
    const modeConfig = room.mode === 'withColor' ? config.withColor : config.withoutColor;
    const fanConfig: FanConfig = { minHuMulti: modeConfig.minHuMulti, enableChangeColor: room.mode === 'withColor' };
    const game = createShuangLongGame(fanConfig);
    room.game = game;
    room.status = 'playing';
    room.scores = [0, 0, 0, 0];
    room.isSingleMode = isSingleMode;
    clearPendingState(room);

    const order = room.players.map((uid, idx) => `玩家${idx}(${uid})`);
    await broadcastRoomMessage(room, ctx, 
      `对局开始！${isSingleMode ? '（单人模式）' : ''}\n出牌顺序：${order.join(' -> ')}`
    );
    await executeCurrentTurn(room, ctx);
    return;
  });

  ctx.command('双龙重置', '强制清空所有房间数据（仅管理员）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息';
      if (!session.userId) return '无法获取用户信息';
      if (!isAdmin(session.userId, config)) return '权限不足'
      for (const room of rooms.values()) {
        for (const uid of room.players) userToRoom.delete(uid)
        guildToRoom.delete(room.guildId)
      }
      rooms.clear()
      return '所有数据已清空'
    })

  ctx.command('双龙番型', '查看所有番型信息')
    .action(() => getAllFanListOutput())

  ctx.command('双龙帮助', '查看帮助信息')
  .action(() => {
    return `双龙牌指令（带示例）

【群聊指令】
  双龙开房 [模式]      - 创建房间，模式 true=改色，false=无改色。例：双龙开房 true
  双龙加入 <房间号>    - 加入指定房间。例：双龙加入 1001
  双龙房间            - 查看本群房间信息
  双龙解散 <房间号>    - 解散房间（仅房主）。例：双龙解散 1001
  双龙退出 <房间号>    - 退出房间。例：双龙退出 1001
  双龙开始 [模式]      - 开始对局。不加参数默认4人；若为"单人"则仅需房主1人（AI代玩其余三家）。例：双龙开始 单人
  双龙重置            - 管理员清空所有数据
  双龙番型            - 查看所有番型列表
  双龙帮助            - 本帮助

【私聊指令 - 游戏操作】（请在私聊中使用）
  双龙手牌            - 查看自己的手牌、摸牌区、已成型牌组
  双龙出牌 [牌uid]    - 打出摸牌区（无参数）或指定手牌uid。例：双龙出牌 123
  双龙吃 <手牌uids> <源uid> - 吃牌（响应时使用），uids用逗号分隔。例：双龙吃 101,102 103
  双龙碰 <手牌uids> <源uid> - 碰牌（响应时使用）。例：双龙碰 201,202 203
  双龙明杠 <手牌uids> [源uid] - 明杠（响应时使用），3张手牌。例：双龙明杠 301,302,303 304
  双龙暗杠 <手牌uids> - 暗杠（自己回合内），4张手牌。例：双龙暗杠 401,402,403,404
  双龙补杠 <组id> <手牌uid> - 补杠。例：双龙补杠 1 501
  双龙胡             - 胡牌（响应别人打出或确认自摸）。例：双龙胡
  双龙过             - 放弃当前操作（响应或放弃胡牌）。例：双龙过
  双龙机会 [选择uid]  - 启动机会牌（无参数）或选择候选牌。例：双龙机会 601
  双龙癞子 <模式> [参数] - 癞子操作：copyCard [目标uid] / addGang / discardDraw。例：双龙癞子 copyCard 701
  双龙改色 <目标类型> [参数] - 改色操作：handCard [牌uid] / groupFirstFour [组id] [牌索引] / directDraw。例：双龙改色 groupFirstFour 1 2
  双龙推荐            - 查看当前推演结果（推荐大番）
  双龙认输            - 认输（需达到单场负分阈值）。例：双龙认输
  双龙操作            - 查看当前可执行操作列表（包括响应、自摸、正常回合的可用操作）
  双龙记牌            - 查看剩余可见牌分布（牌堆+其他玩家手牌/摸牌区）
  双龙胡牌选择 <选项> - 胡牌后自动回合中选择操作（胡/补杠/打出/改色/机会选择）。例：双龙胡牌选择 胡

【通用指令】
  双龙昵称 <昵称>     - 设置排行榜显示的昵称。例：双龙昵称 张三
  双龙排行            - 查看所有玩家的累计分数排名

说明：
  · 所有游戏操作指令（除开房、加入等群聊指令外）均需在私聊中发送。
  · <参数> 为必填，[参数] 为可选。
  · 牌的uid可通过 双龙手牌 查看，显示为 [数字] 形式。
  · 所有需要指定牌uid的操作，请先使用 双龙手牌 获取对应牌的uid。
  · 别人打出的牌uid会在群聊中显示，请从提示中获取（例如 "打出[123]"）。
  · 手牌uids 若有多个，用英文逗号分隔，不含空格。
  · 单人模式：房内只有房主时，可使用“双龙开始 单人”开启，其余三家由AI代玩（AI不胡、不补杠、响应默认过）。此模式不计入排行榜分数。`
  });

  // ---------- 私聊指令 ----------
  ctx.command('双龙手牌', '查看自己的手牌、摸牌区、group（私聊）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      if (!room.game) return '对局尚未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      return getPlayerGameView(room.game, playerIdx)
    })

  ctx.command('双龙出牌 [牌uid:number]', '出牌（私聊），不指定uid则打出摸牌区')
    .action(async ({ session }, uid) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (game.currentPlayerIndex !== playerIdx) return '当前不是您的回合'
      if (game.waitingOperateUids !== null) return '当前正在等待操作响应，不能出牌'

      const playPool = (uid === undefined)
      const result = playerDoDiscard(game, playerIdx, playPool, uid)
      await handleGameResult(room, ctx, result)
      return '出牌操作已执行'
    })

  // 响应类操作：吃、碰、明杠、胡、过
  ctx.command('双龙吃 <手牌uids:string> <源牌uid:number>', '吃牌（私聊）')
    .action(async ({ session }, handUidsStr, sourceUid) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      // 检查是否在等待响应列表中
      if (!room.pendingCandidateUids || !room.pendingCandidateUids.includes(session.userId)) {
        return '当前不允许吃牌'
      }
      const handUids = handUidsStr.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
      if (handUids.length !== 2) return '需要恰好2张手牌uid'
      const param: ChiOperateParam = { sourceCardUid: sourceUid, handCardUids: handUids }
      // 记录选择
      room.pendingChoices.set(session.userId, { playerUid: session.userId, op: 'chi', params: param })
      await broadcastRoomMessage(room,  ctx, `玩家 ${session.userId} 选择吃牌`)
      // 检查是否全部响应
      if (allCandidatesResponded(room)) {
        await resolveAndExecute(room, ctx)
      } else {
        return '您的选择已记录，等待其他玩家'
      }
      return '吃牌选择已提交'
    })

  ctx.command('双龙碰 <手牌uids:string> <源牌uid:number>', '碰牌（私聊）')
    .action(async ({ session }, handUidsStr, sourceUid) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (!room.pendingCandidateUids || !room.pendingCandidateUids.includes(session.userId)) {
        return '当前不允许碰牌'
      }
      const handUids = handUidsStr.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
      if (handUids.length !== 2) return '需要恰好2张手牌uid'
      const param: PengOperateParam = { sourceCardUid: sourceUid, handCardUids: handUids }
      room.pendingChoices.set(session.userId, { playerUid: session.userId, op: 'peng', params: param })
      await broadcastRoomMessage(room,  ctx, `玩家 ${session.userId} 选择碰牌`)
      if (allCandidatesResponded(room)) {
        await resolveAndExecute(room, ctx)
      } else {
        return '您的选择已记录，等待其他玩家'
      }
      return '碰牌选择已提交'
    })

  ctx.command('双龙明杠 <手牌uids:string> [源牌uid:number]', '明杠（私聊）')
    .action(async ({ session }, handUidsStr, sourceUid) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (!room.pendingCandidateUids || !room.pendingCandidateUids.includes(session.userId)) {
        return '当前不允许明杠'
      }
      const handUids = handUidsStr.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
      if (handUids.length !== 3) return '明杠需要3张手牌uid'
      const param: GangOperateParam = {
        sourceCardUid: sourceUid,
        handCardUids: handUids,
        groupType: 'kezi', // 简化，实际应根据牌型判断
        isAnGang: false,
      }
      room.pendingChoices.set(session.userId, { playerUid: session.userId, op: 'mingGang', params: param })
      await broadcastRoomMessage(room, ctx, `玩家 ${session.userId} 选择明杠`)
      if (allCandidatesResponded(room)) {
        await resolveAndExecute(room, ctx)
      } else {
        return '您的选择已记录，等待其他玩家'
      }
      return '明杠选择已提交'
    })

  ctx.command('双龙胡', '胡牌（私聊）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      // 两种情况：1. 响应别人打出；2. 自摸确认
      if (room.pendingCandidateUids && room.pendingCandidateUids.includes(session.userId)) {
        // 响应打出
        if (!room.pendingCardUid) return '无待响应牌'
        // 检查是否可以胡
        const huRes = checkPlayerHu(game, playerIdx, false) // pendingCard可能是普通牌，非癞子
        if (!huRes.canHu) return '当前不满足胡牌条件'
        room.pendingChoices.set(session.userId, { playerUid: session.userId, op: 'hu' })
        await broadcastRoomMessage(room,  ctx, `玩家 ${session.userId} 选择胡牌`)
        if (allCandidatesResponded(room)) {
          await resolveAndExecute(room, ctx)
        } else {
          return '您的选择已记录，等待其他玩家'
        }
        return '胡牌选择已提交'
      } 
      else if (room.pendingHuConfirmUid === session.userId) {
  const huRes = checkPlayerHu(game, playerIdx, game.huPendingCard?.func === 'lai');
  if (!huRes.canHu) return '不满足胡牌条件';
  // 执行胡牌
  const p = game.players[playerIdx];
  p.isHu = true;
  p.pool = null;                    // 弃置 pending 牌
  game.huPendingCard = null;
  game.afterFirstHu = true;
  game.isZiMo = true;
  if (!game.firstHuOccurred) {
    game.firstHuOccurred = true;
  }
  clearPendingState(room);
  await handleHuResult(room, ctx, huRes, playerIdx, true);
  // 检查是否结束
  if (isGameOver(game)) {
    await endGame(room, ctx);
  } else {
    game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT;
    await executeCurrentTurn(room, ctx);
  }
  return '胡牌成功！';
}
      else {
        return '当前不允许胡牌'
      }
    })

  ctx.command('双龙过', '放弃当前操作（私聊）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'

      // 1. 响应打出时选择过
      if (room.pendingCandidateUids && room.pendingCandidateUids.includes(session.userId)) {
        room.pendingChoices.set(session.userId, { playerUid: session.userId, op: 'pass' })
        await broadcastRoomMessage(room,  ctx, `玩家 ${session.userId} 选择过`)
        if (allCandidatesResponded(room)) {
          await resolveAndExecute(room, ctx)
        } else {
          return '您的选择已记录，等待其他玩家'
        }
        return '已选择过'
      }

      // 2. 自摸确认时选择过（放弃胡牌）
      if (room.pendingHuConfirmUid === session.userId) {
        clearPendingState(room)
        // 将摸到的牌放入手牌（已经由runPlayerTurn放入pool，但未合并，需要处理）
        const player = game.players[playerIdx]
        if (player.pool) {
          player.hand.push(player.pool)
          player.pool = null
        }
        game.huPendingCard = null
        // 然后需要出牌，但玩家可能选择过，这时需要让玩家出牌，但流程复杂，我们直接进入出牌环节
        // 广播提示
        await broadcastRoomMessage(room, ctx, `玩家 ${session.userId} 放弃胡牌，请继续操作`)
        // 设置当前玩家回合，但需要等待出牌，这里我们让玩家使用“双龙出牌”
        return '已放弃胡牌，请使用“双龙出牌”打出一张牌'
      }

      return '当前无需操作'
    })

  // 其他私聊指令：暗杠、补杠、机会、癞子、改色、推荐、认输、操作
  ctx.command('双龙暗杠 <手牌uids:string>', '暗杠（私聊）')
    .action(async ({ session }, handUidsStr) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (game.currentPlayerIndex !== playerIdx) return '当前不是您的回合'
      if (game.waitingOperateUids !== null) return '当前正在等待操作响应'
      const handUids = handUidsStr.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
      if (handUids.length !== 4) return '暗杠需要4张手牌uid'
      const param: GangOperateParam = {
        handCardUids: handUids,
        groupType: 'kezi',
        isAnGang: true,
      }
      const result = playerDoAnGang(game, playerIdx, param)
      await handleGameResult(room, ctx, result)
      return '暗杠操作已执行'
    })

  ctx.command('双龙补杠 <组id:number> <手牌uid:number>', '补杠（私聊）')
    .action(async ({ session }, groupId, handUid) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (game.currentPlayerIndex !== playerIdx) return '当前不是您的回合'
      if (game.waitingOperateUids !== null) return '当前正在等待操作响应'
      const param: AddGangParam = { targetGroupId: groupId, handCardUid: handUid }
      const result = playerDoAddGang(game, playerIdx, param)
      await handleGameResult(room, ctx, result)
      return '补杠操作已执行'
    })

  ctx.command('双龙机会 [选择uid:number]', '启动机会牌或选择（私聊）')
    .action(async ({ session }, selectUid) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (game.currentPlayerIndex !== playerIdx) return '当前不是您的回合'
      if (game.waitingOperateUids !== null) return '当前正在等待操作响应'

      if (selectUid === undefined) {
        const ret = playerDoStartChance(game, playerIdx)
        if (!ret.ok) return ret.msg
        if (!ret.candidates || ret.candidates.length === 0) return '没有候选牌'
        const candidates = ret.candidates.map(c => `[${c.uid}]${formatCard(c)}`).join(' ')
        // 存储候选列表（暂存到room中）
        room._chanceCandidates = ret.candidates
        return `${ret.msg}\n候选牌：${candidates}\n请使用“双龙机会 <选择uid>”选择`
      } else {
        if (!room._chanceCandidates) return '请先使用“双龙机会”启动'
        const candidates = room._chanceCandidates
        const result = playerDoSelectChance(game, playerIdx, selectUid, candidates)
        delete room._chanceCandidates
        await handleGameResult(room, ctx, result)
        return '机会牌选择完成'
      }
    })

  ctx.command('双龙癞子 <模式:string> [参数:number]', '癞子操作（私聊）：copyCard [目标uid] | addGang [组id] | discardDraw')
    .action(async ({ session }, mode, param) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      if (game.currentPlayerIndex !== playerIdx) return '当前不是您的回合'
      if (game.waitingOperateUids !== null) return '当前正在等待操作响应'

      let laiMode: LaiOperateMode
      let copyTargetUid: number | undefined
      if (mode === 'copyCard') {
        laiMode = 'copyCard'
        copyTargetUid = param
      } else if (mode === 'addGang') {
        return '癞子补杠请使用“双龙补杠”指令'
      } else if (mode === 'discardDraw') {
        laiMode = 'discardDraw'
      } else {
        return '模式错误，可选：copyCard, addGang, discardDraw'
      }
      const result = playerDoLai(game, playerIdx, laiMode, copyTargetUid)
      await handleGameResult(room, ctx, result)
      return '癞子操作已执行'
    })

  ctx.command('双龙改色 <目标类型:string> [参数...]', '改色操作（私聊）：handCard [牌uid] | groupFirstFour [组id] [牌索引] | directDraw')
  .action(async ({ session }, targetType, ...args) => {
    if (!session) return '无法获取会话信息';
    if (session.guildId) return '请私聊使用此指令'
    if (!session.userId) return '无法获取用户信息';
    const room = userToRoom.get(session.userId)
    if (!room) return '您未加入任何房间'
    const game = room.game
    if (!game) return '对局未开始'
    const playerIdx = getPlayerIdx(room, session.userId)
    if (playerIdx === -1) return '您不在房间中'
    if (game.currentPlayerIndex !== playerIdx) return '当前不是您的回合'
    if (game.waitingOperateUids !== null) return '当前正在等待操作响应'

    // 解析参数
    let targetUid: number | undefined
    let cardIndex: number | undefined
    if (targetType === 'handCard') {
      if (args.length < 1) return '需要指定手牌uid'
      targetUid = parseInt(args[0], 10)
    } else if (targetType === 'groupFirstFour') {
      if (args.length < 2) return '需要指定组id和牌索引'
      targetUid = parseInt(args[0], 10)
      cardIndex = parseInt(args[1], 10)
    } else if (targetType === 'directDraw') {
      // 无额外参数
    } else {
      return '目标类型错误，可选 handCard, groupFirstFour, directDraw'
    }

    // 执行改色
    const result = executeChangeColor(game, playerIdx, targetType as any, targetUid, cardIndex)
    if (result.done) {
      await broadcastRoomMessage(room, ctx, result.msg)
      // 若牌库空，结束游戏
      if (isGameOver(game)) {
        await endGame(room, ctx)
      }
      return result.msg
    }
    // 广播结果
    await broadcastRoomMessage(room,  ctx, result.msg)
    // 改色后需摸牌，已在 executeChangeColor 中执行并放入手牌/pool，但需让玩家出牌
    // 提示玩家出牌
    return result.msg + '，请使用“双龙出牌”'
  })

  ctx.command('双龙推荐', '查看当前推演结果（私聊）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      return getPlayerFanDeduction(game, playerIdx);
    })

  ctx.command('双龙认输', '认输（需满足分数条件）')
    .action(async ({ session }) => {
      if (!session) return '无法获取会话信息';
      if (session.guildId) return '请私聊使用此指令'
      if (!session.userId) return '无法获取用户信息';
      const room = userToRoom.get(session.userId)
      if (!room) return '您未加入任何房间'
      const game = room.game
      if (!game) return '对局未开始'
      const playerIdx = getPlayerIdx(room, session.userId)
      if (playerIdx === -1) return '您不在房间中'
      const modeConfig = room.mode === 'withColor' ? config.withColor : config.withoutColor;
      if (room.scores[playerIdx] <= modeConfig.surrenderThreshold) {
        if (game.currentPlayerIndex === playerIdx) {
          game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length
          await broadcastRoomMessage(room,  ctx, `玩家 ${session.userId} 认输，跳过回合`)
          await executeCurrentTurn(room, ctx)
        } else {
          await broadcastRoomMessage(room,  ctx, `玩家 ${session.userId} 认输（但不在回合中）`)
        }
        return '您已认输'
      } else {
        return `当前累计得分 ${room.scores[playerIdx]}，未达到认输阈值 ${modeConfig.surrenderThreshold}`
      }
    })

  ctx.command('双龙操作', '查看当前可执行操作列表（私聊）')
  .action(async ({ session }) => {
    if (!session) return '无法获取会话信息';
    if (session.guildId) return '请私聊使用此指令';
    if (!session.userId) return '无法获取用户信息';
    const room = userToRoom.get(session.userId);
    if (!room) return '您未加入任何房间';
    const game = room.game;
    if (!game) return '对局未开始';
    const playerIdx = getPlayerIdx(room, session.userId);
    if (playerIdx === -1) return '您不在房间中';

    const player = game.players[playerIdx];
    const hand = player.hand;
    const groups = player.groups;
    const pendingCard = game.huPendingCard;
    const sourcePlayerIdx = room.pendingSourcePlayerUid ? room.players.indexOf(room.pendingSourcePlayerUid) : -1;

    const isResponding = room.pendingCandidateUids && room.pendingCandidateUids.includes(session.userId);
    const isHuConfirm = room.pendingHuConfirmUid === session.userId;


    // ---------- 响应别人打牌 ----------
    if (isResponding) {
      const ops: string[] = [];

      // 胡
      if (pendingCard) {
        const huRes = checkPlayerHu(game, playerIdx, pendingCard.func === 'lai');
        if (huRes.canHu) ops.push('胡（倍率×${huRes.maxMulti}）');
      }

      // 碰：需要两张相同点数普通牌
      if (pendingCard && canChiPengGang(groups.length)) {
        const sameRank = hand.filter(c => c.func === null && c.rank === pendingCard.rank);
        if (sameRank.length >= 2) ops.push('碰');
      }

      // 吃：上家 + 两张普通牌组成顺子
      if (pendingCard && sourcePlayerIdx !== -1 && playerIdx === (sourcePlayerIdx + 3) % PLAYER_COUNT && canChiPengGang(groups.length)) {
        const normalHand = hand.filter(c => c.func === null);
        let canEat = false;
        for (let i = 0; i < normalHand.length; i++) {
          for (let j = i + 1; j < normalHand.length; j++) {
            if (isShunziCards([normalHand[i], normalHand[j], pendingCard])) {
              canEat = true;
              break;
            }
          }
          if (canEat) break;
        }
        if (canEat) ops.push('吃');
      }

      // 明杠：三张普通牌与打出牌组成刻子或顺子，且非全同花
      if (pendingCard && canChiPengGang(groups.length)) {
        const normalHand = hand.filter(c => c.func === null);
        let canMing = false;
        for (let i = 0; i < normalHand.length; i++) {
          for (let j = i + 1; j < normalHand.length; j++) {
            for (let k = j + 1; k < normalHand.length; k++) {
              const cards = [normalHand[i], normalHand[j], normalHand[k], pendingCard];
              const isKezi = isKeziCards(cards);
              const isShunzi = isShunziCards(cards);
              const isTonghua = isTonghuaCards(cards);
              if ((isKezi || isShunzi) && !isTonghua) {
                canMing = true;
                break;
              }
            }
            if (canMing) break;
          }
          if (canMing) break;
        }
        if (canMing) ops.push('明杠');
      }

      ops.push('过');

      if (ops.length === 0) return '当前无可执行操作。';
      return `当前可执行操作：${ops.join('、')}\n请使用相应指令并带牌UID。`;
    }

    // ---------- 自摸确认 ----------
    if (isHuConfirm) {
      if (pendingCard){
      const huRes = checkPlayerHu(game, playerIdx, pendingCard.func === 'lai');
      return `当前可执行操作：胡（倍率×${huRes.maxMulti}）、过\n`;
      }
    }

    // ---------- 正常回合 ----------
    if (game.currentPlayerIndex === playerIdx && game.waitingOperateUids === null) {
      const ops: string[] = [];

      // 出牌
      ops.push('出牌（摸牌区或手牌）');

      // 暗杠：4张普通牌组成刻子/顺子/同花
      if (canChiPengGang(groups.length) && !game.afterFirstHu) {
        const normalHand = hand.filter(c => c.func === null);
        let canAn = false;
        for (let i = 0; i < normalHand.length; i++) {
          for (let j = i + 1; j < normalHand.length; j++) {
            for (let k = j + 1; k < normalHand.length; k++) {
              for (let l = k + 1; l < normalHand.length; l++) {
                const cards = [normalHand[i], normalHand[j], normalHand[k], normalHand[l]];
                if (isKeziCards(cards) || isShunziCards(cards) || isTonghuaCards(cards)) {
                  canAn = true;
                  break;
                }
              }
              if (canAn) break;
            }
            if (canAn) break;
          }
          if (canAn) break;
        }
        if (canAn) ops.push('暗杠');
      }

      // 补杠：允许功能牌
      // 补杠：只允许普通牌或癞子
if (groups.length > 0) {
  let canAdd = false;
  for (const g of groups) {
    if (g.cards.length >= 10) continue;
    for (const c of hand) {
      // ✅ 只允许普通牌或癞子
      if (c.func !== null && c.func !== 'lai') continue;
      const test = [...g.cards, c];
      if (isKeziCards(test) || isShunziCards(test) || isTonghuaCards(test)) {
        canAdd = true;
        break;
      }
    }
    if (canAdd) break;
  }
  if (canAdd) ops.push('补杠（需普通牌或癞子）');
}

      // 功能牌操作
      if (hand.some(c => c.func === 'chance')) ops.push('机会牌');
      if (hand.some(c => c.func === 'lai')) ops.push('癞子操作（复制/补杠/打出）');
      if (hand.some(c => c.func === 'changeColor')) ops.push('改色操作');

      if (ops.length === 0) return '当前无可执行操作。';
      return `当前可执行操作：${ops.join('、')}\n请使用相应指令进行操作。`;
    }

    return '当前无操作。';
  });

    ctx.command('双龙记牌', '查看当前记牌器（私聊）')
  .action(async ({ session }) => {
    if (!session) return '无法获取会话信息';
    if (session.guildId) return '请私聊使用此指令';
    if (!session.userId) return '无法获取用户信息';
    const room = userToRoom.get(session.userId);
    if (!room) return '您未加入任何房间';
    const game = room.game;
    if (!game) return '对局尚未开始或已结束';

    const myIdx = getPlayerIdx(room, session.userId);
    if (myIdx === -1) return '您不在房间中';

    // 初始化统计
    const normalCount: Record<number, Record<number, number>> = {};
    for (let r = 5; r <= 14; r++) {
      normalCount[r] = { 0: 0, 1: 0, 2: 0, 3: 0 };
    }
    const funcCount: Record<string, number> = { lai: 0, changeColor: 0, chance: 0 };

    // 统计牌堆
    for (const card of game.pool) {
      if (card.func === null) {
        const suit = card.suit!;
        const rank = card.rank;
        if (normalCount[rank] && normalCount[rank][suit] !== undefined) {
          normalCount[rank][suit] += 1;
        }
      } else {
        if (card.func === 'lai') funcCount.lai += 1;
        else if (card.func === 'changeColor') funcCount.changeColor += 1;
        else if (card.func === 'chance') funcCount.chance += 1;
      }
    }

    // 统计其他玩家的手牌和摸牌区
    for (let i = 0; i < room.players.length; i++) {
      if (i === myIdx) continue;
      const player = game.players[i];
      for (const card of player.hand) {
        if (card.func === null) {
          const suit = card.suit!;
          const rank = card.rank;
          if (normalCount[rank] && normalCount[rank][suit] !== undefined) {
            normalCount[rank][suit] += 1;
          }
        } else {
          if (card.func === 'lai') funcCount.lai += 1;
          else if (card.func === 'changeColor') funcCount.changeColor += 1;
          else if (card.func === 'chance') funcCount.chance += 1;
        }
      }
      if (player.pool) {
        const card = player.pool;
        if (card.func === null) {
          const suit = card.suit!;
          const rank = card.rank;
          if (normalCount[rank] && normalCount[rank][suit] !== undefined) {
            normalCount[rank][suit] += 1;
          }
        } else {
          if (card.func === 'lai') funcCount.lai += 1;
          else if (card.func === 'changeColor') funcCount.changeColor += 1;
          else if (card.func === 'chance') funcCount.chance += 1;
        }
      }
    }

    // 计算总剩余可见牌数
    let total = 0;
    for (let r = 5; r <= 14; r++) {
      for (const suit of [0,1,2,3]) {
        total += normalCount[r][suit];
      }
    }
    total += funcCount.lai + funcCount.changeColor + funcCount.chance;

    const rankToLabel: Record<number, string> = {
      5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
      10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A'
    };
    const suitToLabel: Record<number, string> = { 0: '黑桃', 1: '方块', 2: '红心', 3: '梅花' };

    let lines: string[] = [];
    lines.push('===== 记牌器 =====');
    lines.push(`当前剩余可见牌总数：${total} 张，牌堆 ${game.pool.length} 张`);

    // 普通牌表格
    lines.push('点数  黑桃 方块 红心 梅花');
    for (let r = 5; r <= 14; r++) {
      const label = rankToLabel[r].padStart(3);
      const s0 = normalCount[r][0].toString().padStart(3);
      const s1 = normalCount[r][1].toString().padStart(3);
      const s2 = normalCount[r][2].toString().padStart(3);
      const s3 = normalCount[r][3].toString().padStart(3);
      lines.push(`${label}  ${s0}  ${s1}  ${s2}  ${s3}`);
    }

    // 功能牌
    const funcParts: string[] = [];
    if (funcCount.lai > 0) funcParts.push(`癞子:${funcCount.lai}`);
    if (funcCount.changeColor > 0) funcParts.push(`改色:${funcCount.changeColor}`);
    if (funcCount.chance > 0) funcParts.push(`机会:${funcCount.chance}`);
    lines.push(`功能牌：${funcParts.length ? funcParts.join(' ') : '无'}`);

    return lines.join('\n');
  });

  // ---------- 昵称设置 ----------
ctx.command('双龙昵称 <昵称:string>', '设置自己的昵称（用于排行榜显示）')
  .action(async ({ session }, nickname) => {
    if (!session) return '无法获取会话信息';
    const userId = session.userId;
    if (!userId) return '无法获取用户信息';
    if (!nickname || nickname.trim() === '') return '昵称不能为空';

    try {
      // 查询是否已存在记录
      const existing = await ctx.database.get('player_stats', { qq: userId });
      if (existing.length > 0) {
        // 更新昵称
        await ctx.database.set('player_stats', { qq: userId }, { nickname: nickname.trim() });
        return `昵称已更新为：${nickname.trim()}`;
      } else {
        // 插入新记录，累计分数默认为0
        await ctx.database.create('player_stats', {
          qq: userId,
          nickname: nickname.trim(),
          score: 0,
        });
        return `昵称已设置为：${nickname.trim()}，累计分数：0`;
      }
    } catch (e) {
      ctx.logger('shuanglong').error('昵称设置失败', e);
      return '昵称设置失败，请稍后重试';
    }
  });

  // ---------- 排行榜 ----------
ctx.command('双龙排行', '查看所有玩家的累计分数排名')
  .action(async ({ session }) => {
    try {
      const records = await ctx.database.get('player_stats', {}, { sort: { score: 'desc' } });
      if (records.length === 0) return '暂无玩家数据，请先进行对局。';

      const lines: string[] = [];
      lines.push('===== 双龙牌排行榜 =====');

      records.forEach((record, index) => {
        const rank = index + 1;
        const displayName = record.nickname || record.qq;
        const scoreFormatted = formatScore(record.score);
        lines.push(`${rank}. ${displayName}  ${scoreFormatted}`);
      });

      return lines.join('\n');
    } catch (e) {
      ctx.logger('shuanglong').error('排行榜查询失败', e);
      return '排行榜查询失败，请稍后重试';
    }
  });

  ctx.command('双龙胡牌选择 <选项:string>', '胡牌后自动回合选择（私聊）')
  .action(async ({ session }, option) => {
    if (!session) return '无法获取会话信息';
    if (session.guildId) return '请私聊使用此指令';
    if (!session.userId) return '无法获取用户信息';
    const room = userToRoom.get(session.userId);
    if (!room) return '您未加入任何房间';
    const game = room.game;
    if (!game) return '对局未开始';

    const choice = room.huPlayerPendingChoice;
    if (!choice || choice.playerUid !== session.userId) {
      return '当前无需选择';
    }

    const playerIdx = getPlayerIdx(room, session.userId);
    if (playerIdx === -1) return '您不在房间中';
    const player = game.players[playerIdx];
    if (!player.isHu) {
      room.huPlayerPendingChoice = null;
      return '您已不是胡牌玩家，操作取消';
    }

    // ====================================================================
    // 情况一：胡 / 补杠 / 打出（原本的 needChoice / needGangChoice）
    // ====================================================================
    if (choice.type === 'huGang') {
      if (option === '胡') {
        if (!choice.canHu) return '当前不能胡';
        const huRes = checkPlayerHu(game, playerIdx, choice.pendingCard!.func === 'lai');
        if (!huRes.canHu) {
          room.huPlayerPendingChoice = null;
          return '不满足胡牌条件';
        }
        // 弃置摸牌
        player.pool = null;
        room.huPlayerPendingChoice = null;
        await handleHuResult(room, ctx, huRes, playerIdx, false);
        // 继续下一家
        if (isGameOver(game)) {
          await endGame(room, ctx);
        } else {
          game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT;
          await executeCurrentTurn(room, ctx);
        }
        return '胡牌成功！';
      } else if (option === '补杠') {
        if (!choice.canGang) return '当前不能补杠';
        const success = doAddGangWithCard(player, choice.pendingCard!, choice.gangGroupId || player.groups[0].groupId);
        if (!success) {
          room.huPlayerPendingChoice = null;
          return '补杠失败';
        }
        player.pool = null;
        room.huPlayerPendingChoice = null;
        await broadcastRoomMessage(room, ctx, `玩家 ${session.userId} 补杠成功`);
        // 补杠后摸一张新牌继续自动摸打
        await executeCurrentTurn(room, ctx);
        return '补杠成功，继续自动摸打';
      } else if (option === '打出') {
        if (choice.canHu) return '当前可以胡，不能选择打出';
        // 弃置摸牌
        player.pool = null;
        room.huPlayerPendingChoice = null;
        await broadcastRoomMessage(room, ctx, `玩家 ${session.userId} 弃置摸牌`);
        if (isGameOver(game)) {
          await endGame(room, ctx);
        } else {
          game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT;
          await executeCurrentTurn(room, ctx);
        }
        return '已弃置摸牌';
      } else {
        return '选项错误，可选：胡、补杠、打出';
      }
    }

    // ====================================================================
    // 情况二：改色牌（changeColor）
    // ====================================================================
    if (choice.type === 'changeColor') {
  const card = choice.changeCard!;
  if (option === '放弃改色') {
    // 放弃改色：弃置改色牌，直接结束回合
    player.pool = null;                       // 清空摸牌区
    room.huPlayerPendingChoice = null;
    await broadcastRoomMessage(room,  ctx, `玩家 ${session.userId} 放弃改色，回合结束`);
    if (isGameOver(game)) {
      await endGame(room, ctx);
    } else {
      game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT;
      await executeCurrentTurn(room, ctx);
    }
    return '已放弃改色，回合结束';
  } else if (option.startsWith('改色 ')) {
    // 改色逻辑保持不变（改色后摸新牌继续判定）
    const parts = option.split(' ');
    if (parts.length < 3) return '格式错误，请使用：改色 <组id> <牌索引>';
    const groupId = parseInt(parts[1], 10);
    const cardIndex = parseInt(parts[2], 10);
    if (isNaN(groupId) || isNaN(cardIndex)) return '组id和牌索引必须为数字';
    const group = player.groups.find(g => g.groupId === groupId);
    if (!group) return '找不到指定牌组';
    if (cardIndex < 0 || cardIndex >= Math.min(4, group.cards.length)) {
      return '牌索引无效，只能修改前4张';
    }
    const targetCard = group.cards[cardIndex];
    if (targetCard.suit === undefined) return '该牌没有花色，无法改变';
    const suits: Suit[] = [0, 1, 2, 3];
    const otherSuits = suits.filter(s => s !== targetCard.suit);
    const newSuit = otherSuits[Math.floor(Math.random() * otherSuits.length)];
    targetCard.suit = newSuit;

    // 改色成功，清空 pending，然后摸新牌继续
    player.pool = null;                       // 清空改色牌
    room.huPlayerPendingChoice = null;
    await broadcastRoomMessage(room,  ctx, `玩家 ${session.userId} 改色成功，将组${groupId}第${cardIndex+1}张改为花色${newSuit}`);

    const newDrawn = drawOne(game);
    if (!newDrawn) {
      if (isGameOver(game)) await endGame(room, ctx);
      return '牌堆已空，游戏结束';
    }
    const idx = player.hand.findIndex(c => c.uid === newDrawn.uid);
    if (idx !== -1) player.hand.splice(idx, 1);
    const newResult = runHuPlayerTurn(game, playerIdx, newDrawn);
    await handleGameResult(room, ctx, newResult);
    return '改色完成，继续自动摸打';
  } else {
    return '改色牌选项错误，请输入"改色 <组id> <牌索引>" 或 "放弃改色"';
  }
}

    // ====================================================================
    // 情况三：机会牌（chance）
    // ====================================================================
    if (choice.type === 'chance') {
      const candidates = choice.candidates!;
      let selectedCard: GameCard | undefined;
      let selectedInfo: typeof candidates[0] | undefined;

      // 尝试按 uid 匹配
      const uid = parseInt(option, 10);
      if (!isNaN(uid)) {
        selectedInfo = candidates.find(info => info.card.uid === uid);
      } else {
        // 按序号匹配（1-based）
        const idx = parseInt(option, 10) - 1;
        if (!isNaN(idx) && idx >= 0 && idx < candidates.length) {
          selectedInfo = candidates[idx];
        }
      }

      if (!selectedInfo) {
        // 构建可选的 uid/序号列表供提示
        const hint = candidates.map((info, i) => `[${info.card.uid}]${formatCard(info.card)} (序号${i+1})`).join(' ');
        return `无效的选择，请输入候选牌的 uid 或序号（如 1）。候选牌：${hint}`;
      }

      selectedCard = selectedInfo.card;
      // 将未选中的放回牌堆（候选牌已从牌堆移除）
      const unselected = candidates.filter(info => info.card.uid !== selectedCard!.uid).map(info => info.card);
      game.pool.push(...unselected);
      // 清空 pending
      room.huPlayerPendingChoice = null;
      // 用选中的牌继续判定（传入 existingCard，避免重复摸牌）
      const newResult = runHuPlayerTurn(game, playerIdx, selectedCard);
      await handleGameResult(room, ctx, newResult);
      return `选择了 ${formatCard(selectedCard)}，继续自动摸打`;
    }

    // 未知类型
    room.huPlayerPendingChoice = null;
    return '未知选择状态，已取消';
  });
// 辅助函数：格式化分数（万、亿、兆（百万））
function formatScore(score: number): string {
  const absScore = Math.abs(score);
  let sign = score < 0 ? '-' : '';
  let num = absScore;
  let unit = '';
  if (absScore >= 1000000000000) {
    num = absScore / 1000000000000;
    unit = '兆';
  }else if (absScore >= 100000000) {
    num = absScore / 100000000;
    unit = '亿';
  }else if (absScore >= 10000) {
    num = absScore / 10000;
    unit = '万';
  }
  if (unit) {
    return `${sign}${num.toFixed(1)}${unit}`;
  } else {
    return `${sign}${absScore}`;
  }
}

  // ===================== 核心流程函数 =====================

async function handleGameResult(room: Room, ctx: Context, result: any) {
  // 1. 若对局已结束（done 标志），直接广播消息并返回
  if (result.done) {
    await broadcastRoomMessage(room, ctx, result.msg);
    return;
  }

  const game = room.game;
  if (!game) return;

  // =====================================================================
  // 分支一：结果没有 type 字段 —— 来自 runPlayerTurn（未胡牌玩家手动回合）
  // =====================================================================
  if (!result.type) {
    // ① 自摸胡牌确认
    if (result.huResult && result.huResult.canHu && game.isZiMo) {
      const playerIdx = game.currentPlayerIndex;
      const playerUid = room.players[playerIdx];
      room.pendingHuConfirmUid = playerUid;
      ctx.bots.values().next().value?.sendPrivateMessage(
        playerUid,
        `您摸到的牌可以胡牌，倍率 ×${result.huResult.maxMulti}，请使用"双龙胡"或"双龙过"`
      );
      return;
    }

    // ② 等待响应（别人打出牌，玩家可吃碰杠胡）
    if (game.waitingOperateUids !== null) {
      if (result.msg) {
        await broadcastRoomMessage(room, ctx, result.msg);
      }
      room.pendingCandidateUids = game.waitingOperateUids.map(idx => room.players[idx]);
      room.pendingSourcePlayerUid = room.players[game.currentPlayerIndex];
      room.pendingCardUid = game.huPendingCard?.uid ?? null;
      room.pendingChoices.clear();
      await broadcastRoomMessage(room,  ctx, `等待玩家操作中... 请私聊查看。`);
      for (const uid of room.pendingCandidateUids) {
        ctx.bots.values().next().value?.sendPrivateMessage(uid, '有操作待响应，请使用"双龙操作"查看可执行操作');
      }
      return;
    }

    // ③ 游戏结束
    if (isGameOver(game)) {
      await endGame(room, ctx);
      return;
    }

    // ④ 普通消息（如出牌成功、操作成功等）
    if (result.msg) {
      await broadcastRoomMessage(room,ctx, result.msg);
    }

    // ⑤ 继续下一回合（若无其他挂起状态）
    if (!isGameOver(game) && game.waitingOperateUids === null && room.pendingHuConfirmUid === null && room.huPlayerPendingChoice === null) {
      await executeCurrentTurn(room, ctx);
    }
    return;
  }

  // =====================================================================
  // 分支二：结果有 type 字段 —— 来自 runHuPlayerTurn（胡牌玩家自动回合）
  // =====================================================================
  const resultType = result.type;

  // ---------- 机会牌 ----------
  if (resultType === 'chance') {
    const playerIdx = game.currentPlayerIndex;
    const playerUid = room.players[playerIdx];
    room.huPlayerPendingChoice = {
      playerUid,
      type: 'chance',
      candidates: result.candidates,
      changeCard: result.card,
    };
    // 构造候选展示信息
    const candidateMsg = result.candidates.map((info: any, idx: number) => {
      const card = info.card as GameCard;
      const cardStr = formatCard(card);
      const huStr = info.canHu ? `可胡(×${info.huResult?.maxMulti})` : '不可胡';
      const gangStr = info.canGang ? '可补杠' : '不可补杠';
      return `${idx+1}.[${card.uid}]${cardStr} ${huStr} ${gangStr}`;
    }).join('\n');
    ctx.bots.values().next().value?.sendPrivateMessage(
      playerUid,
      `摸到机会牌，请选择一张候选牌（输入 uid 或序号）：\n${candidateMsg}\n使用"双龙胡牌选择 <uid或序号>"`
    );
    await broadcastRoomMessage(room,ctx, `玩家 ${playerUid} 摸到机会牌，请查看私聊选择。`);
    return;
  }

  // ---------- 改色牌 ----------
  if (resultType === 'changeColor') {
    const playerIdx = game.currentPlayerIndex;
    const playerUid = room.players[playerIdx];
    room.huPlayerPendingChoice = {
      playerUid,
      type: 'changeColor',
      changeCard: result.card,
    };
    ctx.bots.values().next().value?.sendPrivateMessage(
      playerUid,
      `摸到改色牌，可选择改变一个牌组前4张牌的花色（输入"改色 <组id> <牌索引>"），或放弃（输入"放弃改色"），使用"双龙胡牌选择 <选项>"`
    );
    await broadcastRoomMessage(room,  ctx, `玩家 ${playerUid} 摸到改色牌，请查看私聊选择。`);
    return;
  }

  // ---------- 需要玩家选择（胡 vs 补杠，或补杠 vs 打出） ----------
  if (resultType === 'needChoice' || resultType === 'needGangChoice') {
    const playerIdx = game.currentPlayerIndex;
    const playerUid = room.players[playerIdx];
    room.huPlayerPendingChoice = {
      playerUid,
      type: 'huGang',
      pendingCard: result.pendingCard,
      canHu: result.canHu || false,
      canGang: result.canGang || false,
      isResponse: false,
    };
    const options: string[] = [];
    if (result.canHu) options.push('胡');
    if (result.canGang) options.push('补杠');
    if (resultType === 'needGangChoice') options.push('打出');
    const optionText = options.join('、');
    ctx.bots.values().next().value?.sendPrivateMessage(
      playerUid,
      `请选择：${optionText}，使用"双龙胡牌选择 <选项>"`
    );
    await broadcastRoomMessage(room, ctx, `玩家 ${playerUid} 需要做出选择，请查看私聊。`);
    return;
  }

  // ---------- 自动胡牌 ----------
  if (resultType === 'autoHu') {
    const playerIdx = game.currentPlayerIndex;
    await handleHuResult(room, ctx, result.huResult, playerIdx, false);
    game.players[playerIdx].pool = null;
    if (isGameOver(game)) {
      await endGame(room, ctx);
    } else {
      game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT;
      await executeCurrentTurn(room, ctx);
    }
    return;
  }

  // ---------- 自动打出（弃置摸牌） ----------
  if (resultType === 'autoDiscard') {
    const playerIdx = game.currentPlayerIndex;
    await broadcastRoomMessage(room,  ctx, result.msg);
    game.players[playerIdx].pool = null;
    if (isGameOver(game)) {
      await endGame(room, ctx);
    } else {
      game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT;
      await executeCurrentTurn(room, ctx);
    }
    return;
  }

  // ---------- 游戏结束 ----------
  if (resultType === 'gameOver') {
    await endGame(room, ctx);
    return;
  }

  // ---------- 兜底 ----------
  if (result.msg) {
    await broadcastRoomMessage(room, ctx, result.msg);
  }
  if (result.skipNextTurn) {
    return;
  }
  if (!isGameOver(game) && game.waitingOperateUids === null && room.pendingHuConfirmUid === null && room.huPlayerPendingChoice === null) {
    await executeCurrentTurn(room, ctx);
  }
}

  /** 处理胡牌结果 */
  async function handleHuResult(room: Room, ctx: Context, huRes: HuDetectResult, huPlayerIdx: number, isZiMo: boolean) {
    
    const modeConfig = room.mode === 'withColor' ? config.withColor : config.withoutColor;
    const baseScore = modeConfig.baseScore;
    const multi = Math.min(huRes.maxMulti || 0, modeConfig.maxMultiCap);
    const score = baseScore * multi
    const totalPlayers = room.players.length
    for (let i = 0; i < totalPlayers; i++) {
      if (i === huPlayerIdx) {
        room.scores[i] += score
      } else {
        room.scores[i] -= Math.floor(score / 3)
      }
    }
    // 构建番型展示
    const bigNames = (huRes.hitBig || []).map(f => `${f.name}×${f.rate}`).join(' ')
    const smallNames = (huRes.hitSmall || []).map(f => `${f.name}×${f.rate}`).join(' ')
    const groupNames = (huRes.groupHitSingles || []).map(g => `组${g.groupId}:${g.fans.map(f=>`${f.name}×${f.rate}`).join(' ')}`).join(' ')
    const msg = `胡牌！玩家 ${room.players[huPlayerIdx]} 胡牌（${isZiMo ? '自摸' : '放炮'}）\n倍率 ×${multi}，得分 +${score}\n大番：${bigNames || '无'}\n小番：${smallNames || '无'}\n单组番：${groupNames || '无'}`
    await broadcastRoomMessage(room, ctx, msg)
  }

  /** 执行当前回合（摸牌并处理自摸胡） */
  async function executeCurrentTurn(room: Room, ctx: Context) {
  const game = room.game;
  if (!game) return;

  const pIdx = game.currentPlayerIndex;
  const player = game.players[pIdx];
  // 单人模式下，非房主玩家即AI
  const isAI = room.isSingleMode && pIdx !== 0;  // 假设房主索引为0
  // 如果玩家已胡牌，进入自动摸打流程
  if (player.isHu) {
    const result = runHuPlayerTurn(game, pIdx);
    await handleGameResult(room, ctx, result);
    return;
  }
  if (isAI) {
    const result = runAIPlayerTurn(game, pIdx);
    await handleGameResult(room, ctx, result);
    return;
  }
  // 未胡牌玩家正常手动回合
  const result = runPlayerTurn(game);
  if (result.done) {
    await broadcastRoomMessage(room,ctx, result.msg);
    return;
  }

  if (result.huResult && result.huResult.canHu && game.isZiMo) {
    const playerIdx = game.currentPlayerIndex;
    const playerUid = room.players[playerIdx];
    room.pendingHuConfirmUid = playerUid;
    ctx.bots.values().next().value?.sendPrivateMessage(playerUid, `您摸到的牌可以胡牌，倍率 ×${result.huResult.maxMulti}，请使用"双龙胡"或"双龙过"`);
    return;
  }

  // 无胡，提示出牌
  const playerUid = room.players[pIdx];
  await broadcastRoomMessage(room,  ctx, `轮到玩家 ${playerUid}，请私聊出牌或使用功能牌`);
  ctx.bots.values().next().value?.sendPrivateMessage(playerUid, `您的回合，摸牌区有牌，请使用"双龙出牌"打出`);
}

  /** 裁决并执行响应操作 */
  async function resolveAndExecute(room: Room, ctx: Context) {
  const game = room.game;
  if (!game) return;
  if (room.isSingleMode && room.pendingCandidateUids) {
  for (const uid of room.pendingCandidateUids) {
    const idx = getPlayerIdx(room, uid);
    if (idx !== -1 && idx !== 0 && !room.pendingChoices.has(uid)) {
      // AI 玩家默认过
      room.pendingChoices.set(uid, { playerUid: uid, op: 'pass' });
    }
  }
}
  const sourceUid = room.pendingSourcePlayerUid;
  if (!sourceUid) {
    clearPendingState(room);
    return;
  }
  const sourceIdx = room.players.indexOf(sourceUid);
  if (sourceIdx === -1) {
    clearPendingState(room);
    return;
  }

  const winner = resolveWinner(room);
  if (!winner) {
    game.lastDiscardedCard = null;
    const sourceIdx = game.currentPlayerIndex;
    game.currentPlayerIndex = (sourceIdx + 1) % game.players.length;
    clearPendingState(room);
    game.huPendingCard = null;
    await broadcastRoomMessage(room,  ctx, `所有玩家选择过，轮到下家`);
    await executeCurrentTurn(room, ctx);
    return;
  }

  const winnerIdx = getPlayerIdx(room, winner.winnerUid);
  if (winnerIdx === -1) {
    clearPendingState(room);
    return;
  }

  let result: any;
  switch (winner.op) {
    case 'hu':
  // 检查赢家是否是胡牌玩家
  const huPlayer = game.players[winnerIdx];
  if (huPlayer.isHu) {
    // 胡牌玩家响应打出牌：检查能否胡或补杠
    const sourceCard = game.lastDiscardedCard;
    if (!sourceCard) {
      clearPendingState(room);
      return;
    }
    const response = handleHuPlayerResponse(game, winnerIdx, sourceCard);
    if (response.canHu || response.canGang) {
      // 需要玩家选择
      room.pendingChoices.delete(winner.winnerUid); // 清除已有选择
      room.huPlayerPendingChoice = {
        playerUid: winner.winnerUid,
        type: 'huGang',
        pendingCard: sourceCard,
        canHu: response.canHu,
        canGang: response.canGang,
        isResponse: true,
        sourceCard: sourceCard,
        gangGroupId: response.gangGroupId,
      };
      // 通知玩家选择
      ctx.bots.values().next().value?.sendPrivateMessage(winner.winnerUid, `响应打出 ${formatCard(sourceCard)}，可${response.canHu ? '胡' : ''}${response.canGang ? '补杠' : ''}，请使用"双龙胡牌选择 <选项>"`);
      // 但需要等待选择，所以不清除等待状态
      return;
    } else {
      // 既不能胡也不能补杠，相当于过
      // 把该玩家的选择设为 pass
      room.pendingChoices.set(winner.winnerUid, { playerUid: winner.winnerUid, op: 'pass' });
      // 重新检查是否全部响应
      if (allCandidatesResponded(room)) {
        await resolveAndExecute(room, ctx);
      }
      return;
    }
  } else {
    // 未胡牌玩家正常胡
    result = playerDoHu(game, winnerIdx);
    if (result && result.huResult) {
      clearPendingState(room);
      await handleHuResult(room, ctx, result.huResult, winnerIdx, false);
      if (isGameOver(game)) {
        await endGame(room, ctx);
      } else {
        game.currentPlayerIndex = (game.currentPlayerIndex + 1) % PLAYER_COUNT;
        await executeCurrentTurn(room, ctx);
      }
      return;
    }
  }
  break;
    case 'peng':
      result = playerDoPeng(game, winnerIdx, sourceIdx, winner.params);
      break;
    case 'chi':
      result = playerDoChi(game, winnerIdx, sourceIdx, winner.params);
      break;
    case 'mingGang':
      result = playerDoMingGang(game, winnerIdx, sourceIdx, winner.params);
      break;
    default:
      clearPendingState(room);
      return;
  }

  clearPendingState(room);
  await handleGameResult(room, ctx, result);
}
  
}
async function endGame(room: Room, ctx: Context) {
  const game = room.game;
  if (!game) return;

  const msg = `牌库已空，对局结束！\n最终得分：\n${room.players.map((uid, i) => `玩家${i}(${uid})：${room.scores[i]}分`).join('\n')}`;
  await broadcastRoomMessage(room,  ctx, msg);
  if (!room.isSingleMode) {
  // 更新数据库累计分数
  try {
    for (let i = 0; i < room.players.length; i++) {
      const qq = room.players[i];
      const deltaScore = room.scores[i];
      const existing = await ctx.database.get('player_stats', { qq });
      if (existing.length > 0) {
        const newScore = (existing[0].score || 0) + deltaScore;
        await ctx.database.set('player_stats', { qq }, { score: newScore });
      } else {
        await ctx.database.create('player_stats', {
          qq,
          nickname: null,
          score: deltaScore,
        });
      }
    }
  } catch (e) {
    ctx.logger('shuanglong').error('更新玩家累计分数失败', e);
  }
}

  room.status = 'waiting';
  room.game = null;
  clearPendingState(room);
}