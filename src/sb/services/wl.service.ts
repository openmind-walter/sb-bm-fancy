import { Injectable, OnModuleInit } from '@nestjs/common';
import { LoggerService } from 'src/common/logger.service';
import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { WhiteLabel } from 'src/model/whiteLabel';
import configuration from 'src/configuration';

const DEFULT_WHITE_LABEL = configuration.defultWhiteLabel

@Injectable()
export class WhiteLabelService implements OnModuleInit {

    private activeWhiteLabels: WhiteLabel[] = [];

    constructor(
        private logger: LoggerService,
        private configService: ConfigService,
    ) { }

    async onModuleInit() {
        await this.fetchActiveWhiteLabels();
    }

    async fetchActiveWhiteLabels() {
        try {
            const response = await axios.get(`${this.configService.get('API_SERVER_URL')}/v1/api/white_label/active`);
            this.activeWhiteLabels = response?.data?.result?.length ? [DEFULT_WHITE_LABEL, ...response?.data?.result as WhiteLabel[]] :
                this.activeWhiteLabels.length == 0 ? [DEFULT_WHITE_LABEL] : this.activeWhiteLabels;
            this.logger.info(`active White label updated:  ${JSON.stringify(this.activeWhiteLabels)}`, WhiteLabelService.name);
        } catch (error) {
            this.logger.error(`Error fetching active white labels: ${error.message}`, WhiteLabelService.name);
        }
    }
    getActiveWhiteLabelsId(): number[] {
        return this.activeWhiteLabels?.map(wl => wl.ID);
    }



}
