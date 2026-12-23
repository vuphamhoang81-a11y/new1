import {useEffect, useRef, useState} from 'react';
import {
  Axe,
  BookOpen,
  BrickWall,
  Compass,
  Flame,
  FlaskConical,
  Gem,
  Home,
  Leaf,
  Moon,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  Sprout,
  Sun,
  Trees,
  Users,
  Volume2,
  VolumeX,
  Warehouse,
  Wheat,
  Wrench,
  X,
} from 'lucide-react';
import {CONFIG} from './game/config';
import {GameEngine} from './game/gameEngine';
import {
  BuildingType,
  BuildTool,
  CultivationPath,
  CultivationRealm,
  DayPhase,
  GameMode,
  HudSnapshot,
  ManualId,
  SpiritRoot,
  VillagerRole,
} from './game/types';

const REALM_LABELS: Record<CultivationRealm, string> = {
  [CultivationRealm.MORTAL]: 'Mortal',
  [CultivationRealm.QI_REFINING]: 'Qi Refining',
  [CultivationRealm.FOUNDATION]: 'Foundation',
  [CultivationRealm.GOLDEN_CORE]: 'Golden Core',
};

const ROOT_LABELS: Record<SpiritRoot, string> = {
  [SpiritRoot.MIXED]: 'Mixed',
  [SpiritRoot.DUAL]: 'Dual',
  [SpiritRoot.SINGLE]: 'Single',
  [SpiritRoot.HEAVENLY]: 'Heavenly',
};

const PATH_LABELS: Record<CultivationPath, string> = {
  [CultivationPath.SWORD]: 'Sword',
  [CultivationPath.BODY]: 'Body',
  [CultivationPath.ALCHEMY]: 'Alchemy',
};

const MANUAL_LABELS: Record<ManualId, string> = {
  [ManualId.GALE_BLADE]: 'Gale Blade (+Spd)',
  [ManualId.HEAVEN_CLEAVE]: 'Heaven Cleave (+Dmg)',
  [ManualId.IRON_SKIN]: 'Iron Skin (+DR)',
  [ManualId.TITAN_FRAME]: 'Titan Frame (+HP)',
  [ManualId.MENDING_MIST]: 'Mending Mist (+Heal)',
  [ManualId.SPIRIT_BREW]: 'Spirit Brew (+Pills)',
};

const INITIAL_HUD: HudSnapshot = {
  mode: GameMode.TITLE_MENU,
  day: 1,
  phase: DayPhase.DAY,
  phaseProgress: 0,
  wood: CONFIG.start.wood,
  woodCap: CONFIG.start.baseWoodCap + CONFIG.buildings.storage.woodCapBonus,
  food: CONFIG.start.food,
  foodCap: CONFIG.start.baseFoodCap + CONFIG.buildings.storage.foodCapBonus,
  spiritStones: CONFIG.cultivation.startSpiritStones,
  spiritHerbs: 0,
  demonCores: 0,
  pills: 0,
  breakthroughPills: 0,
  manuals: [],
  manualCap: CONFIG.cultivation.baseManualCap,
  meditationSpeedBonusPct: 0,
  hasAlchemyRoom: false,
  hasScripturePavilion: false,
  canBrewBreakthroughPill: false,
  population: CONFIG.start.woodcutters + CONFIG.start.farmers + CONFIG.start.guards,
  housingCap: CONFIG.start.baseHousingCap + CONFIG.buildings.house.housingBonus,
  woodcutters: CONFIG.start.woodcutters,
  farmers: CONFIG.start.farmers,
  guards: CONFIG.start.guards,
  explorers: 0,
  meditators: 0,
  zombiesRemaining: 0,
  selectedTool: null,
  damagedWallCount: 0,
  muted: false,
  zombiesKilled: 0,
  peakPopulation: CONFIG.start.woodcutters + CONFIG.start.farmers + CONFIG.start.guards,
  cultivators: [],
  breakthroughReadyCount: 0,
  pathChoiceCount: 0,
  hasInjuredVillager: false,
  dawnSummary: null,
};

interface BuildOption {
  tool: BuildingType;
  label: string;
  cost: number;
  icon: typeof Home;
}

const BUILD_OPTIONS: BuildOption[] = [
  {tool: BuildingType.HOUSE, label: 'House', cost: CONFIG.buildings.house.costWood, icon: Home},
  {tool: BuildingType.FARM, label: 'Farm', cost: CONFIG.buildings.farm.costWood, icon: Sprout},
  {tool: BuildingType.STORAGE, label: 'Store', cost: CONFIG.buildings.storage.costWood, icon: Warehouse},
  {tool: BuildingType.WALL, label: 'Wall', cost: CONFIG.buildings.wall.costWood, icon: BrickWall},
  {tool: BuildingType.SPIRIT_ARRAY, label: 'Array', cost: CONFIG.buildings.spirit_array.costWood, icon: Orbit},
  {tool: BuildingType.ALCHEMY_ROOM, label: 'Alch', cost: CONFIG.buildings.alchemy_room.costWood, icon: FlaskConical},
  {tool: BuildingType.SCRIPTURE_PAVILION, label: 'Pav', cost: CONFIG.buildings.scripture_pavilion.costWood, icon: ScrollText},
];

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [cultivatorPanelOpen, setCultivatorPanelOpen] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.mount();
    return () => {
      engine.unmount();
      engineRef.current = null;
    };
  }, []);

  const handleAssign = (role: VillagerRole, delta: 1 | -1) => {
    engineRef.current?.assignRole(role, delta);
  };

  const handleToggleTool = (tool: BuildTool) => {
    engineRef.current?.toggleTool(tool);
  };

  const isNight = hud.phase === DayPhase.NIGHT;
  const foodLow = hud.food < hud.population;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#202b1c] text-[#f3ede0]">
      {/* Isolated Full-Viewport Canvas */}
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none"
        aria-label="Timberhold game board"
      />

      {/* Title Screen Overlay */}
      {hud.mode === GameMode.TITLE_MENU && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-r from-[#162013]/85 via-[#162013]/45 to-transparent p-6 sm:p-10 md:p-14">
          <div className="pointer-events-auto flex max-w-md flex-col justify-center gap-6 pt-6 sm:pt-12">
            {/* Bespoke inline SVG Title Lockup */}
            <div className="flex flex-col gap-3">
              <svg
                viewBox="0 0 360 74"
                className="h-auto w-[280px] sm:w-[340px]"
                role="img"
                aria-label="Timberhold"
              >
                {/* Simple Geometric Pine & Flame Emblem */}
                <g transform="translate(0, 6)">
                  <rect x="4" y="4" width="54" height="54" rx="10" fill="#2b3b25" stroke="#d9a15a" strokeWidth="2.5" />
                  <polygon points="31,12 18,34 44,34" fill="#4f7a42" />
                  <polygon points="31,21 15,44 47,44" fill="#3a5e31" />
                  <rect x="27" y="44" width="8" height="9" rx="1.5" fill="#7c5032" />
                  <circle cx="31" cy="41" r="5" fill="#e36414" />
                  <circle cx="31" cy="41" r="2.6" fill="#ffbe3d" />
                </g>
                <text
                  x="72"
                  y="41"
                  fill="#f3ede0"
                  fontFamily="Fraunces, Georgia, serif"
                  fontWeight="700"
                  fontSize="38"
                  letterSpacing="-0.5"
                >
                  Timberhold
                </text>
                <text
                  x="74"
                  y="60"
                  fill="#d9c8a6"
                  fontFamily="DM Sans, system-ui, sans-serif"
                  fontWeight="500"
                  fontSize="12"
                  letterSpacing="2.2"
                >
                  COLONY SURVIVAL
                </text>
              </svg>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-lg bg-[#d9822b] px-7 py-3 text-base font-semibold text-[#1c160f] shadow-lg transition-transform duration-150 hover:bg-[#e5933c] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3ede0]"
              >
                <Play className="h-5 w-5 fill-current" />
                Start Game
              </button>
            </div>

            <p className="text-sm font-medium text-[#e4dac3]/90">
              Tap to build · Assign roles · Survive the night
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs text-[#d6cbb2]/80">
            <span>House · Farm · Storage · Wall</span>
          </div>
        </div>
      )}

      {/* Playing HUD */}
      {hud.mode === GameMode.PLAYING && (
        <>
          {/* Top Compact Status Bar */}
          <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2 sm:p-3">
            {/* Day/Night & Resources */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-lg border border-[#3d4a36] bg-[#1a2218]/92 px-2.5 py-1.5 shadow-md sm:gap-3 sm:px-3">
              {/* Phase + Progress */}
              <div className="flex items-center gap-2 pr-1 sm:border-r sm:border-[#3d4a36] sm:pr-3">
                {isNight ? (
                  <Moon className="h-4 w-4 shrink-0 text-[#93b5c6]" />
                ) : (
                  <Sun className="h-4 w-4 shrink-0 text-[#f2be5c]" />
                )}
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold leading-none whitespace-nowrap">
                    <span>{isNight ? `Night ${hud.day}` : `Day ${hud.day}`}</span>
                    {isNight && (
                      <span className="inline-flex items-center gap-0.5 text-[#f08c73] font-mono-nums">
                        <Skull className="h-3 w-3" />
                        {hud.zombiesRemaining}
                      </span>
                    )}
                  </div>
                  <div className="h-1 w-14 overflow-hidden rounded-full bg-[#33402e] sm:w-20">
                    <div
                      className={`h-full transition-all duration-150 ${isNight ? 'bg-[#93b5c6]' : 'bg-[#f2be5c]'}`}
                      style={{width: `${Math.round(hud.phaseProgress * 100)}%`}}
                    />
                  </div>
                </div>
              </div>

              {/* Wood */}
              <div className="flex items-center gap-1 text-xs font-semibold whitespace-nowrap sm:text-sm" title="Wood">
                <Trees className="h-3.5 w-3.5 text-[#d9a15a] sm:h-4 sm:w-4" />
                <span className="font-mono-nums">{hud.wood}</span>
                <span className="hidden text-[11px] font-normal text-[#b7b09d] font-mono-nums sm:inline">
                  /{hud.woodCap}
                </span>
              </div>

              {/* Food */}
              <div
                className={`flex items-center gap-1 text-xs font-semibold whitespace-nowrap sm:text-sm ${foodLow ? 'text-[#ff8a73]' : ''}`}
                title="Food"
              >
                <Wheat className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${foodLow ? 'text-[#ff8a73]' : 'text-[#84c46e]'}`} />
                <span className="font-mono-nums">{hud.food}</span>
                <span className="hidden text-[11px] font-normal text-[#b7b09d] font-mono-nums sm:inline">
                  /{hud.foodCap}
                </span>
              </div>

              {/* Population */}
              <div className="flex items-center gap-1 text-xs font-semibold whitespace-nowrap sm:text-sm" title="Population / Housing">
                <Users className="h-3.5 w-3.5 text-[#e8dcc4] sm:h-4 sm:w-4" />
                <span className="font-mono-nums">
                  {hud.population}/{hud.housingCap}
                </span>
              </div>

              {/* Spirit Stones */}
              <div className="flex items-center gap-1 text-xs font-semibold whitespace-nowrap text-[#7ee8d8] sm:text-sm" title="Spirit Stones">
                <Gem className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="font-mono-nums">{hud.spiritStones}</span>
              </div>

              {/* Spirit Herbs */}
              <div className="flex items-center gap-1 text-xs font-semibold whitespace-nowrap text-[#78d984] sm:text-sm" title="Spirit Herbs">
                <Leaf className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="font-mono-nums">{hud.spiritHerbs}</span>
              </div>

              {/* Demon Cores */}
              <div className="flex items-center gap-1 text-xs font-semibold whitespace-nowrap text-[#f07167] sm:text-sm" title="Demon Cores">
                <Flame className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="font-mono-nums">{hud.demonCores}</span>
              </div>
            </div>

            {/* Utility Controls */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              {(hud.cultivators.length > 0 || hud.manuals.length > 0 || hud.pills > 0 || hud.hasAlchemyRoom || hud.breakthroughPills > 0) && (
                <button
                  type="button"
                  onClick={() => setCultivatorPanelOpen((open) => !open)}
                  aria-label="Toggle cultivators panel"
                  className={`flex h-9 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors sm:h-10 ${
                    cultivatorPanelOpen
                      ? 'border-[#7ee8d8] bg-[#213a38] text-[#dffaf5]'
                      : hud.breakthroughReadyCount > 0 || hud.pathChoiceCount > 0
                        ? 'border-[#ffd166] bg-[#362e1c] text-[#ffd166] hover:bg-[#453b23]'
                        : 'border-[#3d4a36] bg-[#1a2218]/92 text-[#7ee8d8] hover:bg-[#2a3627]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="font-mono-nums">{hud.cultivators.length}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#3d4a36] bg-[#1a2218]/92 text-[#e8dcc4] transition-colors hover:bg-[#2a3627] sm:h-10 sm:w-10"
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                aria-label="Pause game"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#3d4a36] bg-[#1a2218]/92 text-[#e8dcc4] transition-colors hover:bg-[#2a3627] sm:h-10 sm:w-10"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Compact Cultivator Panel */}
          {cultivatorPanelOpen && (hud.cultivators.length > 0 || hud.manuals.length > 0 || hud.pills > 0 || hud.hasAlchemyRoom || hud.breakthroughPills > 0) && (
            <aside className="absolute right-2 top-14 z-10 w-72 max-w-[calc(100vw-16px)] rounded-xl border border-[#44543c] bg-[#1a2218]/95 p-3 shadow-xl sm:right-3 sm:top-16">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#7ee8d8]">
                  <span>Cultivators</span>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-normal text-[#a38cff] font-mono-nums" title="Manuals / Storage">
                    <BookOpen className="h-3 w-3" />
                    {hud.manuals.length}/{hud.manualCap}
                  </span>
                  {hud.meditationSpeedBonusPct > 0 && (
                    <span className="text-[10px] font-medium text-[#7ee8d8] font-mono-nums">
                      +{hud.meditationSpeedBonusPct}% XP
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {hud.pills > 0 && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.usePill()}
                      disabled={!hud.hasInjuredVillager}
                      className="inline-flex h-6 cursor-pointer items-center gap-1 rounded border border-[#6ccf8f] bg-[#1f3326] px-1.5 text-[10px] font-semibold text-[#98f5b8] disabled:cursor-default disabled:opacity-45"
                    >
                      <FlaskConical className="h-3 w-3" />
                      <span className="font-mono-nums">{hud.pills}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCultivatorPanelOpen(false)}
                    aria-label="Close cultivators panel"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#b7b09d] hover:bg-[#2a3627] hover:text-[#f3ede0]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {hud.hasAlchemyRoom && (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-[#3b6656] bg-[#1d2e27] px-2 py-1.5 text-[10px]">
                  <span className="text-[#c8e8d7]">
                    B-Pills: <strong className="font-mono-nums text-[#ffd166]">{hud.breakthroughPills}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.brewBreakthroughPill()}
                    disabled={!hud.canBrewBreakthroughPill}
                    className="cursor-pointer rounded border border-[#ffd166] bg-[#3d331d] px-2 py-1 font-semibold text-[#ffd166] hover:bg-[#4f4225] disabled:cursor-default disabled:border-[#364430] disabled:bg-[#1e271b] disabled:text-[#7c8577]"
                  >
                    Brew ({CONFIG.buildings.alchemy_room.herbCost}H+{CONFIG.buildings.alchemy_room.coreCost}C)
                  </button>
                </div>
              )}

              <div className="flex max-h-60 flex-col gap-2 overflow-y-auto pr-0.5">
                {hud.cultivators.length === 0 && (
                  <p className="text-[11px] text-[#b7b09d]">No spirit-root villagers yet.</p>
                )}
                {hud.cultivators.map((c) => {
                  const pct = c.xpRequired > 0 ? Math.min(100, Math.round((c.xp / c.xpRequired) * 100)) : 100;
                  const matchingManuals = c.path && !c.manual
                    ? Array.from(new Set(hud.manuals.filter((m) => CONFIG.cultivation.manuals[m].path === c.path)))
                    : [];
                  return (
                    <div key={c.id} className="rounded-lg border border-[#364430] bg-[#222c1f] p-2">
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span className="text-[#f3ede0]">
                          {REALM_LABELS[c.realm]}
                          {c.path ? ` · ${PATH_LABELS[c.path]}` : ''}
                        </span>
                        <span className="text-[#7ee8d8] font-mono-nums">
                          {ROOT_LABELS[c.root]} x{c.speedMult}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-[#b7b09d]">
                        <span>
                          Dmg x{c.damageMult} · HP {c.maxHp}
                          {c.damageReduction > 0 ? ` · DR ${c.damageReduction}%` : ''}
                        </span>
                        <span className="font-mono-nums">
                          {c.xpRequired > 0 ? `${c.xp}/${c.xpRequired}` : 'Peak'}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#33402e]">
                        <div
                          className="h-full bg-[#7ee8d8] transition-all duration-150"
                          style={{width: `${pct}%`}}
                        />
                      </div>

                      {c.needsPathChoice && (
                        <div className="mt-2 grid grid-cols-3 gap-1">
                          {([CultivationPath.SWORD, CultivationPath.BODY, CultivationPath.ALCHEMY] as const).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => engineRef.current?.pickPath(c.id, p)}
                              className="min-h-[28px] cursor-pointer rounded border border-[#ffd166]/80 bg-[#362e1c] text-[10px] font-semibold text-[#ffd166] hover:bg-[#473c24]"
                            >
                              {PATH_LABELS[p]}
                            </button>
                          ))}
                        </div>
                      )}

                      {c.manual && (
                        <div className="mt-1.5 text-[10px] font-medium text-[#c5b5ff]">
                          Manual: {MANUAL_LABELS[c.manual]}
                        </div>
                      )}

                      {matchingManuals.length > 0 && (
                        hud.hasScripturePavilion ? (
                          <div className="mt-1.5 flex flex-col gap-1">
                            {matchingManuals.map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => engineRef.current?.equipManual(c.id, m)}
                                className="min-h-[26px] cursor-pointer rounded border border-[#a38cff]/70 bg-[#2a2540] px-1.5 text-left text-[10px] font-medium text-[#dfd5ff] hover:bg-[#373152]"
                              >
                                Study: {MANUAL_LABELS[m]}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="mt-1.5 text-[10px] text-[#b7b09d]">
                            Build Pavilion to study manuals.
                          </div>
                        )
                      )}

                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => engineRef.current?.toggleMeditate(c.id)}
                          className={`min-h-[30px] flex-1 cursor-pointer rounded-md border px-2 text-[11px] font-medium transition-colors ${
                            c.meditating
                              ? 'border-[#7ee8d8] bg-[#213a38] text-[#dffaf5]'
                              : 'border-[#3a4834] bg-[#2c3828] text-[#e8dcc4] hover:bg-[#384733]'
                          }`}
                        >
                          {c.meditating ? 'Meditating' : 'Guard'}
                        </button>
                        {c.xpRequired > 0 && (
                          <button
                            type="button"
                            onClick={() => engineRef.current?.breakthrough(c.id)}
                            disabled={!c.canBreakthrough}
                            className="inline-flex min-h-[30px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-md border border-[#ffd166] bg-[#3d331d] px-2 text-[11px] font-semibold text-[#ffd166] transition-colors hover:bg-[#4e4225] disabled:cursor-default disabled:border-[#364430] disabled:bg-[#1e271b] disabled:text-[#7c8577]"
                          >
                            {c.usesBreakthroughPill ? (
                              <span>1 B-Pill</span>
                            ) : (
                              <>
                                <Gem className="h-3 w-3" />
                                <span className="font-mono-nums">{c.stoneCost}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Dawn Summary Toast */}
          {hud.dawnSummary && (
            <div className="pointer-events-none absolute inset-x-0 top-14 flex justify-center px-3 sm:top-16">
              <div className="rounded-lg border border-[#526049] bg-[#1a2218]/95 px-3.5 py-1.5 text-xs font-medium text-[#f3ede0] shadow-md">
                <span>Dawn {hud.dawnSummary.day}</span>
                <span className="mx-1.5 text-[#7f8c76]">·</span>
                <span>Ate {hud.dawnSummary.foodEaten} food</span>
                {hud.dawnSummary.arrivedCount > 0 && (
                  <>
                    <span className="mx-1.5 text-[#7f8c76]">·</span>
                    <span className={hud.dawnSummary.newRoot ? 'text-[#7ee8d8]' : 'text-[#84c46e]'}>
                      {hud.dawnSummary.newRoot
                        ? `+1 ${ROOT_LABELS[hud.dawnSummary.newRoot]} root`
                        : `+${hud.dawnSummary.arrivedCount} villager`}
                    </span>
                  </>
                )}
                {hud.dawnSummary.starvedCount > 0 && (
                  <>
                    <span className="mx-1.5 text-[#7f8c76]">·</span>
                    <span className="text-[#ff8a73]">{hud.dawnSummary.starvedCount} starved</span>
                  </>
                )}
                {hud.dawnSummary.diedCount > 0 && (
                  <>
                    <span className="mx-1.5 text-[#7f8c76]">·</span>
                    <span className="text-[#ff6f59]">{hud.dawnSummary.diedCount} died</span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Bottom Thumb-Friendly Control Dock */}
          <footer className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-2 sm:p-3">
            <div className="pointer-events-auto flex w-full max-w-4xl flex-col gap-1.5 rounded-xl border border-[#3d4a36] bg-[#1a2218]/94 p-1.5 shadow-lg md:w-auto md:flex-row md:items-center md:gap-2.5 md:px-2.5 md:py-2">
              {/* Role Assignment Strip */}
              <div className="grid grid-cols-4 gap-1 md:flex md:items-center md:gap-1.5 md:border-r md:border-[#3d4a36] md:pr-2">
                <RoleControl
                  label="Wood"
                  count={hud.woodcutters}
                  accent={CONFIG.colors.villagerWoodcutter}
                  icon={<Axe className="h-3.5 w-3.5 shrink-0" />}
                  onDec={() => handleAssign(VillagerRole.WOODCUTTER, -1)}
                  onInc={() => handleAssign(VillagerRole.WOODCUTTER, 1)}
                  canDec={hud.woodcutters > 0}
                  canInc={hud.woodcutters < hud.population}
                />
                <RoleControl
                  label="Farm"
                  count={hud.farmers}
                  accent={CONFIG.colors.villagerFarmer}
                  icon={<Wheat className="h-3.5 w-3.5 shrink-0" />}
                  onDec={() => handleAssign(VillagerRole.FARMER, -1)}
                  onInc={() => handleAssign(VillagerRole.FARMER, 1)}
                  canDec={hud.farmers > 0}
                  canInc={hud.farmers < hud.population}
                />
                <RoleControl
                  label="Guard"
                  count={hud.guards}
                  accent={CONFIG.colors.villagerGuard}
                  icon={<Shield className="h-3.5 w-3.5 shrink-0" />}
                  onDec={() => handleAssign(VillagerRole.GUARD, -1)}
                  onInc={() => handleAssign(VillagerRole.GUARD, 1)}
                  canDec={hud.guards > 0}
                  canInc={hud.guards < hud.population}
                />
                <RoleControl
                  label="Scout"
                  count={hud.explorers}
                  accent={CONFIG.colors.villagerExplorer}
                  icon={<Compass className="h-3.5 w-3.5 shrink-0" />}
                  onDec={() => handleAssign(VillagerRole.EXPLORE, -1)}
                  onInc={() => handleAssign(VillagerRole.EXPLORE, 1)}
                  canDec={hud.explorers > 0}
                  canInc={hud.explorers < hud.population}
                />
              </div>

              {/* Build Toolbar + Repair + Night Skip */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5 md:gap-1.5 md:overflow-visible md:pb-0">
                {BUILD_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = hud.selectedTool === opt.tool;
                  const affordable = hud.wood >= opt.cost;
                  return (
                    <button
                      key={opt.tool}
                      type="button"
                      onClick={() => handleToggleTool(opt.tool)}
                      className={`flex min-h-[44px] min-w-[52px] shrink-0 cursor-pointer flex-col items-center justify-center rounded-lg border px-1.5 py-1 text-[10px] font-medium transition-colors whitespace-nowrap md:min-w-[54px] md:text-[11px] ${
                        active
                          ? 'border-[#e5a95e] bg-[#d9822b] text-[#1c160f]'
                          : affordable
                            ? 'border-[#3a4834] bg-[#253022] text-[#f3ede0] hover:bg-[#313f2c]'
                            : 'border-[#2f3a2b] bg-[#1e271b] text-[#858e7f]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="leading-tight">
                        {opt.label} <span className="font-mono-nums opacity-85">{opt.cost}</span>
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => handleToggleTool('repair')}
                  aria-label="Repair damaged buildings"
                  className={`flex min-h-[44px] flex-1 cursor-pointer flex-col items-center justify-center rounded-lg border px-1.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap md:min-w-[54px] md:flex-none ${
                    hud.selectedTool === 'repair'
                      ? 'border-[#f7d27c] bg-[#e3a83d] text-[#1c160f]'
                      : hud.damagedWallCount > 0
                        ? 'border-[#b58732] bg-[#332c1d] text-[#f7d27c] hover:bg-[#423824]'
                        : 'border-[#2f3a2b] bg-[#1e271b] text-[#858e7f]'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span className="leading-tight">Fix</span>
                </button>

                {!isNight && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerNightNow()}
                    aria-label="Start night now"
                    className="flex min-h-[44px] shrink-0 cursor-pointer flex-col items-center justify-center rounded-lg border border-[#5d7787] bg-[#2b3f4c] px-2.5 py-1 text-[11px] font-semibold text-[#e6f1f7] transition-colors hover:bg-[#364e5e] whitespace-nowrap"
                  >
                    <Moon className="h-3.5 w-3.5" />
                    <span className="leading-tight">Night</span>
                  </button>
                )}
              </div>
            </div>
          </footer>
        </>
      )}

      {/* Pause Modal */}
      {hud.mode === GameMode.PAUSED && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0f160d]/70 p-4">
          <div className="flex w-full max-w-xs flex-col gap-4 rounded-xl border border-[#44543c] bg-[#1a2218] p-6 shadow-2xl">
            <h2 className="font-display text-center text-2xl font-bold text-[#f3ede0]">Paused</h2>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#d9822b] px-4 py-2.5 text-sm font-semibold text-[#1c160f] hover:bg-[#e5933c]"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#44543c] bg-[#263122] px-4 py-2.5 text-sm font-semibold text-[#f3ede0] hover:bg-[#32402d]"
              >
                <RotateCcw className="h-4 w-4" />
                Restart
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.quitToTitle()}
                className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg px-4 py-2 text-sm font-medium text-[#cfc5af] hover:bg-[#263122] hover:text-[#f3ede0]"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {hud.mode === GameMode.GAME_OVER && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0d120b]/80 p-4">
          <div className="flex w-full max-w-sm flex-col gap-5 rounded-xl border border-[#5e3a32] bg-[#1a2218] p-6 shadow-2xl">
            <div className="flex flex-col items-center gap-1 text-center">
              <Skull className="mb-1 h-8 w-8 text-[#e3644d]" />
              <h2 className="font-display text-3xl font-bold text-[#f3ede0]">Colony Fallen</h2>
              <p className="text-sm text-[#c7bda6]">All villagers perished on Day {hud.day}.</p>
            </div>

            <div className="grid grid-cols-3 gap-2 border-y border-[#34402f] py-3 text-center">
              <div>
                <div className="font-mono-nums text-xl font-semibold text-[#f2be5c]">{hud.day}</div>
                <div className="text-[11px] text-[#b7b09d]">Days</div>
              </div>
              <div>
                <div className="font-mono-nums text-xl font-semibold text-[#f08c73]">{hud.zombiesKilled}</div>
                <div className="text-[11px] text-[#b7b09d]">Slain</div>
              </div>
              <div>
                <div className="font-mono-nums text-xl font-semibold text-[#84c46e]">{hud.peakPopulation}</div>
                <div className="text-[11px] text-[#b7b09d]">Peak Pop</div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#d9822b] px-5 py-3 text-sm font-semibold text-[#1c160f] hover:bg-[#e5933c]"
              >
                <RotateCcw className="h-4 w-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.quitToTitle()}
                className="flex min-h-[40px] cursor-pointer items-center justify-center rounded-lg text-xs font-medium text-[#c7bda6] hover:text-[#f3ede0]"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface RoleControlProps {
  label: string;
  count: number;
  accent: string;
  icon: React.ReactNode;
  onDec: () => void;
  onInc: () => void;
  canDec: boolean;
  canInc: boolean;
}

function RoleControl({label, count, accent, icon, onDec, onInc, canDec, canInc}: RoleControlProps) {
  return (
    <div className="flex h-[44px] items-center justify-between gap-0.5 rounded-lg border border-[#364430] bg-[#222c1f] px-1">
      <button
        type="button"
        onClick={onDec}
        disabled={!canDec}
        aria-label={`Remove ${label}`}
        className="flex h-8 w-7 cursor-pointer items-center justify-center rounded-md text-sm font-bold text-[#e8dcc4] hover:bg-[#32402d] disabled:cursor-default disabled:opacity-30"
      >
        −
      </button>
      <div className="flex min-w-[36px] flex-col items-center leading-none">
        <span className="flex items-center gap-0.5 text-[10px] font-medium text-[#d6cbb2]" style={{color: accent}}>
          {icon}
          <span className="hidden sm:inline">{label}</span>
        </span>
        <span className="font-mono-nums text-xs font-semibold text-[#f3ede0]">{count}</span>
      </div>
      <button
        type="button"
        onClick={onInc}
        disabled={!canInc}
        aria-label={`Add ${label}`}
        className="flex h-8 w-7 cursor-pointer items-center justify-center rounded-md text-sm font-bold text-[#e8dcc4] hover:bg-[#32402d] disabled:cursor-default disabled:opacity-30"
      >
        +
      </button>
    </div>
  );
}
