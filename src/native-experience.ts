import { NativeModules } from 'react-native';

export type ExperienceSettings={reminders:boolean;permission:boolean;sounds:boolean;minute:number};
type Experience={
  settings():Promise<ExperienceSettings>;
  configure(reminders:boolean,minute:number,sounds:boolean):Promise<void>;
  preview():Promise<void>;
  play(kind:'created'|'move'|'done'):void;
};
export const experience:Experience|undefined=NativeModules.IzlekExperience;
export function taskSound(kind:'created'|'move'|'done'){
  experience?.play(kind);
}
