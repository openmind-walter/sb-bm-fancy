import { Injectable, OnModuleInit } from '@nestjs/common';
import { LoggerService } from 'src/common/logger.service';
import axios, { AxiosInstance } from 'axios';
import { ConfigService } from '@nestjs/config';
import { BMFancyHiddenNav, WLNavConfigResponse, WLNavConfigResponseUpdate } from 'src/model/wlNavConfig';
import { FancyMarket, FancyMarketRunner } from 'src/model/fancy.market';
import { BookmakerMarket } from 'src/model/bookmaker';
import * as http from 'http';
import { MarketEvent } from 'src/model/event';



@Injectable()
export class WhiteLabelNavConfigService implements OnModuleInit {

    private hidenWhiteLabelNavs: BMFancyHiddenNav[] = [];

    private axiosInstance: AxiosInstance;

    constructor(
        private configService: ConfigService,
        private logger: LoggerService
    ) {

        this.axiosInstance = axios.create({
            httpAgent: new http.Agent({
                keepAlive: true,
                maxSockets: 100,
                maxFreeSockets: 50,
                timeout: 5000,
            }),
        });
    }

    async onModuleInit() {
        await this.fetchHiddenWhiteLabelsNav();

        const intervalDuration = 3 * 60 * 60 * 1000; // 3 hours in milliseconds
        setInterval(() => {
            this.removeClosedEventWhiteLabelNavConfig()
            .catch(error => this.logger.error(`Error in scheduled  removeClosedEventWhiteLabelNavConfig task: ${error.message}`, WhiteLabelNavConfigService.name));
        }, intervalDuration);
    }

    private async fetchHiddenWhiteLabelsNav() {
        try {
            const response = await axios.get(`${this.configService.get('API_SERVER_URL')}/v1/api/nav_wl_config`);
            const navsResponse = response?.data?.result?.length ? response?.data?.result as WLNavConfigResponse[] : []
            this.hidenWhiteLabelNavs = navsResponse?.map((nav) => (new BMFancyHiddenNav(nav))) || []
            this.logger.info(`hiddden WhiteLabel Navs:  ${this.hidenWhiteLabelNavs.length}`, WhiteLabelNavConfigService.name);
        } catch (error) {
            this.logger.error(`Error fetchin hidden white labels navs: ${error.message}`, WhiteLabelNavConfigService.name);
        }
    }


    removeHiddenWhiteLabelsNav(id: number) {
        this.hidenWhiteLabelNavs = this.hidenWhiteLabelNavs.filter((nav) => nav.id !== id);
        this.logger.info(`hiddden WhiteLabel Navs removed: id ${id}, ${this.hidenWhiteLabelNavs.length}`, WhiteLabelNavConfigService.name);
    }
    addHiddenWhiteLabelsNav(nav: WLNavConfigResponseUpdate) {
        this.hidenWhiteLabelNavs.push(BMFancyHiddenNav.mapUpdateToResponse(nav));
        this.logger.info(`hiddden WhiteLabel Navs added: id ${nav.id}, ${this.hidenWhiteLabelNavs.length}`, WhiteLabelNavConfigService.name);
    }


    checkHiddenNavForFacyMarket(market: FancyMarket, whiteLabelId: number) {
        if (!market?.runners?.length) return market;

        const runners = market.runners.filter((runner: FancyMarketRunner) => {
            const selectionId = runner.selectionId;

            return !this.hidenWhiteLabelNavs.some(n =>
                Number(n.MarketId) == selectionId &&
                n.type == 'Fancy' &&
                market.eventId == n.eventId &&
                (n.whiteLabelId == 0 || n.whiteLabelId == whiteLabelId)
            );
        });

        return { ...market, runners };
    }

    checkHiddenNavForFacyMarketRunners(eventId: string, fancyRunners: FancyMarketRunner[], whiteLabelId: number) {
        if (!fancyRunners?.length) return fancyRunners;

        const runners = fancyRunners.filter((runner: FancyMarketRunner) => {
            const selectionId = runner.selectionId;

            return !this.hidenWhiteLabelNavs.some(n =>
                Number(n.MarketId) == selectionId &&
                eventId == n.eventId &&
                (n.whiteLabelId == 0 || n.whiteLabelId == whiteLabelId)
            );
        });

        return runners;
    }



    checkHiddenNavForBookmakerMarket(market: BookmakerMarket, whiteLabelId: number): BookmakerMarket {
        const hidden = this.hidenWhiteLabelNavs.some(n =>
            n.MarketId == market.providerId &&
            market.eventId == n.eventId &&
            (n.whiteLabelId == 0 || n.whiteLabelId == whiteLabelId)
        )
        return { ...market, isVeiled: hidden ? 1 : 0 };
    }


    private async removeClosedEventWhiteLabelNavConfig() {
        try {
            const eventIds = [...new Set(this.hidenWhiteLabelNavs.map(c => c.eventId))];
            if (eventIds.length == 0) return;
            const ids = eventIds.join(',');
            const params = { ids };
            const url = `${this.configService.get('BF_REST_SERVER_URL')}/bf/events`
            const response = await this.axiosInstance.get(url, { params });
            const events = response.data?.data as MarketEvent[];
            if (!events?.length) return;
            const closedEventIds = eventIds.filter(eventId => !events.some(e => e.id == eventId));

            this.hidenWhiteLabelNavs = this.hidenWhiteLabelNavs.filter(nav => !closedEventIds.includes(nav.eventId));
            this.logger.info(`Removed hidden WhiteLabel Navs for closed events: ${closedEventIds.join(', ')}`, WhiteLabelNavConfigService.name);

            const IDS = this.hidenWhiteLabelNavs
                .filter(nav => closedEventIds.includes(nav.eventId))
                .map(nav => nav.id);

            await this.removetWhiteLabelNavConfig(IDS.join(','));

        }
        catch (error) {
            this.logger.error(`Error fetchin hidden white labels navs: ${error.message}`, WhiteLabelNavConfigService.name);
        }
    }


    private async removetWhiteLabelNavConfig(IDS: string) {

        try {

            const url = `${this.configService.get('API_SERVER_URL')}/v1/api/nav_wl_config/delete_many`;
            const response = await this.axiosInstance.post(url, { ids: IDS });
            if (response.data?.result) {
                this.logger.info(`Removed closed hidden WhiteLabel Navs: ${IDS}`, WhiteLabelNavConfigService.name);
            }
            else
                this.logger.error(`Error removing hidden WhiteLabel Navs: ${IDS},${response.data}`, WhiteLabelNavConfigService.name);
        }
        catch (error) {
            this.logger.error(`Error removetWhiteLabelNavConfig: ${error.message}`, WhiteLabelNavConfigService.name);
        }


    }



}
