/**
 * 配置装配：把 resources/config 下四份 JSON 的原始结构转成 GameConfig。
 * 纯函数，不 import 'cc'，方便在 Node 里直接跑。
 */
import { GameConfig, MatKind, LevelCfg } from './Types';

type Raw = Record<string, any>;

export function buildConfig(rawPlayer: Raw, rawModules: Raw, rawGarbage: Raw, rawLevel: Raw): GameConfig {
  const mats: Raw = rawGarbage.materials || {};
  const cap: Record<MatKind, number> = {
    metal: mats.metal?.capacity ?? 20,
    plastic: mats.plastic?.capacity ?? 20,
    paper: mats.paper?.capacity ?? 20,
    glass: mats.glass?.capacity ?? 20,
  };

  return {
    player: rawPlayer.player,
    loadStates: rawPlayer.loadStates,
    skills: rawPlayer.skills,
    unload: rawPlayer.unload,
    growth: rawPlayer.growth,
    printCost: rawModules.printCost,
    swapCost: rawModules.swapCost,
    swapCastTime: rawModules.swapCastTime,
    matCapacity: cap,
    modules: rawModules.modules,
    garbage: (rawGarbage.garbage || []).map((g: Raw) => ({
      key: g.key,
      name: g.name,
      mat: g.material,
      mass: g.mass,
      val: g.value,
      exp: g.exp,
      mag: g.magnetizable === true,
      r: g.radius,
      shape: g.shape,
    })),
    level: rawLevel as LevelCfg,
  };
}
