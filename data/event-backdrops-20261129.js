/* Plain encounters: one backdrop per place instead of one per act
   (docs/art/SCENE-BACKDROP-STANDARD.md). Presentation only, never read by the rules.
   Used by render/journey-story.js (event page, arrival scene), rebuild/ui/heritage.js (scene surface)
   and rebuild/ui/polish.js (event result page). Drop this file's <script> to return to the act backdrops. */
window.KGAME_EVENT_BACKDROPS = {
  root: 'assets/journey/scene-backdrops-20261129/',
  arrival: 'arrival-gate.jpg',
  // Outdoor rain scenes keep the existing animated rain streaks.
  rain: ['canal-night', 'night-street', 'arrival-gate', 'ice-crossing'],
  // These choices depend on visible actors or terrain. Keep the shared place as a fallback.
  scenes: {
    REFLECTIONS: {path:'assets/journey/encounters-20270102/glass-hall.png', place:'江北空宅'},
    CRYSTAL_SPHERE: {path:'assets/journey/s6-content-20261111/ruined-store.png', place:'晓市货栈'},
    ROUND_TEA_PARTY: {path:'assets/journey/encounters-20261216/tea.webp', place:'江北破庙'},
    WATERLOGGED_SCRIPTORIUM: {path:'assets/journey/encounters-20261216/study.webp', place:'北城书楼'},
    SLIPPERY_BRIDGE: {path:'assets/journey/encounters-20261215/ice-crossing.jpg', place:'山道深涧'},
    COLORFUL_PHILOSOPHERS: {path:'assets/journey/encounters-20261215/guildhall.jpg', place:'津门会馆'},
    PUNCH_OFF: {path:'assets/journey/encounters-20261215/ring.jpg', place:'北城晓市'}
  },
  places: {
    'cellar': '地窖暗室', 'canal-night': '水巷渡口', 'river-reeds': '江滩芦苇', 'ruined-temple': '破庙荒祠', 'old-mansion': '荒宅大院',
    'night-street': '街巷鬼市', 'old-forest': '山林荒野', 'mountain-road': '山道驿路', 'burial-mounds': '乱葬荒冢', 'kiln-yard': '废窑校场'
  },
  events: {
    ROOM_FULL_OF_CHEESE: 'cellar', LUMINOUS_CHOIR: 'cellar', TINKER_TIME: 'cellar', WAR_HISTORIAN_REPY: 'cellar', DOLL_ROOM: 'cellar', ENDLESS_CONVEYOR: 'cellar',
    SUNKEN_TREASURY: 'canal-night', THE_LANTERN_KEY: 'canal-night',
    BRAIN_LEECH: 'river-reeds', SAPPHIRE_SEED: 'river-reeds', SUNKEN_STATUE: 'river-reeds', DROWNING_BEACON: 'river-reeds', SPIRALING_WHIRLPOOL: 'river-reeds',
    AMALGAMATOR: 'ruined-temple', RANWID_THE_ELDER: 'ruined-temple', ROUND_TEA_PARTY: 'ruined-temple', TRIAL: 'ruined-temple', WOOD_CARVINGS: 'ruined-temple', AROMA_OF_CHAOS: 'ruined-temple',
    DOORS_OF_LIGHT_AND_DARK: 'old-mansion', REFLECTIONS: 'old-mansion', COLOSSAL_FLOWER: 'old-mansion', THIS_OR_THAT: 'old-mansion', COLORFUL_PHILOSOPHERS: 'old-mansion', THE_FUTURE_OF_POTIONS: 'old-mansion', WATERLOGGED_SCRIPTORIUM: 'old-mansion',
    PUNCH_OFF: 'night-street', WELCOME_TO_WONGOS: 'night-street', RELIC_TRADER: 'night-street', CRYSTAL_SPHERE: 'night-street', TRASH_HEAP: 'night-street', SELF_HELP_BOOK: 'night-street', FAKE_MERCHANT: 'night-street',
    DENSE_VEGETATION: 'old-forest', JUNGLE_MAZE_ADVENTURE: 'old-forest', LOST_WISP: 'old-forest', UNREST_SITE: 'old-forest', MORPHIC_GROVE: 'old-forest', WHISPERING_HOLLOW: 'old-forest',
    BUGSLAYER: 'mountain-road', TEA_MASTER: 'mountain-road', POTION_COURIER: 'mountain-road', ZEN_WEAVER: 'mountain-road', WELLSPRING: 'mountain-road', BYRDONIS_NEST: 'mountain-road', SLIPPERY_BRIDGE: 'mountain-road',
    FIELD_OF_MAN_SIZED_HOLES: 'burial-mounds', GRAVE_OF_THE_FORGOTTEN: 'burial-mounds', SYMBIOTE: 'burial-mounds', THE_LEGENDS_WERE_TRUE: 'burial-mounds', TABLET_OF_TRUTH: 'burial-mounds',
    ABYSSAL_BATHS: 'kiln-yard', STONE_OF_ALL_TIME: 'kiln-yard', SPIRIT_GRAFTER: 'kiln-yard', HUNGRY_FOR_MUSHROOMS: 'kiln-yard', INFESTED_AUTOMATON: 'kiln-yard', BATTLEWORN_DUMMY: 'kiln-yard'
  }
};
