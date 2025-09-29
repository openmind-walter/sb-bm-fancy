import { BettingType } from ".";

export class UnsettledPlacebet {
    EVENT_ID: string;
    MARKET_ID: string;
    PROVIDER_ID: string;
    PROVIDER: String;
    CLOSED_TIME: string;
    RESULT: any;
    SELECTION_ID: number;
    OUTCOME: number;
    BETTING_TYPE:BettingType
    SERVICE_ID: string;
    BF_PLACEBET_ID:number
    constructor(
        EVENT_ID: string,
        MARKET_ID: string,
        SELECTION_ID: number,
        PROVIDER_ID: string,
        PROVIDER: string,
        SERVICE_ID: string, 
        BETTING_TYPE:BettingType,
        BF_PLACEBET_ID:number
    ) {
        this.EVENT_ID = EVENT_ID;
        this.MARKET_ID = MARKET_ID;
        this.PROVIDER_ID = PROVIDER_ID;
        this.PROVIDER = PROVIDER;
        this.SERVICE_ID = SERVICE_ID;
        this.SELECTION_ID = SELECTION_ID;
        this.BETTING_TYPE = BETTING_TYPE;
        this.BF_PLACEBET_ID = BF_PLACEBET_ID;
    }
}
