import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import axios from 'axios';
import { Client } from 'pg';
import { LoggerService } from 'src/common/logger.service';
import { BmFancyConfig, BookmakerFancyConfig, BookmakerFancyConfigUpdate, ConfigType } from 'src/model';
import { BookmakerMarket } from 'src/model/bookmaker';
import { FancyMarket } from 'src/model/fancy.market';
import { WhiteLabelService } from './wl.service';
import { WhiteLabelNavConfigService } from './wl.nav.config.service';
import { WLNavConfigUpdate, WLNavConfigUpdateType } from 'src/model/wlNavConfig';



@Injectable()
export class BmFancyConfigService implements OnModuleInit, OnModuleDestroy {
  private client: Client;
  private minBetSize = 100;
  private maxBetSize = 100000;

  private bmFancyConfigs: BmFancyConfig[]
  private isBMFancyConfigInitialized: Promise<void>;
  constructor(
    private logger: LoggerService,
    private witeLabelService: WhiteLabelService,
    private whiteLabelNavConfigService: WhiteLabelNavConfigService,
  ) {

  }

  async onModuleInit() {
    this.isBMFancyConfigInitialized = this.getbookmakerFancyConfig()
    this.trackBMfacnyConfigChange()
  }

  async onModuleDestroy() {
    await this.client.end();
    console.log('Disconnected from PostgreSQL');
  }


  async trackBMfacnyConfigChange() {
    try {
      this.client = new Client({
        connectionString: process.env.POSTGRES_URL
      });

      this.client.on('end', () => {
        this.logger.error(`Postgres client disconnected`, BmFancyConfigService.name);
        process.exit(1);
      });
      await this.client.connect();

      this.client.on('notification', async (msg) => {
        if (msg.channel === 'bookmaker_fancy_config_update') {
          const payloadObject = JSON.parse(msg?.payload) as BookmakerFancyConfigUpdate;
          if (payloadObject.type == ConfigType.SB) {
            this.updateBookmakerFancyConfig(payloadObject)
            this.logger.info(`bookmaker_fancy_config_update: ${JSON.stringify(payloadObject)}`, BmFancyConfigService.name);
          }
        }
        if (msg.channel == 'wl_changes') {
          this.logger.info(" on DB white label update", BmFancyConfigService.name)
          this.witeLabelService.fetchActiveWhiteLabels().catch((err) =>
            this.logger.error(`Failed to fetch active white labels: ${err.message}`, BmFancyConfigService.name)
          );
        }

        if (msg.channel == 'nav_wl_config_update') {
          const payloadObject = JSON.parse(msg?.payload) as WLNavConfigUpdate;
          this.logger.info(` on DB nav wl config update update ${msg?.payload}`, BmFancyConfigService.name)
          if (payloadObject?.type == WLNavConfigUpdateType?.DELETE)
            this.whiteLabelNavConfigService.removeHiddenWhiteLabelsNav(payloadObject?.nav_wl_config?.id)
          else if (payloadObject?.type == WLNavConfigUpdateType?.INSERT)
            this.whiteLabelNavConfigService.addHiddenWhiteLabelsNav(payloadObject?.nav_wl_config)


        }

      });
      await this.client.query('LISTEN bookmaker_fancy_config_update');
      await this.client.query('LISTEN wl_changes');
      await this.client.query('LISTEN nav_wl_config_update');

    } catch (err) {
      this.logger.error(` subscribe placebet databse notification : can't connect  to database  exiting ...`, BmFancyConfigService.name);
      process.exit(1);
    }

  }





  async getbookmakerFancyConfig() {
    try {
      const url = `${process.env.API_SERVER_URL}/v1/api/bookmaker_fancy_config`
      const response = await axios.get(url);
      if (response.data?.result?.length > 0) {
        const configs = response.data?.result as BookmakerFancyConfig[];
        this.logger.info(`getbookmakerFancyConfig ${JSON.stringify(configs ?? [])} `, BmFancyConfigService.name);
        this.setBookmakerFancyConfig(configs);
        this.logger.info(`bookmakerFancyConfig min  max value updated ${JSON.stringify(configs ?? [])} `, BmFancyConfigService.name);
      }
    } catch (err) {
      this.logger.error(`getbookmakerFancyConfig: ${err.message}`, BmFancyConfigService.name);
    }

  }





  async upateMinMaxBetSizeFacyMarket(market: FancyMarket, whiteLabelId: number) {
    if (market?.runners?.length == 0) return market;

    const { minBetSize, maxBetSize } = await this.getBMFacyConfigWhiteLabel(whiteLabelId);

    const runners = market.runners.map(runner => (
      { ...runner, minBetSize, maxBetSize }
    ))
    return { ...market, runners }
  }


  private async getBMFacyConfigWhiteLabel(whiteLabelId: number) {
    const bmFacnyConfigs = await this.getBMFacnyConfigs()
    const bmConfig = bmFacnyConfigs.find(c => c?.whiteLabelId == whiteLabelId) ?? bmFacnyConfigs.find(c => c?.whiteLabelId == null || c?.whiteLabelId == 0);
    const minBetSize = bmConfig?.minBetSize && bmConfig.minBetSize > 0 ? bmConfig.minBetSize : this.minBetSize;
    const maxBetSize = bmConfig?.maxBetSize && bmConfig.maxBetSize > 0 ? bmConfig.maxBetSize : this.maxBetSize;

    return { minBetSize, maxBetSize }
  }

  async updateMinMaxBetSizeBookmakerMarket(market: BookmakerMarket, whiteLabelId: number) {
    const { minBetSize, maxBetSize } = await this.getBMFacyConfigWhiteLabel(whiteLabelId);
    return { ...market, minBet: minBetSize, maxBet: maxBetSize }
  }
  private setBookmakerFancyConfig(configs: BookmakerFancyConfig[]): void {
    this.bmFancyConfigs = configs.map(config => {
      return {
        id: config.ID,
        minBetSize: config?.MIN_BET_SIZE !== null && config?.MIN_BET_SIZE !== undefined ? Number(config?.MIN_BET_SIZE) : this.minBetSize,
        maxBetSize: config?.MAX_BET_SIZE !== null && config?.MAX_BET_SIZE !== undefined ? Number(config?.MAX_BET_SIZE) : this.maxBetSize,
        type: config.TYPE,
        whiteLabelId: config?.WHITE_LABEL_ID

      }
    })

  }

  private updateBookmakerFancyConfig(config: BookmakerFancyConfigUpdate): void {
    if (!config || !config?.new_min_bet_size || !config?.new_max_bet_size) return;
    const updateConfig = {
      id: config.id,
      minBetSize: Number(config?.new_min_bet_size),
      maxBetSize: Number(config?.new_max_bet_size),
      type: config.type,
      whiteLabelId: config?.white_label_id
    } as BmFancyConfig;

    if (this.bmFancyConfigs.find(c => c.id == updateConfig.id)) {
      this.bmFancyConfigs = this.bmFancyConfigs.map(c => c.id === updateConfig.id ? updateConfig : c);
    } else {
      this.bmFancyConfigs.push(updateConfig);
    }

  }

  private async getBMFacnyConfigs() {
    await this.isBMFancyConfigInitialized;
    return this.bmFancyConfigs;
  }



}






