/**
 * score.ts —— 双龙牌胡牌结算（D类口径，纯函数便于单测）
 *
 * 规则 §45-46：胡牌时的分数结算 = 本场次底分 × 本次胡牌倍率（即"总胡分"）。
 * D类分配口径（用户裁决）：
 * - 自摸胡：其余各家各扣 总胡分，胡家 +(玩家数-1)×总胡分（4人局：其余三家各扣、胡家 +3×）
 * - 放炮胡（胡别人打出的牌）：仅出牌方扣 总胡分，胡家 +总胡分
 * - 若放炮但出牌方索引缺失/非法（正常流程不应发生），退回其余各家均摊保持零和
 */

export interface SettleHuScoreParam {
  scores: number[]          // 将被原地修改
  huPlayerIdx: number
  isZiMo: boolean
  discarderIdx?: number     // 放炮时的出牌方索引
  score: number             // 总胡分（底分 × 倍率，已封顶）
}

export interface SettleHuScoreResult {
  payerDesc: string   // 描述谁支付了多少
  huGain: number      // 胡家实际获得
  ok: boolean         // false 表示出牌方未知、走均摊兜底
}

export function settleHuScore(param: SettleHuScoreParam): SettleHuScoreResult {
  const { scores, huPlayerIdx, isZiMo, discarderIdx, score } = param
  const totalPlayers = scores.length
  const hu = huPlayerIdx

  if (isZiMo) {
    // 自摸：其余各家各扣 总胡分
    for (let i = 0; i < totalPlayers; i++) {
      if (i !== hu) scores[i] -= score
    }
    scores[hu] += (totalPlayers - 1) * score
    return {
      payerDesc: `其余 ${totalPlayers - 1} 家各支付 ${score}`,
      huGain: (totalPlayers - 1) * score,
      ok: true,
    }
  }

  // 放炮：仅出牌方支付
  const payerValid = discarderIdx !== undefined
    && discarderIdx >= 0
    && discarderIdx < totalPlayers
    && discarderIdx !== hu
  if (payerValid) {
    scores[discarderIdx!] -= score
    scores[hu] += score
    return {
      payerDesc: ``,
      huGain: score,
      ok: true,
    }
  }

  // 兜底：出牌方未知 → 其余各家均摊（保持零和）
  const each = Math.floor(score / (totalPlayers - 1))
  for (let i = 0; i < totalPlayers; i++) {
    if (i !== hu) scores[i] -= each
  }
  scores[hu] += each * (totalPlayers - 1)
  return {
    payerDesc: `其余各家均摊（出牌方未知）`,
    huGain: each * (totalPlayers - 1),
    ok: false,
  }
}
