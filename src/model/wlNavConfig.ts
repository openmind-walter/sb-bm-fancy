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

export interface WLNavConfigResponseUpdate {
    created_on: string;
    id: number;
    is_visible: boolean;
    market_type: string;
    name: string;
    nav_id: string;
    type: BMFancyHiddenNavType;
    white_label_id: number;
}



export enum WLNavConfigUpdateType {
    DELETE = 'DELETE',
    INSERT = 'INSERT',
    UPDATE = 'UPDATE'
}

export interface WLNavConfigUpdate {
    type: WLNavConfigUpdateType;
    nav_wl_config: WLNavConfigResponseUpdate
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


    static mapUpdateToResponse(update:  WLNavConfigResponseUpdate ): BMFancyHiddenNav
    {
        return new BMFancyHiddenNav({
            ID: update.id,
            NAME: update.name,
            TYPE: update.type,
            MARKET_TYPE: update.market_type,
            WHITE_LABEL_ID: update.white_label_id,
            NAV_ID: update.nav_id,
            IS_VISIBLE: update.is_visible,
            CREATED_ON: update.created_on
        });
    }


    }





