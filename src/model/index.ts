

export type EventType = {
  children: any;
  id: string;
  name: string;
};

export type Competition = {
  id: string;
  name: string;
};

export enum SIDE {
  BACK = 'BACK',
  LAY = 'LAY'
}


export enum BettingType {
  BOOKMAKER = "ODDS",
  FANCY = "LINE"
}



export interface BookmakerFancyConfigUpdate {
  id: number;
  old_max_bet_size?: number;
  new_max_bet_size?: number;
  old_min_bet_size?: number;
  new_min_bet_size?: number;
  type?: ConfigType;
  white_label_id?: number;
}
export enum ConfigType {
  AUTO_BF = 'AUTO_BF',
  SB = 'SB'
}



export interface BookmakerFancyConfig {
  ID: number
  MIN_BET_SIZE: never;
  MAX_BET_SIZE: number;
  TYPE: string;
  WHITE_LABEL_ID: number
}

export interface BmFancyConfig {
  id: number
  minBetSize?: number;
  maxBetSize?: number;
  type: string;
  whiteLabelId?: number;
}

