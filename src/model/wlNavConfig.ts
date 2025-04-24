export interface WLNavConfigResponse {
    CREATED_ON: string;
    ID: number;
    IS_VISIBLE: boolean;
    MARKET_TYPE: string;
    NAME: string;
    NAV_ID: string;
    TYPE: BMFancyHiddenNavType;
    WHITE_LABEL_ID: number;
}

export enum WLNavConfigUpdateType {
    DELETE = 'DELETE',
    INSERT = 'INSERT',
    UPDATE = 'UPDATE'
}

export interface WLNavConfigUpdate {
    type: WLNavConfigUpdateType;
    nav_wl_config: WLNavConfigResponse
}

export enum BMFancyHiddenNavType {
    BOOKMAKER = 'AUTO_BF',
    FANCY = 'Fancy',
}

export class BMFancyHiddenNav {

    id: number;
    name: string;
    type: BMFancyHiddenNavType;
    marketType: string;
    whiteLabelId: number;
    eventId: string;
    MarketId: string;

    constructor(config: WLNavConfigResponse) {
        const navId = config.NAV_ID.split('-');
        this.id = config.ID;
        this.name = config.NAME;
        this.type = config.TYPE;
        this.marketType = config.MARKET_TYPE;
        this.whiteLabelId = config.WHITE_LABEL_ID;
        this.eventId = navId[0];
        this.MarketId = navId[1];
    }

} 
