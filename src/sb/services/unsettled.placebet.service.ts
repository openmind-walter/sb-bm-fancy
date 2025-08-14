import { Injectable, OnModuleInit, } from '@nestjs/common';
import { LoggerService } from 'src/common/logger.service';
import { CacheService } from 'src/cache/cache.service';
import axios from 'axios';
import { UnsettledPlacebet } from 'src/model/unsettled.bets';
import { SettlementService } from './settlement.service';
import { ConfigService } from '@nestjs/config';
import { MarketEvent } from 'src/model/event';
import { timeout } from 'rxjs';
import { from, lastValueFrom, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { BettingType } from 'src/model';

@Injectable()
export class UnSettledPlacebetService implements OnModuleInit {

    constructor(
        private logger: LoggerService,
        private readonly cacheService: CacheService,
        private readonly settlementService: SettlementService,
        private configService: ConfigService,
    ) { }
    async onModuleInit() {

        setInterval(() => {
            this.checkUnsettledFancyBets();
        }, 4.5 * 60 * 1000);

        setInterval(() => {
            this.checkUnsettledBookmakerBets();
        }, 5 * 60 * 1000);

    }


    private async checkUnsettledFancyBets() {

        try {
            let bets = await this.settlementService.getFancyPenndingbet(true);
            bets = bets.filter(bet => bet.SELECTION_ID.toString().length < 8)
            if (!bets || bets?.length === 0) return;
            const closedEvents = await this.getClosedEvents(Array.from(new Set(bets.map(bet => bet.EVENT_ID))));
            let unsettledBets = bets.filter(bet => closedEvents.includes(bet.EVENT_ID));
            if (unsettledBets.length === 0) return;
            const savedUnsettledBets = await this.getUnSettled(BettingType.FANCY);
            unsettledBets = unsettledBets.filter(bet => savedUnsettledBets.find(b => b.EVENT_ID == bet.EVENT_ID &&
                b.MARKET_ID == bet.MARKET_ID && b.SELECTION_ID == bet.SELECTION_ID) === undefined)
            if (unsettledBets.length === 0) return;
            await Promise.all(unsettledBets.map(bet => this.saveUnSettled(bet.EVENT_ID, bet.MARKET_ID, bet.SELECTION_ID, bet.PROVIDER_ID, bet.SERVICE_ID, BettingType.FANCY, bet.ID)));
            this.logger.info(`Unsettled Fancy bets saved: ${unsettledBets.length}`, UnSettledPlacebetService.name);

        } catch (error) {
            this.logger.error(`Error on check unsettled fancy bets: ${error}`, UnSettledPlacebetService.name);

        }

    }


    private async checkUnsettledBookmakerBets() {
        try {
            const bets = await this.settlementService.getBookmakerPenndingbet(true);
            if (!bets || bets?.length === 0) return;
            const closedEvents = await this.getClosedEvents(Array.from(new Set(bets.map(bet => bet.EVENT_ID))));
            let unsettledBets = bets.filter(bet => closedEvents.includes(bet.EVENT_ID));
            if (unsettledBets.length === 0) return;
            const savedUnsettledBets = await this.getUnSettled(BettingType.BOOKMAKER);
            unsettledBets = unsettledBets.filter(bet => savedUnsettledBets.find(b => b.EVENT_ID == bet.EVENT_ID &&
                b.MARKET_ID == bet.MARKET_ID && b.SELECTION_ID == bet.SELECTION_ID) === undefined)
            if (unsettledBets.length === 0) return;
            await Promise.all(unsettledBets.map(bet => this.saveUnSettled(bet.EVENT_ID, bet.MARKET_ID, bet.SELECTION_ID, bet.PROVIDER_ID, bet.SERVICE_ID, BettingType.BOOKMAKER, bet.ID)));
            this.logger.info(`Unsettled Bookmaker bets saved: ${unsettledBets.length}`, UnSettledPlacebetService.name);
        } catch (error) {
            this.logger.error(`Error on check unsettled bets: ${error}`, UnSettledPlacebetService.name);
        }
    }


    private async saveUnSettled(EVENT_ID: string, MARKET_ID: string, SELECTION_ID: number, PROVIDER_ID, SERVICE_ID, BETTING_TYPE, BF_PLACEBET_ID) {
        try {
            const eventResult = new UnsettledPlacebet(EVENT_ID, MARKET_ID, SELECTION_ID, PROVIDER_ID, 'SB', SERVICE_ID, BETTING_TYPE, BF_PLACEBET_ID)
            const url = `${process.env.API_SERVER_URL}/v1/api/unsettled_bet`;
            const response = await axios.post(url, eventResult)
            if (response?.data.status != 'ok') {
                this.logger.error(`Error on  save unsettled bets ${JSON.stringify(response?.data)} ,${JSON.stringify(eventResult)}`, UnSettledPlacebetService.name);
            }
        } catch (error) {
            this.logger.error(`Error on save unSettled  bets: ${error}`, UnSettledPlacebetService.name);
        }
    }


    private async getUnSettled(betting_type: BettingType) {
        const url = `${process.env.API_SERVER_URL}/v1/api/unsettled_bet_provider_betting_type/SB/${betting_type}`;
        try {
            const response = await axios.get(url)
            if (response?.data.status != 'ok') {
                this.logger.error(`Error on  get unsettled bets ${JSON.stringify(response?.data)} `, UnSettledPlacebetService.name);
                return [];
            }
            return response?.data?.result || [];
        } catch (error) {
            this.logger.error(`Error on get unSettled  bets: ${error} ${url}`, UnSettledPlacebetService.name);
            return [];
        }
    }




    async getClosedEvents(uniqueEventIds: string[]): Promise<string[]> {
        try {
            const batches: string[][] = [];
            for (let i = 0; i < uniqueEventIds.length; i += 5) {
                batches.push(
                    uniqueEventIds.slice(i, i + 5).map((EVENT_ID) => EVENT_ID),
                );
            }

            const foundEventIds = new Set<string>();
            const skippedEventIds = new Set<string>();
            for (const batch of batches) {
                const idsString = batch.join(',');

                const events = await lastValueFrom(
                    from(this.checkIfEventExists(idsString)).pipe(
                        timeout(5000),
                        catchError(() => of(null)),
                    ),
                );

                if (Array.isArray(events)) {
                    events.forEach((e: { id: string }) => foundEventIds.add(e.id));
                } else {
                    // Mark these event IDs as skipped due to error/timeout
                    batch.forEach((id) => skippedEventIds.add(id));
                    this.logger.info(
                        `Skipped batch due to error or timeout in checkIfEventExists: ${idsString}`,
                        UnSettledPlacebetService.name,
                    );
                }
            }
            return uniqueEventIds.filter(
                (EVENT_ID) =>
                    !foundEventIds.has(EVENT_ID) && !skippedEventIds.has(EVENT_ID),
            );
        } catch (error) {
            this.logger.error(
                `Error in getClosedEvents: ${error}`,
                UnSettledPlacebetService.name,
            );
            return [];
        }

    }

    private async checkIfEventExists(ids: string): Promise<MarketEvent[]> {
        try {
            const url = `${this.configService.get('BF_REST_SERVER_URL')}/bf/events?ids=${ids}`;
            const res = await axios.get(url);
            const data = res?.data?.data;

            if (Array.isArray(data)) {
                return data;
            }
            return null;
        } catch (err) {
            this.logger.error(
                `error on check on check if event exists ${err}`,
                UnSettledPlacebetService.name,
            );
            return null;
        }
    }

}



