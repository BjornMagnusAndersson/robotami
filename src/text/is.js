/* Every Icelandic word the player sees, in one place so it can be proofread.
   Keys are English. Text marked // CHECK has not been approved by the owner yet. */
export const T = {
  title: 'RobotAmI',
  start: 'Byrja',                                   // CHECK
  loading: 'Ræsi vélarnar…',                        // CHECK  "starting the machines"
  noGraphics: 'Þessi vafri getur ekki sýnt þrívídd.', // CHECK
  restarting: 'Endurræsi…',                         // CHECK
  hannes: 'H.A.N.N.E.S.',
  hannesMeaning: ['Hraðvirkt', 'Aðstoðarkerfi:', 'Nákvæmni,', 'Neistar,', 'Eðlisfræði,', 'Smíði'],
  hold: 'Haltu inni',                               // CHECK  shown on a short tap of the gear

  // what Hannes, the helper, says: at most 7 words each (keys are used by hannes.say)
  hannesSays: {
    hello: 'Hæ! Ég er Hannes.',                     // CHECK
    pressTest: 'Ýttu á Prófa til að keyra!',        // CHECK  "press Test to run" (the first tip)
    driveTip: 'Haltu inni örvunum til að keyra!',   // CHECK  first time in the test hall
    noPowerWheels: 'Hjólin fá ekki rafmagn!',      // CHECK  he drives with the wheels' wire unplugged
    noPowerArm: 'Servóið fær ekki rafmagn!',       // CHECK  he moves the arm with the servo's wire unplugged
    noPowerClaw: 'Klóin fær ekki rafmagn!',        // CHECK  he moves the claw with its wire unplugged
    powerBack: 'Rafmagnið er komið! Vel gert.',     // CHECK  a wire plugged back in
    tipped: 'Valt! Ýttu á hringinn til að reisa.', // CHECK  the robot lies on its side (the start-again button)
    wild: 'Úps! Ég setti vélmennið aftur á byrjun.', // CHECK  the physics went wild and the robot was put back
    dance: 'Diskó! Vélmennið þitt kann að dansa!', // CHECK  he tapped the dance button
    hallClosed: 'Prófunarsalurinn opnast ekki núna.', // CHECK  the physics engine could not start (RA-F01)
    goal: 'Mark! Boltinn fór inn!',                 // CHECK  the ball went into the goal in the test hall
    geysir: 'Gufan úr Geysi skaut vélmenninu upp!', // CHECK  the Geysir pad threw the robot up (said the first time)
    wow: 'Vá! Vélmennið flýgur!',                   // CHECK  big air off a ramp (slow motion)
    gravityEarth: 'Jörðin togar fast. Allt dettur hratt!', // CHECK  the gravity switch: Earth
    gravityMoon: 'Tunglið togar sex sinnum minna!', // CHECK  the gravity switch: the Moon (1/6 of Earth's pull)
    gravityMars: 'Vélmenni keyra á Mars í alvöru!', // CHECK  the gravity switch: Mars (real rovers drive there)
    paintTip: 'Pikkaðu á hlut til að mála hann!',   // CHECK  "tap a part to paint it" (when the paint panel first opens)
    paintNice: 'Vá, glansandi fínt!',               // CHECK  "wow, shiny and fine" (after the first paint)
    delivery: 'Sending til þín! Pikkaðu á kassann.', // CHECK  "a delivery for you! tap the crate" (a gift waits in the workshop)
    unpack: 'Sjáum hvað er í kassanum!',            // CHECK  "let's see what is in the crate" (while Hannes opens it)
    assembled: 'Vélmennið þitt er tilbúið!',        // CHECK  "your robot is ready!" (the opening show has put it together)
    buildTip: 'Dragðu hlut á glóandi hring!',        // CHECK  "drag a part onto a glowing ring" (when the build tray first opens)
    tapRing: 'Pikkaðu nú á glóandi hring.',          // CHECK  "now tap a glowing ring" (he tapped a part in the tray instead of dragging it)
    partOn: 'Smellur! Nýi hluturinn er kominn á.',   // CHECK  "click! the new part is on" (after the first part he adds)
    full: 'Vélmennið er fullsmíðað! 30 hlutir.',     // CHECK  "the robot is fully built! 30 parts" (the part limit)
    ports: 'Heilinn er fullur – 6 tengi.',           // CHECK  "the brain is full – 6 ports" (7th part that uses power)
    oneBrain: 'Eitt vélmenni, einn heili!',          // CHECK  "one robot, one brain!" (a second brain)
    noSide: 'Hinum megin er ekkert laust pláss.',    // CHECK  "there's no free spot on the other side" (mirror can't)
    socketTaken: 'Eitthvað situr þarna nú þegar.',   // CHECK  "something already sits there"
    baseStays: 'Botninn ber allt hitt – hann er kyrr.', // CHECK  "the base carries everything else – it stays" (the first part can't be turned, mirrored or taken off)
    wireTip: 'Dragðu snúru frá gulu tengi!',        // CHECK  "drag a cable from a gold port" (wiring opens the first time)
    wireSame: 'Tengdu gult tengi við blátt!',       // CHECK  "connect a gold port to a blue one" (two ports of one colour)
    needWireWheels: 'Hjólin vantar rafmagn!',       // CHECK  "the wheels need power" (wiring opens, the wheels have no wire)
    needWireArm: 'Servóið vantar rafmagn!',         // CHECK  the same for a servo
    needWireClaw: 'Klóna vantar rafmagn!',          // CHECK  the same for a claw
    needWire: 'Þennan hlut vantar rafmagn!',        // CHECK  the same for any other part that uses power
  },

  // the places' names, shown while the screen wipes from one to the other
  placeNames: { shop: 'Vélaverkstæðið', hall: 'Prófunarsalurinn' },   // CHECK

  // the workshop's button to the test hall, and the drive buttons there (labels for screen readers, short captions)
  test: 'Prófa',                                    // CHECK
  drive: {
    up: 'Áfram',                                    // CHECK
    down: 'Aftur á bak',                            // CHECK
    left: 'Beygja til vinstri',                     // CHECK
    right: 'Beygja til hægri',                      // CHECK
    arm: 'Armur',                                   // CHECK  caption over the arm buttons
    armUp: 'Armur upp',                             // CHECK
    armDown: 'Armur niður',                         // CHECK
    claw: 'Kló',                                    // CHECK  caption over the claw buttons
    open: 'Opna kló',                               // CHECK
    close: 'Loka kló',                              // CHECK
    dance: 'Dansa',                                 // CHECK  the dance button: the robot does a ready-made dance
    danceStop: 'Stoppa',                            // CHECK  the same button while it dances
    back: 'Verkstæði',                              // CHECK  back to the workshop
    reset: 'Aftur á byrjunarreit',                  // CHECK  the robot back on its wheels on the start pad
    square: 'reitur',                               // CHECK  1 reitur (also 21, 31 …)
    squares: 'reitir',                              // CHECK  0, 2, 3 … reitir (squares driven)
    plug: 'Rafmagnssnúra',                          // CHECK  a power plug on the robot (tap: unplug / plug in)
    tidy: 'Raða aftur',                             // CHECK  every toy in the test hall back in its place
    gravity: 'Þyngdarafl',                          // CHECK  the gravity switch (for screen readers)
  },
  // the gravity switch's three worlds (captions under the drawn planets)
  planets: { earth: 'Jörðin', moon: 'Tunglið', mars: 'Mars' }, // CHECK

  // the paint screen
  paint: 'Mála',                                    // CHECK  the button that opens the paint panel
  paintDone: 'Búið',                                // CHECK  the same button while the panel is open: "done"
  paintAll: 'Allt',                                 // CHECK  paint the whole robot
  paintTabs: {
    main: 'Litur',                                  // CHECK  the gem coat
    metal: 'Málmur',                                // CHECK  the metal of joints and trim
    stripe: 'Rendur',                               // CHECK  stripes
    glow: 'Ljós',                                   // CHECK  the robot's own lights: eyes, core ring, antenna tip (a gift)
  },
  locked: 'Læst',                                   // CHECK  a colour he earns later

  // wiring mode, and undo (shared by every workshop screen)
  wires: 'Víra',                                    // CHECK  the button that opens wiring mode ("to wire")
  unplug: 'Taka úr sambandi',                       // CHECK  pulls the chosen wire out
  portOut: 'rafmagn út',                            // CHECK  a gold port (for screen readers): "power out"
  portIn: 'rafmagn inn',                            // CHECK  a cyan port (for screen readers): "power in"
  undo: 'Afturkalla',                               // CHECK  the ↶ button (for screen readers): "undo"
  // colour names, by palette key
  gems: {
    emerald: 'Smaragður',                           // CHECK
    peridot: 'Perídót',                             // CHECK
    amber: 'Raf',                                   // CHECK
    citrine: 'Sítrín',                              // CHECK
    topaz: 'Tópas',                                 // CHECK
    ruby: 'Rúbín',                                  // CHECK
    garnet: 'Granat',                               // CHECK
    'rose-quartz': 'Rósakvars',                     // CHECK
    amethyst: 'Ametyst',                            // CHECK
    sapphire: 'Safír',                              // CHECK
    aquamarine: 'Akvamarín',                        // CHECK
    turquoise: 'Túrkís',                            // CHECK
    onyx: 'Ónyx',                                   // CHECK
    pearl: 'Perla',                                 // CHECK
    stardust: 'Stjörnuryk',                         // CHECK  gift: night blue with twinkling stars
    opal: 'Ópall',                                  // CHECK  gift: milky white that shimmers in rainbow colours
    lava: 'Hraun',                                  // CHECK  gift: black rock with glowing cracks
    plasma: 'Plasma',                               // CHECK  gift: swirling pink and blue light
    ice: 'Ís',                                      // CHECK  gift: frosty pale blue with glints
    aurora: 'Norðurljós',                           // CHECK  gift: drifting green and violet bands
    sunstone: 'Sólsteinn',                          // CHECK  gift: golden orange full of glitter
  },
  metals: {
    steel: 'Stál',                                  // CHECK
    gunmetal: 'Dökkt stál',                         // CHECK
    titanium: 'Títan',                              // CHECK
    chrome: 'Króm',                                 // CHECK
    brass: 'Messing',                               // CHECK
    copper: 'Kopar',                                // CHECK
    bronze: 'Brons',                                // CHECK
    gold: 'Gull',                                   // CHECK
    cobalt: 'Kóbalt',                               // CHECK  gift: a shiny blue metal
    'rose-gold': 'Rósagull',                        // CHECK  gift
    rainbow: 'Regnbogamálmur',                      // CHECK  gift: a metal in every colour at once
  },
  // the colours of the robot's own lights, by key
  glows: {
    cyan: 'Blátt ljós',                             // CHECK  the one every robot starts with
    red: 'Rautt ljós',                              // CHECK
    lime: 'Grænt ljós',                             // CHECK
    pink: 'Bleikt ljós',                            // CHECK
    violet: 'Fjólublátt ljós',                      // CHECK
    gold: 'Gullið ljós',                            // CHECK
  },
  // stripe patterns, by pattern key (none = no stripes)
  stripes: {
    none: 'Engar rendur',                           // CHECK
    racing: 'Kappakstursrönd',                      // CHECK  one wide racing stripe
    twin: 'Tvær rendur',                            // CHECK
    pin: 'Mjóar rendur',                            // CHECK  thin pinstripes
    bands: 'Þverrendur',                            // CHECK  stripes across
    chevron: 'Örvar',                               // CHECK  arrows
    checker: 'Köflótt',                             // CHECK
    zigzag: 'Eldingar',                             // CHECK  "lightning": one bold zigzag (a gift)
  },

  // the build screen
  build: 'Smíða',                                   // CHECK  the button that opens the build screen ("Búið" while it is open)
  // the tray's tabs: one per family of parts (and the heading over its parts)
  families: {
    brain: 'Heili',                                 // CHECK
    power: 'Rafmagn',                               // CHECK  batteries and other power sources
    chassis: 'Botnar',                              // CHECK  the bases: cars, plates, boxes
    mover: 'Hreyfing',                              // CHECK  wheels, servos – what makes things move
    tool: 'Verkfæri',                               // CHECK  arms, claws and other tools
    sensor: 'Skynjarar',                            // CHECK
    look: 'Skraut',                                 // CHECK  lights, horns, flags …
  },
  // the round menu round a part he tapped on the robot
  partMenu: { turn: 'Snúa', mirror: 'Spegla', remove: 'Taka af', info: 'Upplýsingar' }, // CHECK
  // the info card of a part
  partInfo: {
    needs: 'Notar rafmagn',                         // CHECK  "uses power" (followed by its ⚡ level)
    gives: 'Gefur rafmagn',                         // CHECK  "gives power" (a power source)
    none: 'Notar ekki rafmagn',                     // CHECK  "uses no power"
    weight: 'Þyngd',                                // CHECK  "weight"
  },
  // what a part does, in at most 7 words (the info card); a part without a line here uses its family's line below
  partDoes: {
    'chassis-car3': 'Keyrir um á þremur hjólum.',   // CHECK  "drives about on three wheels"
    brain: 'Hugsar og stjórnar vélmenninu.',        // CHECK  "thinks and runs the robot"
    'power-aa': 'Gefur hinum hlutunum rafmagn.',    // CHECK  "gives the other parts power"
    'servo-disk': 'Snýr því sem á honum situr.',    // CHECK  "turns what sits on it"
    'arm-short': 'Nær aðeins lengra út.',           // CHECK  "reaches a bit further out"
    claw: 'Grípur og heldur á hlutum.',             // CHECK  "grabs and holds things"
  },
  familyDoes: {
    brain: 'Hugsar og stjórnar vélmenninu.',        // CHECK
    power: 'Gefur hinum hlutunum rafmagn.',         // CHECK
    chassis: 'Ber alla hina hlutina.',              // CHECK  "carries all the other parts"
    mover: 'Lætur hluti hreyfast.',                 // CHECK  "makes things move"
    tool: 'Gerir eitthvað sniðugt.',                // CHECK  "does something clever"
    sensor: 'Finnur hvað er í kring.',              // CHECK  "feels what is around"
    look: 'Gerir vélmennið flottara.',              // CHECK  "makes the robot cooler"
  },

  // the delivery crate and its gifts (src/rewards/gifts.js): what the card says for each gift, at most 7 words
  crate: 'Sending',                                 // CHECK  the crate's number badge (for screen readers): "delivery"
  giftTry: 'Prófa núna',                            // CHECK  "try it now": opens the paint panel on the new paint
  giftOk: 'Flott!',                                 // CHECK  closes the card: "cool!"
  gifts: {
    'gift-chrome': 'Króm! Það speglar allt.',                       // CHECK  "chrome! it mirrors everything"
    'gift-stardust': 'Stjörnuryk! Málning sem glitrar.',            // CHECK  "stardust! paint that glitters"
    'gift-checker': 'Köflóttar rendur, eins og kappakstursfáni!',   // CHECK  "chequered stripes, like a racing flag"
    'gift-eyes': 'Ný ljós! Fjórir litir á augun.',                  // CHECK  "new lights! four colours for the eyes"
    'gift-cobalt': 'Kóbalt! Blár og glansandi málmur.',             // CHECK  "cobalt! a blue and shiny metal"
    'gift-opal': 'Ópall! Hann skiptir um lit.',                     // CHECK  "opal! it changes colour"
    'gift-zigzag': 'Eldingar! Sikksakk rendur.',                    // CHECK  "lightning! zigzag stripes"
    'gift-lava': 'Hraun! Með glóandi sprungum.',                    // CHECK  "lava! with glowing cracks"
    'gift-rose-gold': 'Rósagull! Bleikur og fínn málmur.',          // CHECK  "rose gold! a pink and fine metal"
    'gift-plasma': 'Plasma! Ljós sem iðar.',                        // CHECK  "plasma! light that swirls"
    'gift-ice': 'Ís! Kaldur og glitrandi.',                         // CHECK  "ice! cold and glittering"
    'gift-rainbow': 'Regnbogamálmur! Allir litir í einu.',          // CHECK  "rainbow metal! every colour at once"
    'gift-aurora': 'Norðurljós! Þau dansa á vélmenninu.',           // CHECK  "northern lights! they dance on the robot"
    'gift-gold-set': 'Gullsettið! Gull, sólsteinn og gullið ljós.', // CHECK  the special one: "the gold set! gold, sunstone and a golden light"
  },

  // grown-up menu
  menuTitle: 'Fyrir fullorðna',                     // CHECK
  menuClose: 'Loka',
  backup: 'Afrit',                                  // CHECK
  backupExport: 'Vista afrit',                      // CHECK
  backupImport: 'Sækja afrit',                      // CHECK
  backupDone: 'Afrit vistað',                       // CHECK
  backupLoaded: 'Afrit sótt',                       // CHECK
  soundTitle: 'Hljóð og titringur',                // CHECK
  sound: 'Hljóð',                                   // CHECK
  volume: 'Hljóðstyrkur',                           // CHECK
  vibration: 'Titringur',                           // CHECK
  on: 'Á',                                          // CHECK
  off: 'Af',                                        // CHECK
  vibrationNone: 'Ekki stutt á þessu tæki – við notum hljóð og hreyfingu', // CHECK
  fontTitle: 'Letur',                               // CHECK
  font: 'Lesletur',                                 // CHECK  the font for everything he reads
  fontSample: 'Hæ! Ég er Hannes. Þriggja hjóla bíll – 10 + 7 = 17', // CHECK  sample text in the chosen font
  errors: 'Villukóðar',
  errorsCopy: 'Afrita',
  errorsClear: 'Hreinsa',
  errorsNone: 'Engar villur.',                      // CHECK
  quality: 'Myndgæði',                              // CHECK
  version: 'Útgáfa',
  installHelp: 'Á iPad: Deila → Setja á heimaskjá. Þá geymast vélmennin örugglega.', // CHECK

  // part names, by part id (short words a child reads)
  parts: {
    'chassis-car3': 'Þriggja hjóla bíll',           // CHECK
    'chassis-car4': 'Fjórhjóla bíll',               // CHECK
    'chassis-plate': 'Plata',                       // CHECK
    'chassis-box': 'Kassi',                         // CHECK
    brain: 'Heili',                                 // CHECK
    'power-aa': 'Rafhlöðubox',                      // CHECK
    'servo-disk': 'Servó',                          // CHECK
    'mover-wheel': 'Hjól',                          // CHECK
    'mover-wheel-big': 'Stórhjól',                  // CHECK
    'mover-caster': 'Kúluhjól',                     // CHECK
    'arm-short': 'Stuttur armur',                   // CHECK
    claw: 'Kló',                                    // CHECK
    'arm-long': 'Langur armur',                     // CHECK
    turntable: 'Snúnings­diskur',            // CHECK  (­: an invisible hyphen, so the long word can break on a tile)
    gripper: 'Gripur',                              // CHECK
    scoop: 'Skófla',                                // CHECK
    flipper: 'Flipi',                               // CHECK
    spinner: 'Snúður',                              // CHECK
  },
};
