import { Context, Schema } from 'koishi';
export declare const name = "xxck-1";
export declare const inject: string[];
export interface PluginConfig {
    masterQQ: string;
    signResetHour: number;
    signResetMinute: number;
    dailyExchangeLimit: number;
    exchangeVaporPerDraw: number;
    eventExchangePrice6: number;
    eventExchangePrice7: number;
    collectionPart1Pattern: string;
    collectionPart2Pattern: string;
    disturbExchangePrice: number;
    normalStar7Threshold: number;
    normalStar6Threshold: number;
    normalStar6Prob: number;
    eventStar6Threshold: number;
    eventStar7Threshold: number;
    normalStarProbs: string;
    eventPool6Weights: string;
    eventPool7Weights: string;
    disturbStarProbs: string;
    superLuckyChance: number;
    superLuckyDisturbMin: number;
    superLuckyDisturbMax: number;
    superLuckyVaporMin: number;
    superLuckyVaporMax: number;
    shopDailyLimit: number;
    ranking1DisplayCount: number;
    ranking2DisplayCount: number;
    allowSharedQQBind: boolean;
}
export declare const Config: Schema<Schemastery.ObjectS<{
    masterQQ: Schema<string, string>;
    signResetHour: Schema<number, number>;
    signResetMinute: Schema<number, number>;
    dailyExchangeLimit: Schema<number, number>;
    exchangeVaporPerDraw: Schema<number, number>;
    eventExchangePrice6: Schema<number, number>;
    eventExchangePrice7: Schema<number, number>;
    collectionPart1Pattern: Schema<string, string>;
    collectionPart2Pattern: Schema<string, string>;
    disturbExchangePrice: Schema<number, number>;
    normalStar7Threshold: Schema<number, number>;
    normalStar6Threshold: Schema<number, number>;
    normalStar6Prob: Schema<number, number>;
    eventStar6Threshold: Schema<number, number>;
    eventStar7Threshold: Schema<number, number>;
    superLuckyChance: Schema<number, number>;
    superLuckyDisturbMin: Schema<number, number>;
    superLuckyDisturbMax: Schema<number, number>;
    superLuckyVaporMin: Schema<number, number>;
    superLuckyVaporMax: Schema<number, number>;
    normalStarProbs: Schema<string, string>;
    eventPool6Weights: Schema<string, string>;
    eventPool7Weights: Schema<string, string>;
    disturbStarProbs: Schema<string, string>;
    shopDailyLimit: Schema<number, number>;
    ranking1DisplayCount: Schema<number, number>;
    ranking2DisplayCount: Schema<number, number>;
    allowSharedQQBind: Schema<boolean, boolean>;
}>, Schemastery.ObjectT<{
    masterQQ: Schema<string, string>;
    signResetHour: Schema<number, number>;
    signResetMinute: Schema<number, number>;
    dailyExchangeLimit: Schema<number, number>;
    exchangeVaporPerDraw: Schema<number, number>;
    eventExchangePrice6: Schema<number, number>;
    eventExchangePrice7: Schema<number, number>;
    collectionPart1Pattern: Schema<string, string>;
    collectionPart2Pattern: Schema<string, string>;
    disturbExchangePrice: Schema<number, number>;
    normalStar7Threshold: Schema<number, number>;
    normalStar6Threshold: Schema<number, number>;
    normalStar6Prob: Schema<number, number>;
    eventStar6Threshold: Schema<number, number>;
    eventStar7Threshold: Schema<number, number>;
    superLuckyChance: Schema<number, number>;
    superLuckyDisturbMin: Schema<number, number>;
    superLuckyDisturbMax: Schema<number, number>;
    superLuckyVaporMin: Schema<number, number>;
    superLuckyVaporMax: Schema<number, number>;
    normalStarProbs: Schema<string, string>;
    eventPool6Weights: Schema<string, string>;
    eventPool7Weights: Schema<string, string>;
    disturbStarProbs: Schema<string, string>;
    shopDailyLimit: Schema<number, number>;
    ranking1DisplayCount: Schema<number, number>;
    ranking2DisplayCount: Schema<number, number>;
    allowSharedQQBind: Schema<boolean, boolean>;
}>>;
declare module 'koishi' {
    interface Tables {
        gacha_user: {
            qq: string;
            nickname: string;
            status: number;
            protect: number;
        };
        gacha_user_exchange: {
            qq: string;
            create_at: number;
            count: number;
            [key: string]: any;
        };
        gacha_global_switch: {
            id: number;
            status: number;
        };
        gacha_group_switch: {
            group_id: string;
            status: number;
        };
        gacha_sign_config: {
            id: number;
            reset_hour: number;
            reset_minute: number;
        };
        gacha_card_pool: {
            card_id: string;
            card_name: string;
            card_star: number;
            category: string;
        };
        gacha_user_draw_count: {
            qq: string;
            draw_count: number;
            tropical_disturbance: number;
            water_vapor: number;
            no_6star_draws: number;
            no_7star_draws: number;
        };
        gacha_user_sign: {
            qq: string;
            last_sign_time: string;
        };
        gacha_user_card: {
            id: number;
            qq: string;
            card_id: string;
            card_level: number;
            obtain_at: number;
        };
        gacha_shop_daily: {
            id: number;
            shop_date: string;
            card_id: string;
            card_star: number;
            price: number;
            server_bought: number;
            server_limit: number;
        };
        gacha_shop_exchange: {
            id: number;
            qq: string;
            exchange_date: string;
            exchange_count: number;
        };
        gacha_event_pool: {
            code: string;
            card_id: string;
            card_name: string;
            card_star: number;
            card_type: string;
            start_at: number;
            end_at: number;
            created_at: number;
        };
        gacha_user_event_draw: {
            qq: string;
            draw6: number;
            draw7: number;
            [key: string]: any;
        };
        gacha_user_event_pity: {
            qq: string;
            event_code: string;
            pity6: number;
            pity7: number;
            got6: boolean;
            got7: boolean;
        };
        gacha_user_disturb_draw: {
            qq: string;
            draw_count: number;
        };
        gacha_group_member: {
            group_id: string;
            qq: string;
            group_nickname: string;
            card: string;
        };
        gacha_announcement: {
            id: number;
            content: string;
            created_at: number;
        };
        gacha_group_announcement: {
            group_id: string;
            announcement_id: number;
            sent_at: number;
        };
        user_platform_map: {
            platform: string;
            platform_user_id: string;
            qq: string;
        };
    }
    interface Context {
        canvas: {
            createCanvas: (width: number, height: number) => Promise<{
                getContext: (type: '2d') => CanvasRenderingContext2D & {
                    fillStyle: string;
                    fillRect: (x: number, y: number, width: number, height: number) => void;
                    font: string;
                    fillText: (text: string, x: number, y: number) => void;
                    measureText: (text: string) => {
                        width: number;
                    };
                };
                toBuffer: (format: 'png') => Promise<Buffer>;
            }>;
        };
    }
}
export declare function unescapeHtml(str: string): string;
export declare function splitAndPreserveNames(str: string): {
    name1: string;
    name2: string;
    hasAnd: boolean;
};
export declare function apply(ctx: Context, config: PluginConfig): Promise<void>;
