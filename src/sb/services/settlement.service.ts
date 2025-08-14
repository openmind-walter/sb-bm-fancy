
import { Injectable, OnModuleDestroy, OnModuleInit, } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { LoggerService } from 'src/common/logger.service';
import { BettingType, SIDE } from 'src/model';
import { BookmakerMarket, BookmakerRunner, BookmakerRunnerStaus, BookmakerStaus } from 'src/model/bookmaker';
import { PendingBet } from 'src/model/penndigBet';
import { CacheService } from 'src/cache/cache.service';
import { CachedKeys } from 'src/common/cachedKeys';
import configuration from 'src/configuration';
import { MarketOutCome, MarketOutComeType } from 'src/model/Marketoutcome';
import { EventResult } from 'src/model/eventResult';
import { WhiteLabelService } from './wl.service';

enum SettlementResult {
    'WON' = "WON",
    "LOST" = "LOST",
    "VOIDED" = "VOIDED"
}

const { dragonflyClient, sbHashKey } = configuration;
@Injectable()
export class SettlementService implements OnModuleInit, OnModuleDestroy {
    private fancyOutComeUpdateInterval: NodeJS.Timeout;
    private bookMakerOutComeUpdateInterval: NodeJS.Timeout;

    constructor(
        private configService: ConfigService,
        private logger: LoggerService,
        private readonly cacheService: CacheService,
        private whiteLabelService: WhiteLabelService,

    ) { }
    async onModuleInit() {
        // await this.checkSettlement();
    }

    private isCheckingFancy = false;
    private isCheckingBookmaker = false;

    private async checkSettlement() {
        await this.checkBookMakerSettlement();
        await this.checkFancyOutcome();

        this.fancyOutComeUpdateInterval = setInterval(async () => {
            if (this.isCheckingFancy) return;
            this.isCheckingFancy = true;
            try {
                await this.checkFancyOutcome();
            } finally {
                this.isCheckingFancy = false;
            }
        }, 60000);

        this.bookMakerOutComeUpdateInterval = setInterval(async () => {
            if (this.isCheckingBookmaker) return;
            this.isCheckingBookmaker = true;
            try {
                await this.checkBookMakerSettlement();
            } finally {
                this.isCheckingBookmaker = false;
            }
        }, 65100);
    }

    onModuleDestroy() {
        clearInterval(this.fancyOutComeUpdateInterval);
        clearInterval(this.bookMakerOutComeUpdateInterval);
    }


    async getBookmakerPenndingbet(all?) {
        const { serviceId } = configuration;
        const URL = `${process.env.API_SERVER_URL}/v1/api/sb_placebet/pending/${all ? 'by_betting_service' : 'betting_service'}/${BettingType.BOOKMAKER}/${serviceId}`
        try {
            const response = (await axios.get(URL))?.data;
            if (!response?.result || response?.status === "error") {
                this.logger.error(`Error fetching SB pending bets:  ${response?.status} ${URL}`, SettlementService.name);
                return;
            }
            return (response?.result || []) as PendingBet[];
        } catch (error) {
            this.logger.error(`Error fetching SB pending bets: ${error.message} ${URL}`, SettlementService.name);

            return [];
        }
    }




    async getFancyPenndingbet(all?) {
        const { serviceId } = configuration;
        const URL = `${process.env.API_SERVER_URL}/v1/api/sb_placebet/pending/${all ? 'by_betting_service' : 'betting_service'}/${BettingType.FANCY}/${serviceId}`
        try {
            const response = (await axios.get(URL))?.data;

            if (!response?.result || response?.status === "error") {
                this.logger.error(`Error fetching SB pending bets: ${response?.status} ${URL}`, SettlementService.name);
                return;
            }
            return (response?.result || []) as PendingBet[];
        } catch (error) {
            this.logger.error(`Error fetching SB pending bets: ${error.message} ${URL}`, SettlementService.name);

            return [];
        }
    }




    private async checkBookMakerSettlement() {
        try {

            const pendingBets = await this.getBookmakerPenndingbet();
            if (pendingBets.length === 0) return;

            // Fetch market outcomes once and filter for BM type
            const marketOutcomes = (await this.getMarketOutCome()).filter(m => m.market_type == MarketOutComeType.BM);

            for (const bet of pendingBets) {
                const field = CachedKeys.getBookMakerHashField(bet.EVENT_ID, bet.SERVICE_ID, bet.PROVIDER_ID);
                const bookMakerMarketHash = await this.cacheService.hGet(dragonflyClient, sbHashKey, field);
                const bookMaker = bookMakerMarketHash ? JSON.parse(bookMakerMarketHash) as BookmakerMarket : null;


                const marketOutcome = marketOutcomes.find(m => m.event_id == Number(bet.EVENT_ID) && m.market_id?.toString() == bet.PROVIDER_ID);
                if (marketOutcome) {
                    if (bookMaker) await this.closeBookmakerMarket(bookMaker);
                    if (marketOutcome.result == -1) {
                        // await this.betVoided(bet.ID);
                        this.logger.info(` BookmakeBet voided: Bet ID: ${bet.ID}, Event: ${bet.EVENT_ID}, Selection: ${bet.SELECTION_ID}, Market: ${bet.MARKET_ID}, Provider: ${bet.PROVIDER_ID}`, SettlementService.name);
                    } else {
                        const settlementResult = marketOutcome.result == bet.SELECTION_ID ? SettlementResult.WON : SettlementResult.LOST;
                        // await this.betSettlement(bet.BF_BET_ID, settlementResult);
                        this.logger.info(`Bookmaker Bet settled using market outcome: Bet ID: ${bet.ID}, Result: ${settlementResult}, Event: ${bet.EVENT_ID},provider ${bet?.PROVIDER_ID}, Selection: ${bet.SELECTION_ID}, Market: ${bet.MARKET_ID}`, SettlementService.name);
                    }
                    await this.saveSettlementResult(bet.EVENT_ID, bet.MARKET_ID, bet.SELECTION_ID, bet.PROVIDER_ID, marketOutcome, marketOutcome.result, BettingType.BOOKMAKER);
                    continue;
                }


            }
        } catch (error) {
            this.logger.error(`Error checking bookmaker settlement: ${error.message}`, SettlementService.name);
        }
    }





    private async checkFancyOutcome() {
        try {
            const penndingFancyBets = await this.getFancyPenndingbet();

            if (penndingFancyBets.length === 0) return;

            // this.logger.info(`Check fancy Settlement : ${penndingFancyBets?.length}`, SettlementService.name);
            if (penndingFancyBets?.length == 0) return;
            const marketOutComes = await this.getMarketOutCome();
            if (marketOutComes?.length == 0) return;

            for (const bet of penndingFancyBets) {
                const marketOutCome = marketOutComes.find(m => m?.event_id == Number(bet?.EVENT_ID) && m?.market_id == bet?.SELECTION_ID &&
                    m.market_type == MarketOutComeType.FANCY)
                if (marketOutCome) {
                    const result = Number(marketOutCome.result);
                    const price = Number(bet.PRICE);
                    if (result == -1) {
                        this.logger.info(`on fancy bet settlement id: ${bet?.ID}, side: ${bet?.SIDE} ,price: ${bet?.PRICE} , outcome result : ${marketOutCome.result} ,result ${SettlementResult.VOIDED}, event id ${bet?.EVENT_ID} ,selection id ${bet?.SELECTION_ID} `, SettlementService.name)

                    } else if (
                        (bet.SIDE == SIDE.BACK && result >= price) ||
                        (bet.SIDE == SIDE.LAY && result < price)) {
                        this.logger.info(`on fancy bet settlement id: ${bet?.ID}, side: ${bet?.SIDE} ,price: ${bet?.PRICE} , outcome result : ${marketOutCome.result} ,result ${SettlementResult.WON}, event id ${bet?.EVENT_ID} ,selection id ${bet?.SELECTION_ID} `, SettlementService.name)

                    }
                    else
                        this.logger.info(`on fancy bet settlement id: ${bet?.ID} ,side: ${bet?.SIDE}, price: ${bet?.PRICE} , outcome result : ${marketOutCome.result} ,result ${SettlementResult.LOST}, event id ${bet?.EVENT_ID} ,selection id ${bet?.SELECTION_ID} `, SettlementService.name)




                    await this.saveSettlementResult(bet.EVENT_ID, bet.MARKET_ID, bet.SELECTION_ID, bet.PROVIDER_ID, marketOutCome, result, BettingType.FANCY);
                }

            }

        } catch (error) {
            this.logger.error(`Error on check fancy settlement  : ${error}`, SettlementService.name);
        }


    }

    private async getMarketOutCome() {
        try {

            const outcomeResponse = (await axios.get(`${this.configService.get("PROVIDER_SB_ENDPOINT")}/get-latest-results`))?.data;
            if (outcomeResponse?.status == 200)
                return outcomeResponse?.data as MarketOutCome[];
            else {
                this.logger.error(`Error on  get  market outcome from provider SB : ${outcomeResponse}`, SettlementService.name);
                return []
            }
        } catch (error) {
            this.logger.error(`Error on  get  market outcome from provider SB: ${error.message}`, SettlementService.name);
            return []
        }

    }

    private async saveSettlementResult(EVENT_ID: string, MARKET_ID: string, SELECTION_ID: number, PROVIDER_ID, RESULT: any, OUTCOME, BETTING_TYPE) {

        try {
            const closed_time = new Date().toISOString();
            const eventResult = new EventResult(EVENT_ID, MARKET_ID, SELECTION_ID, PROVIDER_ID, 'SB', closed_time, RESULT, OUTCOME, BETTING_TYPE)
            const url = `${process.env.API_SERVER_URL}/v1/api/events_result`;
            const response = await axios.post(url, eventResult)
            if (response?.data.status != 'ok') {
                this.logger.error(`Error on  saveSettlementResult: ${JSON.stringify(response?.data)} ,${JSON.stringify(eventResult)}`, SettlementService.name);
            }
            else
                await this.updateSettlementResultSB();
        } catch (error) {
            this.logger.error(`Error on  saveSettlementResult: ${error}`, SettlementService.name);
        }

    }

    private async updateSettlementResultSB() {
        try {
            const url = `${process.env.API_SERVER_URL}/v1/api/settlement_sb`;
            const response = await axios.post(url)
            if (response?.data.status != 'ok') {
                this.logger.error(`Error on  updateSettlementResultSB :${JSON.stringify(response?.data)}`, SettlementService.name);
            }
        } catch (error) {
            this.logger.error(`Error on update Settlement SB: ${error}`, SettlementService.name);
        }
    }



    async getBookmakerMarketFromSB(eventId, providerId) {
        try {
            const bmResponse = (await axios.get(`${this.configService.get("SB_REST_SERVER_URL")}/sb/bm/event-bookmaker/${eventId}/${providerId}`))?.data;
            return (bmResponse?.data ? bmResponse?.data : null) as BookmakerMarket;

        } catch (error) {
            this.logger.error(`Error on getBookmakerMarketFromSB : ${error}`, SettlementService.name);
        }
    }


    private async closeBookmakerMarket(bookMaker: BookmakerMarket) {
        try {
            const { redisPubClientFE } = configuration;
            const updatedRunner: BookmakerRunner[] = bookMaker.runners.map(runner => ({
                ...runner,
                status: BookmakerRunnerStaus.CLOSED
            }));

            const updatedBookmaker: BookmakerMarket = {
                ...bookMaker,
                runners: updatedRunner,
                status: BookmakerStaus.CLOSED
            };
            const wls = this.whiteLabelService.getActiveWhiteLabelsId();
            if (!wls || wls.length === 0) return;

            const promises = wls.map(async (wl) => {
                const serviceId = `${wl}-${updatedBookmaker.serviceId}`;
                const field = CachedKeys.getBookMakerHashField(updatedBookmaker.eventId, serviceId, updatedBookmaker.providerId);
                const marketPubKey = CachedKeys.getBookMakerPub(updatedBookmaker.marketId, wl, updatedBookmaker.serviceId, updatedBookmaker.providerId);

                try {
                    await Promise.all([
                        this.cacheService.hset(dragonflyClient, sbHashKey, field, JSON.stringify(updatedBookmaker)),
                        this.cacheService.publish(redisPubClientFE, marketPubKey, JSON.stringify(updatedBookmaker))
                    ]);
                } catch (error) {
                    this.logger.error(`Error while processing white label ${wl}: ${error}`, SettlementService.name);
                }
            });

            await Promise.all(promises);

        } catch (error) {
            this.logger.error(`Error closing Bookmaker Market: ${error.message || error}`, SettlementService.name);
        }
    }


}



