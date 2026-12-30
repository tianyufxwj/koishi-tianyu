var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var src_exports = {};
__export(src_exports, {
  Config: () => Config,
  apply: () => apply,
  inject: () => inject,
  name: () => name,
  splitAndPreserveNames: () => splitAndPreserveNames,
  unescapeHtml: () => unescapeHtml
});
module.exports = __toCommonJS(src_exports);
var import_koishi = require("koishi");

// src/locales/zh-CN/index.ts
var zh_CN_default = {
  // ==============================================
  // 1. 指令基础描述（帮助指令/指令注册用）
  // ==============================================
  "command.wwc.help.title": "📋 WWC抽卡系统 完整指令说明",
  "command.wwc.help.register": "注册：首次使用必须注册 | 指令：WWC注册 [昵称] | 示例：WWC注册 风之旅行者",
  "command.wwc.help.sign": "签到：每日领取抽数 | 指令：WWC签到 | 说明：每日1次，获得40抽",
  "command.wwc.help.draw": "抽卡：普通抽卡 | 指令：WWC抽卡 [次数] | 说明：1-20连，消耗普通抽数，默认1连",
  "command.wwc.help.warehouse": "仓库：查看已拥有卡片 | 指令：WWC仓库 | 说明：显示等级/星级/限定标记，按星级排序",
  "command.wwc.help.shop": "店铺：查看今日可升格卡片 | 指令：WWC店铺 | 说明：每日随机刷新4个7星、6个6星、10个5星（均来自普通卡池），全服限购次数可配置（默认5次）",
  "command.wwc.help.upgrade": "升格：兑换店铺卡片 | 指令：WWC升格 [卡片编号...] | 说明：消耗热带扰动，重复卡片自动升级，已满级卡片不可再购买",
  "command.wwc.help.exchange": "兑换：水汽换普通抽数 | 指令：WWC兑换 [次数] | 说明：100水汽=1抽，每日上限80抽，单次1-40",
  "command.wwc.help.collection": "收藏：查看卡片收藏进度 | 指令：WWC收藏（全部分类）；WWC收藏1 / WWC收藏2 / WWC收藏3 为拆分版（分类正则可在插件配置项 collectionPart1Pattern / collectionPart2Pattern 中定义，收藏3 = 两者都不匹配的类别）| 说明：含普通+限定卡",
  "command.wwc.help.ranking": "排名：查看全服排行 | 指令：WWC排名1（按收藏数）；WWC排名2（按7/6星战力分：7星0级20分每级+15，普通6星0级5分每级+3，限时6星0级8分每级+6）| 说明：显示前N名+自身排名（人数可配置）",
  "command.wwc.help.eventStatus": "限时状态：查看开放的限时卡池 | 指令：WWC限时状态 | 说明：显示期数/名称/星级/开放时间",
  "command.wwc.help.eventDraw": "限时抽卡：参与限时卡池 | 指令：WWC限时抽卡 [期数] [次数] | 说明：1-20连，消耗限时抽数，无期限数匹配唯一开放池",
  "command.wwc.help.eventExchange": "限时兑换：水汽换限时抽数 | 指令：WWC限时兑换 [期数或6/7] [次数] | 说明：期数兑对应卡池抽数，也可用6/7直接兑6星/7星限时抽数（无需卡池开放）；6星300水汽/抽，7星450水汽/抽，单次1-40",
  "command.wwc.help.disturbDraw": "扰动抽卡：使用扰动抽数抽卡 | 指令：WWC扰动抽卡 [次数] | 说明：普通卡池5/6/7星，7星10%、6星36%、5星54%，单次1-20连",
  "command.wwc.help.disturbExchange": "扰动兑换：热带扰动换扰动抽数 | 指令：WWC扰动兑换 [次数] | 说明：每抽消耗扰动由配置项决定（默认100），单次1-40",
  "command.wwc.help.bindNickname": "找回账号：通过WWC昵称找回未绑定QQ的旧账号 | 指令：WWC绑定昵称 <昵称> | 说明：仅当昵称对应账号的用户ID不是QQ号且未绑定过QQ时可用；按提示输入一个无WWC数据的QQ号后，事务内迁移旧账号全部游戏数据到该QQ号，并将当前用户ID与旧用户ID一并映射到该QQ号",
  "command.wwc.help.announcement": "公告（仅主人）：新增WWC公告 | 指令：WWC公告 <内容> | 说明：每个群在首次触发WWC指令时自动发送尚未发送过的公告，每条公告每群只发送一次；私聊不发送",
  "command.wwc.help.tip": "💡 提示：所有指令前缀为「WWC」，区分大小写；抽卡/兑换次数超出限制会自动兜底为1次",
  "command.wwc.help.superLucky": "⚡ 超级幸运：任意抽卡每抽按配置概率额外获得随机扰动与水汽，一次多连可能触发多次并累加；上限约束的是单次触发，不是整条指令的总额",
  // ==============================================
  // 2. 功能操作成功提示
  // ==============================================
  "tip.register.success": "✅ 注册成功！昵称等待审核。你现在可以签到或抽卡了！",
  "tip.register.modify": "✅ 昵称修改请求已提交！请等待审核。",
  "tip.check.success": "✅ 审核完成！该用户昵称已生效",
  "tip.sign.success": "✅ 签到成功！使用WWChelp查看指令",
  "tip.sign.getDraw": "获得：{count} 抽 | 当前剩余抽数：{left}",
  "tip.addCard.success": "✅ 卡片信息录入完成！\n成功：{success} 条 | 重复：{repeat} 条 | 错误：{error} 条",
  "tip.switch.globalOpen": "✅ WWC抽卡功能已全部开启！所有群均可使用",
  "tip.switch.globalClose": "❌ WWC抽卡功能已全部关闭！所有群均不可用",
  "tip.switch.groupOpen": "✅ 本群WWC抽卡功能已开启！群成员可正常使用所有指令",
  "tip.switch.groupClose": "❌ 本群WWC抽卡功能已关闭！群成员无法使用任何指令",
  "tip.eventAdd.success": "✅ 限时卡池创建成功：{code} | 请检查时间戳是否正确",
  "tip.eventExchange.success": "✅ 限时兑换成功\n卡池：{code} | 数量：{count}抽 | 消耗：{cost}水汽",
  "tip.disturbExchange.success": "✅ 扰动兑换成功\n数量：{count}抽 | 消耗：{cost}热带扰动 | 当前扰动抽数：{left}抽",
  "tip.disturbDraw.title": "🎲 [{name}] 扰动抽卡完成（剩余扰动抽数：{left}抽）！获得以下卡片：",
  "tip.eventStatus.info": "📅 限时卡池【{code}】\n卡片：{cardName}（{star}星）\n类型：{type}\n开放时间：{start} ~ {end}",
  "tip.upgrade.success": "✅ 升格成功！恭喜您获得了以下卡片：\n",
  "tip.upgrade.cost": "💸 消耗扰动：-{total_cost}",
  "tip.upgrade.water": "💧 获得水汽：+{water_vapor_total}",
  "tip.upgrade.disturb": "🌀 获得扰动：+{disturbance_total}",
  "tip.upgrade.skippedMaxed": "⏭️ 已满级跳过：{cids}",
  "tip.upgrade.skippedLimit": "⏭️ 售罄跳过：{cids}",
  "tip.exchange.success": "✅ 普通兑换成功！",
  "tip.exchange.info": "获得抽数：{count}抽\n消耗水汽：{cost}\n今日已兑：{used}/{limit}抽 | 剩余可兑：{left}抽",
  "tip.broadcast.success": "✅ 广播发送完成！共向{count}个开启WWC的群发送消息",
  "tip.draw.complete": "🎉 [{name}] 抽卡完成！获得以下卡片：\n",
  "tip.draw.upgrade": "✅ 原有卡片升级成功\n",
  "tip.draw.vapor": "💧 水汽 +{vapor}\n",
  "tip.draw.disturb": "🌪️ 热带扰动 +{disturbanceTotal}",
  "tip.draw.left": "🔢 剩余普通抽数：{left}抽",
  "tip.draw.superLucky": "⚡ 超级幸运触发 {count} 次！额外获得：热带扰动 +{disturbance} | 水汽 +{vapor}",
  "tip.eventDraw.left": "🔢 剩余{star}星限时抽数：{left}抽",
  "tip.eventDraw.pityReset": "✨ 已获得当期限时{star}星卡，保底进度重置；",
  "tip.eventDraw.pityProgress": "📊 限时{star}星保底进度：{current}/{threshold}抽（再抽{left}抽必出）；",
  // ==============================================
  // 3. 功能操作报错信息
  // ==============================================
  "error.common.noPermission": "❌ 无权限！该操作仅主人可用！",
  "error.common.fileParse": "文件解析失败，请检查代码语法是否正确",
  "error.common.notRegister": "❌ 请先完成注册后再使用该功能！使用WWChelp查看指令",
  "error.common.paramError": "❌ 参数错误！请检查指令格式，使用WWChelp查看用法",
  "error.common.imageGenerate": "❌ 图片生成失败，请稍后再试！",
  "error.common.operationFail": "❌ 操作失败：{msg}",
  "error.register.none": "❌ 该用户未注册！无法进行昵称审核",
  "error.sign.hasSigned": "❌ 你今天已经签到过了！每日仅可签到1次",
  "error.addCard.format": "❌ 卡片录入格式错误！\n每行需包含：卡片ID 卡片名称 星级 类别（用空格分隔）",
  "error.draw.count.invalid": "❌ 抽卡次数错误！单次支持1-20连抽！",
  "error.draw.count.notEnough": "❌ 普通抽数不足！\n当前剩余：{left} 次 | 需要：{count} 次",
  "error.draw.poolEmpty": "❌ 普通卡池暂无卡片！请联系主人录入卡片",
  "error.upgrade.cardNotInShop": "❌ 升格失败！编号【{cid}】不在今日店铺中！请查看WWC店铺获取最新卡片",
  "error.upgrade.cardNotInPool": "❌ 升格失败！编号【{cid}】不在卡池中！该卡片已被移除",
  "error.upgrade.cardLimitExceed": "❌ 升格失败！编号【{cid}】全服剩余可购买次数不足！当前剩余：{remaining}次",
  "error.upgrade.cardMaxed": "❌ 升格失败！编号【{cid}】你已经拥有满级卡片，不可在店铺重复购买",
  "error.upgrade.cardMaxedExceed": "❌ 升格失败！编号【{cid}】最多还能购买 {max} 张（该卡升满后不可再购买）",
  "error.upgrade.disturb.notEnough": "❌ 升格失败！热带扰动不足！当前拥有：{have}，需要：{need}",
  "error.upgrade.paramInvalid": "❌ 升格参数错误！请输入店铺内的卡片编号，多个编号用空格分隔",
  "error.upgrade.allMaxed": "❌ 升格失败！编号【{cids}】均已满级，无需重复购买",
  "error.upgrade.noneAvailable": "❌ 升格失败！本次请求的卡片均无法购买：",
  "error.exchange.count.invalid": "❌ 兑换数量错误！请输入1-40之间的正整数！",
  "error.exchange.dailyLimit": "❌ 兑换失败！超出每日上限！\n今日已兑：{used}抽 | 本次申请：{apply}抽\n每日上限：{limit}抽 | 剩余可兑：{left}抽",
  "error.exchange.vapor.notEnough": "❌ 水汽不足！可在WWC店铺中查看剩余水汽！\n本次兑换需要：{need}水汽 | 当前拥有：{have}水汽",
  "error.eventAdd.format": "❌ 限时卡池录入格式错误！正确格式：\nWWC限时录入 期数 ID 名称 星级 类别 开始时间戳 结束时间戳",
  "error.eventAdd.star.invalid": "❌ 仅限6/7星卡片录入限时卡池！请检查卡片星级",
  "error.eventAdd.time.invalid": "❌ 时间错误！时间戳需为数字且结束时间戳>开始时间戳",
  "error.eventStatus.none": "⏳ 当前无开放的限时卡池，敬请期待",
  "error.eventDraw.pool.none": "❌ 未找到开放的限时卡池：{code} \n请使用WWC限时状态查看开放池",
  "error.eventDraw.pool.many": "❌ 当前有多个限时卡池开放，请指定期数！格式：WWC限时抽卡 期数 次数",
  "error.eventDraw.pool.invalid": "❌ 期数错误！格式：WWC限时抽卡 期数 次数\n使用WWC限时状态以查看期数",
  "error.eventDraw.count.notEnough": "❌ {star}星限时抽数不足：\n当前{have}抽/需要{need}抽\n可使用WWC限时兑换获取",
  "error.eventDraw.param.invalid": "❌ 抽卡参数无效，请传入期数和次数",
  "error.eventExchange.pool.none": "❌ 该期数限时卡池未开放或不存在！\n请使用WWC限时状态查看",
  "error.disturbExchange.disturb.notEnough": "❌ 热带扰动不足！\n本次兑换需要：{need}扰动 | 当前拥有：{have}扰动",
  "error.disturbDraw.count.notEnough": "❌ 扰动抽数不足！\n当前剩余：{have} 次 | 需要：{need} 次（可使用 WWC扰动兑换 兑换）",
  "error.switch.private": "❌ 私信场景无需设置群开关！该指令仅可在群聊中使用",
  "error.switch.fail": "❌ 开关操作失败！{msg}",
  "error.shop.cardNotEnough": "店铺卡片数量不足，无法刷新",
  "error.collection.fail": "❌ 收藏功能执行异常，请稍后再试！",
  "error.ranking.fail": "❌ 排名功能执行异常，请稍后再试！",
  // ==============================================
  // 4. 抽卡专属播报
  // ==============================================
  "draw.broadcast.title": "风\n王\n出\n世",
  "draw.broadcast.getCard": "恭喜 [{name}] 获得\n{star}\n{id} {cardName}",
  // 新增 {cardName} 占位符
  "draw.broadcast.getCardCompact": "恭喜 [{name}] 获得 {star} {id} {cardName}",
  // ==============================================
  // 5. 图片绘制文案
  // ==============================================
  "image.warehouse.title": "{name} 的卡片仓库（带【限定】标记为限时卡）",
  "image.warehouse.empty": "你的仓库暂无任何卡片，快去抽卡吧！",
  "image.collection.title": "{showName} 的卡片收藏图鉴（含限定卡）",
  "image.collection.title1": "{showName} 的卡片收藏图鉴1（分类规则见配置项）",
  "image.collection.title2": "{showName} 的卡片收藏图鉴2（分类规则见配置项）",
  "image.collection.title3": "{showName} 的卡片收藏图鉴3（其他类别）",
  "image.collection.totalProgress": "总收藏进度：{collected}/{total}（{rate}%）",
  "image.collection.emptyText": "暂无任何卡片收藏，快去抽卡解锁图鉴吧！",
  "image.collection.cateTitleFormat": "【{cate}】",
  "image.collection.cateProgress": "已收集：{collected}/{total}（{rate}%）",
  "image.ranking.title": "WWC全服卡片收藏排行榜",
  "image.ranking.header.rank": "排名",
  "image.ranking.header.player": "玩家",
  "image.ranking.header.count": "收藏数量",
  "image.ranking.mine": "你的排名：第{rank}名 | 收藏卡片：{count}张",
  "image.ranking2.title": "WWC全服7/6星战力排行榜",
  "image.ranking2.header.score": "综合得分",
  "image.ranking2.mine": "你的排名：第{rank}名 | 综合得分：{score}分",
  // ==============================================
  // 6. 系统日志/通知（主人私信）
  // ==============================================
  "sys.notify.register": "📩 收到WWC昵称审核请求！\n用户ID：{qq}\n申请昵称：{nickname}\n请使用WWC审核 [QQ号] 处理",
  "sys.notify.sign": "📈 玩家{name}（{qq}）完成今日签到，获得{count}抽",
  "sys.notify.draw": "🎮 玩家{name}（{qq}）进行{count}连抽，消耗{count}普通抽数",
  "sys.notify.eventDraw": "🎯 玩家{name}（{qq}）在{code}期卡池{count}连抽，消耗{count}限时抽数"
};

// src/index.ts
console.log("✅ WWC插件开始加载，请确保locales文案文件语法正确、index.ts无语法错误");
var name = "xxck-1";
var inject = ["database"];
var Config = import_koishi.Schema.object({
  masterQQ: import_koishi.Schema.string().description("主人QQ号，拥有录入卡片、审核、开关功能等最高权限").required(),
  signResetHour: import_koishi.Schema.number().description("每日签到重置的小时数（0-23）").default(0).min(0).max(23),
  signResetMinute: import_koishi.Schema.number().description("每日签到重置的分钟数（0-59）").default(0).min(0).max(59),
  dailyExchangeLimit: import_koishi.Schema.number().description("每日水汽兑换抽数上限（默认80）").default(80).min(1).max(1e4),
  exchangeVaporPerDraw: import_koishi.Schema.number().description("普通兑换每抽消耗的水汽量（默认100）").default(100).min(0).max(1e4),
  eventExchangePrice6: import_koishi.Schema.number().description("限时卡池6星兑换每抽消耗的水汽量（默认300）").default(300).min(1).max(1e4),
  eventExchangePrice7: import_koishi.Schema.number().description("限时卡池7星兑换每抽消耗的水汽量（默认450）").default(450).min(1).max(1e4),
  collectionPart1Pattern: import_koishi.Schema.string().description('WWC收藏1的分类正则：类别名匹配此正则的归入收藏图1（默认匹配"纯数字且≥2000"）').default("^([2-9]\\d{3}|\\d{5,})$").role("textarea"),
  collectionPart2Pattern: import_koishi.Schema.string().description('WWC收藏2的分类正则：类别名匹配此正则的归入收藏图2（默认匹配"纯数字且<2000"）；两个正则都不匹配的类别归入WWC收藏3').default("^(\\d{1,3}|1\\d{3})$").role("textarea"),
  disturbExchangePrice: import_koishi.Schema.number().description("扰动兑换：每抽扰动抽数消耗的热带扰动量（默认100）").default(100).min(1).max(1e5),
  normalStar7Threshold: import_koishi.Schema.number().description("普通卡池7星保底抽数（默认1500）").default(1500).min(1).max(1e4),
  normalStar6Threshold: import_koishi.Schema.number().description("普通卡池6星保底抽数（默认300）").default(300).min(1).max(1e4),
  normalStar6Prob: import_koishi.Schema.number().description("普通卡池6星保底抽出6星概率百分比（减去为抽出7星概率）").default(90).min(0).max(100),
  eventStar6Threshold: import_koishi.Schema.number().description("限时卡池6星保底抽数（默认200）").default(200).min(1).max(1e4),
  eventStar7Threshold: import_koishi.Schema.number().description("限时卡池7星保底抽数（默认400）").default(400).min(1).max(1e4),
  superLuckyChance: import_koishi.Schema.number().description("超级幸运：每抽触发概率（百分比，默认0.5，支持小数）").default(0.5).min(0).max(100),
  superLuckyDisturbMin: import_koishi.Schema.number().description("超级幸运：额外热带扰动下限（默认0）").default(0).min(0).max(1e5),
  superLuckyDisturbMax: import_koishi.Schema.number().description("超级幸运：额外热带扰动上限（默认20）").default(20).min(0).max(1e5),
  superLuckyVaporMin: import_koishi.Schema.number().description("超级幸运：额外水汽下限（默认1000）").default(1e3).min(0).max(1e6),
  superLuckyVaporMax: import_koishi.Schema.number().description("超级幸运：额外水汽上限（默认2000）").default(2e3).min(0).max(1e6),
  normalStarProbs: import_koishi.Schema.string().description("普通抽卡各星级概率（%），按0~7星逗号分隔，支持小数。默认 30,25,20,15,7.5,2,0.4,0.1").default("30,25,20,15,7.5,2,0.4,0.1").role("textarea"),
  eventPool6Weights: import_koishi.Schema.string().description("限时6星池各星级权重（相对比例），按0~7星逗号分隔。默认 3000,2500,2000,1500,700,150,140,10").default("3000,2500,2000,1500,700,150,140,10").role("textarea"),
  eventPool7Weights: import_koishi.Schema.string().description("限时7星池各星级权重（相对比例），按0~7星逗号分隔。默认 3000,2500,2000,1500,750,150,100,50").default("3000,2500,2000,1500,750,150,100,50").role("textarea"),
  disturbStarProbs: import_koishi.Schema.string().description("扰动抽卡各星级权重（相对比例），按5/6/7星逗号分隔。默认 54,36,10").default("54,36,10").role("textarea"),
  shopDailyLimit: import_koishi.Schema.number().description("WWC店铺每张卡每日全服限购次数（默认5）；修改后对新的一天生效，当日已生成的店铺沿用生成时的额度").default(5).min(1).max(1e3),
  ranking1DisplayCount: import_koishi.Schema.number().description("WWC排名1 图片显示的玩家数量（默认20）").default(20).min(1).max(100),
  ranking2DisplayCount: import_koishi.Schema.number().description("WWC排名2 图片显示的玩家数量（默认20）").default(20).min(1).max(100),
  allowSharedQQBind: import_koishi.Schema.boolean().description("允许不同平台用户ID（非QQ号）绑定同一个QQ号（默认允许）。关闭后同一QQ号只能由一个用户绑定").default(true)
});
function get_star_symbol(star) {
  star = Math.max(0, Math.min(7, parseInt(star.toString())));
  return "★".repeat(star) + "☆".repeat(7 - star);
}
__name(get_star_symbol, "get_star_symbol");
async function getNextId(ctx, table) {
  const list = await ctx.database.get(table, {}, { fields: ["id"], sort: { id: "desc" }, limit: 1 });
  return list.length ? list[0].id + 1 : 1;
}
__name(getNextId, "getNextId");
async function getShopRowsByDate(ctx, shopDate) {
  const rows = await ctx.database.get("gacha_shop_daily", { shop_date: shopDate });
  const merged = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const key = String(row.card_id);
    const exist = merged.get(key);
    if (!exist) {
      merged.set(key, { ...row });
      continue;
    }
    if ((row.server_bought ?? 0) > (exist.server_bought ?? 0)) {
      exist.server_bought = row.server_bought ?? 0;
    }
  }
  return Array.from(merged.values());
}
__name(getShopRowsByDate, "getShopRowsByDate");
function unescapeHtml(str) {
  if (!str || typeof str !== "string") return "";
  return str.replace(/&amp;/gi, "&");
}
__name(unescapeHtml, "unescapeHtml");
function splitAndPreserveNames(str) {
  if (!str || typeof str !== "string") {
    return { name1: "", name2: "", hasAnd: false };
  }
  const pureStr = unescapeHtml(str);
  if (!pureStr.includes("&")) {
    return { name1: pureStr, name2: "", hasAnd: false };
  }
  const [name1, name2] = pureStr.split("&").map((n) => n.trim());
  return {
    name1: name1 || "",
    name2: name2 || "",
    hasAnd: true
  };
}
__name(splitAndPreserveNames, "splitAndPreserveNames");
var CARD_LEVEL_MAX = 5;
var MAXED_STAR_TO_VAPOR = { 0: 10, 1: 25, 2: 40 };
function parseStarConfig(ctx, raw, count, fallback, label) {
  const arr = String(raw ?? "").split(/[,，\s]+/).filter(Boolean).map(Number);
  const valid = arr.length === count && arr.every((n) => Number.isFinite(n) && n >= 0) && arr.some((n) => n > 0);
  if (!valid) {
    ctx.logger.warn(`[${label}] 配置「${raw}」无效（需要${count}个非负数且不全为0），已回退默认值`);
    return fallback;
  }
  return arr;
}
__name(parseStarConfig, "parseStarConfig");
function rollSuperLucky(cfg, counter) {
  if (cfg.superLuckyChance <= 0) return false;
  if (Math.random() * 100 >= cfg.superLuckyChance) return false;
  const dMin = Math.min(cfg.superLuckyDisturbMin, cfg.superLuckyDisturbMax);
  const dMax = Math.max(cfg.superLuckyDisturbMin, cfg.superLuckyDisturbMax);
  const vMin = Math.min(cfg.superLuckyVaporMin, cfg.superLuckyVaporMax);
  const vMax = Math.max(cfg.superLuckyVaporMin, cfg.superLuckyVaporMax);
  const d = dMin + Math.floor(Math.random() * (dMax - dMin + 1));
  const v = vMin + Math.floor(Math.random() * (vMax - vMin + 1));
  counter.disturbance += d;
  counter.vapor += v;
  counter.hits.push({ disturbance: d, vapor: v });
  return true;
}
__name(rollSuperLucky, "rollSuperLucky");
function luckyParts(values, total) {
  if (values.length <= 1) return String(total);
  const MAX_SHOWN = 8;
  const shown = values.slice(0, MAX_SHOWN).join("+");
  const rest = values.length > MAX_SHOWN ? `+…另${values.length - MAX_SHOWN}次` : "";
  return `(${shown}${rest})=${total}`;
}
__name(luckyParts, "luckyParts");
async function sendSuperLucky(ctx, session, total) {
  if (total.disturbance <= 0 && total.vapor <= 0) return false;
  const count = total.hits.length || 1;
  const dParts = luckyParts(total.hits.map((h2) => h2.disturbance), total.disturbance);
  const vParts = luckyParts(total.hits.map((h2) => h2.vapor), total.vapor);
  ctx.logger.info(`超级幸运触发 ${count} 次：扰动+${dParts}，水汽+${vParts}`);
  await session.send(build_msg(session, session.text("tip.draw.superLucky", {
    count,
    disturbance: dParts,
    vapor: vParts
  })));
  return true;
}
__name(sendSuperLucky, "sendSuperLucky");
var QQ_MAX_SEND_PER_TURN = 5;
function planHighStarBroadcast(highStarCount, fixedCount) {
  if (highStarCount <= 0) return "full";
  const fullTotal = fixedCount + highStarCount * 2;
  if (fullTotal <= QQ_MAX_SEND_PER_TURN) return "full";
  if (fixedCount + highStarCount <= QQ_MAX_SEND_PER_TURN) return "compact";
  return "merged";
}
__name(planHighStarBroadcast, "planHighStarBroadcast");
function announcementSendCount(session) {
  return session.wwcAnnouncementSent ? 1 : 0;
}
__name(announcementSendCount, "announcementSendCount");
async function sendHighStarBroadcast(ctx, session, showName, cards, fixedCount) {
  if (!cards.length) return;
  const plan = planHighStarBroadcast(cards.length, fixedCount);
  if (plan === "merged") {
    ctx.logger.warn(`[高星播报] ${showName} 高星${cards.length}张，去掉标题仍超出${QQ_MAX_SEND_PER_TURN}条上限，已合并为单条播报`);
    const lines = cards.map((c) => {
      const starText = get_star_symbol(c.star);
      return session.text("draw.broadcast.getCardCompact", { name: showName, star: starText, id: c.id, cardName: c.name });
    });
    await session.send(build_msg(session, lines.join("\n")));
    return;
  }
  const compact = plan === "compact";
  if (compact) {
    ctx.logger.warn(`[高星播报] ${showName} 高星${cards.length}张，已省略「风王出世」标题以避免超出条数上限`);
  }
  for (const c of cards) {
    const starText = get_star_symbol(c.star);
    if (compact) {
      await session.send(build_msg(
        session,
        session.text("draw.broadcast.getCardCompact", { name: showName, star: starText, id: c.id, cardName: c.name })
      ));
    } else {
      await session.send(build_msg(session, session.text("draw.broadcast.title")));
      await new Promise((r) => setTimeout(r, 3e3));
      await session.send(build_msg(
        session,
        session.text("draw.broadcast.getCard", { name: showName, star: starText, id: c.id, cardName: c.name })
      ));
    }
    await new Promise((r) => setTimeout(r, 1e3));
  }
}
__name(sendHighStarBroadcast, "sendHighStarBroadcast");
function build_msg(session, content) {
  return import_koishi.h.text(content);
}
__name(build_msg, "build_msg");
function getFontFamily() {
  return 'Microsoft YaHei, SimHei, "黑体", "宋体", sans-serif';
}
__name(getFontFamily, "getFontFamily");
async function _warehouse_draw_image(ctx, user_cards, show_name, titleText, emptyText) {
  try {
    ctx.logger.info("开始绘制 WWC 仓库图片（限定卡独立显示）");
    const STAR_COLOR = {
      7: "#FF00FF",
      6: "#C00000",
      5: "#FF0000",
      4: "#ED7D31",
      3: "#F7B309",
      2: "#C4D44C",
      1: "#56CA85",
      0: "#33CAFD"
    };
    const COL_MAX = 60;
    const COLUMN_WIDTH = 330;
    const COLUMN_GAP = 20;
    const ROW_HEIGHT = 26;
    const PADDING = 20;
    const TITLE_HEIGHT = 50;
    const [normalCards, eventCards] = await Promise.all([
      ctx.database.get("gacha_card_pool", {}),
      ctx.database.get("gacha_event_pool", {})
    ]);
    const cardPool = /* @__PURE__ */ new Map();
    normalCards.forEach((c) => cardPool.set(c.card_id, {
      name: c.card_name,
      star: c.card_star,
      isLimit: false
    }));
    eventCards.forEach((c) => {
      if (!cardPool.has(c.card_id)) {
        cardPool.set(c.card_id, {
          name: c.card_name,
          star: c.card_star,
          isLimit: true
        });
      }
    });
    const cardMap = /* @__PURE__ */ new Map();
    for (const item of user_cards || []) {
      const card_id = item.card_id;
      const currentLevel = item.card_level ?? 0;
      if (!cardMap.has(card_id)) {
        cardMap.set(card_id, item);
      } else {
        const existing = cardMap.get(card_id);
        if (currentLevel > (existing.card_level ?? 0)) {
          cardMap.set(card_id, item);
        }
      }
    }
    const uniqueCards = Array.from(cardMap.values());
    const validCards = uniqueCards.map((item) => {
      const pool = cardPool.get(item.card_id) || {};
      return {
        id: item.card_id,
        name: pool.name || "未知",
        level: item.card_level ?? 0,
        star: pool.star || 0,
        isLimit: pool.isLimit || false
      };
    });
    const sortedCards = [...validCards].sort((a, b) => {
      if (a.isLimit !== b.isLimit) return b.isLimit ? 1 : -1;
      if (b.star !== a.star) return b.star - a.star;
      return String(a.id).localeCompare(String(b.id), void 0, { numeric: true });
    });
    const total = sortedCards.length;
    const colCount = Math.ceil(total / COL_MAX);
    const showRows = Math.min(COL_MAX, total || 1);
    const canvasWidth = PADDING + colCount * (COLUMN_WIDTH + COLUMN_GAP) + PADDING;
    const canvasHeight = TITLE_HEIGHT + showRows * ROW_HEIGHT + PADDING * 2;
    if (!ctx.canvas) return null;
    const canvas = await ctx.canvas.createCanvas(canvasWidth, canvasHeight);
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return null;
    ctx2d.fillStyle = "#ffffff";
    ctx2d.fillRect(0, 0, canvasWidth, canvasHeight);
    ctx2d.textBaseline = "top";
    ctx2d.textAlign = "left";
    ctx2d.font = `20px ${getFontFamily()}`;
    ctx2d.fillStyle = "#000";
    ctx2d.fillText(titleText, PADDING, PADDING);
    const getStarText = /* @__PURE__ */ __name((star) => {
      const s = Math.max(0, Math.min(7, star));
      return "★".repeat(s) + "☆".repeat(7 - s);
    }, "getStarText");
    sortedCards.forEach((card, index) => {
      const { level, id, name: name2, star, isLimit } = card;
      const col = Math.floor(index / COL_MAX);
      const row = index % COL_MAX;
      const x = PADDING + col * (COLUMN_WIDTH + COLUMN_GAP);
      const y = TITLE_HEIGHT + row * ROW_HEIGHT;
      const limitTag = isLimit ? "【限定】" : "";
      const text = `[${level}] ${id.padStart(4, "0")} ${name2} ${limitTag}${getStarText(star)}`;
      ctx2d.font = `16px ${getFontFamily()}`;
      ctx2d.fillStyle = STAR_COLOR[star] || "#333";
      ctx2d.fillText(text, x, y);
    });
    if (total === 0) {
      ctx2d.fillText(emptyText, PADDING, TITLE_HEIGHT);
    }
    const buffer = await canvas.toBuffer("image/png");
    return import_koishi.h.image(buffer, "image/png");
  } catch (err) {
    ctx.logger.error("仓库绘图失败：", err);
    return null;
  }
}
__name(_warehouse_draw_image, "_warehouse_draw_image");
async function _shop_draw_image(ctx, session, userName, date, disturbance, vapor, drawLeft, usedExchange, limitExchange, shopCards, eventDraw6, eventDraw7) {
  ctx.logger.info("开始绘制店铺图片（最终稳定版）");
  try {
    if (!ctx.canvas) return null;
    const BASE_X = 40;
    const BASE_Y = 30;
    const CANVAS_WIDTH = 900;
    const CARD_ITEM_HEIGHT = 85;
    const FIRST_CARD_Y = BASE_Y + 235;
    const CANVAS_HEIGHT = Math.max(
      1100,
      FIRST_CARD_Y + Math.max(0, (shopCards?.length ?? 0) - 1) * CARD_ITEM_HEIGHT + 70
    );
    const FONT_FAMILY = "Microsoft YaHei, SimHei, 黑体, 宋体, sans-serif";
    const canvas = await ctx.canvas.createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return null;
    ctx2d.fillStyle = "#ffffff";
    ctx2d.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx2d.textBaseline = "alphabetic";
    ctx2d.textAlign = "left";
    const distStr = String(disturbance ?? 0);
    const vaporStr = String(vapor ?? 0);
    const drawStr = String(drawLeft ?? 0);
    ctx2d.save();
    ctx2d.textAlign = "center";
    ctx2d.fillStyle = "#E53E3E";
    ctx2d.font = `bold 30px ${FONT_FAMILY}`;
    ctx2d.fillText(`WWC每日店铺 ${date}`, CANVAS_WIDTH / 2, BASE_Y + 30);
    ctx2d.restore();
    ctx2d.fillStyle = "#222";
    ctx2d.font = `20px ${FONT_FAMILY}`;
    const ev6Str = String(eventDraw6 ?? 0);
    const ev7Str = String(eventDraw7 ?? 0);
    ctx2d.fillText(`玩家：${userName}`, BASE_X, BASE_Y + 80);
    ctx2d.fillText(`热带扰动：${distStr}｜水汽：${vaporStr}｜剩余抽数：${drawStr}`, BASE_X, BASE_Y + 120);
    ctx2d.fillText(`剩余限时抽数：6星 ${ev6Str}｜7星 ${ev7Str}`, BASE_X, BASE_Y + 158);
    const headerY = BASE_Y + 200;
    ctx2d.save();
    ctx2d.fillStyle = "#000";
    ctx2d.font = `bold 18px ${FONT_FAMILY}`;
    ctx2d.fillText("卡片", BASE_X, headerY);
    ctx2d.textAlign = "center";
    ctx2d.fillText("价格", CANVAS_WIDTH / 2, headerY);
    ctx2d.textAlign = "right";
    ctx2d.fillText("兑换指令", CANVAS_WIDTH - BASE_X, headerY);
    ctx2d.restore();
    ctx2d.beginPath();
    ctx2d.moveTo(BASE_X, headerY + 5);
    ctx2d.lineTo(CANVAS_WIDTH - BASE_X, headerY + 5);
    ctx2d.strokeStyle = "#e5e5e5";
    ctx2d.lineWidth = 2;
    ctx2d.stroke();
    let cardY = headerY + 35;
    shopCards.forEach((card, index) => {
      const cid = card.id || "未知";
      const cname = card.name || "未知卡片";
      const star = card.star || 0;
      const starSymbol = "★".repeat(star) + "☆".repeat(7 - star);
      const leftLimit = String(card.leftLimit ?? 0);
      const price = String(card.price ?? 0);
      ctx2d.save();
      ctx2d.fillStyle = "#333";
      ctx2d.font = `16px ${FONT_FAMILY}`;
      ctx2d.textAlign = "left";
      ctx2d.fillText(`${starSymbol} 【${cid}】${cname}（剩余：${leftLimit}张）`, BASE_X, cardY);
      ctx2d.fillStyle = "#FF0000";
      ctx2d.font = `bold 16px ${FONT_FAMILY}`;
      ctx2d.textAlign = "center";
      ctx2d.fillText(price, CANVAS_WIDTH / 2, cardY);
      ctx2d.fillStyle = "#1890FF";
      ctx2d.font = `16px ${FONT_FAMILY}`;
      ctx2d.textAlign = "right";
      ctx2d.fillText(`WWC升格 ${cid}`, CANVAS_WIDTH - BASE_X, cardY);
      ctx2d.restore();
      cardY += CARD_ITEM_HEIGHT;
      if (index < shopCards.length - 1) {
        ctx2d.beginPath();
        ctx2d.moveTo(BASE_X, cardY - 15);
        ctx2d.lineTo(CANVAS_WIDTH - BASE_X, cardY - 15);
        ctx2d.strokeStyle = "#f5f5f5";
        ctx2d.lineWidth = 1;
        ctx2d.stroke();
      }
    });
    ctx2d.save();
    ctx2d.fillStyle = "#666";
    ctx2d.font = `14px ${FONT_FAMILY}`;
    ctx2d.textAlign = "center";
    ctx2d.fillText("每日限购刷新时间与签到时间一致", CANVAS_WIDTH / 2, CANVAS_HEIGHT - 30);
    ctx2d.restore();
    const buffer = await canvas.toBuffer("image/png");
    ctx.logger.info("店铺图片生成成功 ✅");
    return import_koishi.h.image(buffer, "image/png");
  } catch (err) {
    ctx.logger.error("店铺绘图失败：", err);
    return null;
  }
}
__name(_shop_draw_image, "_shop_draw_image");
async function getUnifiedQQ(ctx, session) {
  const userId = session.userId;
  if (/^\d+$/.test(userId)) return userId;
  const records = await ctx.database.get("user_platform_map", {
    platform_user_id: userId
  });
  if (records.length) return records[0].qq;
  ctx.logger.warn(`用户 ${userId} 未绑定QQ号，将使用原始ID`);
  return userId;
}
__name(getUnifiedQQ, "getUnifiedQQ");
async function _collection_draw_image(ctx, session, titleText, totalText, emptyText, categories, categoryGroup, totalCollected) {
  ctx.logger.info("开始绘制收藏图片（彻底隔离标题影响终极版）");
  try {
    if (!ctx.canvas) return null;
    const ABSOLUTE_X = 100;
    const BASE_Y = 20;
    const CARD_WIDTH = 150;
    const CARD_HEIGHT = 100;
    const CARD_GAP = 20;
    const ROW_MAX = 5;
    const ROW_HEIGHT = CARD_HEIGHT + CARD_GAP;
    const CATE_TITLE_HEIGHT = 40;
    const CATE_PROGRESS_HEIGHT = 30;
    const TITLE_BOTTOM_Y = 90;
    const CATE_TOP_MARGIN = 80;
    const CATE_SPACING = 70;
    const STAR_COLOR = {
      7: "#FF00FF",
      6: "#C00000",
      5: "#FF0000",
      4: "#ED7D31",
      3: "#F7B309",
      2: "#C4D44C",
      1: "#56CA85",
      0: "#33CAFD"
    };
    const getFontFamily2 = /* @__PURE__ */ __name(() => "Microsoft YaHei, SimHei, 黑体, 宋体, sans-serif", "getFontFamily");
    let canvasHeight = TITLE_BOTTOM_Y + CATE_TOP_MARGIN + BASE_Y * 5;
    categories.forEach((cate) => {
      const cardCount = categoryGroup[cate].length;
      const rowCount = Math.ceil(cardCount / ROW_MAX);
      canvasHeight += CATE_TITLE_HEIGHT + CATE_PROGRESS_HEIGHT + rowCount * ROW_HEIGHT + CATE_SPACING;
    });
    canvasHeight = Math.max(canvasHeight, 1500);
    const canvasWidth = 980;
    const canvas = await ctx.canvas.createCanvas(canvasWidth, canvasHeight);
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return null;
    ctx2d.fillStyle = "#ffffff";
    ctx2d.fillRect(0, 0, canvasWidth, canvasHeight);
    ctx2d.textBaseline = "bottom";
    ctx2d.textAlign = "left";
    ctx2d.font = `16px ${getFontFamily2()}`;
    (() => {
      ctx2d.save();
      ctx2d.textAlign = "center";
      ctx2d.font = `bold 28px ${getFontFamily2()}`;
      ctx2d.fillStyle = "#000";
      ctx2d.fillText(titleText, canvasWidth / 2, 55);
      ctx2d.font = `bold 22px ${getFontFamily2()}`;
      ctx2d.fillStyle = "#E53E3E";
      ctx2d.fillText(totalText, canvasWidth / 2, TITLE_BOTTOM_Y);
      ctx2d.restore();
    })();
    if (totalCollected === 0) {
      ctx2d.save();
      ctx2d.textAlign = "center";
      ctx2d.fillStyle = "#666";
      ctx2d.font = `20px ${getFontFamily2()}`;
      ctx2d.fillText(emptyText, canvasWidth / 2, 200);
      ctx2d.restore();
      const buffer2 = await canvas.toBuffer("image/png");
      return import_koishi.h.image(buffer2, "image/png");
    }
    let drawY = TITLE_BOTTOM_Y + CATE_TOP_MARGIN;
    categories.forEach((cate, index) => {
      const cardList = categoryGroup[cate] || [];
      const collectedNum = cardList.filter((c) => c.isCollected).length;
      const totalNum = cardList.length;
      const cateRate = totalNum > 0 ? (collectedNum / totalNum * 100).toFixed(1) : "0.0";
      ctx2d.save();
      ctx2d.textAlign = "left";
      ctx2d.font = `bold 22px ${getFontFamily2()}`;
      ctx2d.fillStyle = "#222";
      const cateTitle = session.text("image.collection.cateTitleFormat", { cate });
      ctx2d.fillText(cateTitle, ABSOLUTE_X, drawY);
      ctx2d.restore();
      drawY += CATE_TITLE_HEIGHT;
      ctx2d.save();
      ctx2d.textAlign = "left";
      ctx2d.font = `20px ${getFontFamily2()}`;
      ctx2d.fillStyle = "#E53E3E";
      const progressText = session.text("image.collection.cateProgress", {
        collected: collectedNum,
        total: totalNum,
        rate: cateRate
      });
      ctx2d.fillText(progressText, ABSOLUTE_X + 20, drawY);
      ctx2d.restore();
      drawY += CATE_PROGRESS_HEIGHT;
      drawY += 8;
      let cardX = ABSOLUTE_X;
      cardList.forEach((card, i) => {
        if (i > 0 && i % ROW_MAX === 0) {
          cardX = ABSOLUTE_X;
          drawY += ROW_HEIGHT;
        }
        ctx2d.fillStyle = "#fff";
        ctx2d.strokeStyle = card.isLimit ? "#FF0000" : "#e5e5e5";
        ctx2d.lineWidth = card.isLimit ? 2 : 1;
        ctx2d.fillRect(cardX, drawY, CARD_WIDTH, CARD_HEIGHT);
        ctx2d.strokeRect(cardX, drawY, CARD_WIDTH, CARD_HEIGHT);
        const cardCenterX = cardX + CARD_WIDTH / 2;
        const cardCenterY = drawY + CARD_HEIGHT / 2;
        ctx2d.save();
        ctx2d.textAlign = "center";
        if (card.isCollected) {
          ctx2d.fillStyle = STAR_COLOR[card.star] || "#333";
          ctx2d.font = `bold 20px ${getFontFamily2()}`;
          const cardName = card.name || "未知";
          if (cardName.includes("&")) {
            const [name1, name2] = cardName.split("&").map((n) => n.trim());
            ctx2d.fillText(name1 || "", cardCenterX, cardCenterY - 20);
            ctx2d.fillText("&", cardCenterX, cardCenterY + 5);
            ctx2d.fillText(name2 || "", cardCenterX, cardCenterY + 30);
          } else {
            const showName = cardName.length > 8 ? cardName.slice(0, 8) : cardName;
            ctx2d.fillText(showName, cardCenterX, cardCenterY + 8);
          }
        } else {
          ctx2d.fillStyle = "#999999";
          ctx2d.font = `bold 28px ${getFontFamily2()}`;
          ctx2d.fillText("？", cardCenterX, cardCenterY + 8);
        }
        ctx2d.restore();
        cardX += CARD_WIDTH + CARD_GAP;
      });
      drawY += (cardList.length > 0 ? CARD_HEIGHT : 0) + CATE_SPACING;
    });
    const buffer = await canvas.toBuffer("image/png");
    ctx.logger.info("收藏图片生成成功（彻底隔离标题影响）✅");
    return import_koishi.h.image(buffer, "image/png");
  } catch (err) {
    ctx.logger.error("收藏绘图失败：", err);
    return null;
  }
}
__name(_collection_draw_image, "_collection_draw_image");
async function _ranking_draw_image(ctx, ranking_list, user_rank, user_collected, show_name, titleText, headerRankText, headerPlayerText, headerCountText, mineText, displayCount = 20) {
  try {
    const img_width = 600;
    const line_height = 32;
    const header = 130;
    const total_height = header + Math.min(ranking_list.length, displayCount) * line_height + 60;
    if (!ctx.canvas) return null;
    const canvas = await ctx.canvas.createCanvas(img_width, total_height);
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return null;
    ctx2d.fillStyle = "#ffffff";
    ctx2d.fillRect(0, 0, img_width, total_height);
    ctx2d.textAlign = "center";
    ctx2d.font = `bold 32px ${getFontFamily()}`;
    ctx2d.fillStyle = "#2a2a2a";
    ctx2d.fillText(titleText, img_width / 2, 50);
    ctx2d.textAlign = "left";
    ctx2d.font = `18px ${getFontFamily()}`;
    ctx2d.fillStyle = "#666666";
    ctx2d.fillText(headerRankText, 60, 95);
    ctx2d.fillText(headerPlayerText, 200, 95);
    ctx2d.fillText(headerCountText, 460, 95);
    const showList = ranking_list.slice(0, displayCount);
    showList.forEach((item, i) => {
      const rank = item[0] ?? "-";
      const name2 = item[1] ?? "未知";
      const cnt = item[2] ?? 0;
      const y = 130 + i * line_height;
      if (rank === 1) {
        ctx2d.fillStyle = "#ffd700";
      } else if (rank === 2) {
        ctx2d.fillStyle = "#c0c0c0";
      } else if (rank === 3) {
        ctx2d.fillStyle = "#cd7f32";
      } else {
        ctx2d.fillStyle = name2 === show_name ? "#ff4444" : "#333333";
      }
      ctx2d.font = `16px ${getFontFamily()}`;
      ctx2d.fillText(`${rank}`, 60, y);
      ctx2d.fillText(`${name2}`, 200, y);
      ctx2d.fillText(`${cnt}`, 460, y);
    });
    ctx2d.textAlign = "center";
    ctx2d.font = `16px ${getFontFamily()}`;
    ctx2d.fillStyle = "#666666";
    ctx2d.fillText(mineText, img_width / 2, total_height - 30);
    const buffer = await canvas.toBuffer("image/png");
    return import_koishi.h.image(buffer, "image/png");
  } catch (err) {
    ctx.logger.error("排行绘图失败", err);
    return null;
  }
}
__name(_ranking_draw_image, "_ranking_draw_image");
async function _do_register(ctx, session, nickname, masterQQ) {
  const qq = await getUnifiedQQ(ctx, session);
  const exist = await ctx.database.get("gacha_user", { qq });
  if (!exist.length) {
    await ctx.database.create("gacha_user", { qq, nickname, status: 0, protect: 0 });
    await session.send(build_msg(session, session.text("tip.register.success")));
  } else {
    await ctx.database.upsert("gacha_user", [{ qq, nickname, status: 0, protect: exist[0].protect }]);
    await session.send(build_msg(session, session.text("tip.register.modify")));
  }
  const notifyText = session.text("sys.notify.register", { qq, nickname });
  if (session.platform === "onebot") {
    try {
      await session.bot.sendPrivateMessage(masterQQ, notifyText);
    } catch (err) {
      ctx.logger.warn(`[注册通知] 向主人 ${masterQQ} 发送私聊通知失败（注册已完成）：${err?.message || err}`);
    }
  } else {
    const records = await ctx.database.get("user_platform_map", {
      qq: masterQQ,
      platform: session.platform
    });
    if (!records.length) {
      ctx.logger.warn(`主人 ${masterQQ} 在当前平台 ${session.platform} 未绑定，无法发送私聊通知（注册已完成）`);
      return;
    }
    let notified = false;
    for (const record of records) {
      try {
        await session.bot.sendPrivateMessage(record.platform_user_id, notifyText);
        notified = true;
        break;
      } catch (err) {
        ctx.logger.warn(`[注册通知] 向主人 ${masterQQ} 的 ${record.platform_user_id} 发送私聊通知失败：${err?.message || err}`);
      }
    }
    if (!notified) {
      ctx.logger.warn(`[注册通知] 主人 ${masterQQ} 在当前平台 ${session.platform} 的所有映射均发送失败（注册已完成，请在当前 Bot 下私聊发送 WWC绑定QQ ${masterQQ} 更新映射）`);
    }
  }
}
__name(_do_register, "_do_register");
async function _do_check(ctx, session, check_qq, masterQQ, all) {
  const userId = session.userId;
  const isNumeric = /^\d+$/.test(userId);
  let userQQ = userId;
  if (!isNumeric) {
    const records = await ctx.database.get("user_platform_map", {
      platform_user_id: userId
    });
    if (records.length) userQQ = records[0].qq;
  }
  if (userQQ !== masterQQ) {
    return await session.send(build_msg(session, session.text("error.common.noPermission")));
  }
  if (all) {
    const pendingUsers = await ctx.database.get("gacha_user", { status: 0 });
    if (pendingUsers.length === 0) {
      return await session.send(build_msg(session, "当前没有待审核的用户。"));
    }
    for (const user of pendingUsers) {
      await ctx.database.upsert("gacha_user", [{
        qq: user.qq,
        status: 1,
        protect: user.protect
        // nickname 保持不变
      }]);
    }
    const nameList = pendingUsers.map((u) => `${u.qq}（${u.nickname}）`).join("\n");
    await session.send(build_msg(session, `✅ 已通过 ${pendingUsers.length} 位用户的审核：
${nameList}`));
    return;
  }
  if (!check_qq) {
    return await session.send(build_msg(session, "请指定要审核的QQ号，或使用 -a 全部通过"));
  }
  const exist = await ctx.database.get("gacha_user", { qq: check_qq });
  if (!exist.length) {
    return await session.send(build_msg(session, session.text("error.common.notRegister")));
  }
  if (exist[0].status === 1) {
    return await session.send(build_msg(session, `用户 ${check_qq} 已审核通过，无需重复操作。`));
  }
  await ctx.database.upsert("gacha_user", [{ qq: check_qq, status: 1, protect: exist[0].protect }]);
  await session.send(build_msg(session, session.text("tip.check.success")));
}
__name(_do_check, "_do_check");
async function _do_sign(ctx, session, signResetHour, signResetMinute) {
  const qq = await getUnifiedQQ(ctx, session);
  const user = await ctx.database.get("gacha_user", { qq });
  if (!user.length) {
    await session.send(build_msg(session, session.text("error.common.notRegister")));
    return;
  }
  const now = /* @__PURE__ */ new Date();
  let resetHour = signResetHour ?? 0;
  let resetMinute = signResetMinute ?? 0;
  let todayDate = new Date(now);
  todayDate.setHours(resetHour, resetMinute, 0, 0);
  if (now < todayDate) {
    todayDate.setDate(todayDate.getDate() - 1);
  }
  const today = todayDate.getFullYear() + String(todayDate.getMonth() + 1).padStart(2, "0") + String(todayDate.getDate()).padStart(2, "0");
  const nowFullTime = today + String(now.getHours()).padStart(2, "0") + String(now.getMinutes()).padStart(2, "0") + String(now.getSeconds()).padStart(2, "0");
  const signRecords = await ctx.database.get("gacha_user_sign", { qq });
  if (signRecords.length > 0) {
    const last = signRecords[0].last_sign_time;
    if (last.slice(0, 8) === today) {
      await session.send(build_msg(session, session.text("error.sign.hasSigned")));
      return;
    }
  }
  const SIGN_DRAW_COUNT = 40;
  const userAsset = await ctx.database.get("gacha_user_draw_count", { qq });
  const newDrawCount = (userAsset[0]?.draw_count ?? 0) + SIGN_DRAW_COUNT;
  await ctx.database.upsert("gacha_user_draw_count", [{
    qq,
    draw_count: newDrawCount,
    tropical_disturbance: userAsset[0]?.tropical_disturbance ?? 0,
    water_vapor: userAsset[0]?.water_vapor ?? 0,
    no_6star_draws: userAsset[0]?.no_6star_draws ?? 0,
    no_7star_draws: userAsset[0]?.no_7star_draws ?? 0
  }]);
  await ctx.database.upsert("gacha_user_sign", [{
    qq,
    last_sign_time: nowFullTime
  }]);
  await session.send(build_msg(
    session,
    `${session.text("tip.sign.success")}
${session.text("tip.sign.getDraw", { count: SIGN_DRAW_COUNT, left: newDrawCount })}`
  ));
}
__name(_do_sign, "_do_sign");
async function _do_add_card(ctx, session, card_lines, masterQQ) {
  const userQQ = await getUnifiedQQ(ctx, session);
  if (userQQ !== masterQQ) {
    return await session.send(build_msg(session, session.text("error.common.noPermission")));
  }
  let success = 0, repeat = 0, error = 0;
  for (const line of card_lines) {
    const info = line.trim().split(/\s+/);
    if (info.length !== 4) {
      error++;
      continue;
    }
    const [card_id, card_name, card_star_str, category] = info;
    const card_star = parseInt(card_star_str);
    if (isNaN(card_star)) {
      error++;
      continue;
    }
    const exist = await ctx.database.get("gacha_card_pool", { card_id });
    if (exist.length) {
      repeat++;
      continue;
    }
    await ctx.database.create("gacha_card_pool", { card_id, card_name, card_star, category });
    success++;
  }
  await session.send(build_msg(
    session,
    // 原硬编码：`✅ 卡片信息录入完成！\n成功：${success} 条\n重复：${repeat} 条\n错误：${error} 条`
    session.text("tip.addCard.success", { success, repeat, error })
    // 本地化替换
  ));
}
__name(_do_add_card, "_do_add_card");
async function _do_draw(ctx, session, draw_times, star7Threshold, star6Threshold, star6Prob, luckyConfig) {
  const qq = await getUnifiedQQ(ctx, session);
  const user = await ctx.database.get("gacha_user", { qq });
  if (!user.length) return await session.send(build_msg(session, session.text("error.common.notRegister")));
  const showName = user[0].status === 1 ? user[0].nickname : qq;
  if (!Number.isInteger(draw_times) || draw_times < 1 || draw_times > 20) {
    return await session.send(build_msg(session, session.text("error.draw.count.invalid")));
  }
  const userCount = await ctx.database.get("gacha_user_draw_count", { qq });
  const haveDraw = userCount.length ? userCount[0].draw_count : 0;
  if (haveDraw < draw_times) {
    const leftDraw = haveDraw || 0;
    return await session.send(build_msg(session, session.text("error.draw.count.notEnough", {
      count: draw_times.toString(),
      // 数字转字符串
      left: leftDraw.toString()
      // 同理
    })));
  }
  const allCards = await ctx.database.get("gacha_card_pool", {});
  if (allCards.length === 0) {
    return await session.send(build_msg(session, session.text("error.draw.poolEmpty")));
  }
  const starCardMap = {
    0: [],
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
    7: []
  };
  allCards.forEach((card) => {
    if (starCardMap[card.card_star] !== void 0) {
      starCardMap[card.card_star].push(card);
    }
  });
  const GACHA_STAR_PROB = parseStarConfig(ctx, luckyConfig.normalStarProbs, 8, [30, 25, 20, 15, 7.5, 2, 0.4, 0.1], "普通抽卡星级概率");
  const STAR_TO_DISTURBANCE = { 0: 0, 1: 0, 2: 0, 3: 1, 4: 5, 5: 20, 6: 100, 7: 500 };
  const INIT_WATER_VAPOR = { 0: 50, 1: 100, 2: 150, 3: 200, 4: 500, 5: 1e3, 6: 2e3, 7: 5e3 };
  const UPGRADE_WATER_VAPOR = { 0: 25, 1: 50, 2: 75, 3: 100, 4: 200, 5: 500, 6: 1e3, 7: 2e3 };
  const GUARANTEE = {
    star7Threshold,
    star6Threshold,
    star6Prob
  };
  const drawResult = [];
  let disturbanceTotal = 0;
  let waterVaporTotal = 0;
  let isUpgrade = false;
  let no6star = userCount.length ? userCount[0].no_6star_draws : 0;
  let no7star = userCount.length ? userCount[0].no_7star_draws : 0;
  const highStarCards = [];
  const luckyTotal = { disturbance: 0, vapor: 0, hits: [] };
  for (let i = 0; i < draw_times; i++) {
    let selectedStar;
    let guarantee = false;
    if (no7star >= GUARANTEE.star7Threshold) {
      selectedStar = 7;
      guarantee = true;
    } else if (no6star >= GUARANTEE.star6Threshold) {
      const rand = Math.random() * 100;
      selectedStar = rand <= GUARANTEE.star6Prob ? 6 : 7;
      guarantee = true;
    } else {
      const pool = [];
      for (const [star, prob] of Object.entries(GACHA_STAR_PROB)) {
        const weight = Math.floor(prob * 10);
        for (let j = 0; j < weight; j++) pool.push(+star);
      }
      do {
        selectedStar = pool[Math.floor(Math.random() * pool.length)];
      } while (!starCardMap[selectedStar]?.length);
    }
    const cardList = starCardMap[selectedStar];
    const card = cardList[Math.floor(Math.random() * cardList.length)];
    if (selectedStar === 6 || selectedStar === 7) {
      highStarCards.push({
        star: selectedStar,
        name: card.card_name,
        id: card.card_id
      });
    }
    drawResult.push({ star: selectedStar, cid: card.card_id, name: card.card_name });
    const userCard = await ctx.database.get("gacha_user_card", { qq, card_id: card.card_id });
    if (!userCard.length) {
      await ctx.database.upsert("gacha_user_card", [{
        qq,
        card_id: card.card_id,
        card_level: 0
      }]);
      waterVaporTotal += INIT_WATER_VAPOR[selectedStar];
      ctx.logger.info(`[普通抽卡] ${showName}(${qq}) 第${i + 1}抽 新增卡片：${card.card_id} ${card.card_name}，等级0`);
    } else {
      const currentLevel = userCard[0].card_level;
      if (currentLevel < CARD_LEVEL_MAX) {
        await ctx.database.upsert("gacha_user_card", [{
          id: userCard[0].id,
          qq,
          card_id: card.card_id,
          card_level: currentLevel + 1
        }]);
        isUpgrade = true;
        waterVaporTotal += UPGRADE_WATER_VAPOR[selectedStar];
        ctx.logger.info(`[普通抽卡] ${showName}(${qq}) 第${i + 1}抽 卡片升级：${card.card_id}，等级${currentLevel}→${currentLevel + 1}`);
      } else {
        const d = STAR_TO_DISTURBANCE[selectedStar];
        if (d > 0) disturbanceTotal += d;
        const v = MAXED_STAR_TO_VAPOR[selectedStar] || 0;
        if (v > 0) waterVaporTotal += v;
        if (d > 0) {
          ctx.logger.info(`[普通抽卡] ${showName}(${qq}) 第${i + 1}抽 卡片满级：${card.card_id}，转化为${d}热带扰动`);
        } else if (v > 0) {
          ctx.logger.info(`[普通抽卡] ${showName}(${qq}) 第${i + 1}抽 卡片满级：${card.card_id}，转化为${v}水汽`);
        }
      }
    }
    if (rollSuperLucky(luckyConfig, luckyTotal)) {
      ctx.logger.info(`[普通抽卡] ${showName}(${qq}) 第${i + 1}抽触发超级幸运`);
    }
    if (guarantee) {
      if (selectedStar === 7) {
        no7star = 0;
        no6star++;
      } else {
        no6star = 0;
        no7star++;
      }
    } else {
      if (selectedStar === 7) {
        no6star++;
        no7star = 0;
      } else if (selectedStar === 6) {
        no6star = 0;
        no7star++;
      } else {
        no6star++;
        no7star++;
      }
    }
  }
  await ctx.database.upsert("gacha_user_draw_count", [{
    qq,
    draw_count: haveDraw - draw_times,
    tropical_disturbance: (userCount.length ? userCount[0].tropical_disturbance : 0) + disturbanceTotal + luckyTotal.disturbance,
    water_vapor: (userCount.length ? userCount[0].water_vapor : 0) + waterVaporTotal + luckyTotal.vapor,
    no_6star_draws: no6star,
    no_7star_draws: no7star
  }]);
  ctx.logger.info(`[普通抽卡] ${showName}(${qq}) 抽卡${draw_times}次，剩余${haveDraw - draw_times}，水汽+${waterVaporTotal}，热带扰动+${disturbanceTotal}，超级幸运：扰动+${luckyTotal.disturbance}、水汽+${luckyTotal.vapor}`);
  const luckyWillSend = luckyTotal.disturbance > 0 || luckyTotal.vapor > 0;
  const fixedCount = 1 + (luckyWillSend ? 1 : 0) + announcementSendCount(session);
  let msg = session.text("tip.draw.complete", { name: showName });
  msg += "\n";
  drawResult.forEach((item) => {
    const star = get_star_symbol(item.star);
    msg += `${star} ${item.cid} ${item.name}
`;
  });
  let info = "";
  if (isUpgrade) info += session.text("tip.draw.upgrade");
  info += session.text("tip.draw.vapor", { vapor: waterVaporTotal + luckyTotal.vapor });
  info += session.text("tip.draw.disturb", { disturbanceTotal: disturbanceTotal + luckyTotal.disturbance });
  info += "\n" + session.text("tip.draw.left", { left: haveDraw - draw_times });
  if (info) msg += "\n" + info.replace(/；$/, "");
  await sendHighStarBroadcast(
    ctx,
    session,
    showName,
    highStarCards.map((c) => ({ star: c.star, id: c.id, name: c.name })),
    fixedCount
  );
  await session.send(build_msg(session, msg));
  await sendSuperLucky(ctx, session, luckyTotal);
}
__name(_do_draw, "_do_draw");
async function _do_warehouse(ctx, session) {
  const qq = await getUnifiedQQ(ctx, session);
  const user = await ctx.database.get("gacha_user", { qq });
  if (!user.length) return await session.send(build_msg(session, session.text("error.common.notRegister")));
  const show_name = user[0].status === 1 ? user[0].nickname : qq;
  const userCards = await ctx.database.get("gacha_user_card", { qq });
  const cardPool = await ctx.database.get("gacha_card_pool", {});
  const enrichedCards = userCards.map((uc) => {
    const cardInfo = cardPool.find((c) => c.card_id === uc.card_id);
    return {
      card_level: uc.card_level,
      card_id: uc.card_id,
      card_name: cardInfo?.card_name || "未知",
      card_star: cardInfo?.card_star ?? 0
    };
  });
  enrichedCards.sort((a, b) => {
    if (a.card_star !== b.card_star) return b.card_star - a.card_star;
    return a.card_id.localeCompare(b.card_id);
  });
  const titleText = session.text("image.warehouse.title", { name: show_name });
  const emptyText = session.text("image.warehouse.empty");
  const img_base64 = await _warehouse_draw_image(ctx, userCards, show_name, titleText, emptyText);
  if (!img_base64) return await session.send(build_msg(session, session.text("error.common.imageGenerate")));
  await session.send(img_base64);
}
__name(_do_warehouse, "_do_warehouse");
async function _do_upgrade(ctx, session, card_ids, signResetHour, signResetMinute) {
  const qq = await getUnifiedQQ(ctx, session);
  const user = await ctx.database.get("gacha_user", { qq });
  if (!user.length) return await session.send(build_msg(session, session.text("error.common.notRegister")));
  if (!card_ids.length) return await session.send(build_msg(session, session.text("error.upgrade.paramInvalid")));
  ctx.logger.info(`[升格] ${qq} 请求兑换卡片：${card_ids.join(",")}`);
  const cid_count = {};
  card_ids.forEach((cid) => {
    cid_count[cid] = (cid_count[cid] || 0) + 1;
  });
  const now = /* @__PURE__ */ new Date();
  let resetHour = signResetHour ?? 0;
  let resetMinute = signResetMinute ?? 0;
  let todayDate = new Date(now);
  todayDate.setHours(resetHour, resetMinute, 0, 0);
  if (now < todayDate) {
    todayDate.setDate(todayDate.getDate() - 1);
  }
  const today = `${todayDate.getFullYear()}${String(todayDate.getMonth() + 1).padStart(2, "0")}${String(todayDate.getDate()).padStart(2, "0")}`;
  ctx.logger.info(`[升格] ${qq} 使用店铺日期：${today}`);
  let total_cost = 0;
  const shop_card_info = [];
  const skippedMaxed = [];
  const skippedLimit = [];
  const [shopCards, cardPool] = await Promise.all([
    getShopRowsByDate(ctx, today),
    ctx.database.get("gacha_card_pool", {})
  ]);
  ctx.logger.info(`[升格] 当前店铺卡片:`, shopCards.map((s) => s.card_id));
  for (const [cid, num] of Object.entries(cid_count)) {
    const shopCard = shopCards.find((sc) => String(sc.card_id) === String(cid));
    if (!shopCard) {
      ctx.logger.warn(`[升格失败] 卡片 ${cid} 不在店铺中`);
      return await session.send(build_msg(session, session.text("error.upgrade.cardNotInShop", { cid })));
    }
    const cardInfo = cardPool.find((cp) => String(cp.card_id) === String(cid));
    if (!cardInfo) {
      return await session.send(build_msg(session, session.text("error.upgrade.cardNotInPool", { cid })));
    }
    const ownedCards = await ctx.database.get("gacha_user_card", { qq, card_id: cid });
    const ownedLevel = ownedCards.length ? Math.max(...ownedCards.map((c) => c.card_level ?? 0)) : -1;
    const maxBuyable = CARD_LEVEL_MAX - ownedLevel;
    if (maxBuyable <= 0) {
      ctx.logger.info(`[升格跳过] ${qq} 的卡片 ${cid} 已满级（${ownedLevel}），本次跳过`);
      skippedMaxed.push(String(cid));
      continue;
    }
    let buyNum = Math.min(num, maxBuyable);
    if (buyNum < num) {
      ctx.logger.info(`[升格裁剪] ${qq} 的卡片 ${cid} 请求 ${num} 张，超出可升级次数 ${maxBuyable}，本次按 ${buyNum} 张成交`);
    }
    const remaining = Math.max(0, shopCard.server_limit - shopCard.server_bought);
    if (remaining <= 0) {
      ctx.logger.info(`[升格跳过] ${qq} 的卡片 ${cid} 全服限购已售罄，本次跳过`);
      skippedLimit.push(String(cid));
      continue;
    }
    if (buyNum > remaining) {
      ctx.logger.info(`[升格裁剪] ${qq} 的卡片 ${cid} 请求 ${buyNum} 张，全服仅剩 ${remaining} 次，本次按 ${remaining} 张成交`);
      buyNum = remaining;
    }
    for (let i = 0; i < buyNum; i++) {
      shop_card_info.push({
        id: shopCard.id,
        card_id: shopCard.card_id,
        card_name: cardInfo.card_name,
        card_star: shopCard.card_star,
        price: shopCard.price,
        server_bought: shopCard.server_bought,
        server_limit: shopCard.server_limit
      });
      total_cost += shopCard.price;
    }
  }
  if (!shop_card_info.length) {
    ctx.logger.info(`[升格] ${qq} 请求兑换的卡片均不可购买，满级跳过：${skippedMaxed.join(",") || "无"}，售罄跳过：${skippedLimit.join(",") || "无"}`);
    let noneMsg = session.text("error.upgrade.noneAvailable");
    if (skippedMaxed.length) noneMsg += "\n" + session.text("tip.upgrade.skippedMaxed", { cids: skippedMaxed.join("、") });
    if (skippedLimit.length) noneMsg += "\n" + session.text("tip.upgrade.skippedLimit", { cids: skippedLimit.join("、") });
    return await session.send(build_msg(session, noneMsg));
  }
  const user_asset = await ctx.database.get("gacha_user_draw_count", { qq });
  const user_disturbance = user_asset.length ? user_asset[0].tropical_disturbance ?? 0 : 0;
  if (user_disturbance < total_cost) {
    return await session.send(build_msg(session, session.text("error.upgrade.disturb.notEnough", { have: user_disturbance, need: total_cost })));
  }
  const STAR_TO_DISTURBANCE = { 0: 0, 1: 0, 2: 0, 3: 1, 4: 5, 5: 20, 6: 100, 7: 500 };
  const INIT_WATER_VAPOR = { 0: 50, 1: 100, 2: 150, 3: 200, 4: 500, 5: 1e3, 6: 2e3, 7: 5e3 };
  const UPGRADE_WATER_VAPOR = { 0: 25, 1: 50, 2: 75, 3: 100, 4: 200, 5: 500, 6: 1e3, 7: 2e3 };
  const upgrade_result = [];
  let is_upgrade = false, disturbance_total = 0, water_vapor_total = 0;
  const boughtUsed = {};
  for (const card of shop_card_info) {
    const star_symbol = get_star_symbol(card.card_star);
    upgrade_result.push([star_symbol, card.card_id, card.card_name]);
    const user_card = await ctx.database.get("gacha_user_card", { qq, card_id: card.card_id });
    let consumeLimit = true;
    if (!user_card.length) {
      await ctx.database.upsert("gacha_user_card", [{ qq, card_id: card.card_id, card_level: 0 }]);
      water_vapor_total += INIT_WATER_VAPOR[card.card_star];
    } else {
      const topCard = user_card.reduce((a, b) => (b.card_level ?? 0) > (a.card_level ?? 0) ? b : a);
      if ((topCard.card_level ?? 0) < CARD_LEVEL_MAX) {
        await ctx.database.upsert("gacha_user_card", [{
          id: topCard.id,
          qq,
          card_id: card.card_id,
          card_level: (topCard.card_level ?? 0) + 1
        }]);
        is_upgrade = true;
        water_vapor_total += UPGRADE_WATER_VAPOR[card.card_star];
      } else {
        consumeLimit = false;
        const d = STAR_TO_DISTURBANCE[card.card_star];
        if (d > 0) disturbance_total += d;
        ctx.logger.info(`[升格] ${qq} 的卡片 ${card.card_id} 已满级，折算扰动 ${d}，本次不占用全服限购`);
      }
    }
    const cidKey = String(card.card_id);
    const usedNow = (boughtUsed[cidKey] ?? 0) + (consumeLimit ? 1 : 0);
    boughtUsed[cidKey] = usedNow;
    const shopRow = {
      shop_date: today,
      card_id: card.card_id,
      card_star: card.card_star,
      price: card.price,
      server_limit: card.server_limit,
      server_bought: card.server_bought + usedNow
    };
    await ctx.database.upsert("gacha_shop_daily", [
      card.id != null ? { id: card.id, ...shopRow } : { ...shopRow }
    ]);
  }
  await ctx.database.upsert("gacha_user_draw_count", [{
    qq,
    tropical_disturbance: user_disturbance - total_cost + disturbance_total,
    water_vapor: (user_asset.length ? user_asset[0].water_vapor : 0) + water_vapor_total
  }]);
  let msg = session.text("tip.upgrade.success") + "\n";
  msg += upgrade_result.map(([s, cid, cname]) => `${s} ${cid} ${cname}`).join("\n");
  msg += "\n" + session.text("tip.upgrade.cost", { total_cost });
  msg += "\n" + session.text("tip.upgrade.water", { water_vapor_total });
  msg += "\n" + session.text("tip.upgrade.disturb", { disturbance_total });
  if (skippedMaxed.length) {
    msg += "\n" + session.text("tip.upgrade.skippedMaxed", { cids: skippedMaxed.join("、") });
  }
  if (skippedLimit.length) {
    msg += "\n" + session.text("tip.upgrade.skippedLimit", { cids: skippedLimit.join("、") });
  }
  ctx.logger.info(`用户${qq}升格兑换完成：消耗热带扰动${total_cost}，获得水汽${water_vapor_total}、热带扰动${disturbance_total}，跳过已满级卡片：${skippedMaxed.join(",") || "无"}，跳过售罄卡片：${skippedLimit.join(",") || "无"}`);
  await session.send(build_msg(session, msg));
}
__name(_do_upgrade, "_do_upgrade");
async function _do_exchange(ctx, session, exchange_num, limit, vaporPerDraw) {
  const qq = await getUnifiedQQ(ctx, session);
  const todayStart = new Date((/* @__PURE__ */ new Date()).toLocaleDateString()).getTime();
  if (!Number.isInteger(exchange_num) || exchange_num < 1 || exchange_num > 40) {
    ctx.logger.warn(`[普通兑换抽数] 玩家${qq}兑换失败：次数非法（${exchange_num}抽）`);
    return await session.send(build_msg(session, session.text("error.exchange.count.invalid")));
  }
  const user = await ctx.database.get("gacha_user", { qq });
  if (!user.length) {
    return await session.send(build_msg(session, session.text("error.common.notRegister")));
  }
  const exchangeRecord = await ctx.database.get("gacha_user_exchange", {
    qq,
    create_at: { $gte: todayStart }
    // 按今日时间戳筛选
  });
  const usedToday = exchangeRecord.length ? exchangeRecord[0].count : 0;
  const totalApply = usedToday + exchange_num;
  if (totalApply > limit) {
    const left = limit - usedToday;
    ctx.logger.warn(`[普通兑换抽数] 玩家${qq}兑换失败：今日超限（已兑${usedToday}抽，申请${exchange_num}抽，上限${limit}抽）`);
    return await session.send(build_msg(
      session,
      session.text("error.exchange.dailyLimit", { used: usedToday, apply: exchange_num, limit, left })
    ));
  }
  const asset = await ctx.database.get("gacha_user_draw_count", { qq });
  const currentVapor = asset[0]?.water_vapor ?? 0;
  const totalCost = exchange_num * vaporPerDraw;
  if (currentVapor < totalCost) {
    ctx.logger.warn(`[普通兑换抽数] 玩家${qq}兑换失败：水汽不足（拥有${currentVapor}，需${totalCost}）`);
    return await session.send(build_msg(
      session,
      session.text("error.exchange.vapor.notEnough", { need: totalCost, have: currentVapor })
    ));
  }
  const newDrawCount = (asset[0]?.draw_count ?? 0) + exchange_num;
  const newVapor = currentVapor - totalCost;
  await ctx.database.upsert("gacha_user_draw_count", [{
    qq,
    water_vapor: newVapor,
    draw_count: newDrawCount,
    tropical_disturbance: asset[0]?.tropical_disturbance ?? 0,
    no_6star_draws: asset[0]?.no_6star_draws ?? 0,
    no_7star_draws: asset[0]?.no_7star_draws ?? 0
  }]);
  ctx.logger.info(`[普通兑换抽数] 玩家${qq}资产更新：水汽${currentVapor}→${newVapor}（扣减${totalCost}），抽数${asset[0]?.draw_count ?? 0}→${newDrawCount}`);
  await ctx.database.upsert("gacha_user_exchange", [{
    qq,
    create_at: todayStart,
    // 统一用今日0点时间戳作为分组键
    count: totalApply
  }]);
  const leftToday = Math.max(0, limit - totalApply);
  await session.send(build_msg(
    session,
    `${session.text("tip.exchange.success")}
${session.text("tip.exchange.info", {
      count: exchange_num,
      cost: totalCost,
      used: totalApply,
      limit,
      left: leftToday
    })}`
  ));
  ctx.logger.info(`[普通兑换抽数] 玩家${qq}兑换成功：获得${exchange_num}抽，今日剩余${leftToday}抽`);
}
__name(_do_exchange, "_do_exchange");
var DEFAULT_COLLECTION_PART1_PATTERN = "^([2-9]\\d{3}|\\d{5,})$";
var DEFAULT_COLLECTION_PART2_PATTERN = "^(\\d{1,3}|1\\d{3})$";
function compileCollectionPatterns(ctx, part1, part2) {
  const compile = /* @__PURE__ */ __name((pattern, fallback, label) => {
    const source = (pattern ?? "").trim() || fallback;
    try {
      return new RegExp(source);
    } catch (e) {
      ctx.logger.warn(`收藏图${label}分类正则无效（${source}），已回退默认规则`);
      return new RegExp(fallback);
    }
  }, "compile");
  return {
    part1: compile(part1, DEFAULT_COLLECTION_PART1_PATTERN, "1"),
    part2: compile(part2, DEFAULT_COLLECTION_PART2_PATTERN, "2")
  };
}
__name(compileCollectionPatterns, "compileCollectionPatterns");
async function _do_collection(ctx, session, part, patterns) {
  const partPatterns = patterns ?? compileCollectionPatterns(ctx);
  ctx.logger.info(`收到指令：WWC收藏${part ?? ""}（含限定卡+灰色占位）`);
  try {
    const qq = await getUnifiedQQ(ctx, session);
    const user = await ctx.database.get("gacha_user", { qq });
    if (!user.length) return await session.send(import_koishi.h.text(session.text("error.common.notRegister")));
    const show_name = user[0].status === 1 ? user[0].nickname : qq;
    const userCards = await ctx.database.get("gacha_user_card", { qq });
    const userCardIds = new Set(userCards.map((uc) => uc.card_id));
    const [normalCards, eventCards] = await Promise.all([
      ctx.database.get("gacha_card_pool", {}),
      ctx.database.get("gacha_event_pool", {})
    ]);
    const allCardMap = /* @__PURE__ */ new Map();
    normalCards.forEach((c) => {
      if (!allCardMap.has(c.card_id)) {
        allCardMap.set(c.card_id, {
          id: c.card_id,
          name: c.card_name,
          star: c.card_star,
          category: c.category || "未分类",
          isLimit: false
        });
      }
    });
    eventCards.forEach((c) => {
      if (!allCardMap.has(c.card_id)) {
        allCardMap.set(c.card_id, {
          id: c.card_id,
          name: unescapeHtml(c.card_name),
          star: c.card_star,
          category: c.card_type || "限时分类",
          isLimit: true
        });
      }
    });
    const allCards = Array.from(allCardMap.values());
    const isTargetCategory = /* @__PURE__ */ __name((cate) => {
      if (!part) return true;
      const c = cate || "";
      if (part === 1) return partPatterns.part1.test(c);
      if (part === 2) return partPatterns.part2.test(c);
      return !partPatterns.part1.test(c) && !partPatterns.part2.test(c);
    }, "isTargetCategory");
    const partCards = allCards.filter((c) => isTargetCategory(c.category));
    const totalAll = partCards.length;
    const totalCollected = partCards.filter((c) => userCardIds.has(c.id)).length;
    const totalRate = totalAll > 0 ? (totalCollected / totalAll * 100).toFixed(1) : "0.0";
    const categoryGroup = {};
    partCards.forEach((card) => {
      const cate = card.category || "未分类";
      if (!categoryGroup[cate]) categoryGroup[cate] = [];
      categoryGroup[cate].push({
        ...card,
        isCollected: userCardIds.has(card.id)
        // 标记是否收集，用于灰色？
      });
    });
    const categories = Object.keys(categoryGroup).sort();
    const titleKey = part === 1 ? "image.collection.title1" : part === 2 ? "image.collection.title2" : part === 3 ? "image.collection.title3" : "image.collection.title";
    const titleText = session.text(titleKey, { showName: show_name });
    const totalText = session.text("image.collection.totalProgress", {
      collected: totalCollected,
      total: totalAll,
      rate: totalRate
    });
    const emptyText = session.text("image.collection.emptyText");
    const img = await _collection_draw_image(
      ctx,
      session,
      titleText,
      totalText,
      emptyText,
      categories,
      categoryGroup,
      totalCollected
    );
    if (!img) return await session.send(import_koishi.h.text(session.text("error.common.imageGenerate")));
    await session.send(img);
  } catch (e) {
    ctx.logger.error("WWC收藏执行异常：", e);
    await session.send(import_koishi.h.text(session.text("error.collection.fail")));
  }
}
__name(_do_collection, "_do_collection");
async function _do_shop(ctx, session, signResetHour, signResetMinute, dailyLimit = 5) {
  ctx.logger.info("收到指令：WWC店铺（按签到时间刷新版）");
  try {
    const qq = await getUnifiedQQ(ctx, session);
    const user = await ctx.database.get("gacha_user", { qq });
    if (!user.length) return await session.send(import_koishi.h.text(session.text("error.common.notRegister")));
    const showName = user[0].status === 1 ? user[0].nickname : qq;
    const perCardLimit = Math.max(1, Math.floor(dailyLimit) || 5);
    const now = /* @__PURE__ */ new Date();
    let resetHour = signResetHour ?? 0;
    let resetMinute = signResetMinute ?? 0;
    let todayDate = new Date(now);
    todayDate.setHours(resetHour, resetMinute, 0, 0);
    if (now < todayDate) {
      todayDate.setDate(todayDate.getDate() - 1);
    }
    const today = `${todayDate.getFullYear()}${String(todayDate.getMonth() + 1).padStart(2, "0")}${String(todayDate.getDate()).padStart(2, "0")}`;
    let todayShop = await getShopRowsByDate(ctx, today);
    if (todayShop.length === 0) {
      const [sevenStarCards, sixStarCards, fiveStarCards] = await Promise.all([
        ctx.database.get("gacha_card_pool", { card_star: 7 }),
        ctx.database.get("gacha_card_pool", { card_star: 6 }),
        ctx.database.get("gacha_card_pool", { card_star: 5 })
      ]);
      if (sevenStarCards.length < 4 || sixStarCards.length < 6 || fiveStarCards.length < 10) {
        return await session.send(import_koishi.h.text(session.text("error.shop.cardNotEnough")));
      }
      const selected7 = sevenStarCards.sort(() => Math.random() - 0.5).slice(0, 4);
      const selected6 = sixStarCards.sort(() => Math.random() - 0.5).slice(0, 6);
      const selected5 = fiveStarCards.sort(() => Math.random() - 0.5).slice(0, 10);
      const allCards = Array.from(
        new Map([...selected7, ...selected6, ...selected5].map((c) => [String(c.card_id), c])).values()
      );
      const SHOP_PRICE_BASE = { 7: 800, 6: 200, 5: 20 };
      const SHOP_PRICE_RANGE = { 7: 80, 6: 30, 5: 0 };
      for (const card of allCards) {
        const basePrice = SHOP_PRICE_BASE[card.card_star] ?? 10;
        const range = SHOP_PRICE_RANGE[card.card_star] ?? 0;
        const randomPrice = range > 0 ? basePrice + Math.floor(Math.random() * (range * 2 + 1)) - range : basePrice;
        const nextId = await getNextId(ctx, "gacha_shop_daily");
        await ctx.database.create("gacha_shop_daily", {
          id: nextId,
          shop_date: today,
          card_id: card.card_id,
          card_star: card.card_star,
          price: randomPrice,
          server_bought: 0,
          server_limit: perCardLimit
        });
      }
      todayShop = await getShopRowsByDate(ctx, today);
    }
    const pool = await ctx.database.get("gacha_card_pool", {});
    const poolMap = new Map(pool.map((p) => [p.card_id, p]));
    const shopCardList = todayShop.map((item) => {
      const card = poolMap.get(item.card_id);
      const limit = item.server_limit ?? perCardLimit;
      const bought = item.server_bought ?? 0;
      return {
        id: item.card_id,
        name: card?.card_name || "未知",
        star: item.card_star,
        price: item.price,
        leftLimit: Math.max(0, limit - bought)
      };
    });
    shopCardList.sort((a, b) => b.star - a.star || String(a.id).localeCompare(String(b.id)));
    const userAsset = await ctx.database.get("gacha_user_draw_count", { qq });
    const dist = userAsset[0]?.tropical_disturbance ?? 0;
    const vapor = userAsset[0]?.water_vapor ?? 0;
    const drawLeft = userAsset[0]?.draw_count ?? 0;
    const eventDraw = await ctx.database.get("gacha_user_event_draw", { qq });
    const eventDraw6 = eventDraw[0]?.draw6 ?? 0;
    const eventDraw7 = eventDraw[0]?.draw7 ?? 0;
    const img = await _shop_draw_image(
      ctx,
      session,
      showName,
      today,
      dist,
      vapor,
      drawLeft,
      0,
      0,
      shopCardList,
      eventDraw6,
      eventDraw7
    );
    if (!img) return await session.send(import_koishi.h.text(session.text("error.common.imageGenerate")));
    await session.send(img);
  } catch (e) {
    ctx.logger.error("WWC店铺报错：", e);
    await session.send(import_koishi.h.text("店铺加载失败"));
  }
}
__name(_do_shop, "_do_shop");
async function _do_ranking(ctx, session, displayCount = 20) {
  ctx.logger.info("WWC排名1 开始执行");
  try {
    const qq = await getUnifiedQQ(ctx, session);
    const user = await ctx.database.get("gacha_user", { qq });
    if (!user.length) {
      await session.send(build_msg(session, session.text("error.common.notRegister")));
      return;
    }
    const show_name = user[0].status === 1 ? user[0].nickname : qq;
    const all_users = await ctx.database.get("gacha_user", {});
    const ranking_data = [];
    for (const u of all_users) {
      try {
        const cards = await ctx.database.get("gacha_user_card", { qq: u.qq }, { fields: ["card_id"] });
        const collected_num = new Set(cards.map((c) => c.card_id)).size;
        ranking_data.push({
          qq: u.qq,
          show_name: u.status === 1 ? u.nickname : u.qq,
          collected_num
        });
      } catch (e) {
        continue;
      }
    }
    ranking_data.sort((a, b) => b.collected_num - a.collected_num);
    const ranking_list = [];
    let user_rank = 0;
    let user_collected = 0;
    ranking_data.forEach((item, idx) => {
      const rank = idx + 1;
      if (item.qq === qq) {
        user_rank = rank;
        user_collected = item.collected_num;
      }
      if (rank <= displayCount) {
        ranking_list.push([rank, item.show_name, item.collected_num]);
      }
    });
    const titleText = session.text("image.ranking.title");
    const headerRankText = session.text("image.ranking.header.rank");
    const headerPlayerText = session.text("image.ranking.header.player");
    const headerCountText = session.text("image.ranking.header.count");
    const mineText = session.text("image.ranking.mine", { rank: user_rank, count: user_collected });
    const img_base64 = await _ranking_draw_image(
      ctx,
      ranking_list,
      user_rank,
      user_collected,
      show_name,
      titleText,
      headerRankText,
      headerPlayerText,
      headerCountText,
      mineText,
      displayCount
    );
    if (img_base64) {
      await session.send(img_base64);
      ctx.logger.info("WWC排名1 图片发送成功");
    } else {
      await session.send(build_msg(session, session.text("error.common.imageGenerate")));
    }
  } catch (e) {
    ctx.logger.error("WWC排名1 报错：", e);
    await session.send(build_msg(session, session.text("error.ranking.fail")));
  }
}
__name(_do_ranking, "_do_ranking");
async function _do_ranking2(ctx, session, displayCount = 20) {
  ctx.logger.info("WWC排名2 开始执行");
  try {
    const qq = await getUnifiedQQ(ctx, session);
    const user = await ctx.database.get("gacha_user", { qq });
    if (!user.length) {
      await session.send(build_msg(session, session.text("error.common.notRegister")));
      return;
    }
    const show_name = user[0].status === 1 ? user[0].nickname : qq;
    const [normalPoolCards, eventPoolCards] = await Promise.all([
      ctx.database.get("gacha_card_pool", {}, { fields: ["card_id", "card_star"] }),
      ctx.database.get("gacha_event_pool", {}, { fields: ["card_id", "card_star"] })
    ]);
    const poolInfo = /* @__PURE__ */ new Map();
    normalPoolCards.forEach((c) => {
      if (!poolInfo.has(c.card_id)) poolInfo.set(c.card_id, { star: c.card_star, isLimit: false });
    });
    eventPoolCards.forEach((c) => {
      if (!poolInfo.has(c.card_id)) poolInfo.set(c.card_id, { star: c.card_star, isLimit: true });
    });
    const all_users = await ctx.database.get("gacha_user", {});
    const ranking_data = [];
    for (const u of all_users) {
      try {
        const cards = await ctx.database.get("gacha_user_card", { qq: u.qq }, { fields: ["card_id", "card_level"] });
        const levelMap = /* @__PURE__ */ new Map();
        cards.forEach((c) => {
          const lv = c.card_level || 0;
          const prev = levelMap.get(c.card_id);
          if (prev === void 0 || lv > prev) levelMap.set(c.card_id, lv);
        });
        let totalScore = 0;
        levelMap.forEach((lv, cid) => {
          const info = poolInfo.get(cid);
          if (!info) return;
          if (info.star >= 7) totalScore += 20 + 15 * lv;
          else if (info.star === 6) totalScore += info.isLimit ? 8 + 6 * lv : 5 + 3 * lv;
        });
        ranking_data.push({
          qq: u.qq,
          show_name: u.status === 1 ? u.nickname : u.qq,
          total_score: totalScore
        });
      } catch (e) {
        continue;
      }
    }
    ranking_data.sort((a, b) => b.total_score - a.total_score);
    const ranking_list = [];
    let user_rank = 0;
    let user_score = 0;
    ranking_data.forEach((item, idx) => {
      const rank = idx + 1;
      if (item.qq === qq) {
        user_rank = rank;
        user_score = item.total_score;
      }
      if (rank <= displayCount) {
        ranking_list.push([rank, item.show_name, item.total_score]);
      }
    });
    const titleText = session.text("image.ranking2.title");
    const headerRankText = session.text("image.ranking.header.rank");
    const headerPlayerText = session.text("image.ranking.header.player");
    const headerCountText = session.text("image.ranking2.header.score");
    const mineText = session.text("image.ranking2.mine", { rank: user_rank, score: user_score });
    const img_base64 = await _ranking_draw_image(
      ctx,
      ranking_list,
      user_rank,
      user_score,
      show_name,
      titleText,
      headerRankText,
      headerPlayerText,
      headerCountText,
      mineText,
      displayCount
    );
    if (img_base64) {
      await session.send(img_base64);
      ctx.logger.info("WWC排名2 图片发送成功");
    } else {
      await session.send(build_msg(session, session.text("error.common.imageGenerate")));
    }
  } catch (e) {
    ctx.logger.error("WWC排名2 报错：", e);
    await session.send(build_msg(session, session.text("error.ranking.fail")));
  }
}
__name(_do_ranking2, "_do_ranking2");
async function _do_switch(ctx, session, type, action, masterQQ) {
  const userQQ = await getUnifiedQQ(ctx, session);
  if (userQQ !== masterQQ) {
    ctx.logger.warn(`非主人QQ${session.unifiedQQ || session.userId}尝试操作开关，已拦截`);
    return await session.send(build_msg(session, session.text("error.common.noPermission")));
  }
  const status = action === "open" ? 1 : 0;
  try {
    if (type === "global") {
      await ctx.database.upsert("gacha_global_switch", [{ id: 1, status }]);
      ctx.logger.info(`全局开关已${action === "open" ? "开启" : "关闭"}，状态：${status}`);
      await session.send(build_msg(session, status ? session.text("tip.switch.globalOpen") : session.text("tip.switch.globalClose")));
    } else if (type === "group") {
      if (session.channelId?.startsWith("private")) {
        return await session.send(build_msg(session, session.text("error.switch.private")));
      }
      const group_id = session.guildId;
      await ctx.database.upsert("gacha_group_switch", [{ group_id, status }]);
      ctx.logger.info(`群${group_id}开关已${action === "open" ? "开启" : "关闭"}，状态：${status}`);
      await session.send(build_msg(session, status ? session.text("tip.switch.groupOpen") : session.text("tip.switch.groupClose")));
    }
  } catch (e) {
    ctx.logger.error(`开关操作失败：`, e);
    await session.send(build_msg(session, session.text("error.switch.fail", { msg: e.message })));
  }
}
__name(_do_switch, "_do_switch");
async function getOpenEventPool(ctx) {
  const now = (/* @__PURE__ */ new Date()).getTime();
  const allPools = await ctx.database.get("gacha_event_pool", {});
  ctx.logger.debug(`卡池检查：北京时间戳${now}，池列表：${allPools.map((p) => `${p.code}(${p.card_star}星,${now >= p.start_at && now <= p.end_at ? "开放" : "未开放"})`).join("、")}`);
  const openPools = allPools.filter((p) => now >= p.start_at && now <= p.end_at).map((p) => ({
    ...p,
    card_name: p.card_name.replace(/&amp;/gi, "&")
    // 手动兜底替换
  }));
  return openPools;
}
__name(getOpenEventPool, "getOpenEventPool");
async function _do_event_add(ctx, session, data, masterQQ) {
  const userQQ = await getUnifiedQQ(ctx, session);
  if (userQQ !== masterQQ) {
    return await session.send(build_msg(session, session.text("error.common.noPermission")));
  }
  const arr = data.split(/\s+/).filter(Boolean);
  if (arr.length < 7) {
    return await session.send(build_msg(session, session.text("error.eventAdd.format")));
  }
  const [code, card_id, card_name, starStr, card_type, startStr, endStr] = arr;
  const pureCardName = unescapeHtml(card_name);
  const card_star = parseInt(starStr);
  const start_at = parseInt(startStr);
  const end_at = parseInt(endStr);
  if (![6, 7].includes(card_star)) return await session.send(build_msg(session, session.text("error.eventAdd.star.invalid")));
  if (isNaN(start_at) || isNaN(end_at) || end_at <= start_at) {
    return await session.send(build_msg(session, session.text("error.eventAdd.time.invalid")));
  }
  await ctx.database.upsert("gacha_event_pool", [{
    code,
    card_id,
    card_name: pureCardName,
    // 存入还原后的名称
    card_star,
    card_type,
    start_at,
    end_at,
    created_at: Date.now()
  }]);
  ctx.logger.info(session.text("tip.eventAdd.success", { code }));
  await session.send(build_msg(session, session.text("tip.eventAdd.success", { code })));
}
__name(_do_event_add, "_do_event_add");
async function _do_event_status(ctx, session) {
  const now = (/* @__PURE__ */ new Date()).getTime();
  const allPools = await ctx.database.get("gacha_event_pool", {});
  const openPools = allPools.filter((p) => now >= p.start_at && now <= p.end_at);
  if (openPools.length === 0) {
    return await session.send(build_msg(session, "当前无开启的限时卡池～"));
  }
  const msg = openPools.map((p) => {
    const start = new Date(p.start_at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
    const end = new Date(p.end_at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
    const cardName = p.card_name.replace(/&amp;/g, "&").replace(/&amp;/gi, "&").replace(/&#x26;/g, "&").replace(/&AMP;/g, "&");
    return `📅 限时卡池【${p.code}】
卡片：${cardName}（${p.card_star}星）
类型：${p.card_type}
开放时间：${start} ~ ${end}`;
  }).join("\n\n");
  await session.send(build_msg(session, msg));
}
__name(_do_event_status, "_do_event_status");
async function _do_event_exchange(ctx, session, data, price6, price7) {
  const qq = await getUnifiedQQ(ctx, session);
  const { code, cnt } = data;
  const realCnt = Math.min(Math.max(cnt | 0, 1), 40);
  const user = await ctx.database.get("gacha_user", { qq });
  if (!user.length) return await session.send(build_msg(session, session.text("error.common.notRegister")));
  const showName = user[0].status === 1 ? user[0].nickname : qq;
  const starByDigit = code === "6" || code === "7" ? Number(code) : null;
  let star;
  if (starByDigit !== null) {
    star = starByDigit;
  } else {
    const events = await getOpenEventPool(ctx);
    const ev = events.find((e) => e.code === code);
    if (!ev) return await session.send(build_msg(session, session.text("error.eventExchange.pool.none")));
    star = ev.card_star;
  }
  const price = star === 6 ? price6 : price7;
  const total = price * realCnt;
  const asset = await ctx.database.get("gacha_user_draw_count", { qq });
  const vapor = asset[0]?.water_vapor ?? 0;
  if (vapor < total) return await session.send(build_msg(session, session.text("error.exchange.vapor.notEnough", { need: total, have: vapor })));
  await ctx.database.upsert("gacha_user_draw_count", [{ qq, water_vapor: vapor - total }]);
  const ud = await ctx.database.get("gacha_user_event_draw", { qq });
  const old = ud[0] ?? { draw6: 0, draw7: 0 };
  const key = `draw${star}`;
  await ctx.database.upsert("gacha_user_event_draw", [{ qq, [key]: Number(old[key]) + realCnt }]);
  const codeLabel = starByDigit !== null ? `${star}星限时抽数` : code;
  ctx.logger.info(`[限时兑换] ${showName}(${qq}) ${codeLabel} 兑换${realCnt}抽，消耗水汽${total}（${vapor}→${vapor - total}），${star}星限时抽数余额${Number(old[key]) + realCnt}`);
  await session.send(build_msg(
    session,
    session.text("tip.eventExchange.success", { code: codeLabel, count: realCnt, cost: total })
  ));
}
__name(_do_event_exchange, "_do_event_exchange");
async function _do_event_draw(ctx, session, data, event6Threshold, event7Threshold, luckyConfig) {
  const qq = await getUnifiedQQ(ctx, session);
  let code = "";
  let count = 1;
  if (typeof data === "number") {
    count = data;
    const openPools2 = await getOpenEventPool(ctx);
    if (openPools2.length === 0) return await session.send(build_msg(session, session.text("error.eventStatus.none")));
    if (openPools2.length > 1) return await session.send(build_msg(session, session.text("error.eventDraw.pool.many")));
    code = openPools2[0].code;
  } else if (typeof data === "string") {
    const arr = data.split(/\s+/).filter(Boolean);
    code = arr[0] || "";
    count = parseInt(arr[1]) || 1;
  } else {
    return await session.send(build_msg(session, session.text("error.eventDraw.param.invalid")));
  }
  count = Math.min(Math.max(count, 1), 20);
  const user = await ctx.database.get("gacha_user", { qq });
  if (!user.length) return await session.send(build_msg(session, session.text("error.common.notRegister")));
  const showName = user[0].status === 1 ? user[0].nickname : qq;
  const openPools = await getOpenEventPool(ctx);
  const eventCard = openPools.find((p) => p.code === code);
  if (!eventCard) return await session.send(build_msg(session, session.text("error.eventDraw.pool.invalid", { code })));
  const limitStar = eventCard.card_star;
  const ud = await ctx.database.get("gacha_user_event_draw", { qq });
  const key = `draw${limitStar}`;
  ;
  const have = ud[0]?.[key] ?? 0;
  if (have < count) {
    return await session.send(build_msg(session, session.text("error.eventDraw.count.notEnough", {
      star: limitStar,
      have,
      // 明确传递have参数
      need: count
    })));
  }
  let pityRecord = await ctx.database.get("gacha_user_event_pity", { qq, event_code: code });
  if (!pityRecord.length) {
    await ctx.database.upsert("gacha_user_event_pity", [{
      qq,
      event_code: code,
      pity6: 0,
      pity7: 0,
      got6: false,
      got7: false
    }]);
    pityRecord = await ctx.database.get("gacha_user_event_pity", { qq, event_code: code });
  }
  const currentPity = {
    pityCount: limitStar === 6 ? pityRecord[0].pity6 || 0 : pityRecord[0].pity7 || 0,
    hasGot: limitStar === 6 ? pityRecord[0].got6 || false : pityRecord[0].got7 || false
  };
  const threshold = limitStar === 6 ? event6Threshold : event7Threshold;
  if (!currentPity.hasGot && currentPity.pityCount >= threshold) {
    ctx.logger.warn(`[限时保底修复] ${showName}(${qq}) 卡池${code}：计数${currentPity.pityCount}≥阈值${threshold}却未标记已获得，按已触发硬保底修正`);
    currentPity.hasGot = true;
    currentPity.pityCount = 0;
  }
  await ctx.database.upsert("gacha_user_event_draw", [{ qq, [key]: have - count }]);
  ctx.logger.info(`[限时抽卡] ${showName}(${qq}) 卡池${code} 扣除${count}次${limitStar}星限时抽数，剩余${have - count}次`);
  const normalCards = await ctx.database.get("gacha_card_pool", {});
  const pool0 = normalCards.filter((c) => c.card_star === 0);
  const pool1 = normalCards.filter((c) => c.card_star === 1);
  const pool2 = normalCards.filter((c) => c.card_star === 2);
  const pool3 = normalCards.filter((c) => c.card_star === 3);
  const pool4 = normalCards.filter((c) => c.card_star === 4);
  const pool5 = normalCards.filter((c) => c.card_star === 5);
  const pool6 = normalCards.filter((c) => c.card_star === 6);
  const pool7 = normalCards.filter((c) => c.card_star === 7);
  const drawResult = [];
  const highStarCards = [];
  const STAR_POOL_WEIGHT = {
    6: parseStarConfig(ctx, luckyConfig.eventPool6Weights, 8, [3e3, 2500, 2e3, 1500, 700, 150, 140, 10], "限时6星池权重").map((weight, star) => ({ star, weight })),
    7: parseStarConfig(ctx, luckyConfig.eventPool7Weights, 8, [3e3, 2500, 2e3, 1500, 750, 150, 100, 50], "限时7星池权重").map((weight, star) => ({ star, weight }))
  };
  const currentPoolConfig = STAR_POOL_WEIGHT[limitStar];
  const probabilityPool = [];
  currentPoolConfig.forEach((item) => {
    for (let i = 0; i < item.weight; i++) {
      probabilityPool.push(item.star);
    }
  });
  const luckyTotal = { disturbance: 0, vapor: 0, hits: [] };
  let newPityCount = currentPity.pityCount;
  for (let i = 0; i < count; i++) {
    let drawCard;
    newPityCount++;
    const isGuarantee = !currentPity.hasGot && newPityCount >= threshold;
    if (isGuarantee) {
      drawCard = eventCard;
      currentPity.hasGot = true;
      newPityCount = 0;
      ctx.logger.info(`[限时累计保底触发] ${showName}(${qq}) 抽卡${code}期，累计${currentPity.pityCount + 1}抽，保底获得${limitStar}星限时卡：${eventCard.card_name}`);
    } else {
      const randIndex = Math.floor(Math.random() * probabilityPool.length);
      const selectedStar = probabilityPool[randIndex];
      switch (selectedStar) {
        case 0:
          drawCard = pool0[Math.floor(Math.random() * pool0.length)];
          break;
        case 1:
          drawCard = pool1[Math.floor(Math.random() * pool1.length)];
          break;
        case 2:
          drawCard = pool2[Math.floor(Math.random() * pool2.length)];
          break;
        case 3:
          drawCard = pool3[Math.floor(Math.random() * pool3.length)];
          break;
        case 4:
          drawCard = pool4[Math.floor(Math.random() * pool4.length)];
          break;
        case 5:
          drawCard = pool5[Math.floor(Math.random() * pool5.length)];
          break;
        case 6:
          if (limitStar === 6 && Math.random() < 0.25) {
            drawCard = eventCard;
            newPityCount = 0;
            currentPity.hasGot = true;
          } else {
            drawCard = pool6[Math.floor(Math.random() * pool6.length)];
          }
          highStarCards.push(drawCard);
          break;
        case 7:
          if (limitStar === 7 && Math.random() < 0.5) {
            drawCard = eventCard;
            newPityCount = 0;
            currentPity.hasGot = true;
          } else {
            drawCard = pool7[Math.floor(Math.random() * pool7.length)];
          }
          highStarCards.push(drawCard);
          break;
        default:
          drawCard = pool0[Math.floor(Math.random() * pool0.length)];
      }
    }
    drawResult.push(drawCard);
    if (isGuarantee && [6, 7].includes(drawCard.card_star)) {
      highStarCards.push(drawCard);
    }
    if (rollSuperLucky(luckyConfig, luckyTotal)) {
      ctx.logger.info(`[限时抽卡] ${showName}(${qq}) 第${i + 1}抽触发超级幸运`);
    }
  }
  const updatePityData = {
    qq,
    event_code: code,
    pity6: limitStar === 6 ? newPityCount : pityRecord[0].pity6,
    pity7: limitStar === 7 ? newPityCount : pityRecord[0].pity7,
    got6: limitStar === 6 ? currentPity.hasGot : pityRecord[0].got6,
    got7: limitStar === 7 ? currentPity.hasGot : pityRecord[0].got7
  };
  await ctx.database.upsert("gacha_user_event_pity", [updatePityData]);
  ctx.logger.info(`[限时保底记录更新] ${showName}(${qq}) 卡池${code}，累计抽数：${newPityCount}，已获得：${currentPity.hasGot}`);
  let msg = session.text("tip.draw.complete", { name: showName }) + "\n";
  drawResult.forEach((card) => {
    const starSymbol = get_star_symbol(card.card_star);
    msg += `${starSymbol} ${card.card_id} ${card.card_name}
`;
  });
  const STAR_TO_DISTURBANCE = { 0: 0, 1: 0, 2: 0, 3: 1, 4: 5, 5: 20, 6: 100, 7: 500 };
  const INIT_WATER_VAPOR = { 0: 50, 1: 100, 2: 150, 3: 200, 4: 500, 5: 1e3, 6: 2e3, 7: 5e3 };
  const UPGRADE_WATER_VAPOR = { 0: 25, 1: 50, 2: 75, 3: 100, 4: 200, 5: 500, 6: 1e3, 7: 2e3 };
  let disturbanceTotal = 0;
  let waterVaporTotal = 0;
  let isUpgrade = false;
  for (const card of drawResult) {
    const userCard = await ctx.database.get("gacha_user_card", { qq, card_id: card.card_id });
    if (!userCard.length) {
      await ctx.database.upsert("gacha_user_card", [{
        qq,
        card_id: card.card_id,
        card_level: 0,
        obtain_at: Date.now()
      }]);
      waterVaporTotal += INIT_WATER_VAPOR[card.card_star];
      ctx.logger.info(`[限时抽卡] ${showName}(${qq}) 卡池${code} 新增卡片：${card.card_id} ${card.card_name}，等级0`);
    } else {
      const currentLevel = userCard[0].card_level;
      if (currentLevel < CARD_LEVEL_MAX) {
        await ctx.database.upsert("gacha_user_card", [{
          id: userCard[0].id,
          qq,
          card_id: card.card_id,
          card_level: currentLevel + 1,
          obtain_at: Date.now()
        }]);
        isUpgrade = true;
        waterVaporTotal += UPGRADE_WATER_VAPOR[card.card_star];
        ctx.logger.info(`[限时抽卡] ${showName}(${qq}) 卡池${code} 卡片升级：${card.card_id}，等级${currentLevel}→${currentLevel + 1}`);
      } else {
        const d = STAR_TO_DISTURBANCE[card.card_star];
        if (d > 0) {
          disturbanceTotal += d;
          ctx.logger.info(`[限时抽卡] ${showName}(${qq}) 卡池${code} 卡片满级：${card.card_id}，转化为${d}热带扰动`);
        }
        const v = MAXED_STAR_TO_VAPOR[card.card_star] || 0;
        if (v > 0) {
          waterVaporTotal += v;
          ctx.logger.info(`[限时抽卡] ${showName}(${qq}) 卡池${code} 卡片满级：${card.card_id}，转化为${v}水汽`);
        }
      }
    }
  }
  const luckyWillSend = luckyTotal.disturbance > 0 || luckyTotal.vapor > 0;
  const fixedCount = 1 + (luckyWillSend ? 1 : 0);
  let info = "";
  if (isUpgrade) info += session.text("tip.draw.upgrade");
  info += session.text("tip.draw.vapor", { vapor: waterVaporTotal + luckyTotal.vapor });
  info += session.text("tip.draw.disturb", { disturbanceTotal: disturbanceTotal + luckyTotal.disturbance });
  if (!currentPity.hasGot) {
    const remaining = Math.max(0, threshold - newPityCount);
    info += session.text("tip.eventDraw.pityProgress", { star: limitStar, current: newPityCount, threshold, left: remaining });
  } else {
    info += session.text("tip.eventDraw.pityReset", { star: limitStar });
  }
  info += "\n" + session.text("tip.eventDraw.left", { star: limitStar, left: have - count });
  if (info) msg += "\n" + info.replace(/；$/, "");
  await sendHighStarBroadcast(
    ctx,
    session,
    showName,
    highStarCards.map((c) => ({ star: c.card_star, id: c.card_id, name: c.card_name })),
    fixedCount
  );
  await session.send(build_msg(session, msg));
  if (true) {
    const userAsset = await ctx.database.get("gacha_user_draw_count", { qq });
    await ctx.database.upsert("gacha_user_draw_count", [{
      qq,
      draw_count: userAsset[0]?.draw_count ?? 0,
      tropical_disturbance: (userAsset[0]?.tropical_disturbance ?? 0) + disturbanceTotal + luckyTotal.disturbance,
      water_vapor: (userAsset[0]?.water_vapor ?? 0) + waterVaporTotal + luckyTotal.vapor,
      no_6star_draws: userAsset[0]?.no_6star_draws ?? 0,
      no_7star_draws: userAsset[0]?.no_7star_draws ?? 0
    }]);
    ctx.logger.info(`[限时抽卡] ${showName}(${qq}) 卡池${code} 累计更新：水汽+${waterVaporTotal}，热带扰动+${disturbanceTotal}，超级幸运：扰动+${luckyTotal.disturbance}、水汽+${luckyTotal.vapor}`);
  }
  await sendSuperLucky(ctx, session, luckyTotal);
}
__name(_do_event_draw, "_do_event_draw");
async function _do_disturb_exchange(ctx, session, cnt, price) {
  const qq = await getUnifiedQQ(ctx, session);
  const realCnt = Math.min(Math.max(cnt | 0, 1), 40);
  const user = await ctx.database.get("gacha_user", { qq });
  if (!user.length) return await session.send(build_msg(session, session.text("error.common.notRegister")));
  const total = price * realCnt;
  const asset = await ctx.database.get("gacha_user_draw_count", { qq });
  const disturb = asset[0]?.tropical_disturbance ?? 0;
  if (disturb < total) {
    ctx.logger.warn(`[扰动兑换] 玩家${qq}兑换失败：热带扰动不足（拥有${disturb}，需${total}）`);
    return await session.send(build_msg(session, session.text("error.disturbExchange.disturb.notEnough", { need: total, have: disturb })));
  }
  await ctx.database.upsert("gacha_user_draw_count", [{ qq, tropical_disturbance: disturb - total }]);
  const ud = await ctx.database.get("gacha_user_disturb_draw", { qq });
  const have = ud[0]?.draw_count ?? 0;
  await ctx.database.upsert("gacha_user_disturb_draw", [{ qq, draw_count: have + realCnt }]);
  ctx.logger.info(`[扰动兑换] 玩家${qq}兑换成功：获得${realCnt}抽，消耗扰动${total}，扰动抽数${have}→${have + realCnt}`);
  await session.send(build_msg(
    session,
    session.text("tip.disturbExchange.success", { count: realCnt, cost: total, left: have + realCnt })
  ));
}
__name(_do_disturb_exchange, "_do_disturb_exchange");
async function _do_disturb_draw(ctx, session, count, luckyConfig) {
  const qq = await getUnifiedQQ(ctx, session);
  const user = await ctx.database.get("gacha_user", { qq });
  if (!user.length) return await session.send(build_msg(session, session.text("error.common.notRegister")));
  const showName = user[0].status === 1 ? user[0].nickname : qq;
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    return await session.send(build_msg(session, session.text("error.draw.count.invalid")));
  }
  const ud = await ctx.database.get("gacha_user_disturb_draw", { qq });
  const have = ud[0]?.draw_count ?? 0;
  if (have < count) {
    return await session.send(build_msg(session, session.text("error.disturbDraw.count.notEnough", {
      need: count,
      have
    })));
  }
  const allCards = await ctx.database.get("gacha_card_pool", {});
  const starCardMap = { 5: [], 6: [], 7: [] };
  allCards.forEach((card) => {
    if (starCardMap[card.card_star]) starCardMap[card.card_star].push(card);
  });
  const disturbWeights = parseStarConfig(ctx, luckyConfig.disturbStarProbs, 3, [54, 36, 10], "扰动抽卡星级权重");
  const DISTURB_STAR_PROB = { 5: disturbWeights[0], 6: disturbWeights[1], 7: disturbWeights[2] };
  const weightedPool = [];
  for (const [star, prob] of Object.entries(DISTURB_STAR_PROB)) {
    if (!starCardMap[+star]?.length) continue;
    for (let i = 0; i < prob; i++) weightedPool.push(+star);
  }
  if (!weightedPool.length) {
    return await session.send(build_msg(session, session.text("error.draw.poolEmpty")));
  }
  const STAR_TO_DISTURBANCE = { 0: 0, 1: 0, 2: 0, 3: 1, 4: 5, 5: 20, 6: 100, 7: 500 };
  const INIT_WATER_VAPOR = { 0: 50, 1: 100, 2: 150, 3: 200, 4: 500, 5: 1e3, 6: 2e3, 7: 5e3 };
  const UPGRADE_WATER_VAPOR = { 0: 25, 1: 50, 2: 75, 3: 100, 4: 200, 5: 500, 6: 1e3, 7: 2e3 };
  const drawResult = [];
  let disturbanceTotal = 0;
  let waterVaporTotal = 0;
  let isUpgrade = false;
  const luckyTotal = { disturbance: 0, vapor: 0, hits: [] };
  for (let i = 0; i < count; i++) {
    const selectedStar = weightedPool[Math.floor(Math.random() * weightedPool.length)];
    const cardList = starCardMap[selectedStar];
    const card = cardList[Math.floor(Math.random() * cardList.length)];
    drawResult.push({ star: selectedStar, cid: card.card_id, name: card.card_name });
    const userCard = await ctx.database.get("gacha_user_card", { qq, card_id: card.card_id });
    if (!userCard.length) {
      await ctx.database.upsert("gacha_user_card", [{
        qq,
        card_id: card.card_id,
        card_level: 0,
        obtain_at: Date.now()
      }]);
      waterVaporTotal += INIT_WATER_VAPOR[selectedStar];
      ctx.logger.info(`[扰动抽卡] ${showName}(${qq}) 新增卡片：${card.card_id} ${card.card_name}，等级0`);
    } else {
      const currentLevel = userCard[0].card_level;
      if (currentLevel < CARD_LEVEL_MAX) {
        await ctx.database.upsert("gacha_user_card", [{
          id: userCard[0].id,
          qq,
          card_id: card.card_id,
          card_level: currentLevel + 1,
          obtain_at: Date.now()
        }]);
        isUpgrade = true;
        waterVaporTotal += UPGRADE_WATER_VAPOR[selectedStar];
        ctx.logger.info(`[扰动抽卡] ${showName}(${qq}) 卡片升级：${card.card_id}，等级${currentLevel}→${currentLevel + 1}`);
      } else {
        const d = STAR_TO_DISTURBANCE[selectedStar];
        if (d > 0) {
          disturbanceTotal += d;
          ctx.logger.info(`[扰动抽卡] ${showName}(${qq}) 卡片满级：${card.card_id}，转化为${d}热带扰动`);
        }
      }
    }
    if (rollSuperLucky(luckyConfig, luckyTotal)) {
      ctx.logger.info(`[扰动抽卡] ${showName}(${qq}) 第${i + 1}抽触发超级幸运`);
    }
  }
  await ctx.database.upsert("gacha_user_disturb_draw", [{ qq, draw_count: have - count }]);
  const asset = await ctx.database.get("gacha_user_draw_count", { qq });
  await ctx.database.upsert("gacha_user_draw_count", [{
    qq,
    draw_count: asset[0]?.draw_count ?? 0,
    tropical_disturbance: (asset[0]?.tropical_disturbance ?? 0) + disturbanceTotal + luckyTotal.disturbance,
    water_vapor: (asset[0]?.water_vapor ?? 0) + waterVaporTotal + luckyTotal.vapor,
    no_6star_draws: asset[0]?.no_6star_draws ?? 0,
    no_7star_draws: asset[0]?.no_7star_draws ?? 0
  }]);
  ctx.logger.info(`[扰动抽卡] ${showName}(${qq}) 消耗${count}抽，剩余${have - count}，水汽+${waterVaporTotal}，热带扰动+${disturbanceTotal}，超级幸运：扰动+${luckyTotal.disturbance}、水汽+${luckyTotal.vapor}`);
  let msg = session.text("tip.disturbDraw.title", { name: showName, left: have - count }) + "\n";
  drawResult.forEach((item) => {
    msg += `${get_star_symbol(item.star)} ${item.cid} ${item.name}
`;
  });
  let info = "";
  if (isUpgrade) info += session.text("tip.draw.upgrade");
  info += session.text("tip.draw.vapor", { vapor: waterVaporTotal + luckyTotal.vapor });
  info += session.text("tip.draw.disturb", { disturbanceTotal: disturbanceTotal + luckyTotal.disturbance });
  if (info) msg += "\n" + info.replace(/；$/, "");
  await session.send(build_msg(session, msg));
  await sendSuperLucky(ctx, session, luckyTotal);
}
__name(_do_disturb_draw, "_do_disturb_draw");
async function _do_broadcast(ctx, session, msg, masterQQ) {
  const userQQ = await getUnifiedQQ(ctx, session);
  if (userQQ !== masterQQ) {
    ctx.logger.warn(`非主人${userQQ}尝试执行全群广播，已拦截`);
    await session.send(build_msg(session, session.text("error.common.noPermission")));
    return;
  }
  const groups = await ctx.database.get("gacha_group_switch", { status: 1 });
  let sent = 0;
  for (const g of groups) {
    try {
      await session.bot.sendMessage(g.group_id, build_msg(session, msg));
      sent++;
    } catch (e) {
      ctx.logger.error(`广播到群${g.group_id}失败：`, e);
    }
  }
  ctx.logger.info(`主人${masterQQ}执行全群广播，成功${sent}/${groups.length}个开启的群`);
  await session.send(build_msg(session, session.text("tip.broadcast.success", { count: sent })));
}
__name(_do_broadcast, "_do_broadcast");
async function _do_announcement(ctx, session, content, masterQQ) {
  const userQQ = await getUnifiedQQ(ctx, session);
  if (userQQ !== masterQQ) {
    ctx.logger.warn(`非主人${userQQ}尝试执行WWC公告，已拦截`);
    await session.send(build_msg(session, session.text("error.common.noPermission")));
    return;
  }
  const text = content.trim();
  if (!text) {
    await session.send(build_msg(session, "❌ 请填写公告内容，用法：WWC公告 <公告内容>"));
    return;
  }
  const existing = await ctx.database.get("gacha_announcement", {});
  const id = existing.reduce((max, row) => Math.max(max, row.id || 0), 0) + 1;
  await ctx.database.create("gacha_announcement", {
    id,
    content: text,
    created_at: Math.floor(Date.now() / 1e3)
  });
  ctx.logger.info(`主人${masterQQ}新增WWC公告第${id}条：${text}`);
  await session.send(build_msg(session, `✅ 公告已新增（第${id}条）！每个群在首次触发WWC指令时将自动发送一次，且每条公告每群只发送一次。`));
}
__name(_do_announcement, "_do_announcement");
var sendingAnnouncementGroups = /* @__PURE__ */ new Set();
async function _send_pending_announcements(ctx, session) {
  if (!session.guildId || session.channelId?.startsWith("private")) return;
  const groupId = session.guildId;
  if (sendingAnnouncementGroups.has(groupId)) return;
  sendingAnnouncementGroups.add(groupId);
  try {
    const [announcements, sentRecords] = await Promise.all([
      ctx.database.get("gacha_announcement", {}),
      ctx.database.get("gacha_group_announcement", { group_id: groupId })
    ]);
    if (!announcements.length) return;
    const sentIds = new Set(sentRecords.map((r) => r.announcement_id));
    const pending = announcements.filter((a) => !sentIds.has(a.id)).sort((a, b) => a.id - b.id);
    ctx.logger.info(`[WWC公告] 群${groupId}检查公告：共${announcements.length}条，已发${sentIds.size}条，待发${pending.length}条`);
    if (!pending.length) return;
    const text = "【WWC公告】\n" + pending.map((a) => a.content).join("\n\n——————\n\n");
    await session.send(build_msg(session, text));
    const now = Math.floor(Date.now() / 1e3);
    await ctx.database.upsert("gacha_group_announcement", pending.map((a) => ({
      group_id: groupId,
      announcement_id: a.id,
      sent_at: now
    })));
    session.wwcAnnouncementSent = true;
    ctx.logger.info(`[WWC公告] 群${groupId}首次触发WWC，已发送公告${pending.map((a) => a.id).join(",")}`);
  } catch (err) {
    ctx.logger.error(`[WWC公告] 群${groupId}发送公告失败：`, err);
  } finally {
    sendingAnnouncementGroups.delete(groupId);
  }
}
__name(_send_pending_announcements, "_send_pending_announcements");
async function _do_reject(ctx, session, rejectQQ, masterQQ) {
  const userQQ = await getUnifiedQQ(ctx, session);
  if (userQQ !== masterQQ) {
    return await session.send(build_msg(session, "你没有权限执行驳回操作"));
  }
  const users = await ctx.database.get("gacha_user", { qq: rejectQQ });
  if (!users.length) {
    return await session.send(build_msg(session, `❌ QQ【${rejectQQ}】未注册`));
  }
  const user = users[0];
  let finalNick;
  if (user.status === 1) {
    finalNick = user.nickname;
  } else {
    finalNick = rejectQQ;
  }
  await ctx.database.upsert("gacha_user", [{
    qq: rejectQQ,
    nickname: finalNick,
    status: 0,
    protect: user.protect
  }]);
  if (user.status === 1) {
    await session.send(build_msg(
      session,
      `✅ 已驳回【${rejectQQ}】的昵称修改，恢复原昵称：${finalNick}`
    ));
  } else {
    await session.send(build_msg(
      session,
      `✅ 已驳回【${rejectQQ}】的昵称申请，将显示为QQ号`
    ));
  }
}
__name(_do_reject, "_do_reject");
async function _do_help(ctx, session) {
  const helpMsg = session.text("command.wwc.help.title") + "\n" + session.text("command.wwc.help.register") + "\n" + session.text("command.wwc.help.sign") + "\n" + session.text("command.wwc.help.draw") + "\n" + session.text("command.wwc.help.warehouse") + "\n" + session.text("command.wwc.help.shop") + "\n" + session.text("command.wwc.help.upgrade") + "\n" + session.text("command.wwc.help.exchange") + "\n" + session.text("command.wwc.help.collection") + "\n" + session.text("command.wwc.help.ranking") + "\n" + session.text("command.wwc.help.eventStatus") + "\n" + session.text("command.wwc.help.eventDraw") + "\n" + session.text("command.wwc.help.eventExchange") + "\n" + session.text("command.wwc.help.disturbDraw") + "\n" + session.text("command.wwc.help.disturbExchange") + "\n" + session.text("command.wwc.help.bindNickname") + "\n" + session.text("command.wwc.help.announcement") + "\n" + session.text("command.wwc.help.tip");
  await session.send(build_msg(session, helpMsg));
}
__name(_do_help, "_do_help");
var RECOVER_MIGRATE_TABLES = [
  "gacha_user",
  "gacha_user_card",
  "gacha_user_draw_count",
  "gacha_user_sign",
  "gacha_user_exchange",
  "gacha_shop_exchange",
  "gacha_user_event_draw",
  "gacha_user_event_pity",
  "gacha_user_disturb_draw"
];
async function apply(ctx, config) {
  ctx.i18n.define("zh-CN", zh_CN_default);
  ctx.logger.info("插件启动成功 ✅");
  ctx.model.extend("gacha_user", {
    qq: { type: "string" },
    nickname: { type: "string" },
    status: { type: "integer" },
    protect: { type: "integer" }
  }, { primary: ["qq"] });
  ctx.model.extend("gacha_global_switch", {
    id: { type: "integer" },
    status: { type: "integer" }
  }, { primary: ["id"] });
  ctx.model.extend("gacha_group_switch", {
    group_id: { type: "string" },
    status: { type: "integer" }
  }, { primary: ["group_id"] });
  ctx.model.extend("gacha_sign_config", {
    id: { type: "integer" },
    reset_hour: { type: "integer" },
    reset_minute: { type: "integer" }
  }, { primary: ["id"] });
  ctx.model.extend("gacha_card_pool", {
    card_id: { type: "string" },
    card_name: { type: "string" },
    card_star: { type: "integer" },
    category: { type: "string" }
  }, { primary: ["card_id"] });
  ctx.model.extend("gacha_user_draw_count", {
    qq: { type: "string" },
    draw_count: { type: "integer" },
    tropical_disturbance: { type: "integer" },
    water_vapor: { type: "integer" },
    no_6star_draws: { type: "integer" },
    no_7star_draws: { type: "integer" }
  }, { primary: ["qq"] });
  ctx.model.extend("gacha_user_sign", {
    qq: { type: "string" },
    last_sign_time: { type: "string" }
  }, { primary: ["qq"] });
  ctx.model.extend("gacha_user_card", {
    id: { type: "integer" },
    // 移除 autoIncrement: true
    qq: { type: "string" },
    card_id: { type: "string" },
    card_level: { type: "integer" },
    obtain_at: { type: "integer" }
  }, { primary: ["id"] });
  ctx.model.extend("gacha_shop_daily", {
    id: { type: "integer" },
    // 移除 autoIncrement: true
    shop_date: { type: "string" },
    card_id: { type: "string" },
    card_star: { type: "integer" },
    price: { type: "integer" },
    server_bought: { type: "integer" },
    server_limit: { type: "integer" }
  }, { primary: ["id"] });
  ctx.model.extend("gacha_shop_exchange", {
    qq: { type: "string" },
    exchange_date: { type: "string" },
    exchange_count: { type: "integer" }
  }, { primary: ["qq", "exchange_date"] });
  ctx.model.extend("gacha_user_exchange", {
    qq: { type: "string" },
    create_at: { type: "integer" },
    count: { type: "integer" }
  }, { primary: ["qq"] });
  ctx.model.extend("gacha_event_pool", {
    code: { type: "string" },
    card_id: { type: "string" },
    card_name: { type: "string" },
    card_star: { type: "integer" },
    card_type: { type: "string" },
    start_at: { type: "integer" },
    end_at: { type: "integer" },
    created_at: { type: "integer" }
  }, { primary: ["code", "card_id"] });
  ctx.model.extend("gacha_user_event_draw", {
    qq: { type: "string" },
    draw6: { type: "integer" },
    draw7: { type: "integer" }
  }, { primary: ["qq"] });
  ctx.model.extend("gacha_user_event_pity", {
    qq: { type: "string" },
    event_code: { type: "string" },
    pity6: { type: "integer" },
    pity7: { type: "integer" },
    got6: { type: "boolean" },
    got7: { type: "boolean" }
  }, { primary: ["qq", "event_code"] });
  ctx.model.extend("gacha_user_disturb_draw", {
    qq: { type: "string" },
    draw_count: { type: "integer" }
  }, { primary: ["qq"] });
  ctx.model.extend("gacha_group_member", {
    group_id: { type: "string" },
    qq: { type: "string" },
    group_nickname: { type: "string" },
    card: { type: "string" }
  }, { primary: ["group_id", "qq"] });
  ctx.model.extend("user_platform_map", {
    platform: { type: "string" },
    platform_user_id: { type: "string" },
    qq: { type: "string" }
  }, { primary: ["platform", "platform_user_id"] });
  ctx.model.extend("gacha_announcement", {
    id: { type: "integer" },
    content: { type: "string" },
    created_at: { type: "integer" }
  }, { primary: ["id"] });
  ctx.model.extend("gacha_group_announcement", {
    group_id: { type: "string" },
    announcement_id: { type: "integer" },
    sent_at: { type: "integer" }
  }, { primary: ["group_id", "announcement_id"] });
  const existingGlobalSwitch = await ctx.database.get("gacha_global_switch", { id: 1 });
  if (!existingGlobalSwitch.length) {
    await ctx.database.upsert("gacha_global_switch", [{ id: 1, status: 0 }]);
  }
  await ctx.database.upsert("gacha_sign_config", [{ id: 1, reset_hour: config.signResetHour, reset_minute: config.signResetMinute }]);
  await ctx.database.get("gacha_user_sign", { qq: "init" }).catch(() => {
  });
  const groupMsgCounter = /* @__PURE__ */ new Map();
  ctx.on("message", async (session) => {
    if (!session.guildId) return;
    const key = session.guildId;
    if (!groupMsgCounter.has(key)) {
      groupMsgCounter.set(key, { count: 0, lastValidMsg: { text: "", images: [] } });
    }
  });
  ctx.on("guild-added", async (session) => {
    const guildId = session.guildId;
    if (!guildId) return;
    ctx.logger.info("[WWC] 群已加入，等待用户发言自动缓存昵称");
  });
  ctx.on("message", async (session) => {
    const guildId = session.guildId;
    const userId = await getUnifiedQQ(ctx, session);
    if (!guildId || !userId) return;
    try {
      const member = await session.bot.getGuildMember(guildId, userId);
      const group_nickname = member.name || member.user?.username || userId;
      const card = "";
      await ctx.database.upsert(
        "gacha_group_member",
        [{
          group_id: guildId,
          qq: userId,
          group_nickname,
          card
        }]
      );
    } catch (err) {
    }
  });
  ctx.command("WWC注册 <昵称>", "注册/修改WWC账号，首次使用必须注册").alias("wwc注册").alias("WWC绑定").action(async (argv, nickname) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_register(ctx, session, nickname, config.masterQQ);
  });
  ctx.command("WWC审核 [QQ]", "审核用户昵称，仅主人可用").option("-a, --all", "通过所有待审核用户").alias("wwc审核").alias("WWC通过").action(async (argv, qq) => {
    if (!argv.session) return;
    const session = argv.session;
    let isAll = !!(argv.options?.["all"] || argv.options?.["a"] || argv.options?.["-a"] || argv.options?.["--all"] || argv.options?.["-a, --all"]);
    if (!isAll) {
      const raw = session.content || "";
      const hasAOption = /(?:^|\s)-a(?:\s|$)/.test(raw) || /(?:^|\s)--all(?:\s|$)/.test(raw);
      if (hasAOption) {
        isAll = true;
        ctx.logger.info("[WWC审核] 消息内容识别到 -a 或 --all");
      }
    }
    ctx.logger.info("[WWC审核] isAll=" + isAll + ", qq=" + qq);
    await _do_check(ctx, session, qq, config.masterQQ, isAll);
  });
  ctx.command("WWC驳回 <QQ:string>", "驳回昵称申请，显示QQ或原昵称").alias("wwc驳回").action(async (argv, qq) => {
    if (!argv.session) return;
    await _do_reject(ctx, argv.session, qq, config.masterQQ);
  });
  ctx.command("WWC签到", "每日签到领取40抽，每日限1次").alias("wwc签到").alias("WWC每日签到").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_sign(ctx, session, config.signResetHour, config.signResetMinute);
  });
  ctx.command("WWC录入", "录入普通卡片信息，仅主人可用（每行：ID 名称 星级 类别）").alias("wwc录入").alias("WWC添加卡片").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    const content = session.content || "";
    const lines = content.split("\n").slice(1).map((l) => l.trim()).filter((l) => l);
    await _do_add_card(ctx, session, lines, config.masterQQ);
  });
  ctx.command("WWC抽卡 [次数]", "普通抽卡，支持1-20连（默认1连，WWC十连=10次）").alias("wwc抽卡").alias("WWC单抽").alias("WWC十连").action(async (argv, count) => {
    if (!argv.session) return;
    const session = argv.session;
    const num = Number(count);
    const times = Number.isInteger(num) && num >= 1 && num <= 20 ? num : 1;
    await _do_draw(ctx, session, times, config.normalStar7Threshold, config.normalStar6Threshold, config.normalStar6Prob, config);
  });
  ctx.command("WWC仓库", "查看已拥有卡片，含等级/星级/限定标记，生成可视化图片").alias("wwc仓库").alias("WWC我的卡片").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_warehouse(ctx, session);
  });
  ctx.command("WWC店铺", "查看今日升格商店，显示热带扰动/水汽余额，生成可视化图片").alias("wwc店铺").alias("WWC商店").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_shop(ctx, session, config.signResetHour, config.signResetMinute, config.shopDailyLimit);
  });
  ctx.command("WWC升格 <编号...>", "兑换店铺卡片，消耗热带扰动，支持多编号同时兑换").alias("wwc升格").alias("WWC兑换卡片").action(async (argv, ...cardIds) => {
    if (!argv.session) return;
    const session = argv.session;
    const validIds = cardIds.filter((id) => id.trim());
    await _do_upgrade(ctx, session, validIds, config.signResetHour, config.signResetMinute);
  });
  ctx.command("WWC兑换 <次数>", "水汽兑换普通抽数，100水汽=1抽，每日上限由配置决定，单次1-40").alias("wwc兑换").alias("WWC水汽兑换").action(async (argv, count) => {
    if (!argv.session) return;
    const session = argv.session;
    const num = Number.isInteger(Number(count)) && Number(count) >= 1 && Number(count) <= 40 ? Number(count) : 1;
    await _do_exchange(ctx, session, num, config.dailyExchangeLimit, config.exchangeVaporPerDraw);
  });
  const collectionPatterns = compileCollectionPatterns(ctx, config.collectionPart1Pattern, config.collectionPart2Pattern);
  ctx.command("WWC收藏", "查看卡片收藏进度，含限定卡，生成可视化收藏图").alias("wwc收藏").alias("WWC收集进度").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_collection(ctx, session);
  });
  ctx.command("WWC收藏1", "查看卡片收藏进度1（分类正则见配置项 collectionPart1Pattern），含限定卡，生成可视化收藏图").alias("wwc收藏1").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_collection(ctx, session, 1, collectionPatterns);
  });
  ctx.command("WWC收藏2", "查看卡片收藏进度2（分类正则见配置项 collectionPart2Pattern），含限定卡，生成可视化收藏图").alias("wwc收藏2").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_collection(ctx, session, 2, collectionPatterns);
  });
  ctx.command("WWC收藏3", "查看卡片收藏进度3（不匹配收藏1/2正则的类别），含限定卡，生成可视化收藏图").alias("wwc收藏3").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_collection(ctx, session, 3, collectionPatterns);
  });
  ctx.command("WWC排名1", "查看全服收藏排行，显示前N名+自身排名（N可配置），生成可视化排行图").alias("wwc排名1").alias("WWC排行1").alias("WWC榜单").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_ranking(ctx, session, config.ranking1DisplayCount);
  });
  ctx.command("WWC排名2", "查看全服7/6星战力评分排行（7星0级20分每级+15，普通6星0级5分每级+3，限时6星0级8分每级+6），显示前N名+自身排名（N可配置）").alias("wwc排名2").alias("WWC排行2").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_ranking2(ctx, session, config.ranking2DisplayCount);
  });
  ctx.command("WWC开启", "开启本群WWC功能，仅主人可用").alias("wwc开启").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_switch(ctx, session, "group", "open", config.masterQQ);
  });
  ctx.command("WWC关闭", "关闭本群WWC功能，仅主人可用").alias("wwc关闭").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_switch(ctx, session, "group", "close", config.masterQQ);
  });
  ctx.command("WWC开启全部", "全局开启所有群WWC功能，仅主人可用").alias("wwc开启全部").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_switch(ctx, session, "global", "open", config.masterQQ);
  });
  ctx.command("WWC关闭全部", "全局关闭所有群WWC功能，仅主人可用").alias("wwc关闭全部").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_switch(ctx, session, "global", "close", config.masterQQ);
  });
  ctx.command("WWC限时状态", "查看当前开放的限时卡池，显示期数/卡片/开放时间").alias("wwc限时状态").alias("WWC限时卡池").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_event_status(ctx, session);
  });
  ctx.command("WWC限时抽卡 [期数] [次数]", "限时卡池抽卡，支持1-20连，无期限数匹配唯一开放池").alias("wwc限时抽卡").alias("WWC限抽").action(async (argv, code, count) => {
    if (!argv.session) return;
    const session = argv.session;
    const num = Number(count);
    const times = Number.isInteger(num) && num >= 1 && num <= 20 ? num : 1;
    let data = times;
    if (code) data = `${code} ${times}`;
    await _do_event_draw(ctx, session, data, config.eventStar6Threshold, config.eventStar7Threshold, config);
  });
  ctx.command("WWC限时兑换 <期数或6/7> [次数]", "水汽兑换限时抽数，期数兑对应卡池或用6/7直接兑6星/7星抽数，6星300/抽，7星450/抽，单次1-40").alias("wwc限时兑换").alias("WWC限时换抽").action(async (argv, code, count) => {
    if (!argv.session || !code) return;
    const session = argv.session;
    const num = Number(count);
    const cnt = Number.isInteger(num) && num >= 1 && num <= 40 ? num : 1;
    await _do_event_exchange(ctx, session, { code, cnt }, config.eventExchangePrice6, config.eventExchangePrice7);
  });
  ctx.command("WWC扰动抽卡 [次数]", "使用扰动抽数抽卡（普通卡池：7星10%、6星36%、5星54%），支持1-20连").alias("wwc扰动抽卡").alias("WWC扰动抽").action(async (argv, count) => {
    if (!argv.session) return;
    const session = argv.session;
    const num = Number(count);
    const times = Number.isInteger(num) && num >= 1 && num <= 20 ? num : 1;
    await _do_disturb_draw(ctx, session, times, config);
  });
  ctx.command("WWC扰动兑换 <次数>", "热带扰动兑换扰动抽数，每抽消耗由配置项决定（默认100），单次1-40").alias("wwc扰动兑换").alias("WWC扰动换抽").action(async (argv, count) => {
    if (!argv.session) return;
    const session = argv.session;
    const num = Number(count);
    const cnt = Number.isInteger(num) && num >= 1 && num <= 40 ? num : 1;
    await _do_disturb_exchange(ctx, session, cnt, config.disturbExchangePrice);
  });
  ctx.command("WWC限时录入 <参数...>", "录入限时卡池信息，仅主人可用（格式：期数 ID 名称 星级 类别 开始戳 结束戳）").alias("wwc限时录入").action(async (argv, ...params) => {
    if (!argv.session) return;
    const session = argv.session;
    const data = params.join(" ").trim();
    await _do_event_add(ctx, session, data, config.masterQQ);
  });
  ctx.command("WWC广播 <内容...>", "向所有开启WWC的群发送全群广播，仅主人可用").alias("wwc广播").alias("WWC全群通知").action(async (argv, ...content) => {
    if (!argv.session) return;
    const session = argv.session;
    const msg = content.join(" ").trim();
    await _do_broadcast(ctx, session, msg, config.masterQQ);
  });
  ctx.command("WWC公告 <内容:text>", "新增WWC公告，仅主人可用；各群首次触发WWC时发送一次").alias("wwc公告").action(async (argv, content) => {
    if (!argv.session) return;
    await _do_announcement(ctx, argv.session, String(content ?? ""), config.masterQQ);
  });
  ctx.command("WWChelp", "查看所有WWC指令的完整用法、示例和权限说明").alias("wwchelp").alias("WWC帮助").action(async (argv) => {
    if (!argv.session) return;
    const session = argv.session;
    await _do_help(ctx, session);
  });
  ctx.command("WWC绑定QQ <qq:string>", "绑定你的QQ号（用于非数字ID平台）").alias("wwc绑定qq").action(async (argv, qq) => {
    const session = argv.session;
    if (!session) return;
    const userId = session.userId;
    const platform = session.platform;
    if (/^\d+$/.test(userId)) {
      await session.send("你的ID已经是QQ号，无需绑定。");
      return;
    }
    if (!/^\d+$/.test(qq)) {
      await session.send("请输入正确的QQ号（纯数字）。");
      return;
    }
    if (config.allowSharedQQBind === false) {
      const existingQQ = await ctx.database.get("user_platform_map", {
        qq
      });
      if (existingQQ.length > 0 && existingQQ[0].platform_user_id !== userId) {
        await session.send(`❌ 该QQ号 ${qq} 已被其他用户绑定，无法重复绑定。`);
        return;
      }
    }
    const exist = await ctx.database.get("user_platform_map", {
      platform,
      platform_user_id: userId
    });
    if (exist.length) {
      await ctx.database.upsert("user_platform_map", [{
        platform,
        platform_user_id: userId,
        qq
      }]);
      await session.send(`✅ 已更新绑定QQ号：${qq}`);
      return;
    }
    await ctx.database.create("user_platform_map", {
      platform,
      platform_user_id: userId,
      qq
    });
    session.send(`✅ 绑定成功！以后将使用QQ号 ${qq} 进行游戏。`);
  });
  ctx.command("WWC绑定昵称 <昵称:text>", "通过WWC昵称找回未绑定QQ的账号").alias("wwc绑定昵称").action(async (argv, nicknameArg) => {
    const session = argv.session;
    if (!session) return;
    const currentUserId = session.userId;
    const platform = session.platform;
    const nickname = String(nicknameArg ?? "").trim();
    if (!nickname) {
      await session.send("❌ 请输入要找回的WWC昵称，例如：WWC绑定昵称 风之旅行者");
      return;
    }
    if (/^\d+$/.test(currentUserId)) {
      await session.send("❌ 当前用户ID已是QQ号，无需使用本指令；请直接使用「WWC绑定QQ <QQ号>」。");
      return;
    }
    const matchedUsers = await ctx.database.get("gacha_user", { nickname });
    if (!matchedUsers.length) {
      await session.send(`❌ 未找到昵称【${nickname}】对应的WWC用户。`);
      return;
    }
    const candidates = [];
    for (const u of matchedUsers) {
      const oldUserId2 = u.qq;
      if (/^\d+$/.test(oldUserId2)) continue;
      const bound = await ctx.database.get("user_platform_map", { platform_user_id: oldUserId2 });
      if (bound.length) continue;
      if (!candidates.includes(oldUserId2)) candidates.push(oldUserId2);
    }
    if (!candidates.length) {
      await session.send(`❌ 昵称【${nickname}】对应的账号已是QQ号或已绑定过QQ，无需找回。`);
      return;
    }
    if (candidates.length > 1) {
      const preview = candidates.slice(0, 5).map((id) => `${id.slice(0, 8)}…`).join("、");
      await session.send(`❌ 昵称【${nickname}】匹配到 ${candidates.length} 个未绑定QQ的账号（${preview}），无法唯一确定，请联系管理员。`);
      return;
    }
    const oldUserId = candidates[0];
    await session.send(`✅ 已找到昵称【${nickname}】对应的未绑定账号。
请在 60 秒内发送要绑定到的QQ号（纯数字，该QQ号下不能有已存在的WWC数据）：`);
    const input = await session.prompt(6e4);
    const qq = typeof input === "string" ? input.trim() : "";
    if (!/^\d+$/.test(qq)) {
      await session.send("❌ 未收到有效的QQ号（需为纯数字），绑定已取消。");
      return;
    }
    for (const table of RECOVER_MIGRATE_TABLES) {
      const conflict = await ctx.database.get(table, { qq });
      if (conflict.length) {
        await session.send(`❌ QQ号 ${qq} 在 ${table} 中已有WWC数据，为避免数据覆盖，绑定已取消。请换一个QQ号或联系管理员处理。`);
        return;
      }
    }
    let migratedTables = 0;
    let migratedRows = 0;
    await ctx.database.transact(async (db) => {
      for (const table of RECOVER_MIGRATE_TABLES) {
        const rows = await db.get(table, { qq: oldUserId });
        if (!rows.length) continue;
        if (table === "gacha_user_card") {
          await db.set(table, { qq: oldUserId }, { qq });
        } else {
          await db.remove(table, { qq: oldUserId });
          for (const row of rows) {
            await db.create(table, { ...row, qq });
          }
        }
        migratedTables++;
        migratedRows += rows.length;
      }
      const idSet = /* @__PURE__ */ new Set([currentUserId, oldUserId]);
      await db.upsert("user_platform_map", Array.from(idSet, (id) => ({ platform, platform_user_id: id, qq })));
    });
    ctx.logger.info(`[WWC绑定昵称] ${currentUserId} 凭昵称 ${nickname} 找回账号 ${oldUserId}，迁移 ${migratedTables} 张表共 ${migratedRows} 行到QQ ${qq}，并写入用户ID映射`);
    await session.send(`✅ 找回成功！已将昵称【${nickname}】的账号数据（${migratedTables} 张表、${migratedRows} 条记录）迁移到QQ号 ${qq}，并将当前用户ID与原用户ID一并映射到该QQ号。`);
  });
  ctx.middleware(async (session, next) => {
    const raw = (session.content?.trim() || "").replace(/^(<at\b[^>]*>\s*|\/\s*)+/i, "").trim();
    if (!/^wwc/i.test(raw)) return next();
    ctx.logger.debug(`[WWC中间件] raw=${JSON.stringify(raw)} guild=${session.guildId} channel=${session.channelId} platform=${session.platform} userId=${session.userId}`);
    if (/^wwc(绑定|注册|审核|驳回|开启|关闭|公告|help)/i.test(raw)) return next();
    const userId = session.userId;
    const isNumeric = /^\d+$/.test(userId);
    let unifiedQQ = null;
    if (isNumeric) {
      unifiedQQ = userId;
    } else {
      const records = await ctx.database.get("user_platform_map", {
        platform_user_id: userId
      });
      if (records.length) {
        unifiedQQ = records[0].qq;
      }
    }
    if (!unifiedQQ) {
      await session.send(
        "检测到你尚未绑定QQ号，请发送 WWC绑定QQ 你的QQ号\n若需找回旧昵称账号，可发送：WWC绑定昵称 你的昵称"
      );
      return;
    }
    const globalSwitch = await ctx.database.get("gacha_global_switch", { id: 1 });
    if (!globalSwitch.length || globalSwitch[0].status !== 1) return;
    if (session.guildId && !session.channelId?.startsWith("private")) {
      const groupSwitch = await ctx.database.get("gacha_group_switch", { group_id: session.guildId });
      if (!groupSwitch.length) {
        await ctx.database.upsert("gacha_group_switch", [{ group_id: session.guildId, status: 1 }]);
        ctx.logger.info(`[WWC] 新群${session.guildId}首次使用，默认开启群开关`);
      } else if (groupSwitch[0].status !== 1) {
        return;
      }
    }
    await _send_pending_announcements(ctx, session);
    return next();
  }, true);
  console.log("✅ 习习抽卡系统（xxck-1）插件加载成功！");
}
__name(apply, "apply");
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Config,
  apply,
  inject,
  name,
  splitAndPreserveNames,
  unescapeHtml
});
