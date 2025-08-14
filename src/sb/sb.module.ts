import { Module } from '@nestjs/common';
import { LoggerService } from 'src/common/logger.service';
import { BookMakerUpdateService } from './services/bookmaker.update.service';
import { FancyUpdateService } from './services/fancy.update.service';
import { CacheModule } from 'src/cache/cache.module';
import { WhiteLabelService } from './services/wl.service';
import { BullModule } from '@nestjs/bull';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { getSanitizedRedisUrl } from 'src/utlities';
import { SBUpdateService } from './services/sb.update.service';
import { SettlementService } from './services/settlement.service';
import { BmFancyConfigService } from './services/bm.fancy.config.service';
import { WhiteLabelNavConfigService } from './services/wl.nav.config.service';
import { UnSettledPlacebetService } from './services/unsettled.placebet.service';


@Module({
    imports: [
        CacheModule,
        BullModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: async (configService: ConfigService) => ({
                url: getSanitizedRedisUrl(configService.get<string>('REDIS_BE_URL')),
                limiter: {
                    max: 1000,
                    duration: 60000,
                },
                isGlobal: true,
            }),
            inject: [ConfigService],
        }),
        BullModule.registerQueue(
            {
                name: 'bookMakerUpdate',
                defaultJobOptions: {
                    removeOnComplete: true,
                    removeOnFail: true,
                },
            },
            {
                name: 'fancyUpdate',
                defaultJobOptions: {
                    removeOnComplete: true,
                    removeOnFail: true,
                },
            }
        ),
    ],
    providers: [
        LoggerService,
        WhiteLabelService,
        BookMakerUpdateService,
        FancyUpdateService,
        SBUpdateService,
        SettlementService,
        BmFancyConfigService,
        WhiteLabelNavConfigService,
        UnSettledPlacebetService
    ],
})
export class SbModule { }
